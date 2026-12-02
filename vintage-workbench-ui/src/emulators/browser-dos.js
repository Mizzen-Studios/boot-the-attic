// Browser-owned v86 PC + FreeDOS guest; no backend or js-dos wrapper.
import {createDosSession,abortError,DOS_RUNTIME_VERSION,DOS_RUNTIME_BUILD} from './v86-dos-session.js';
export {DOS_RUNTIME_VERSION,DOS_RUNTIME_BUILD};
import {prepareDosFiles,copyDosDisk,validateDosExecutable,DOS_DISK_BYTES,isDosDiskSize} from './dos-media.mjs';
import {copyDosIso,isDosIsoSize} from './dos-iso.mjs';
import {copyDosHardDisk,isDosHardDiskSize} from './dos-fat16.mjs';
import {dosGeometry} from './dos-fat12.js';
import {encodeDosSnapshot,decodeDosSnapshot,validateV86State} from './dos-state.mjs';
import {createDosSpeaker} from './dos-speaker.mjs';
export const DOS_KEY_CODES=Object.freeze({
 Escape:1,Digit1:2,Digit2:3,Digit3:4,Digit4:5,Digit5:6,Digit6:7,Digit7:8,Digit8:9,Digit9:10,Digit0:11,Minus:12,Equal:13,Backspace:14,Tab:15,
 KeyQ:16,KeyW:17,KeyE:18,KeyR:19,KeyT:20,KeyY:21,KeyU:22,KeyI:23,KeyO:24,KeyP:25,BracketLeft:26,BracketRight:27,Enter:28,ControlLeft:29,
 KeyA:30,KeyS:31,KeyD:32,KeyF:33,KeyG:34,KeyH:35,KeyJ:36,KeyK:37,KeyL:38,Semicolon:39,Quote:40,Backquote:41,ShiftLeft:42,Backslash:43,
 KeyZ:44,KeyX:45,KeyC:46,KeyV:47,KeyB:48,KeyN:49,KeyM:50,Comma:51,Period:52,Slash:53,ShiftRight:54,NumpadMultiply:55,AltLeft:56,Space:57,CapsLock:58,
 F1:59,F2:60,F3:61,F4:62,F5:63,F6:64,F7:65,F8:66,F9:67,F10:68,NumLock:69,ScrollLock:70,Numpad7:71,Numpad8:72,Numpad9:73,NumpadSubtract:74,Numpad4:75,Numpad5:76,Numpad6:77,NumpadAdd:78,Numpad1:79,Numpad2:80,Numpad3:81,Numpad0:82,NumpadDecimal:83,IntlBackslash:86,F11:87,F12:88,
 NumpadEnter:0x11C,ControlRight:0x11D,NumpadDivide:0x135,AltRight:0x138,Home:0x147,ArrowUp:0x148,PageUp:0x149,ArrowLeft:0x14B,ArrowRight:0x14D,End:0x14F,ArrowDown:0x150,PageDown:0x151,Insert:0x152,Delete:0x153,PrintScreen:0x137,Pause:0x245});
export const DOS_CONFIG='DOS=LOW\r\nFILES=20\r\nBUFFERS=8\r\nSHELL=A:\\COMMAND.COM A:\\ /P /E:512\r\n';
export function createDosMachineConfig(cdrom=false){return cdrom?DOS_CONFIG.replace('SHELL=','LASTDRIVE=Z\r\nDEVICE=A:\\GCDROM.SYS /D:SLCD001 /UX /SM\r\nSHELL='):DOS_CONFIG;}
export function createDosConfig(filename='PROGRAM.COM',{cdrom=false}={}){if(filename!==null&&!/^[A-Z0-9_]{1,8}\.(COM|EXE)$/.test(filename))throw Error('Use an 8.3 DOS .COM or .EXE filename.');return '@echo off\r\n'+(cdrom?'A:\\SHSUCDX.COM /D:SLCD001,D\r\n':'')+'echo READY>SLREADY.OK\r\ncls\r\n'+(filename?filename+'\r\n':'');}
// Opt-in startup banner measurement (start option onBanner). The measured content is only the guest VGA text screen the production
// v86 Worker publishes through onText. Program bytes, source, file names, the batch file and the boot shell are never read for it.
// KEYPROOF prints: banner line, two fixed neighbour lines, a blank line, then the "> " prompt last. v86-screen trims every row and the
// screen end, so the complete screen is exactly these five rows. The prompt is written after all other output, which rules out a
// partially printed banner. A screen with any other row (shell prompt, typed key, wrapped or extra output) is not reported.
const DOS_BANNER_NEIGHBOURS=Object.freeze(['Full NASM compiler. Real v86 CPU. Your source.','Type a key to calculate its ASCII code.','','>']);
// Painted frames after which an unreported observation is dropped (the idle cursor repaints about twice a second).
export const DOS_BANNER_MAX_FRAMES=120;
export function measureDosBanner(text){
 if(typeof text!=='string'||text.length>4096)return null;
 const rows=text.split('\n');
 if(rows.length!==DOS_BANNER_NEIGHBOURS.length+1||!DOS_BANNER_NEIGHBOURS.every((row,i)=>rows[i+1]===row))return null;
 const banner=rows[0];
 return banner.length<=79&&/^[\x20-\x7e]*[\x21-\x7e][\x20-\x7e]*$/.test(banner)?banner:null;
}
// Opt-in startup position measurement (start option onPosition) for the bundled dos-move sample. Same source as the banner: only the
// guest VGA text screen the production v86 Worker publishes through onText. Program bytes, source, file names and the batch file are
// never read. The complete screen must be exactly the rows below, so the report cannot come from a partial print, a shell prompt,
// a typed key or another program. Row r is text.split('\n')[r]; rows are trimmed on the right and the screen end is trimmed.
//   rows 0-9, 12, 13  blank            row 10  spaces then one @ (its column is the measurement)
//   row 11            20 spaces then ^  rows 14-15  the two caption rows, printed last
// Only the @ column is read from the screen. The marker and caption cells are checked, not measured.
export const DOS_POSITION_ROW_COUNT=16,DOS_POSITION_SPRITE_ROW=10,DOS_POSITION_MARKER_ROW=11,DOS_POSITION_MARKER_COLUMN=20,DOS_POSITION_MAX_FRAMES=120;
const DOS_POSITION_CAPTION=Object.freeze(['Compare the yellow @ with the ^ marker.','Edit START_X and rebuild to move the @.']);
export function measureDosPosition(text){
 if(typeof text!=='string'||text.length>4096)return null;
 const rows=text.split('\n');
 if(rows.length!==DOS_POSITION_ROW_COUNT)return null;
 for(let r=0;r<DOS_POSITION_ROW_COUNT;r++)if(![DOS_POSITION_SPRITE_ROW,DOS_POSITION_MARKER_ROW,14,15].includes(r)&&rows[r]!=='')return null;
 if(rows[DOS_POSITION_MARKER_ROW]!==' '.repeat(DOS_POSITION_MARKER_COLUMN)+'^'||rows[14]!==DOS_POSITION_CAPTION[0]||rows[15]!==DOS_POSITION_CAPTION[1])return null;
 const sprite=/^( {0,79})@$/.exec(rows[DOS_POSITION_SPRITE_ROW]);
 return sprite?Object.freeze({column:sprite[1].length,row:DOS_POSITION_SPRITE_ROW,markerColumn:DOS_POSITION_MARKER_COLUMN,markerRow:DOS_POSITION_MARKER_ROW}):null;
}
const textFile=(name,text)=>({name,contents:new TextEncoder().encode(text)});
function scancodes(code,down){if(code===0x245)return down?[0xE1,0x1D,0x45,0xE1,0x9D,0xC5]:[];if(code===0x137)return down?[0xE0,0x2A,0xE0,0x37]:[0xE0,0xB7,0xE0,0xAA];const byte=(code&255)|(down?0:128);return code&256?[0xE0,byte]:[byte];}
const debugWord=value=>Number.isInteger(value)&&value>=0&&value<=0xffff;
const debugByte=value=>Number.isInteger(value)&&value>=0&&value<=255;
// vgaText: undefined=legacy sample, null=unsupported layout, else a validated layout plus a freshly owned copy of the raw cells.
// Row r, column c lives at (r<split?start+r*stride:(r-split)*stride)+c*2 and every row must end at or below 0x20000 (no wrap).
function copyVgaText(value){
 if(value===null)return null;
 if(!value||typeof value!=='object')throw Error('Invalid DOS debugger sample.');
 const {cols,rows,start,stride,split,cells}=value;
 if((cols!==40&&cols!==80)||!Number.isInteger(rows)||rows<1||rows>50||!Number.isInteger(start)||start<0||start>0x1fffe||start%2!==0||
    !Number.isInteger(stride)||stride%2!==0||stride<cols*2||stride>1020||!Number.isInteger(split)||split<0||split>rows||
    !(cells instanceof Uint8Array)||cells.length!==cols*rows*2)throw Error('Invalid DOS debugger sample.');
 for(let r=0;r<rows;r++)if((r<split?start+r*stride:(r-split)*stride)+cols*2>0x20000)throw Error('Invalid DOS debugger sample.');
 return {cols,rows,start,stride,split,cells:new Uint8Array(cells)};
}
function sameVgaText(a,b){
 if(a===undefined||b===undefined||a===null||b===null)return a===b;
 return a.cols===b.cols&&a.rows===b.rows&&a.start===b.start&&a.stride===b.stride&&a.split===b.split&&
  a.cells instanceof Uint8Array&&b.cells instanceof Uint8Array&&a.cells.length===b.cells.length&&a.cells.every((v,i)=>v===b.cells[i]);
}
// lists: acceptable watch address lists (current, plus the in-flight one). support: null=unknown, else must match.
// fresh: first stop of a freshly restored Worker, where native reason 6 may have no hits and is published as 'pause'.
// nativeReason (optional) is the Worker's native stop reason. It equals reason, except native 6 may be published as 2
// when a watch stop was restored or the watches changed/disarmed, and only without hits.
// Advanced (Step Over/Out) fields: advancedSupported boolean, advancedFrames 0..16, advancedResult 0..5. Absent means unsupported/0/0.
// Native reasons 7 completed, 8 untracked/halted, 9 limit require advancedSupported and a matching advancedResult:
// 7 needs result 1 (over) or 2 (out), 8 needs 3 (untracked) or 5 (halted, no instruction), 9 needs 4 (limit).
// Every other reason needs result 0. A native 4 or 6 report during an advanced step keeps that reason; it is never rewritten to 7..9.
// Native 7 may coincide with real watch hits. expectMode: undefined=unchecked, null=no advanced step requested, 'over'|'out'=requested.
function validateDebugSample({reason,nativeReason,registers,code,instruction,address,memory,count,debugWatchesSupported,watchValues,watchHits,advancedSupported,advancedFrames,advancedResult,vgaText},{lists=[[]],support=null,fresh=false,advancedSupport=null,expectMode,repeat=false}={}){
 const kinds=['invalid','entry','pause','step','breakpoint','halted','watch','completed','untracked','limit'];
 if((advancedSupported!==undefined&&typeof advancedSupported!=='boolean')||(advancedFrames!==undefined&&!(Number.isInteger(advancedFrames)&&advancedFrames>=0&&advancedFrames<=16))||
    (advancedResult!==undefined&&!(Number.isInteger(advancedResult)&&advancedResult>=0&&advancedResult<=5)))throw Error('Invalid DOS debugger sample.');
 const advanced=advancedSupported===true;
 if((advancedSupport!==null&&advanced!==advancedSupport)||(!advanced&&((advancedFrames??0)!==0||(advancedResult??0)!==0||reason>=7)))throw Error('Invalid DOS debugger sample.');
 const validBytes=(values,max)=>Array.isArray(values)&&values.length<=max&&
  values.every(value=>Number.isInteger(value)&&value>=-1&&value<=255);
 if(!kinds[reason]||reason===0||!Array.isArray(registers)||registers.length!==13||
    !registers.every(debugWord)||typeof code!=='boolean'||!validBytes(instruction,15)||
    !debugWord(address)||address>0xfff0||!validBytes(memory,16)||memory.length!==16||
    !Number.isInteger(count)||count<0||count>0xffffffff)throw Error('Invalid DOS debugger sample.');
 if(nativeReason!==undefined&&!(nativeReason===reason||(nativeReason===6&&reason===2)))throw Error('Invalid DOS debugger sample.');
 const native=nativeReason??reason;
 const aResult=advancedResult??0;
 // A breakpoint (4) may coincide with a native over/out completion (result 1/2). That needs a matching pending request
 // or an exact repeat of the prior validated stop (inspect/watch refresh). Reason 4 with result 0 is the normal case.
 const coincident=reason===4&&(aResult===1||aResult===2);
 if(aResult!==(reason===7?(aResult===1||aResult===2?aResult:-1):reason===8?(aResult===3||aResult===5?aResult:-1):reason===9?(aResult===4?4:-1):coincident?aResult:0))throw Error('Invalid DOS debugger sample.');
 // A same-stop refresh (repeat) is not a new advanced outcome. Anything else must have been requested.
 if(!repeat&&((reason>=7&&expectMode!==undefined&&(expectMode===null||(reason===7&&aResult!==(expectMode==='over'?1:2))))||
    (coincident&&(expectMode===undefined||expectMode===null||aResult!==(expectMode==='over'?1:2)))))throw Error('Invalid DOS debugger sample.');
 if(debugWatchesSupported!==undefined&&typeof debugWatchesSupported!=='boolean')throw Error('Invalid DOS debugger sample.');
 const supported=debugWatchesSupported===true;
 if(support!==null&&supported!==support)throw Error('Invalid DOS debugger sample.');
 let published=kinds[reason],watch={},list=null;
 if(!supported){if(watchValues!==undefined||watchHits!==undefined||native===6)throw Error('Invalid DOS debugger sample.');}
 else{
  const isWatch=item=>item&&typeof item==='object';
  if(!Array.isArray(watchValues)||!watchValues.every(item=>isWatch(item)&&debugWord(item.address)&&debugByte(item.value)))throw Error('Invalid DOS debugger sample.');
  list=lists.find(l=>l.length===watchValues.length&&watchValues.every((item,i)=>item.address===l[i]));
  const hits=watchHits===undefined?[]:watchHits;
  if(!list||!Array.isArray(hits)||hits.length>list.length||
     !hits.every((hit,i)=>isWatch(hit)&&list.includes(hit.address)&&hits.findIndex(other=>other.address===hit.address)===i&&
      debugByte(hit.before)&&debugByte(hit.after)&&hit.before!==hit.after&&
      watchValues[list.indexOf(hit.address)].value===hit.after))throw Error('Invalid DOS debugger sample.');
  if((native!==reason||native>=8)&&hits.length)throw Error('Invalid DOS debugger sample.');
  if(native===6&&!hits.length){if(native===reason&&!fresh)throw Error('Invalid DOS debugger sample.');published='pause';}
  watch={debugWatchesSupported:true,watchValues:watchValues.map(({address,value})=>({address,value})),watchHits:hits.map(({address,before,after})=>({address,before,after}))};
 }
 if(reason===8&&aResult===5)published='halted';
 // Native 7 is published as the requested advanced step: result 1 'over', result 2 'out' (already validated above).
 if(reason===7)published=aResult===1?'over':'out';
 const atInstruction=reason!==5&&!(reason===8&&aResult===5);
 if(vgaText!==undefined&&!atInstruction)throw Error('Invalid DOS debugger sample.');
 const vga=vgaText===undefined?{}:{vgaText:copyVgaText(vgaText)};
 const frames=advancedFrames??0;
 const [ax,cx,dx,bx,sp,bp,si,di,pc,cs,flags,ds,ss]=registers;
 const result={reason:published,ax,cx,dx,bx,sp,bp,si,di,pc,cs,flags,ds,ss,atInstruction,code,instruction,address,memory,count,advancedSupported:advanced,advancedFrames:frames,advancedResult:aResult,
  advancedOutcome:['','over','out','untracked','limit','halted'][aResult],canStepOut:advanced&&frames>0&&code&&atInstruction,...watch,...vga};
 // Internal only: the Worker's native reason and the matched address list.
 Object.defineProperty(result,'nativeReason',{value:native});
 Object.defineProperty(result,'watchAddresses',{value:list?list.slice():null});
 return result;
}
export function createBrowserDosAdapter({onFrame=()=>{},onStatus=()=>{},onOutput=()=>{},createCanvas=()=>document.createElement('canvas'),startupTimeoutMs=20000,audio={},...dependencies}={}){
 let state='idle',error=null,preparation=0,run=0,disposed=false,session=null,frames=0,width=0,height=0,canvas=null,context=null,image=null,rejectStart=null,timer=null,mouseButtons=0;const held=new Set(),speaker=createDosSpeaker(audio);
 let debugSupported=false,debugBusy=false,debugSample=null,debugRefused='',pendingAdvanced=null,speakerVolume=1;
 // Armed only by an eligible start({onBanner}): {g,report,pending}. Cleared on report, pause, reset, frame bound and terminate.
 let bannerWatch=null;
 // Same shape for onPosition, armed only by an eligible start({onPosition}). Independent of bannerWatch.
 let positionWatch=null;
 // Watch config: confirmed addresses, one in-flight install, and whether the Worker reported support (null until the first stop).
 let debugWatches=[],pendingWatches=null,watchSupport=null,advancedSupport=null;
 // Validates a Worker stop against the current/in-flight watch list; adopts the in-flight list when the Worker reports it.
 function acceptDebugSample(sample,fresh=false){
  const lists=pendingWatches?[pendingWatches,debugWatches]:[debugWatches];
  // Inspect/watch refresh: the Worker repeats the exact reason/count/pc/result of the paused, validated stop.
  const prior=debugSample,raw=sample||{};
  const repeat=!fresh&&pendingAdvanced===null&&state==='paused'&&!!prior&&Array.isArray(raw.registers)&&
   (raw.nativeReason??raw.reason)===prior.nativeReason&&raw.count===prior.count&&raw.registers[8]===prior.pc&&(raw.advancedResult??0)===prior.advancedResult;
  const next=validateDebugSample(sample,{lists,support:watchSupport,fresh,advancedSupport,expectMode:fresh?undefined:pendingAdvanced,repeat});
  pendingAdvanced=fresh?pendingAdvanced:null;
  if(watchSupport===null)watchSupport=next.debugWatchesSupported===true;
  if(advancedSupport===null)advancedSupport=next.advancedSupported===true;
  if(pendingWatches&&next.watchAddresses&&sameWords(next.watchAddresses,pendingWatches)){debugWatches=pendingWatches;pendingWatches=null;}
  return next;
 }
 // Same-run play state: one opaque latest slot, one serial capture/restore at a time.
 let slot=null,playOp=null,candidate=null,holdFrames=null;
 // Debug-only, private to this logical run: exact original COM and latest host breakpoints.
 let debugOrigin=null,debugPoints=[];
 const playStateReady=()=>!disposed&&!!session&&['running','paused'].includes(state)&&(!debugSupported||typeof session.saveDebugState==='function');
 // Shared UI Save is offered in debug mode only at a paused COM instruction stop.
 const playStateSupported=()=>playStateReady()&&(!debugSupported||(state==='paused'&&!debugBusy&&checkpointable(debugSample)&&!!image&&frames>0));
 // Checkpoints exist only at instruction stops published by entry/pause/step/breakpoint/watch, never after advanced reasons 7-9.
 const checkpointable=sample=>!!sample&&sample.code&&sample.atInstruction&&sample.nativeReason<7;
 const sameWords=(a,b)=>Array.isArray(a)&&Array.isArray(b)&&a.length===b.length&&a.every((v,i)=>v===b[i]);
 const status=()=>({state,error,frames,width,height,debugSupported,debugBusy,debug:debugSample,debugWatchesSupported:watchSupport===true,debugWatches:[...debugWatches],debugAdvancedSupported:advancedSupport===true,debugRefused,advancedFrames:debugSample?.advancedFrames??0,advancedResult:debugSample?.advancedResult??0,playStateSupported:playStateSupported(),playStateBusy:!!playOp,runtime:'v86 + FreeDOS',version:DOS_RUNTIME_VERSION,location:'browser-worker',speakerEnabled:speaker.enabled,speakerVolume});
 const notify=(fn,...args)=>{try{fn(...args);}catch(e){console.error('DOS consumer:',e);}};
 const setState=(next,detail=null)=>{state=next;error=detail;notify(onStatus,status());};
 function cancelCandidate(error=abortError()){
  const c=candidate;if(!c)return;candidate=null;c.dead=true;clearTimeout(c.timer);c.session?.terminate();c.reject(error);
 }
 function validFrame(frame){
  const {width:w,height:h,rgba}=frame||{};
  if(!Number.isInteger(w)||!Number.isInteger(h)||w<1||h<1||w>2048||h>2048||!(rgba instanceof Uint8ClampedArray)||rgba.length!==w*h*4)throw Error('Invalid DOS framebuffer.');
 }
 function drawFrame(frame){
  validFrame(frame);const {width:w,height:h,rgba}=frame;
  if(!canvas){canvas=createCanvas();context=canvas.getContext('2d',{alpha:false});}if(!context)throw Error('A 2D canvas is required for the DOS framebuffer.');
  if(w!==width||h!==height||!image){width=w;height=h;canvas.width=w;canvas.height=h;image=context.createImageData(w,h);}image.data.set(rgba);context.putImageData(image,0,0);frames++;if(bannerWatch&&frames>DOS_BANNER_MAX_FRAMES)bannerWatch=null;if(positionWatch&&frames>DOS_POSITION_MAX_FRAMES)positionWatch=null;notify(onFrame,canvas);if(frames===1)notify(onStatus,status());
 }
 function terminate(){bannerWatch=null;positionWatch=null;cancelCandidate();slot=null;playOp=null;holdFrames=null;debugOrigin=null;debugPoints=[];debugSupported=false;debugBusy=false;debugSample=null;debugRefused='';pendingAdvanced=null;debugWatches=[];pendingWatches=null;watchSupport=null;advancedSupport=null;clearTimeout(timer);timer=null;session?.terminate();session=null;held.clear();mouseButtons=0;speaker.reset();speaker.pause(false);}
 function fail(e,g){if(g!==run||disposed)return;run++;const reject=rejectStart;rejectStart=null;terminate();reject?.(e);setState('error',e.message||String(e));}
 function sendBanner(watch,banner,screen){
  bannerWatch=null;
  notify(watch.report,Object.freeze({banner,screen,frames,origin:'v86-vga-text'}));
 }
 // Guest text published by the Worker for generation g. While loading, only the latest screen is remembered, so an abort
 // or startup timeout reports nothing; start() flushes it once DOS is running. Text may precede the first painted frame.
 function observeBanner(text,g){
  const watch=bannerWatch;
  if(!watch||watch.g!==g||g!==run||disposed||!session)return;
  const banner=measureDosBanner(text);
  if(state==='loading')watch.pending=banner===null?null:{banner,screen:text};
  else if(state==='running'&&banner!==null)sendBanner(watch,banner,text);
 }
 function flushBanner(g){
  const watch=bannerWatch;
  if(!watch||watch.g!==g||g!==run||disposed||state!=='running')return;
  const {pending}=watch;watch.pending=null;
  if(pending)sendBanner(watch,pending.banner,pending.screen);
 }
 function sendPosition(watch,position,screen){
  positionWatch=null;
  notify(watch.report,Object.freeze({column:position.column,row:position.row,markerColumn:position.markerColumn,markerRow:position.markerRow,screen,frames,origin:'v86-vga-text'}));
 }
 // Same holding rule as the banner: while loading only the latest screen is remembered (a changed screen drops it), so an abort or
 // startup timeout reports nothing. start() flushes it once DOS is running. One report per start.
 function observePosition(text,g){
  const watch=positionWatch;
  if(!watch||watch.g!==g||g!==run||disposed||!session)return;
  const position=measureDosPosition(text);
  if(state==='loading')watch.pending=position===null?null:{position,screen:text};
  else if(state==='running'&&position!==null)sendPosition(watch,position,text);
 }
 function flushPosition(g){
  const watch=positionWatch;
  if(!watch||watch.g!==g||g!==run||disposed||state!=='running')return;
  const {pending}=watch;watch.pending=null;
  if(pending)sendPosition(watch,pending.position,pending.screen);
 }
 async function start({program,filename='PROGRAM.COM',files,entry=null,diskImage,diskImageB,hardDiskImage,isoImage,geometryBytes=DOS_DISK_BYTES,shell=false,snapshot,debug=false,onBanner,onPosition}={}){
  if(disposed)throw Error('DOS adapter has been disposed.');if(['loading','running','paused','stopping'].includes(state))throw Error('Stop the current DOS session before starting another.');
  // Debugging is a fresh source-built COM launch. The only media allowed is an optional read-only ISO (drive D:).
  // Writable disks, file sets, shells and saved general snapshots stay refused.
  if(debug&&(snapshot!==undefined||shell||files!==undefined||
    [diskImage,diskImageB,hardDiskImage].some(value=>value!==undefined)||!filename.toUpperCase().endsWith('.COM')))
    throw Error('DOS debugging requires a source-built COM without mounted media other than an optional read-only ISO.');
  // Banner and position measurement apply only to a fresh single non-debug .COM launch with no media, shell or snapshot. Otherwise the callback is ignored.
  const freshComLaunch=!debug&&!shell&&snapshot===undefined&&files===undefined&&program instanceof Uint8Array&&
   [diskImage,diskImageB,hardDiskImage,isoImage].every(value=>value===undefined)&&typeof filename==='string'&&filename.toUpperCase().endsWith('.COM');
  const watchBanner=typeof onBanner==='function'&&freshComLaunch,watchPosition=typeof onPosition==='function'&&freshComLaunch;
  const intent=++preparation;let media=[],launch=null,disk=null,diskB=null,hardDisk=null,iso=null,machineState=null;
  dosGeometry(geometryBytes);if(diskImageB!==undefined)diskB=copyDosDisk(diskImageB);if(hardDiskImage!==undefined)hardDisk=copyDosHardDisk(hardDiskImage);if(isoImage!==undefined)iso=copyDosIso(isoImage);
  if(snapshot!==undefined){if(program!==undefined||files!==undefined||diskImage!==undefined||diskImageB!==undefined||hardDiskImage!==undefined||isoImage!==undefined||shell)throw Error('Choose a saved machine state or boot media, not both.');const decoding=decodeDosSnapshot(snapshot);snapshot=null;machineState=await decoding;if(intent!==preparation||disposed)throw abortError();if(['loading','running','paused','stopping'].includes(state))throw Error('Stop the current DOS session before restoring another.');disk=machineState.disk;diskB=machineState.diskB||null;hardDisk=machineState.hardDisk||null;iso=machineState.iso||null;}
  else if(diskImage!==undefined){if(program!==undefined||files!==undefined||shell)throw Error('Choose a disk image or a new DOS workspace, not both.');disk=copyDosDisk(diskImage);}
  else if(files!==undefined){if(program!==undefined)throw Error('Choose one program or a file set, not both.');({files:media,entry:launch}=prepareDosFiles(files,entry,geometryBytes,{cdrom:!!iso}));}
  else if(shell){if(program!==undefined)throw Error('Choose a program or an empty shell.');}
  else{if(!(program instanceof Uint8Array)||program.length<1||(filename.toUpperCase().endsWith('.COM')&&program.length>65280))throw Error('A DOS .COM program must contain 1–65,280 bytes.');launch=validateDosExecutable(program,filename);media=[{name:launch,contents:program.slice()}];}
  const restoring=!!machineState,batch=createDosConfig(launch,{cdrom:!!iso}),g=++run;bannerWatch=watchBanner?{g,report:onBanner,pending:null}:null;positionWatch=watchPosition?{g,report:onPosition,pending:null}:null;frames=width=height=0;image=null;debugOrigin=debug?program.slice():null;debugPoints=[];debugSupported=debug;debugBusy=debug;debugSample=null;debugRefused='';pendingAdvanced=null;speaker.pause(!!machineState);setState('loading');if(g!==run||disposed)throw abortError();
  const aborted=new Promise((_,reject)=>{rejectStart=reject;});
  let acceptEntry;
  const entryReady=debug?new Promise(resolve=>{acceptEntry=resolve;}):null;
  const own=createDosSession({...dependencies,onDebug:sample=>{
   if(g!==run||!debugSupported)return;
   try{
    debugSample=acceptDebugSample(sample);debugBusy=false;releaseKeys();speaker.pause(true);
    acceptEntry?.();acceptEntry=null;setState('paused');
   }catch(e){fail(e,g);}
  },onError:e=>fail(e,g),onSpeaker:value=>{if(g===run)speaker.signal(value);},onText:text=>{if(g!==run)return;notify(onOutput,'[VGA text screen]\n'+text+'\n');observeBanner(text,g);observePosition(text,g);},onFrame:frame=>{
   if(g!==run||!['running','paused'].includes(state))return;
   try{drawFrame(frame);}catch(e){fail(e,g);}
  }});session=own;
  timer=setTimeout(()=>fail(Error('DOS startup timed out. Check local runtime assets and Worker support.'),g),startupTimeoutMs);
  try{const booting=own.boot([textFile('FDCONFIG.SYS',createDosMachineConfig(!!iso)),textFile('AUTOEXEC.BAT',batch),...media],{diskImage:disk,diskImageB:diskB,hardDiskImage:hardDisk,isoImage:iso,geometryBytes,machineState,transferMedia:true,debugProgram:debug?program:null});
   // The session now owns these validated inputs until it transfers them.
   // Persistent adapter callbacks must not keep an extra snapshot/boot payload.
   program=files=diskImage=diskImageB=hardDiskImage=isoImage=media=disk=diskB=hardDisk=iso=machineState=null;
   await Promise.race([booting,aborted]);
   if(entryReady)await Promise.race([entryReady,aborted]);
   if(g!==run)throw abortError();
   if(!debug){speaker.pause(restoring);setState(restoring?'paused':'running');flushBanner(g);flushPosition(g);}}
  catch(e){if(g===run)fail(e,g);throw e;}finally{if(g===run){clearTimeout(timer);timer=null;rejectStart=null;}}
 }
 function mouse(dx=0,dy=0,buttons=0){if(state!=='running'||!session)return false;if(!Number.isFinite(dx)||!Number.isFinite(dy)||Math.abs(dx)>32767||Math.abs(dy)>32767||!Number.isInteger(buttons)||buttons<0||buttons>7)return false;mouseButtons=buttons;session.mouse({dx,dy,buttons});return true;}
 function releaseKeys(){if(mouseButtons){session?.mouse({dx:0,dy:0,buttons:0});mouseButtons=0;}for(const code of held)session?.key(scancodes(DOS_KEY_CODES[code],false));held.clear();}
 function key(code,down){if(state!=='running'||!session||!Object.hasOwn(DOS_KEY_CODES,code))return false;if(!!down===held.has(code))return true;session.key(scancodes(DOS_KEY_CODES[code],!!down));if(down)held.add(code);else held.delete(code);return true;}
 function pause(paused){
  if(playOp)return;
  if(!session||!['running','paused'].includes(state))return;
  if(debugSupported){debugCommand(paused?'pause':'resume');return;}
  if(paused){bannerWatch=null;positionWatch=null;}
  if(!paused)holdFrames=null;
  releaseKeys();session.pause(!!paused);speaker.pause(paused);setState(paused?'paused':'running');}
 function setRefused(message){debugRefused=message;notify(onStatus,status());}
 function debugCommand(mode,address=debugSample?.address??0x100){
  const advanced=mode==='over'||mode==='out';
  const hadRefusal=debugRefused!=='';debugRefused='';
  const reject=message=>{if(advanced)setRefused(message);else if(hadRefusal)notify(onStatus,status());return false;};
  if(!['pause','resume','step','over','out','inspect'].includes(mode))return reject('');
  if(playOp||!session||!debugSupported||debugBusy)return reject('Step Over and Step Out are unavailable while DOS is busy.');
  if(mode==='pause'?state!=='running':state!=='paused')return reject('Step Over and Step Out need DOS paused at an instruction.');
  if(mode==='inspect'&&(!debugWord(address)||address>0xfff0))return reject('');
  // Advanced steps need a current paused instruction stop from a Worker that reported the capability.
  if(advanced){
   if(pendingWatches||advancedSupport!==true||typeof session.debugAdvanced!=='function'||!debugSample||debugSample.advancedSupported!==true)return reject('This DOS runtime does not support Step Over or Step Out.');
   if(!debugSample.code||!debugSample.atInstruction)return reject('Step Over and Step Out need a stop at a program instruction.');
   if(mode==='out'&&!debugSample.canStepOut)return reject('Step Out is unavailable: no tracked call frame to return from.');
  }
  const g=run,own=session,prior=debugSample;
  pendingAdvanced=advanced?mode:null;
  debugBusy=mode!=='resume';
  if(mode==='resume'||mode==='step'||advanced){holdFrames=null;debugSample=null;speaker.pause(false);setState('running');}
  else setState(state);
  let task;
  try{task=Promise.resolve(mode==='inspect'?own.debugInspect(address):advanced?own.debugAdvanced(mode):own.debugCommand(mode==='pause'?2:mode==='step'?1:0));}
  catch(e){task=Promise.reject(e);}
  // The ack only means the Worker accepted the request. Completion is published solely by a validated stop sample.
  void task.catch(error=>{
   if(g!==run||session!==own)return;
   // A stop sample that already arrived is the authoritative evidence; do not overwrite it.
   if(advanced&&debugSample)return;
   debugBusy=false;debugSample=prior;pendingAdvanced=null;
   if(advanced&&prior){debugRefused=error.message||'The DOS debugger refused that step.';speaker.pause(true);setState('paused');notify(onOutput,debugRefused);return;}
   speaker.pause(!!prior);setState(prior?'paused':'running',error.message);notify(onOutput,error.message);
  });
  return true;
 }
 function setDebugBreakpoints(addresses){
  if(debugRefused){debugRefused='';notify(onStatus,status());}
  if(playOp||pendingWatches||!session||!debugSupported||!Array.isArray(addresses)||addresses.length>32||!addresses.every(debugWord))return false;
  const g=run,own=session,points=[...addresses];
  void own.debugPoints(points).then(()=>{if(g===run&&session===own)debugPoints=points;},error=>{if(g===run)notify(onOutput,error.message);});return true;
 }
 // Synchronous accept/reject. While the Worker installs the list, other debug controls are refused (debugBusy).
 function setDebugWatches(addresses){
  if(debugRefused){debugRefused='';notify(onStatus,status());}
  if(playOp||!session||!debugSupported||state!=='paused'||debugBusy||pendingWatches||!debugSample||debugSample.debugWatchesSupported!==true||
     typeof session.debugWatches!=='function'||!Array.isArray(addresses)||addresses.length>8||!addresses.every(debugWord)||
     new Set(addresses).size!==addresses.length)return false;
  const g=run,own=session,points=[...addresses];
  pendingWatches=points;debugBusy=true;setState(state);
  let task;try{task=Promise.resolve(own.debugWatches(points));}catch(e){task=Promise.reject(e);}
  void task.then(()=>{
   // A matching stop sample may already have adopted the list.
   if(g!==run||session!==own||pendingWatches!==points)return;
   debugWatches=points;pendingWatches=null;debugBusy=false;setState(state);
  },error=>{
   if(g!==run||session!==own||pendingWatches!==points)return;
   pendingWatches=null;debugBusy=false;setState(state,error.message);notify(onOutput,error.message);
  });
  return true;
 }
 async function stop(){preparation++;if(state==='idle'&&!session)return;setState('stopping');releaseKeys();run++;rejectStart?.(abortError());rejectStart=null;terminate();setState('idle');}
 async function dispose(){if(disposed)return;disposed=true;await stop();speaker.dispose();canvas=context=image=null;}
 async function exportDisk(drive='a'){if(!['a','b','c','d'].includes(drive))throw Error('Choose DOS drive a, b, c or d.');if(!session||!['running','paused'].includes(state))throw Error('Start DOS before exporting its disk.');const own=session,g=run;releaseKeys();const bytes=await own.exportDisk(drive);if(g!==run||session!==own)throw abortError();if(!(bytes instanceof Uint8Array)||!(drive==='d'?isDosIsoSize(bytes.length):drive==='c'?isDosHardDiskSize(bytes.length):isDosDiskSize(bytes.length)))throw Error('DOS returned an invalid disk copy. The mounted disk was not discarded.');return bytes;}
 async function saveState(){if(!session||!['running','paused'].includes(state))throw Error('Start DOS before saving its machine state.');const own=session,g=run;releaseKeys();let result=await own.saveState();if(g!==run||session!==own)throw abortError();const encoding=encodeDosSnapshot(result);result=null;const bytes=await encoding;if(g!==run||session!==own)throw abortError();return bytes;}
 async function capturePlayState(){
  if(!playStateReady()||state!=='paused')throw Error(debugSupported?'Pause DOS before saving its play state.':'Pause normal DOS before saving its play state.');
  if(playOp)throw Error('Another DOS play-state operation is in progress.');
  if(!image||frames<1)throw Error('DOS has not rendered a frame to save.');
  const isDebug=debugSupported,before=debugSample;
  // Debug capture is only safe at a paused, actual COM instruction fetch.
  if(isDebug&&(debugBusy||!checkpointable(before)))throw Error(before&&before.nativeReason>=7?'Debug play state cannot be saved after Step Over or Step Out. Single-step first.':'Pause DOS at a program instruction before saving its debug play state.');
  const op=Object.freeze({kind:'capture'});playOp=op;const own=session,g=run;
  try{
   releaseKeys();const result=await(isDebug?own.saveDebugState():own.saveState());
   if(g!==run||session!==own||disposed||state!=='paused'||playOp!==op||debugSupported!==isDebug||debugSample!==before)throw abortError();
   const {state:machine,disk,diskB,hardDisk,iso,speaker:sp,debugCheckpoint}=result||{};
   let checkpoint=null;
   if(isDebug){
    if(!(debugCheckpoint instanceof Uint32Array||Array.isArray(debugCheckpoint))||debugCheckpoint.length!==8||![...debugCheckpoint].every(v=>Number.isInteger(v)&&v>=0&&v<=0xffffffff))throw Error('DOS returned an invalid debug checkpoint.');
    checkpoint=Uint32Array.from(debugCheckpoint);
   }
   validateV86State(machine);
   if(!(disk instanceof Uint8Array)||!isDosDiskSize(disk.length)||(diskB!==undefined&&(!(diskB instanceof Uint8Array)||!isDosDiskSize(diskB.length)))||(hardDisk!==undefined&&(!(hardDisk instanceof Uint8Array)||!isDosHardDiskSize(hardDisk.length)))||(iso!==undefined&&(!(iso instanceof Uint8Array)||!isDosIsoSize(iso.length))))throw Error('DOS returned an invalid play-state copy.');
   if(!sp||typeof sp.enabled!=='boolean'||!Number.isFinite(sp.frequency)||sp.frequency<0||sp.frequency>1193182)throw Error('DOS returned an invalid speaker state.');
   // Exact last rendered pixels and counters, read in the same turn as the check above.
   const handle=Object.freeze(Object.create(null));
   slot={handle,state:machine,disk,...(diskB?{diskB}:{}),...(hardDisk?{hardDisk}:{}),...(iso?{iso}:{}),speaker:{enabled:sp.enabled,frequency:sp.frequency},
    image:{width,height,rgba:image.data.slice()},frames,...(isDebug?{debug:{checkpoint,sample:before}}:{})};
   return handle;
  }finally{if(playOp===op)playOp=null;}
 }
 async function restorePlayState(handle){
  const saved=slot;
  if(!saved||handle!==saved.handle)throw Error('That saved DOS play state is no longer available.');
  if(!playStateReady()||state!=='paused')throw Error(debugSupported?'Pause DOS before restoring its play state.':'Pause normal DOS before restoring its play state.');
  if(playOp)throw Error('Another DOS play-state operation is in progress.');
  const isDebug=debugSupported;
  if(isDebug!==!!saved.debug||(isDebug&&(debugBusy||!debugSample||!debugOrigin)))throw Error('That saved DOS play state is no longer available.');
  const before=debugSample,points=[...debugPoints],address=before?.address;
  const op=Object.freeze({kind:'restore'});playOp=op;const old=session,g=run;let cand=null;
  try{
   releaseKeys();validFrame(saved.image);
   // One fresh private copy of each disk, shared by the media fields and machineState.
   // The session dedupes by buffer, so nothing is transferred or copied twice.
   const disk=saved.disk.slice(),diskB=saved.diskB?saved.diskB.slice():null,hardDisk=saved.hardDisk?saved.hardDisk.slice():null,iso=saved.iso?saved.iso.slice():null;
   let machineState={state:saved.state.slice(),disk,...(diskB?{diskB}:{}),...(hardDisk?{hardDisk}:{}),...(iso?{iso}:{}),speaker:{...saved.speaker}};
   const media={diskImage:disk,diskImageB:diskB,hardDiskImage:hardDisk,isoImage:iso};
   let firstFrame,fail_,firstDebug;const frameSeen=new Promise(resolve=>{firstFrame=resolve;});
   const debugSeen=isDebug?new Promise(resolve=>{firstDebug=resolve;}):null;
   const aborted=new Promise((_,reject)=>{fail_=reject;});aborted.catch(()=>{});
   cand={session:null,dead:false,accepted:false,seen:false,sample:null,g:0,timer:null,reject:fail_};
   const mine=cand;
   mine.session=createDosSession({...dependencies,
    onError:e=>{if(mine.dead)return;if(mine.accepted)fail(e,mine.g);else cancelCandidate(e);},
    onSpeaker:value=>{if(mine.dead||!mine.accepted||mine.g!==run||holdFrames===mine.session)return;speaker.signal(value);},
    onText:text=>{if(!mine.dead&&mine.accepted&&mine.g===run&&holdFrames!==mine.session)notify(onOutput,'[VGA text screen]\n'+text+'\n');},
    onDebug:sample=>{
     if(!isDebug||mine.dead)return;
     if(mine.accepted){
      // Later stops of the adopted debug session, with the same guards as a fresh start.
      if(mine.g!==run||session!==mine.session||!debugSupported)return;
      try{debugSample=acceptDebugSample(sample);debugBusy=false;releaseKeys();speaker.pause(true);setState('paused');}catch(e){fail(e,mine.g);}
      return;
     }
     if(mine.sample)return;
     try{mine.sample=acceptDebugSample(sample,true);firstDebug();}catch(e){cancelCandidate(e);}
    },
    onFrame:frame=>{
     if(mine.dead)return;
     if(mine.accepted){if(mine.g!==run||holdFrames===mine.session||!['running','paused'].includes(state))return;try{drawFrame(frame);}catch(e){fail(e,mine.g);}return;}
     if(mine.seen)return;
     try{validFrame(frame);mine.seen=true;firstFrame();}catch(e){cancelCandidate(e);}
    }});
   candidate=mine;
   mine.timer=setTimeout(()=>cancelCandidate(Error('DOS restore timed out. The current paused session was kept.')),startupTimeoutMs);
   const booting=mine.session.boot([],{...media,geometryBytes:disk.length,machineState,transferMedia:true,
    ...(isDebug?{debugProgram:debugOrigin.slice(),debugCheckpoint:saved.debug.checkpoint.slice(),debugPoints:points,debugAddress:address,...(watchSupport?{watchAddresses:[...debugWatches]}:{})}:{})});
   booting.catch(()=>{});
   // The session owns these copies now.
   media.diskImage=media.diskImageB=media.hardDiskImage=media.isoImage=null;machineState=null;
   await Promise.race([Promise.all([booting,frameSeen,...(debugSeen?[debugSeen]:[])]),aborted]);
   if(candidate!==mine||mine.dead||disposed||g!==run||session!==old||state!=='paused'||playOp!==op||debugSample!==before)throw abortError();
   if(isDebug){
    // The forced observer must report the saved instruction fetch, at the address we asked for.
    const a=mine.sample,b=saved.debug.sample;
    const regs=['ax','cx','dx','bx','sp','bp','si','di','pc','cs','flags','ds','ss'];
    if(!a||!a.code||!a.atInstruction||a.address!==address||a.count!==b.count||
       a.nativeReason!==b.nativeReason||a.debugWatchesSupported!==b.debugWatchesSupported||a.advancedSupported!==b.advancedSupported||!sameVgaText(a.vgaText,b.vgaText)||
       // Watches are current host state: the list must equal it exactly. Only addresses also saved must keep their byte.
       (watchSupport&&(!sameWords(a.watchAddresses,debugWatches)||
        !a.watchValues.every(w=>{const old=b.watchValues?.find(item=>item.address===w.address);return !old||old.value===w.value;})))||
       !regs.every(name=>a[name]===b[name])||!sameWords(a.instruction,b.instruction)||
       (b.address===address&&!sameWords(a.memory,b.memory)))
     throw Error('DOS restored a different debugger position. The current paused session was kept.');
   }
   // Draw the saved pixels on a distinct canvas, silently. The live canvas is untouched until commit.
   const {width:w,height:h,rgba}=saved.image;
   const nextCanvas=createCanvas(),nextContext=nextCanvas.getContext('2d',{alpha:false});
   if(!nextContext)throw Error('A 2D canvas is required for the DOS framebuffer.');
   nextCanvas.width=w;nextCanvas.height=h;
   const nextImage=nextContext.createImageData(w,h);nextImage.data.set(rgba);nextContext.putImageData(nextImage,0,0);
   if(candidate!==mine||mine.dead||disposed||g!==run||session!==old||state!=='paused'||playOp!==op||debugSample!==before)throw abortError();
   // Commit: one synchronous phase, no consumer callbacks.
   candidate=null;clearTimeout(mine.timer);mine.accepted=true;
   canvas=nextCanvas;context=nextContext;image=nextImage;width=w;height=h;frames=saved.frames;
   const ng=mine.g=++run;
   session=mine.session;holdFrames=mine.session;
   held.clear();mouseButtons=0;
   // Debug mode is adopted (never regular play), publishing the restored stop immediately.
   debugSupported=isDebug;debugBusy=false;debugSample=isDebug?mine.sample:null;debugRefused='';pendingAdvanced=null;
   state='paused';error=null;
   // The swap is irrevocable. Host audio and old-Worker teardown are best effort and must not reject it.
   const quiet=fn=>{try{fn();}catch(e){console.error('DOS post-restore cleanup:',e);}};
   quiet(()=>speaker.reset());quiet(()=>speaker.pause(true));quiet(()=>speaker.signal(saved.speaker));
   quiet(()=>old.terminate());
   // Consumers may stop or change state reentrantly; re-check identity between callbacks.
   notify(onFrame,canvas);
   // Clear only this operation so status reports idle; a successor op after reentrant stop/start stays.
   if(playOp===op)playOp=null;
   if(ng===run&&session===mine.session&&!disposed)notify(onStatus,status());
   return true;
  }catch(e){
   if(cand&&!cand.accepted){if(candidate===cand)cancelCandidate(e);else{cand.dead=true;clearTimeout(cand.timer);cand.session?.terminate();}}
   throw e;
  }finally{if(playOp===op)playOp=null;}
 }
 async function reset(){if(playOp)throw Error('Wait for the DOS play-state operation to finish.');if(!session||!['running','paused'].includes(state))throw Error('Start DOS before resetting it.');const own=session,g=run;releaseKeys();bannerWatch=null;positionWatch=null;slot=null;holdFrames=null;speaker.reset();await own.reset();if(g!==run||session!==own)throw abortError();}
 async function enableSpeaker(value){const enabled=await speaker.enable(!!value);notify(onStatus,status());return enabled;}
 function setSpeakerVolume(value){speaker.setVolume(value);speakerVolume=value;notify(onStatus,status());return true;}
 return{start,key,mouse,debugCommand,setDebugBreakpoints,setDebugWatches,pause,releaseKeys,stop,dispose,exportDisk,saveState,capturePlayState,restorePlayState,reset,enableSpeaker,setVolume:setSpeakerVolume,get status(){return status();}};
}
