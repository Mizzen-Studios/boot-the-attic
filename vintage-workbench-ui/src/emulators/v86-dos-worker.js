import {V86} from '../vendor/v86/libv86.mjs';
import {createFat12,readFat12} from './dos-fat12.js';
import {validateV86State} from './dos-state.mjs';
import {copyDosIso} from './dos-iso.mjs';
import {protectDosCdrom} from './dos-cdrom-guard.mjs';
import {preserveDosPs2State} from './dos-ps2-state.mjs';
import {copyDosHardDisk,readFat16} from './dos-fat16.mjs';
import {copyDosDisk} from './dos-media.mjs';
import {createVgaScreen} from './v86-screen.js';
let debug=null,debugLastReason=0,debugAddress=0x100;
const deferredKeys=[];
let emulator=null,disk=null,diskB=null,hardDisk=null,iso=null,interval=null,started=false,guestReady=false,frameInFlight=false,paused=false,speaker={enabled:false,frequency:0},speakerDirty=false,speakerInFlight=false;
const send=(type,data={},transfer=[])=>postMessage({type,...data},type==='frame'?[data.rgba.buffer]:transfer);
// v86 restore replaces SyncBuffer backing arrays. Never export the stale boot copy.
function mountedDisk(drive='a'){
 if(!['a','b','c','d'].includes(drive))throw Error('Choose DOS drive a, b, c or d.');
 const ide=emulator?.v86.cpu.devices.ide,hardBuffer=drive==='c'?ide?.primary?.master?.buffer?.buffer:drive==='d'?ide?.secondary?.master?.buffer?.buffer:null;
 const bytes=drive==='a'?emulator?.get_disk_fda():drive==='b'?emulator?.get_disk_fdb():hardBuffer instanceof ArrayBuffer?new Uint8Array(hardBuffer):null;
 if(!(bytes instanceof Uint8Array))throw Error('No disk mounted in drive '+drive.toUpperCase()+':.');
 return bytes;
}
function sameBytes(a,b){return a.length===b.length&&a.every((value,index)=>value===b[index]);}
function fail(error){clearInterval(interval);emulator?.stop();send('error',{message:error.message||String(error)});}
// A restored debug Worker holds its emulator stopped until the first resume or step.
let deferRun=false;
const wordList=points=>Array.isArray(points)&&points.length<=32&&points.every(value=>Number.isInteger(value)&&value>=0&&value<=0xffff);
function setPoints(points){
 if(!debug||!wordList(points))throw Error('Invalid DOS breakpoints.');
 new Uint16Array(debug.memory.buffer,debug.attic_breakpoints_ptr(),points.length).set(points);
 if(!debug.attic_breakpoints_len(points.length))throw Error('Could not set DOS breakpoints.');
}
function checkpointPtr(){
 if(!debug||typeof debug.attic_debug_checkpoint_ptr!=='function'||typeof debug.attic_debug_checkpoint_capture!=='function'||typeof debug.attic_debug_checkpoint_restore!=='function')throw Error('Missing DOS debug checkpoint support.');
 const ptr=debug.attic_debug_checkpoint_ptr();
 if(!Number.isInteger(ptr)||ptr<=0||ptr%4||ptr+32>debug.memory.buffer.byteLength)throw Error('Invalid DOS debug checkpoint buffer.');
 return ptr;
}
function applyCheckpoint(words){
 new Uint32Array(debug.memory.buffer,checkpointPtr(),8).set(words);
 if(debug.attic_debug_checkpoint_restore()!==1)throw Error('DOS debug checkpoint was refused.');
}
function captureCheckpoint(){
 const ptr=checkpointPtr();
 if(debug.attic_debug_checkpoint_capture()!==1)throw Error('DOS debug checkpoint was refused.');
 return new Uint32Array(debug.memory.buffer,ptr,8).slice();
}
async function haltEmulator(){if(!deferRun)await emulator.stop();}
function resumeEmulator(){if(!paused&&!deferRun)emulator.run();}
async function boot({files,assets,render=true,diskImage=null,diskImageB=null,hardDiskImage=null,isoImage=null,geometryBytes,machineState=null,debugProgram=null,debugCheckpoint=null,debugPoints=null,debugAddress:startAddress=null}){
 const restoreDebug=debugCheckpoint!==null;
 if(!debugProgram&&(restoreDebug||debugPoints!==null||startAddress!==null))throw Error('Debug options require a debug program.');
 if(debugProgram&&(!(debugProgram instanceof Uint8Array)||!debugProgram.length||debugProgram.length>0xff00||!render||
   (debugPoints!==null&&!wordList(debugPoints))||(startAddress!==null&&!(word(startAddress)&&startAddress<=0xfff0))))throw Error('Debug startup requires a source-built COM only.');
 if(debugProgram&&!restoreDebug&&(diskImage||diskImageB||hardDiskImage||isoImage||machineState))throw Error('Debug startup requires a source-built COM only.');
 if(restoreDebug&&(!(debugCheckpoint instanceof Uint32Array)||debugCheckpoint.length!==8||!machineState||!(diskImage instanceof Uint8Array)||diskImageB||hardDiskImage||isoImage||machineState.diskB||machineState.hardDisk||machineState.iso))throw Error('Invalid DOS debug restore.');
 if(started)throw Error('Worker already booted.');started=true;const suppliedDisk=!!diskImage;
 disk=diskImage?copyDosDisk(diskImage):createFat12(assets.boot,[{name:'KERNEL.SYS',contents:assets.kernel},{name:'COMMAND.COM',contents:assets.command},...(isoImage?[{name:'GCDROM.SYS',contents:assets.gcdrom},{name:'SHSUCDX.COM',contents:assets.shsucdx}]:[]),...files],geometryBytes);
 diskB=diskImageB?copyDosDisk(diskImageB):null;hardDisk=hardDiskImage?copyDosHardDisk(hardDiskImage):null;iso=isoImage?copyDosIso(isoImage):null;
 // The worker owns the copies above; persistent boot callbacks need no input media.
 files=diskImage=diskImageB=hardDiskImage=isoImage=null;
 emulator=new V86({wasm_fn:async env=>{try{const exp=(await WebAssembly.instantiate(assets.wasm,env)).instance.exports;if(debugProgram)debug=exp;return exp;}catch(e){if(!(e instanceof WebAssembly.CompileError)||!assets.fallback)throw e;return(await WebAssembly.instantiate(assets.fallback,env)).instance.exports;}},
 bios:{buffer:assets.bios.buffer},vga_bios:{buffer:assets.vgabios.buffer},fda:{buffer:disk.buffer},...(diskB?{fdb:{buffer:diskB.buffer}}:{}),...(hardDisk?{hda:{buffer:hardDisk.buffer}}:{}),...(iso?{cdrom:{buffer:iso.buffer}}:{}),memory_size:32*1024*1024,vga_memory_size:4*1024*1024,autostart:false,disable_keyboard:true,disable_mouse:true,disable_speaker:true,network_relay_url:undefined});
 emulator.add_listener('pcspeaker-update',([mode,count])=>{speaker.frequency=mode===3?1193181.6666667/(count||65536):0;speakerDirty=true;});
 emulator.add_listener('emulator-loaded',async()=>{
  try{
   // The pinned v86 source warns that large generated br_table modules can
   // exhaust V8's native compiler memory. Compile one guest-code page per
   // module (already upstream's 16-bit policy), including 32-bit NASM/DPMI.
   // Keep the JIT and its loop-safety checks enabled; only bound batch size.
   emulator.v86.cpu.set_jit_config(1,1);
   if(debugProgram){
    if(!debug||typeof debug.attic_debug_start!=='function')throw Error('Missing DOS debug sidecar.');
    emulator.v86.cpu.set_jit_config(0,1);
    const offset=debug.attic_program_ptr();
    new Uint8Array(debug.memory.buffer,offset,debugProgram.length).set(debugProgram);
    if(debug.attic_debug_start(debugProgram.length)!==1)throw Error('Could not arm DOS debug at COM entry.');
    debugProgram=null;
    if(startAddress!==null)debugAddress=startAddress;
    if(!restoreDebug&&debugPoints)setPoints(debugPoints);
   }
   preserveDosPs2State(emulator.v86.cpu.devices.ps2);
   const vga=emulator.v86.cpu.devices.vga;if(iso)protectDosCdrom(emulator.v86.cpu.devices.ide.secondary.master);
   // Upstream's speaker-enable event checks only gate bit 0. Actual audible
   // square waves also require port 61 bit 1; retain the hardware write first.
   const port=emulator.v86.cpu.io.ports[0x61],write=port.write8;
   port.write8=function(value){write.call(this,value);speaker.enabled=(value&3)===3;speakerDirty=true;};
   const setGraphical=vga.set_size_graphical.bind(vga);vga.set_size_graphical=(w,h,vw,vh,bpp)=>{if([w,h,vw,vh].some(n=>!Number.isInteger(n)||n<0||n>2048)||Math.max(1,vw)*Math.max(1,vh)>4194304)throw Error('Guest VGA geometry exceeds prototype limits.');return setGraphical(w,h,vw,vh,bpp);};
   let screen=null;
   if(render){screen=createVgaScreen(frame=>{frameInFlight=true;send('frame',frame);},text=>send('text',{text}));emulator.screen_adapter=screen;vga.screen=screen;vga.set_size_text(vga.max_cols||80,vga.max_rows||25);vga.set_font_bitmap(true);vga.complete_redraw();}
   if(machineState){
    validateV86State(machineState.state);await emulator.restore_state(machineState.state.buffer);
    const ide=emulator.v86.cpu.devices.ide;
    if(!sameBytes(mountedDisk(),machineState.disk)||!!emulator.get_disk_fdb()!==!!machineState.diskB||(machineState.diskB&&!sameBytes(mountedDisk('b'),machineState.diskB))||!!ide?.primary?.master?.buffer!==!!machineState.hardDisk||(machineState.hardDisk&&!sameBytes(mountedDisk('c'),machineState.hardDisk))||!!ide?.secondary?.master?.buffer!==!!machineState.iso||(machineState.iso&&!sameBytes(mountedDisk('d'),machineState.iso)))throw Error('Restored device disks do not match the snapshot manifest.');
    // Restore replaced the device buffers. Keep the validated live disks, not
    // displaced boot copies, while preserving the existing drive-presence flags.
    disk=mountedDisk();diskB=machineState.diskB?mountedDisk('b'):null;hardDisk=machineState.hardDisk?mountedDisk('c'):null;iso=machineState.iso?mountedDisk('d'):null;
    if(machineState.iso)protectDosCdrom(ide.secondary.master);
    paused=true;speaker={...machineState.speaker};speakerDirty=true;if(screen)vga.complete_redraw();
    if(restoreDebug){
     // Sidecar words follow the native engine restore; current breakpoints follow the sidecar.
     applyCheckpoint(debugCheckpoint);debugCheckpoint=null;
     setPoints(debugPoints||[]);debugPoints=null;
     if(!debug.attic_debug_reason())throw Error('DOS debug checkpoint did not restore a paused state.');
     deferRun=true;debugLastReason=0;reportDebug(true);
    }
    // Restore has copied the state into the emulator and validated every disk.
    // This listener persists, so release its now-unused envelope reference.
    machineState=null;
   }
   if(render)interval=setInterval(()=>{try{if(debug&&guestReady)reportDebug();if(speakerDirty&&!speakerInFlight){speakerDirty=false;speakerInFlight=true;send('speaker',speaker);}if(!guestReady&&(suppliedDisk||readFat12(mountedDisk()).get('SLREADY.OK')?.size)){guestReady=true;send('ready');screen.continue();}vga.screen_fill_buffer();if(!frameInFlight)screen.render();}catch(e){fail(e);}},50);
   if(!render)send('ready');if(!paused)emulator.run();
  }catch(error){fail(error);}
 });
}
const word=value=>Number.isInteger(value)&&value>=0&&value<=0xffff;
function reportDebug(force=false){
 const reason=debug.attic_debug_reason();
 if(!reason||(!force&&debugLastReason===reason))return;
 debugLastReason=reason;
 const registers=Array.from({length:13},(_,index)=>debug.attic_debug_reg(index));
 const base=debug.attic_debug_com_base(),code=registers[9]*16===base;
 const instruction=code?Array.from({length:Math.min(15,0x10000-registers[8])},(_,i)=>debug.attic_debug_byte(registers[8]+i)):[];
 send('debug',{reason,count:debug.attic_debug_count()>>>0,base,registers,code,instruction,
   address:debugAddress,memory:Array.from({length:16},(_,i)=>debug.attic_debug_byte(debugAddress+i))});
}
async function handle(data){try{
 switch(data.type){case 'boot':await boot(data);break;case 'frame-ack':frameInFlight=false;break;case 'speaker-ack':speakerInFlight=false;break;case 'key':
  if(debug?.attic_debug_reason()){
   if(Array.isArray(data.codes)&&data.codes.length<=8&&deferredKeys.length<512)deferredKeys.push(...data.codes);
  }else await emulator?.keyboard_send_scancodes(data.codes);
  break;case 'pause':paused=!!data.paused;if(paused)await haltEmulator();else resumeEmulator();break;
 case 'debug-inspect':{
  if(!debug||!debug.attic_debug_reason()||!word(data.address)||data.address>0xfff0)throw Error('Pause DOS and choose an offset from 0000 to FFF0.');
  debugAddress=data.address;reportDebug(true);send('response',{id:data.id,result:true});break;}
 case 'debug-command':{
  if(!debug||![0,1,2].includes(data.mode)||!debug.attic_debug_command(data.mode))throw Error('Invalid DOS debug command.');
  if(data.mode===0&&deferredKeys.length)await emulator.keyboard_send_scancodes(deferredKeys.splice(0));
  // First resume or step of a restored candidate: input is queued, now let the guest run.
  if(deferRun){deferRun=false;paused=false;emulator.run();}
  debugLastReason=0;send('response',{id:data.id,result:true});break;}
 case 'debug-breakpoints':{
  if(!debug||!wordList(data.points))throw Error('Invalid DOS breakpoints.');
  setPoints(data.points);
  send('response',{id:data.id,result:true});break;}
 case 'mouse':{if(!emulator||paused||debug?.attic_debug_reason())break;const {dx=0,dy=0,buttons=0}=data;if(!Number.isFinite(dx)||!Number.isFinite(dy)||Math.abs(dx)>32767||Math.abs(dy)>32767||!Number.isInteger(buttons)||buttons<0||buttons>7)throw Error('Invalid PS/2 mouse input.');emulator.bus.send('mouse-click',[(buttons&1)!==0,(buttons&4)!==0,(buttons&2)!==0]);emulator.bus.send('mouse-delta',[dx,-dy]);break;}
 case 'reset':{if(debug)throw Error('Stop and restart the debug session.');if(!emulator)throw Error('DOS has not started.');await emulator.stop();emulator.restart();speaker={enabled:false,frequency:0};speakerDirty=true;if(!paused)emulator.run();send('response',{id:data.id,result:true});break;}
 case 'save-state':{if(debug)throw Error('Debug sessions do not support snapshots.');if(!emulator||!disk)throw Error('DOS has not started.');await emulator.stop();try{const state=new Uint8Array(await emulator.save_state());validateV86State(state);const result={state,disk:mountedDisk().slice(),...(emulator.get_disk_fdb()?{diskB:mountedDisk('b').slice()}:{}),...(hardDisk?{hardDisk:mountedDisk('c').slice()}:{}),...(iso?{iso:mountedDisk('d').slice()}:{}),speaker:{...speaker}};
    // Transfer only fresh snapshot/export copies, never a mounted device buffer.
    send('response',{id:data.id,result},Object.values(result).filter(value=>value instanceof Uint8Array).map(value=>value.buffer));}finally{if(!paused)emulator.run();}break;}
 case 'save-debug-state':{
  if(!debug||!emulator||!disk)throw Error('DOS has not started.');
  if(!debug.attic_debug_reason())throw Error('Pause the DOS debugger before saving its private checkpoint.');
  await haltEmulator();
  try{
   const debugCheckpoint=captureCheckpoint();
   const state=new Uint8Array(await emulator.save_state());validateV86State(state);
   const result={state,disk:mountedDisk().slice(),...(emulator.get_disk_fdb()?{diskB:mountedDisk('b').slice()}:{}),...(hardDisk?{hardDisk:mountedDisk('c').slice()}:{}),...(iso?{iso:mountedDisk('d').slice()}:{}),speaker:{...speaker},debugCheckpoint};
   send('response',{id:data.id,result},Object.values(result).filter(value=>ArrayBuffer.isView(value)).map(value=>value.buffer));
  }finally{resumeEmulator();}break;}
 case 'export-disk':{if(!emulator||!disk)throw Error('DOS has not started.');await haltEmulator();try{const result=mountedDisk(data.drive||'a').slice();send('response',{id:data.id,result},[result.buffer]);}finally{resumeEmulator();}break;}
 case 'files':{const files=(data.drive==='c'?readFat16:readFat12)(mountedDisk(data.drive||'a'));send('response',{id:data.id,result:[...files.values()].map(({name,size})=>({name,size}))});break;}
 case 'read':{const entry=(data.drive==='c'?readFat16:readFat12)(mountedDisk(data.drive||'a')).get(data.name);if(!entry)throw Error('Missing DOS file: '+data.name);send('response',{id:data.id,result:entry.read(data.max)});break;}
 default:throw Error('Unknown v86 worker command.');}
 }catch(error){if(data.id)send('response',{id:data.id,error:error.message});else fail(error);}}
let commands=Promise.resolve();
self.onmessage=({data})=>{commands=commands.then(()=>handle(data)).catch(fail);};
self.addEventListener?.('unhandledrejection',event=>{event.preventDefault();fail(event.reason);});
