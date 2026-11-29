// Disposable worker owns every CPU cycle. Adapter bounds batches and watchdogs.
import {createC64Core} from './c64-core.mjs';
import {createC64ViceCore} from './c64-vice-core.mjs';
let core = null;
let queue = Promise.resolve();
// Latest play state slot for the loaded core only. Tokens increase monotonically per worker.
let playSlot = null, playToken = 0;
const rgbaOk = value => value instanceof Uint8ClampedArray;
function playFailure(message, error) {
  self.postMessage({type: 'playStateError', id: message.id, error: String(error?.message || error).slice(0, 300)});
}
function playStateCommand(message) {
  const capture = message.type === 'capturePlayState';
  try {
    if (!core || core.status.playStateSupported !== true || typeof core.capturePlayState !== 'function' || typeof core.restorePlayState !== 'function')
      throw new Error('C64 play state is not supported by this core.');
    let result;
    if (capture) {
      playSlot = null; // The slot is ambiguous until the core returns.
      result = core.capturePlayState(message.address);
      if (!result || result.handle === undefined || result.handle === null) throw new Error('C64 core returned no play state handle.');
    } else {
      if (!playSlot || message.token !== playSlot.token) throw new Error('C64 play state token is not the latest saved state.');
      core.releaseKeys();
      result = core.restorePlayState(playSlot.handle, message.address);
    }
    if (!result || !rgbaOk(result.rgba)) throw new Error('C64 core returned an invalid play state frame.');
    const token = capture ? ++playToken : playSlot.token;
    if (capture) playSlot = {token, handle: result.handle};
    self.postMessage({type: capture ? 'playStateCaptured' : 'playStateRestored', id: message.id, token, frames: result.frames, debug: result.debug, rgba: result.rgba}, [result.rgba.buffer]);
  } catch (error) {
    playSlot = null;
    playFailure(message, error);
  }
}
self.onmessage = event => { queue = queue.then(async () => {
  const message = event.data;
  try {
    if (!message || typeof message !== 'object') throw new Error('Invalid C64 worker message.');
    if (message.type === 'load') {
      playSlot = null; core?.dispose(); core = await (message.engine==='vice'?createC64ViceCore:createC64Core)(message.program, {engine:message.engine,region:message.region,filename:message.filename,inputMode: message.inputMode, joystickPort: message.joystickPort, firmware:message.firmware, launch:message.launch, entryAddress:message.entryAddress, state:message.state,debug:message.debug===true,diskWritable:message.diskWritable,t64EntryIndex:message.t64EntryIndex});
      const rgba=core.screen();self.postMessage({type: 'ready', ...core.status, rgba},[rgba.buffer]);
    } else if (message.type === 'frame') {
      if (!core) throw new Error('C64 PRG has not been loaded.');
      const result = core.frame(message.count,message.breakpoints,message.address);
      self.postMessage({type: 'frame', id: message.id, ...result}, [result.rgba.buffer, result.audio.buffer]);
    } else if (message.type === 'capturePlayState' || message.type === 'restorePlayState') {
      playStateCommand(message);
    } else if(message.type==='debug'){
      if(!core?.status.debugSupported)throw new Error('C64 debugger is not running.');
      self.postMessage({type:'debug',id:message.id,...core.debugCommand(message.mode,message.address)});
    } else if (message.type === 'key') {
      if (!core) throw new Error('C64 PRG has not been loaded.');
      core.key(message.code, message.down);
    } else if (message.type === 'inputMode') {
      if (!core) throw new Error('C64 is not running.');
      core.setInputMode(message.inputMode);
    } else if (message.type === 'joystickPort') {
      if (!core) throw new Error('C64 is not running.');
      core.setJoystickPort(message.joystickPort);
    } else if (message.type === 'saveState') {
      if (!core) throw new Error('C64 is not running.');
      const bytes=await core.saveState(); self.postMessage({type:'state',id:message.id,bytes},[bytes.buffer]);
    } else if(message.type==='captureDisk'){
      if(!core)throw new Error('C64 is not running.');
      const disk=core.captureDisk();self.postMessage({type:'disk',id:message.id,disk},[disk.bytes.buffer]);
    } else if (message.type === 'reset') {
      if (!core) throw new Error('C64 is not running.');
      core.reset();
    } else if (message.type === 'release') core?.releaseKeys();
    else throw new Error('Unknown C64 worker command.');
  } catch (error) {
    if(core&&['saveState','captureDisk'].includes(message?.type)){self.postMessage({type:'captureError',id:message.id,error:String(error.message||error).slice(0,1000)});return;}
    // A caught CPU/input error may leave the native filesystem responsive.
    // Recover its current D64 before disposal, never the original import. Hard
    // Worker crashes and timeouts cannot promise this best-effort recovery.
    let disk=null;
    try{disk=core?.captureDisk?.()||null;}catch{/* No verified recovery available. */}
    try{core?.dispose();}catch{/* The adapter will terminate this Worker after receiving the error. */}core = null;
    self.postMessage({type: 'error', error: String(error.message || error).slice(0, 1000),disk},disk?[disk.bytes.buffer]:[]);
  }
}); };
