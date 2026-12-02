// Authentic, browser-local chips WASM adapter. All CPU work runs in a disposable
// Worker so Stop and watchdogs remain available even for a stalled program.
// Only constants/validation are imported here; the core is loaded in the Worker.
import {C64_WIDTH as WIDTH, C64_HEIGHT as HEIGHT, C64_FRAMERATE, C64_KEYS, validateC64InputMode, validateC64JoystickPort, validateC64PRG} from './c64-format.mjs';
import {createC64Audio} from './c64-audio.mjs';
import {validateC64NativePRG, validateC64Launch, validateC64Firmware} from './c64-media.mjs';
import {validateViceMedia,validateViceFirmware,extractT64PRG} from './c64-vice-media.mjs';
import {validateViceState} from './c64-vice-state.mjs';
import {validateC64State} from './c64-state.mjs';
export {validateC64PRG} from './c64-format.mjs';

const word=value=>Number.isInteger(value)&&value>=0&&value<=0xffff;
const byte=value=>Number.isInteger(value)&&value>=0&&value<=255;
const validRam=value=>word(value)&&value<=0xfff0;
// Chips debug core caps: watches are plain RAM $0002-$9FFF, at most 8; over/out run at most 19656 instructions.
const validWatch=value=>Number.isInteger(value)&&value>=0x0002&&value<=0x9fff;
const MAX_COMMAND_INSTRUCTIONS=63*312,MAX_CALL_DEPTH=48;
// `watch` is the request snapshot {addresses,stop} or null. `expectWatches` says whether the core reports
// watch values for this response (always for debug commands with a request; only when armed for frames).
function validateWatchData(sample,watch,expectWatches){
 const addresses=watch?.addresses||[],hit=sample.watchHit;
 if(expectWatches&&addresses.length){
  if(!Array.isArray(sample.watches)||sample.watches.length!==addresses.length||
     !sample.watches.every((item,i)=>item&&item.address===addresses[i]&&byte(item.value)))throw new Error('Invalid C64 debug watches.');
 }else if(sample.watches!==undefined)throw new Error('Invalid C64 debug watches.');
 if(sample.reason==='watchpoint'){
  if(!addresses.length||watch.stop!==true||!expectWatches||!hit||typeof hit!=='object'||!addresses.includes(hit.address)||
     !byte(hit.before)||!byte(hit.value)||hit.before===hit.value||!word(hit.pc)||!word(hit.nextPc)||hit.nextPc!==sample.pc||
     sample.watches.find(item=>item.address===hit.address).value!==hit.value)throw new Error('Invalid C64 watchpoint.');
 }else if(hit!==undefined)throw new Error('Unexpected C64 watchpoint data.');
}
// Optional VIC text snapshot: absent (legacy worker), null (supported core, mode unavailable) or 4056 bytes.
// Layout: 0..1 screenBase LE16, 2..3 glyphBase LE16, 4 background, 5 border, 6..7 zero,
// 8..1007 screen codes, 1008..2007 colors (<=15), 2008..4055 glyphs.
const VIC_TEXT_BYTES=4056;
function validVicText(sample){
 const text=sample.vicText;
 if(text===undefined)return true;
 if(sample.atInstruction!==true)return false;
 if(text===null)return true;
 if(!(text instanceof Uint8Array)||text.length!==VIC_TEXT_BYTES)return false;
 const screen=text[0]|(text[1]<<8),glyph=text[2]|(text[3]<<8);
 if(screen%1024!==0||glyph%2048!==0||(screen>>>14)!==(glyph>>>14))return false;
 if(text[4]>15||text[5]>15||text[6]!==0||text[7]!==0)return false;
 for(let i=1008;i<2008;i++)if(text[i]>15)return false;
 return true;
}
// `ctx` is optional so older callers and mocks keep the original checks.
// {watch,expectWatches,breakpoints} also checks watch data and that a breakpoint stop sits on a requested address.
function validateDebug(sample,allowed,address,ctx){
 if(!sample||!allowed.includes(sample.reason)||!word(sample.pc)||typeof sample.atInstruction!=='boolean'||
    sample.address!==address||!['a','x','y','sp','flags'].every(key=>byte(sample[key]))||
    !Array.isArray(sample.bytes)||sample.bytes.length!==16||!sample.bytes.every(byte)||
    !Array.isArray(sample.opcode)||sample.opcode.length!==Math.min(3,65536-sample.pc)||!sample.opcode.every(byte)||
    !validVicText(sample)||
    (sample.canStepOut!==undefined&&typeof sample.canStepOut!=='boolean')||
    (sample.callDepth!==undefined&&(!Number.isInteger(sample.callDepth)||sample.callDepth<0||sample.callDepth>MAX_CALL_DEPTH)))
  throw new Error('Invalid C64 debugger response.');
 if(ctx){
  validateWatchData(sample,ctx.watch,ctx.expectWatches);
  if(sample.reason==='breakpoint'&&ctx.breakpoints&&(sample.atInstruction!==true||!ctx.breakpoints.includes(sample.pc)))
   throw new Error('Invalid C64 breakpoint stop.');
 }
 return sample;
}
// Step Over/Out report the frames and instructions they used; the frames must match the counter.
function validateTravel(sample,mode,advanced){
 const travel=mode==='over'||mode==='out';
 if(!travel){
  if(sample.framesAdvanced!==undefined||sample.instructions!==undefined)throw new Error('Unexpected C64 step statistics.');
  return;
 }
 if(sample.framesAdvanced!==advanced||!Number.isInteger(sample.instructions)||sample.instructions<0||sample.instructions>MAX_COMMAND_INSTRUCTIONS)
  throw new Error('Invalid C64 step statistics.');
}
// Equal-length RGBA comparison; 32-bit words when both views are aligned, bytes otherwise.
function sameRgba(a, b) {
  if (a.length !== b.length) return false;
  if (a.length % 4 === 0 && a.byteOffset % 4 === 0 && b.byteOffset % 4 === 0) {
    const x = new Uint32Array(a.buffer, a.byteOffset, a.length / 4), y = new Uint32Array(b.buffer, b.byteOffset, b.length / 4);
    for (let i = 0; i < x.length; i++) if (x[i] !== y[i]) return false;
    return true;
  }
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return false;
  return true;
}
export function createBrowserC64Adapter({onFrame = () => {}, onStatus = () => {}, onOutput = () => {},
  workerFactory = () => new Worker(new URL('./browser-c64-worker.js', import.meta.url), {type: 'module'}),
  audioFactory = () => createC64Audio(),
  createCanvas = () => document.createElement('canvas'),
  requestFrame = callback => requestAnimationFrame(callback), cancelFrame = id => cancelAnimationFrame(id),
  setTimer = (callback, ms) => setTimeout(callback, ms), clearTimer = id => clearTimeout(id),
} = {}) {
  let status = {state: 'idle', frames: 0, width: WIDTH, height: HEIGHT, muted: true, volume: 1, inputMode: 'joystick', joystickPort: 2};
  let generation = 0, resource = null, raf = null, timer = null, lastTime = null, debt = 0;
  let audioIntent = 0, frameId = 0, pendingFrame = null, pendingStart = null, pendingState = null, stateId = 0;
  let recoveryDisk = null, pendingDebug=null, breakpoints=[], debugAddress=0x80;
  let watchAddresses=[], watchStop=false;
  // Snapshot of the active watch request, or null so older cores and mocks see unchanged messages.
  const watchRequest=()=>status.debugWatchesSupported===true&&watchAddresses.length?{addresses:[...watchAddresses],stop:watchStop}:null;
  // Play State (opt-in chips source debugger only). Handles are opaque frozen objects mapped to adapter-private
  // records; only the latest capture of the current run is valid. One operation at a time.
  let pendingPlay = null, playSlot = null, playId = 0;
  const playHandles = new WeakMap(), retiredPlayIds = new Set();
  const PLAY_TIMEOUT_MS = 5000;
  const held = new Set();
  const publicStatus=()=>({...status,disk:status.disk?{...status.disk}:null,t64Entry:status.t64Entry?{...status.t64Entry}:null});
  const safe = (callback, value) => { try { callback(value); } catch { /* Consumer exceptions cannot leak workers. */ } };
  const update = (state, error) => {
    status = {...status, state};
    if (status.playStateSupported === true) status.playStateBusy = state === 'paused' && !!(pendingPlay || pendingFrame || pendingDebug || pendingState || status.debugBusy);
    if (error) status.error = String(error.message || error); else delete status.error;
    safe(onStatus, publicStatus());
  };
  const cancelWatchdog = () => { if (timer !== null) clearTimer(timer); timer = null; };
  const release = () => {
    held.clear();
    if (resource) resource.worker.postMessage({type: 'release'});
  };
  const settlePlay = (error, value) => {
    const pending = pendingPlay; pendingPlay = null;
    if (!pending) return;
    clearTimer(pending.timer);
    retiredPlayIds.add(pending.id);
    if (retiredPlayIds.size > 128) retiredPlayIds.delete(retiredPlayIds.values().next().value);
    if (error) pending.reject(error); else pending.resolve(value);
  };
  const cleanup = () => {
    settlePlay(new Error('C64 play state request cancelled because the runtime changed.')); playSlot = null; retiredPlayIds.clear();
    delete status.playStateSupported; delete status.playStateBusy;
    audioIntent++; status.muted = true;status.disk=null;status.t64Entry=null;status.stateSupported=false;status.capturePending=false;status.captureStalled=false;
    if (pendingState) { clearTimer(pendingState.timer); pendingState.reject(new Error('C64 state capture cancelled.')); pendingState=null; }
    if (raf !== null) cancelFrame(raf);
    raf = null; lastTime = null; debt = 0; pendingFrame = null;
    cancelWatchdog(); held.clear();pendingDebug=null;breakpoints=[];debugAddress=0x80;watchAddresses=[];watchStop=false;
    delete status.debug;delete status.debugBusy;delete status.debugSupported;delete status.debugAdvancedSupported;delete status.debugWatchesSupported;
    const old = resource; resource = null;
    if (old) {
      old.worker.onmessage = old.worker.onerror = old.worker.onmessageerror = null;
      old.worker.terminate();
      old.audio?.dispose();
    }
  };
  const settleStart = error => {
    const pending = pendingStart; pendingStart = null;
    if (pending) { if (error) pending.reject(error); else pending.resolve(); }
  };
  const fail = error => {
    settlePlay(error);
    const disk=status.disk;
    if(recoveryDisk)error=new Error(`${error.message || error} Current D64 recovered; download it before stopping.`);
    else if(disk?.writable)error=new Error(`${error.message || error} Runtime recovery is unavailable; unsaved disk writes may be lost.`);
    cleanup();
    // Keep the discard warning even when recovery is impossible. A runtime
    // failure is never evidence that the writable disk was safely saved.
    if(disk)status.disk={...disk,recovered:!!recoveryDisk};
    settleStart(error); update('error', error);
  };
  const armWatchdog = (token, ms, message) => {
    cancelWatchdog(); timer = setTimer(() => {
      timer = null;
      if (token === generation) fail(new Error(message));
    }, ms);
  };
  const schedule = token => {
    if (raf === null && resource && token === generation && status.state === 'running') raf = requestFrame(time => tick(time, token));
  };
  function tick(time, token) {
    raf = null;
    if (token !== generation || status.state !== 'running' || !resource || pendingFrame !== null) return;
    try {
      if (!Number.isFinite(time)) throw new Error('Invalid C64 animation timestamp.');
      debt = Math.min(3, debt + (lastTime === null ? 1 : Math.max(0, time - lastTime) * (status.frameRate||C64_FRAMERATE) / 1000));
      lastTime = time;
      const count = Math.floor(debt + 1e-8);
      if (!count) { schedule(token); return; }
      debt -= count;
      const watch=status.debugSupported?watchRequest():null;
      pendingFrame = {id: ++frameId, count,address:debugAddress,watch,breakpoints:[...breakpoints]};
      armWatchdog(token, 2000, 'C64 frame timed out; the runtime worker was stopped.');
      resource.worker.postMessage({type: 'frame', id:pendingFrame.id, count,...(status.debugSupported?{breakpoints,address:debugAddress}:{}),
        ...(watch?{watches:watch.addresses,watchChanges:watch.stop}:{})});
    } catch (error) { if (token === generation) fail(error); }
  }
  function debugRequest(mode,address=debugAddress){
    if(!resource||!status.debugSupported||status.state!=='paused'||pendingFrame||pendingDebug||pendingPlay)return false;
    const token=generation;
    try {
      const advanced=mode==='over'||mode==='out',watch=watchRequest();
      pendingDebug={id:++frameId,mode,address,watch,breakpoints:[...breakpoints]};status.debugBusy=true;
      if(status.playStateSupported===true)status.playStateBusy=true;
      armWatchdog(token,2000,'C64 debugger timed out; the worker was stopped.');
      const {watch:_watch,breakpoints:_points,...request}=pendingDebug;
      resource.worker.postMessage({type:'debug',...request,
        ...(advanced||watch?{breakpoints:[...breakpoints]}:{}),
        ...(watch?{watches:watch.addresses,watchChanges:watch.stop}:{})});
      if(token===generation)safe(onStatus,publicStatus());
      return true;
    }catch(error){if(token===generation)fail(error);return false;}
  }
  async function start({program, filename, inputMode = 'joystick', joystickPort = 2, firmware, launch = 'auto', entryAddress = null, state, engine='chips',region='pal',diskWritable=false,t64EntryIndex,debug=false} = {}) {
    const token = ++generation;
    cleanup(); recoveryDisk=null; settleStart(); status.frames = 0; status.width=WIDTH; status.height=HEIGHT;status.frameRate=C64_FRAMERATE;status.engine=engine;status.disk=null;status.t64Entry=null;status.stateSupported=false;status.diskWritableSupported=false;update('loading');
    // A consumer may synchronously Stop or start another PRG from onStatus.
    if (token !== generation || status.state !== 'loading') return;
    try {
      validateC64InputMode(inputMode); validateC64JoystickPort(joystickPort);
      status.inputMode = inputMode; status.joystickPort = joystickPort;
      if(engine==='chips'&&program!==undefined&&filename!==undefined&&!/\.prg$/i.test(filename))throw new Error('The chips engine accepts PRG files only. Select VICE for disk, tape or cartridge media.');
      if(!['chips','vice'].includes(engine))throw new Error('Unknown C64 engine.');
      if(debug&&(engine!=='chips'||state))throw new Error('C64 debugging requires the chips source runtime.');
      if(!['pal','ntsc'].includes(region))throw new Error('C64 region must be PAL or NTSC.');
      const media=engine==='vice'&&program!==undefined?validateViceMedia(program,filename||'PROGRAM.PRG'):null;
      if(t64EntryIndex!==undefined&&media?.extension!=='t64')throw new Error('T64 entry selection requires T64 media.');
      const extracted=media?.extension==='t64'?extractT64PRG(media.bytes,t64EntryIndex):null;
      if(extracted){t64EntryIndex=extracted.entry.index;validateC64Launch(launch,entryAddress,extracted.program);}
      const bytes = program === undefined ? undefined : media?.bytes || validateC64NativePRG(program).slice();
      if(!media||media.kind==='prg')validateC64Launch(launch,entryAddress,bytes);
      if(typeof diskWritable!=='boolean')throw new TypeError('C64 disk writable expects a boolean.');
      if(diskWritable&&(engine!=='vice'||media?.extension!=='d64'))throw new Error('Writable copies are supported only for VICE D64 disks.');
      const saved=state===undefined?undefined:(engine==='vice'?validateViceState:validateC64State)(state).slice();
      if (saved && bytes) throw new Error('Choose a C64 program or a machine state, not both.');
      const roms=engine==='vice'?validateViceFirmware(firmware):firmware ? Object.fromEntries(Object.entries(validateC64Firmware(firmware)).map(([name,data])=>[name,data.slice()])) : undefined;
      if(media?.kind==='disk'&&!roms.drive1541)throw new Error('Choose a lawful 16 KiB 1541 firmware ROM before starting disk media.');
      const canvas = createCanvas(); canvas.width = WIDTH; canvas.height = HEIGHT;
      const context = canvas.getContext('2d');
      if (!context) throw new Error('Canvas2D is unavailable.');
      const image = context.createImageData(WIDTH, HEIGHT);
      const resize = message => {
        const w=message.width??status.width,h=message.height??status.height,rate=message.frameRate??status.frameRate;
        if(!Number.isInteger(w)||!Number.isInteger(h)||w<1||h<1||w>1024||h>768||!Number.isFinite(rate)||rate<40||rate>70)throw new Error('Invalid C64 frame geometry.');
        if(engine==='chips'&&(w!==WIDTH||h!==HEIGHT))throw new Error('Invalid C64 homebrew frame geometry.');
        if(w!==resource.canvas.width||h!==resource.canvas.height){resource.canvas.width=w;resource.canvas.height=h;resource.image=resource.context.createImageData(w,h);resource.shown=false;}
        status.width=w;status.height=h;status.frameRate=rate;
      };
      const worker = workerFactory();
      resource = {worker, canvas, context, image, playToken: 0, shown: false};
      const ready = new Promise((resolve, reject) => { pendingStart = {resolve, reject}; });
      // Observe synchronous postMessage failures as well as asynchronous startup.
      ready.catch(() => {});
      worker.onmessage = event => {
        if (token !== generation || !resource) return;
        try {
          const message = event.data;
          if (message?.type === 'error') {
            const disk=message.disk;
            if(engine==='vice' && status.disk && disk && disk.name===status.disk.name && disk.writable===status.disk.writable){
              try{const media=validateViceMedia(disk.bytes,disk.name);if(media.extension==='d64')recoveryDisk={bytes:media.bytes,name:media.name,writable:disk.writable};}
              catch{/* Invalid recovery bytes must never be offered as a backup. */}
            }
            throw new Error(String(message.error || 'C64 worker failed.'));
          }
          if (message?.type === 'ready') {
            if (status.state !== 'loading' || !pendingStart) throw new Error('Unexpected C64 worker startup message.');
            cancelWatchdog();resize(message);
            if (message.frames!==undefined) { if (!Number.isSafeInteger(message.frames) || message.frames<0 || message.frames>0xffffffff) throw new Error('Invalid C64 startup frame count.'); status.frames=message.frames; }
            if (message.inputMode) status.inputMode=validateC64InputMode(message.inputMode);
            if (message.joystickPort) status.joystickPort=validateC64JoystickPort(message.joystickPort);
            if(message.rgba!==undefined){if(!(message.rgba instanceof Uint8ClampedArray)||message.rgba.length!==status.width*status.height*4)throw new Error('Invalid C64 startup frame buffer.');resource.image.data.set(message.rgba);resource.context.putImageData(resource.image,0,0);}
            status.t64Entry=extracted?{...extracted.entry}:null;
            status.region=message.region||region;status.debugSupported=debug&&engine==='chips'&&message.debugSupported===true;
            if(debug&&!status.debugSupported)throw new Error('C64 debug core did not start.');
            for(const flag of ['debugAdvancedSupported','debugWatchesSupported'])
              if(message[flag]!==undefined&&typeof message[flag]!=='boolean')throw new Error('Invalid C64 debug support flag.');
            // Extra debugger features exist only for the chips source debugger and need an explicit true.
            status.debugAdvancedSupported=status.debugSupported&&message.debugAdvancedSupported===true;
            status.debugWatchesSupported=status.debugSupported&&message.debugWatchesSupported===true;
            if(!status.debugSupported){delete status.debugAdvancedSupported;delete status.debugWatchesSupported;}
            if(status.debugSupported)status.debug=validateDebug(message.debug,['breakpoint'],debugAddress);
            if(message.playStateSupported!==undefined&&typeof message.playStateSupported!=='boolean')throw new Error('Invalid C64 play state support flag.');
            // Debug sessions require the debugger; regular sessions use the worker's declaration alone.
            if(message.playStateSupported===true){status.playStateSupported=true;status.playStateBusy=false;}
            status.stateSupported=engine==='chips'?!status.debugSupported:message.stateSupported===true;status.diskWritableSupported=message.diskWritableSupported===true;
            if(message.disk){if(engine!=='vice'||typeof message.disk.writable!=='boolean'||typeof message.disk.name!=='string')throw new Error('Invalid C64 disk status.');status.disk={...message.disk};}
            status.firmware=message.firmware || (firmware?'user':'replacement'); status.launch=message.launch || launch;
            settleStart(); update(saved||status.debugSupported?'paused':'running');
            if (token !== generation || !['running','paused'].includes(status.state)) return;
            safe(onOutput, engine==='vice'?`${filename||'Local firmware'}: running locally in source-built VICE x64sc (${status.region.toUpperCase()}, user-provided firmware, audio muted). ${saved?'State restored, paused.':status.disk?.writable?'D64 writes use a temporary copy. Finish guest saves, then explicitly download the disk or state.':'Media is read-only.'} ${extracted?`T64 entry ${extracted.entry.index+1} loaded through the PRG path; original archive unchanged. Snapshots preserve the loaded machine, not tape-device state.`:status.stateSupported?'VICE snapshots are available.':'Snapshots for this media are unsupported.'} Stop discards unsaved progress.`:`${filename || (bytes ? 'PROGRAM.PRG' : 'Replacement firmware')}: running locally in chips WASM (PAL C64, ${firmware?'user-provided firmware':'MEGA65 Open ROMs'}, audio muted). ${saved?'State restored, paused.':status.launch==='load'?'PRG loaded into RAM; choose keyboard mode to enter RUN or SYS.':''}`);
            if(token!==generation || !resource || !['running','paused'].includes(status.state))return;
            if((saved||status.debugSupported) && message.rgba!==undefined){const shownResource=resource;safe(onFrame,shownResource.canvas);if(token===generation&&resource===shownResource)shownResource.shown=true;}
            schedule(token);
          } else if (message?.type === 'playStateCaptured' || message?.type === 'playStateRestored' || message?.type === 'playStateError') {
            if (Number.isSafeInteger(message.id) && retiredPlayIds.has(message.id)) return;
            const op = pendingPlay;
            if (!op || message.id !== op.id || op.owner !== resource || status.state !== 'paused' || pendingFrame || pendingDebug || pendingState || status.debugBusy)
              throw new Error('Unexpected C64 play state response.');
            if (message.type === 'playStateError') {
              const reason = String(message.error || 'C64 play state operation failed.').slice(0, 300);
              // A failed debug restore may leave machine and screen out of step: stop rather than allow resume.
              if (op.kind === 'restore' && status.debugSupported) throw new Error(`C64 play state restore failed; the runtime was stopped. ${reason}`);
              // The regular worker keeps its previous slot on a failed capture or restore, so the adapter
              // keeps it too. Debug sessions clear the slot on every error. A failed regular restore
              // leaves the Worker and the paused screen untouched.
              if (status.debugSupported) playSlot = null;
              settlePlay(new Error(reason)); update('paused'); return;
            }
            if (message.type !== (op.kind === 'capture' ? 'playStateCaptured' : 'playStateRestored')) throw new Error('Invalid C64 play state response type.');
            if (!status.playStateSupported || !Number.isSafeInteger(message.token) || message.token < 1 ||
                !Number.isSafeInteger(message.frames) || message.frames < 0 || message.frames !== op.frames)
              throw new Error('Invalid C64 play state response.');
            // Debug sessions need a debugger sample; regular sessions accept none but validate one if present.
            let sample = null;
            if (status.debugSupported) {
              sample = validateDebug(message.debug, ['inspect'], op.address);
              if (sample.atInstruction !== true) throw new Error('Invalid C64 play state debugger sample.');
            } else if (message.debug !== undefined) validateDebug(message.debug, ['inspect'], op.address);
            if (!(message.rgba instanceof Uint8ClampedArray) || message.rgba.length !== resource.canvas.width * resource.canvas.height * 4)
              throw new Error('Invalid C64 play state RGBA frame buffer.');
            // The worker re-applies current input preferences itself. Optional metadata must agree with the adapter.
            if (message.inputMode !== undefined && validateC64InputMode(message.inputMode) !== status.inputMode)
              throw new Error('C64 play state response input mode disagrees with the adapter.');
            if (message.joystickPort !== undefined && validateC64JoystickPort(message.joystickPort) !== status.joystickPort)
              throw new Error('C64 play state response joystick port disagrees with the adapter.');
            if (message.disk !== undefined) {
              const d = message.disk;
              if (d === null) {
                if (status.disk !== null) throw new Error('C64 play state response disk metadata disagrees with the adapter.');
              } else if (!d || typeof d.writable !== 'boolean' || typeof d.name !== 'string' || !status.disk ||
                  d.name !== status.disk.name || d.writable !== status.disk.writable)
                throw new Error('C64 play state response disk metadata disagrees with the adapter.');
            }
            if (op.kind === 'capture') {
              if (status.frames !== op.frames) throw new Error('C64 play state capture lost frame synchronization.');
              if (message.token <= resource.playToken) throw new Error('C64 reused a previous play state token.');
              // A regular capture must match the settled frame already on screen.
              // With no frame shown yet (paused at zero frames), the saved image is shown once, silently.
              let paint = false;
              if (!status.debugSupported) {
                if (resource.shown) {
                  if (!sameRgba(resource.image.data, message.rgba)) throw new Error('C64 play state capture does not match the displayed frame.');
                } else if (op.frames === 0) paint = true;
                else throw new Error('C64 play state capture has no displayed frame to verify.');
              }
              resource.playToken = message.token;
              const handle = Object.freeze(Object.create(null));
              const record = {generation: token, owner: resource, token: message.token, frames: message.frames};
              playHandles.set(handle, record); playSlot = record;
              const current = resource;
              if (paint) { current.image.data.set(message.rgba); current.context.putImageData(current.image, 0, 0); current.shown = true; }
              settlePlay(null, handle); update('paused');
              if (paint && token === generation && resource === current) {
                safe(onFrame, current.canvas);
                if (token === generation && resource === current && status.state === 'paused') update('paused');
              }
              return;
            }
            if (message.token !== op.record.token || op.record !== playSlot) throw new Error('C64 restored an unexpected play state.');
            const current = resource;
            current.audio?.silence(); held.clear();
            current.image.data.set(message.rgba);
            current.context.putImageData(current.image, 0, 0); current.shown = true;
            status.frames = message.frames; lastTime = null; debt = 0;
            if (status.debugSupported) { status.debug = sample; status.debugBusy = false; }
            settlePlay(null, true);
            safe(onFrame, current.canvas);
            // onFrame may synchronously Stop or restart; never touch newer state.
            if (token === generation && resource === current && status.state === 'paused') update('paused');
          } else if (message?.type === 'state') {
            if (!pendingState || message.id!==pendingState.id) throw new Error('Unexpected C64 state response.');
            if(pendingState.kind!=='state')throw new Error('Unexpected C64 state response.');
            const bytes=(engine==='vice'?validateViceState:validateC64State)(message.bytes).slice(), pending=pendingState; pendingState=null; clearTimer(pending.timer);status.capturePending=false;status.captureStalled=false;update(status.state);pending.resolve(bytes);
          } else if (message?.type === 'disk') {
            if(!pendingState||pendingState.kind!=='disk'||message.id!==pendingState.id)throw new Error('Unexpected C64 disk response.');
            const disk=message.disk;if(!disk||typeof disk.writable!=='boolean')throw new Error('Invalid C64 disk response.');
            const media=validateViceMedia(disk.bytes,disk.name);if(media.extension!=='d64')throw new Error('Invalid C64 disk type.');
            const pending=pendingState;pendingState=null;clearTimer(pending.timer);status.capturePending=false;status.captureStalled=false;update(status.state);pending.resolve({bytes:media.bytes,name:media.name,writable:disk.writable});
          } else if (message?.type === 'captureError') {
            if(!pendingState||message.id!==pendingState.id)throw new Error('Unexpected C64 capture error.');
            const pending=pendingState;pendingState=null;clearTimer(pending.timer);status.capturePending=false;status.captureStalled=false;update(status.state);pending.reject(new Error(String(message.error||'C64 capture failed.')));
          } else if (message?.type === 'frame') {
            if (!pendingFrame || message.id !== pendingFrame.id) throw new Error('Unexpected C64 worker frame.');
            const advanced=message.frames-status.frames, hit=message.debug!==undefined;
            if (!Number.isSafeInteger(message.frames) || (hit
              ? !status.debugSupported||advanced<0||advanced>pendingFrame.count
              : advanced!==pendingFrame.count)) throw new Error('Invalid C64 frame count.');
            const sample=hit?validateDebug(message.debug,pendingFrame.watch?.stop?['breakpoint','watchpoint']:['breakpoint'],pendingFrame.address,
              {watch:pendingFrame.watch,expectWatches:pendingFrame.watch?.stop===true,breakpoints:pendingFrame.watch?pendingFrame.breakpoints:undefined}):null;
            resize(message);
            if (!(message.rgba instanceof Uint8ClampedArray) || message.rgba.length !== status.width * status.height * 4) throw new Error('Invalid C64 RGBA frame buffer.');
            if (message.audio !== undefined && (!(message.audio instanceof Float32Array) || message.audio.length > (engine==='vice'?24576:3072) || message.sampleRate !== 44100 || message.audio.some(x => !Number.isFinite(x) || Math.abs(x) > 1))) throw new Error('Invalid C64 audio frame.');
            cancelWatchdog(); pendingFrame = null; status.frames = message.frames;
            if(sample){
              status.debug=sample;status.debugBusy=false;lastTime=null;debt=0;
              if(raf!==null)cancelFrame(raf);raf=null;
              release();resource.audio?.silence();update('paused');
            }
            if(token!==generation||!resource)return;
            // A regular play state session paints the final in-flight frame after Pause, silently.
            const settledPause = !sample && status.state === 'paused' && status.playStateSupported === true && !status.debugSupported;
            if (status.state === 'running' || sample || settledPause) {
              if (!sample && !settledPause && !status.muted && message.audio) resource.audio?.play(message.audio, message.sampleRate);
              resource.image.data.set(message.rgba);
              resource.context.putImageData(resource.image, 0, 0); resource.shown = true;
              safe(onFrame, resource.canvas);
              if (token === generation && status.state === 'running') safe(onStatus, publicStatus());
              else if (settledPause && token === generation && resource && status.state === 'paused' && pendingFrame === null) update('paused');
            }
            if(token!==generation||!resource)return;
            if(!sample&&status.state==='paused'&&status.debugBusy)debugRequest('pause');
            schedule(token);
          } else if(message?.type==='debug'){
            if(!pendingDebug||message.id!==pendingDebug.id||status.state!=='paused')throw new Error('Unexpected C64 debugger message.');
            const {mode,address}=pendingDebug,isAdvanced=mode==='over'||mode==='out',watch=pendingDebug.watch;
            const reasons=isAdvanced?['breakpoint','watchpoint','limit','untracked','unavailable',mode==='over'?'step':'return']
              :mode==='step'?[mode,'watchpoint','unavailable']:[mode,'unavailable'];
            const sample=validateDebug(message.debug,reasons,address,
              {watch,expectWatches:!!watch,breakpoints:isAdvanced||watch?pendingDebug.breakpoints:undefined});
            const advanced=message.frames-status.frames;
            if(!Number.isSafeInteger(message.frames)||advanced<0||advanced>(mode==='inspect'?0:isAdvanced?3:1))
              throw new Error('Invalid C64 debugger frame count.');
            validateTravel(sample,mode,advanced);
            cancelWatchdog();pendingDebug=null;status.frames=message.frames;status.debug=sample;status.debugBusy=false;update('paused');
          } else throw new Error('Invalid C64 worker response.');
        } catch (error) { if (token === generation) fail(error); }
      };
      worker.onerror = event => {
        if (token !== generation) return;
        event.preventDefault?.();
        fail(new Error(event.message || 'The local C64 worker could not be loaded.'));
      };
      worker.onmessageerror = () => { if (token === generation) fail(new Error('The C64 worker returned unreadable data.')); };
      armWatchdog(token, 10000, 'C64 startup timed out; check that the local runtime files are available.');
      worker.postMessage({type: 'load', ...(engine==='vice'?{engine,region,filename,diskWritable,...(t64EntryIndex!==undefined?{t64EntryIndex}:{})}:{}), program: bytes, inputMode, joystickPort, firmware:roms, launch, entryAddress, state:saved,...(debug?{debug:true}:{})}, [...(bytes?[bytes.buffer]:[]),...(saved?[saved.buffer]:[])]);
      await ready;
    } catch (error) {
      if (token === generation && status.state !== 'error') fail(error);
      if (token === generation) throw error;
    }
  }
  async function stop() {
    const token = ++generation;
    cleanup(); recoveryDisk=null; settleStart(); update('stopping');
    if (token === generation) update('idle');
  }
  function capture(kind){
    if(!resource||status.state!=='paused')return Promise.reject(new Error('Pause the C64 before saving its '+kind+'.'));
    if(kind==='state'&&!status.stateSupported)return Promise.reject(new Error('VICE snapshots currently support firmware, PRG (including selected T64 entries) and D64 sessions only.'));
    if(kind==='disk'&&!status.disk)return Promise.reject(new Error('No D64 disk is mounted.'));
    if(pendingState)return Promise.reject(new Error('C64 capture is already pending.'));
    if(pendingPlay)return Promise.reject(new Error('Wait for the C64 play state operation to finish.'));
    const id=++stateId,token=generation;
    return new Promise((resolve,reject)=>{
      const timeout=setTimer(()=>{if(token===generation&&pendingState?.id===id){status.captureStalled=true;update(status.state);reject(new Error('C64 capture is taking too long. The paused session is retained; wait for it to finish, or explicitly Stop to discard it.'));}},10000);
      pendingState={id,kind,resolve,reject,timer:timeout};status.capturePending=true;
      try{release();resource.worker.postMessage({type:kind==='state'?'saveState':'captureDisk',id});}catch(error){fail(error);}
    });
  }
  function startPlay(kind, handle) {
    const current = resource, token = generation;
    let record, frames;
    // Handle ownership is checked first so a stale handle is always reported as invalid.
    if (kind === 'restore') {
      record = handle && typeof handle === 'object' ? playHandles.get(handle) : undefined;
      if (!record || !current || record !== playSlot || record.generation !== token || record.owner !== current)
        return Promise.reject(new Error('C64 play state handle is not valid for this session.'));
    }
    if (!current || !status.playStateSupported || status.state !== 'paused')
      return Promise.reject(new Error('C64 play state needs a paused session that supports it.'));
    if (pendingFrame || pendingDebug || pendingPlay || pendingState || pendingStart || status.debugBusy)
      return Promise.reject(new Error('C64 is busy; wait for the pending frame, debugger or capture request to finish.'));
    if (kind === 'capture') {
      if ((status.debugSupported && status.debug?.atInstruction !== true) || !Number.isSafeInteger(status.frames) || status.frames < 0)
        return Promise.reject(new Error('C64 has not stopped at an instruction boundary yet.'));
      frames = status.frames;
    } else {
      frames = record.frames;
    }
    const address = debugAddress;
    return new Promise((resolve, reject) => {
      const id = ++playId;
      const timeout = setTimer(() => {
        if (generation !== token || resource !== current || pendingPlay?.id !== id) return;
        if (kind === 'restore') { fail(new Error('C64 play state restore timed out; the runtime was stopped.')); return; }
        // A lost capture leaves the worker slot unknown: drop the ambiguous saved state and stay paused.
        playSlot = null;
        settlePlay(new Error('C64 play state capture timed out.'));
        update('paused');
      }, PLAY_TIMEOUT_MS);
      pendingPlay = {id, kind, frames, address, record, owner: current, resolve, reject, timer: timeout};
      // Debug captures are provisional: the previous handle is invalid from here on. A regular worker keeps
      // its previous slot until the new capture succeeds.
      if (kind === 'capture' && status.debugSupported) playSlot = null;
      try {
        release();
        current.worker.postMessage(kind === 'capture' ? {type: 'capturePlayState', id, address} : {type: 'restorePlayState', id, token: record.token, address});
        if (token === generation && resource === current) update('paused');
      } catch (error) { if (token === generation) fail(error); }
    });
  }
  return {
    start, stop, dispose: stop,
    capturePlayState() { return startPlay('capture'); },
    restorePlayState(handle) { return startPlay('restore', handle); },
    redraw() { if(resource && ['running','paused'].includes(status.state)) safe(onFrame,resource.canvas); },
    captureState(){return capture('state');},
    captureDisk(){
      if(recoveryDisk)return Promise.resolve({...recoveryDisk,bytes:recoveryDisk.bytes.slice()});
      if(status.state==='error'&&status.disk)return Promise.reject(new Error('Runtime recovery is unavailable; unsaved disk writes may be lost. No stale imported bytes will be exported.'));
      return capture('disk');
    },
    reset() {
      if (!resource || !['running','paused'].includes(status.state) || pendingState || status.debugSupported) return false;
      try { release(); resource.audio?.silence(); resource.worker.postMessage({type:'reset'}); return true; } catch(error) { fail(error);return false; }
    },
    async setMuted(muted = true) {
      if (typeof muted !== 'boolean') throw new TypeError('C64 mute expects a boolean.');
      const current = resource, token = generation, intent = ++audioIntent;
      if (!current || !['running', 'paused'].includes(status.state)) return false;
      if (muted) { current.audio?.silence(); status.muted = true; update(status.state); return true; }
      try {
        current.audio ||= audioFactory();
        current.audio.setVolume?.(status.volume);
        await current.audio.resume();
        if (token !== generation || resource !== current || intent !== audioIntent) return false;
        status.muted = false; update(status.state); return true;
      } catch (error) {
        if (token !== generation || resource !== current || intent !== audioIntent) return false;
        current.audio?.dispose(); current.audio = null; status.muted = true;
        safe(onOutput, `SID audio unavailable: ${error.message || error}`); update(status.state); return false;
      }
    },
    setVolume(volume) {
      if (typeof volume !== 'number' || !Number.isFinite(volume) || volume < 0 || volume > 1) throw new RangeError('C64 volume must be a number from 0 to 1.');
      status.volume = volume; resource?.audio?.setVolume?.(volume); update(status.state); return true;
    },
    setInputMode(inputMode) {
      validateC64InputMode(inputMode);
      if (!resource || !['running', 'paused'].includes(status.state) || pendingPlay) return false;
      try { release(); resource.worker.postMessage({type: 'inputMode', inputMode}); status.inputMode = inputMode; update(status.state); return true; }
      catch (error) { fail(error); return false; }
    },
    setJoystickPort(joystickPort) {
      validateC64JoystickPort(joystickPort);
      if (!resource || !['running', 'paused'].includes(status.state) || pendingPlay) return false;
      try { release(); resource.worker.postMessage({type: 'joystickPort', joystickPort}); status.joystickPort = joystickPort; update(status.state); return true; }
      catch (error) { fail(error); return false; }
    },
    get status() { return publicStatus(); },
    releaseKeys() { try { release(); } catch (error) { fail(error); } },
    setDebugBreakpoints(points){
      if(!resource||!status.debugSupported||!Array.isArray(points)||points.length>32||!points.every(word))return false;
      breakpoints=[...new Set(points)];return true;
    },
    setDebugWatches(addresses,stopOnChange=false){
      if(!resource||status.debugWatchesSupported!==true||!['running','paused'].includes(status.state)||
         !Array.isArray(addresses)||addresses.length>8||typeof stopOnChange!=='boolean'||!addresses.every(validWatch))return false;
      watchAddresses=[...new Set(addresses)];watchStop=watchAddresses.length?stopOnChange:false;return true;
    },
    debugCommand(mode,address=0x80){
      const advanced=mode==='over'||mode==='out';
      if(!['step','inspect'].includes(mode)&&!(advanced&&status.debugAdvancedSupported===true))return false;
      if(!validRam(address)||!status.debug||
         (mode!=='inspect'&&!status.debug.atInstruction)||(mode==='out'&&status.debug.canStepOut!==true))return false;
      if(!debugRequest(mode,address))return false;
      debugAddress=address;return true;
    },
    pause(paused = true) {
      if (typeof paused !== 'boolean') throw new TypeError('C64 pause expects a boolean.');
      if (!resource || !['running', 'paused'].includes(status.state)) return;
      try {
        if (paused && status.state==='running') {
          const token=generation;
          release(); resource.audio?.silence(); if (raf !== null) cancelFrame(raf);
          raf = null; lastTime=null;debt=0;
          if(status.debugSupported)status.debugBusy=true;
          update('paused');
          if(token===generation&&status.debugSupported&&!pendingFrame)debugRequest('pause');
        } else if (!paused && status.state==='paused' && !pendingState && !pendingPlay && !status.debugBusy) {
          delete status.debug;update('running');if(pendingFrame===null)schedule(generation);
        }
      } catch (error) { fail(error); }
    },
    key(code, down) {
      if (typeof down !== 'boolean') throw new TypeError('C64 key expects a boolean state.');
      if (!Object.hasOwn(C64_KEYS, code) || !resource || status.state !== 'running') return false;
      if (down === held.has(code)) return true;
      try {
        resource.worker.postMessage({type: 'key', code, down});
        if (down) held.add(code); else held.delete(code);
        return true;
      } catch (error) { fail(error); return false; }
    },
  };
}
