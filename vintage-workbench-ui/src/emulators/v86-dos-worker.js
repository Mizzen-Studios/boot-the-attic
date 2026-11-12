import {V86} from '../vendor/v86/libv86.mjs';
import {createFat12,readFat12} from './dos-fat12.js';
import {validateV86State} from './dos-state.mjs';
import {copyDosIso} from './dos-iso.mjs';
import {protectDosCdrom} from './dos-cdrom-guard.mjs';
import {preserveDosPs2State} from './dos-ps2-state.mjs';
import {copyDosHardDisk,readFat16} from './dos-fat16.mjs';
import {copyDosDisk} from './dos-media.mjs';
import {createVgaScreen} from './v86-screen.js';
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
async function boot({files,assets,render=true,diskImage=null,diskImageB=null,hardDiskImage=null,isoImage=null,geometryBytes,machineState=null}){
 if(started)throw Error('Worker already booted.');started=true;const suppliedDisk=!!diskImage;
 disk=diskImage?copyDosDisk(diskImage):createFat12(assets.boot,[{name:'KERNEL.SYS',contents:assets.kernel},{name:'COMMAND.COM',contents:assets.command},...(isoImage?[{name:'GCDROM.SYS',contents:assets.gcdrom},{name:'SHSUCDX.COM',contents:assets.shsucdx}]:[]),...files],geometryBytes);
 diskB=diskImageB?copyDosDisk(diskImageB):null;hardDisk=hardDiskImage?copyDosHardDisk(hardDiskImage):null;iso=isoImage?copyDosIso(isoImage):null;
 // The worker owns the copies above; persistent boot callbacks need no input media.
 files=diskImage=diskImageB=hardDiskImage=isoImage=null;
 emulator=new V86({wasm_fn:async env=>{try{return(await WebAssembly.instantiate(assets.wasm,env)).instance.exports;}catch(e){if(!(e instanceof WebAssembly.CompileError)||!assets.fallback)throw e;return(await WebAssembly.instantiate(assets.fallback,env)).instance.exports;}},
 bios:{buffer:assets.bios.buffer},vga_bios:{buffer:assets.vgabios.buffer},fda:{buffer:disk.buffer},...(diskB?{fdb:{buffer:diskB.buffer}}:{}),...(hardDisk?{hda:{buffer:hardDisk.buffer}}:{}),...(iso?{cdrom:{buffer:iso.buffer}}:{}),memory_size:32*1024*1024,vga_memory_size:4*1024*1024,autostart:false,disable_keyboard:true,disable_mouse:true,disable_speaker:true,network_relay_url:undefined});
 emulator.add_listener('pcspeaker-update',([mode,count])=>{speaker.frequency=mode===3?1193181.6666667/(count||65536):0;speakerDirty=true;});
 emulator.add_listener('emulator-loaded',async()=>{
  try{
   // The pinned v86 source warns that large generated br_table modules can
   // exhaust V8's native compiler memory. Compile one guest-code page per
   // module (already upstream's 16-bit policy), including 32-bit NASM/DPMI.
   // Keep the JIT and its loop-safety checks enabled; only bound batch size.
   emulator.v86.cpu.set_jit_config(1,1);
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
    // Restore has copied the state into the emulator and validated every disk.
    // This listener persists, so release its now-unused envelope reference.
    machineState=null;
   }
   if(render)interval=setInterval(()=>{try{if(speakerDirty&&!speakerInFlight){speakerDirty=false;speakerInFlight=true;send('speaker',speaker);}if(!guestReady&&(suppliedDisk||readFat12(mountedDisk()).get('SLREADY.OK')?.size)){guestReady=true;send('ready');screen.continue();}vga.screen_fill_buffer();if(!frameInFlight)screen.render();}catch(e){fail(e);}},50);
   if(!render)send('ready');if(!paused)emulator.run();
  }catch(error){fail(error);}
 });
}
async function handle(data){try{
 switch(data.type){case 'boot':await boot(data);break;case 'frame-ack':frameInFlight=false;break;case 'speaker-ack':speakerInFlight=false;break;case 'key':await emulator?.keyboard_send_scancodes(data.codes);break;case 'pause':paused=!!data.paused;if(paused)await emulator?.stop();else emulator?.run();break;
 case 'mouse':{if(!emulator||paused)break;const {dx=0,dy=0,buttons=0}=data;if(!Number.isFinite(dx)||!Number.isFinite(dy)||Math.abs(dx)>32767||Math.abs(dy)>32767||!Number.isInteger(buttons)||buttons<0||buttons>7)throw Error('Invalid PS/2 mouse input.');emulator.bus.send('mouse-click',[(buttons&1)!==0,(buttons&4)!==0,(buttons&2)!==0]);emulator.bus.send('mouse-delta',[dx,-dy]);break;}
 case 'reset':{if(!emulator)throw Error('DOS has not started.');await emulator.stop();emulator.restart();speaker={enabled:false,frequency:0};speakerDirty=true;if(!paused)emulator.run();send('response',{id:data.id,result:true});break;}
 case 'save-state':{if(!emulator||!disk)throw Error('DOS has not started.');await emulator.stop();try{const state=new Uint8Array(await emulator.save_state());validateV86State(state);const result={state,disk:mountedDisk().slice(),...(emulator.get_disk_fdb()?{diskB:mountedDisk('b').slice()}:{}),...(hardDisk?{hardDisk:mountedDisk('c').slice()}:{}),...(iso?{iso:mountedDisk('d').slice()}:{}),speaker:{...speaker}};
    // Transfer only fresh snapshot/export copies, never a mounted device buffer.
    send('response',{id:data.id,result},Object.values(result).filter(value=>value instanceof Uint8Array).map(value=>value.buffer));}finally{if(!paused)emulator.run();}break;}
 case 'export-disk':{if(!emulator||!disk)throw Error('DOS has not started.');await emulator.stop();try{const result=mountedDisk(data.drive||'a').slice();send('response',{id:data.id,result},[result.buffer]);}finally{if(!paused)emulator.run();}break;}
 case 'files':{const files=(data.drive==='c'?readFat16:readFat12)(mountedDisk(data.drive||'a'));send('response',{id:data.id,result:[...files.values()].map(({name,size})=>({name,size}))});break;}
 case 'read':{const entry=(data.drive==='c'?readFat16:readFat12)(mountedDisk(data.drive||'a')).get(data.name);if(!entry)throw Error('Missing DOS file: '+data.name);send('response',{id:data.id,result:entry.read(data.max)});break;}
 default:throw Error('Unknown v86 worker command.');}
 }catch(error){if(data.id)send('response',{id:data.id,error:error.message});else fail(error);}}
let commands=Promise.resolve();
self.onmessage=({data})=>{commands=commands.then(()=>handle(data)).catch(fail);};
self.addEventListener?.('unhandledrejection',event=>{event.preventDefault();fail(event.reason);});
