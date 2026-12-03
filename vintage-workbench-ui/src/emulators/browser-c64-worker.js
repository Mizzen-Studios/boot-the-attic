// Disposable worker owns every CPU cycle. Adapter bounds batches and watchdogs.
import {createC64Core, C64_WIDTH, C64_HEIGHT} from './c64-core.mjs';
import {createC64ViceCore, ViceProbeRejectedError} from './c64-vice-core.mjs';
let core = null;
// Regular (non-debug) checkpoints reuse portable saveState bytes. The slot holds one
// latest state plus the pixels captured with it. runContext keeps the engine and the
// original firmware needed to build a fresh candidate core. It never holds program or media.
let runContext = null;
const cloneFirmware = firmware => firmware ? Object.fromEntries(Object.entries(firmware).map(([name, bytes]) => [name, bytes instanceof Uint8Array ? bytes.slice() : bytes])) : firmware;
const isDebugCore = c => c?.status?.debugSupported === true;
// Opt-in VICE instruction-boundary probe session. Never true for normal VICE or chips.
const isProbeCore = c => c?.status?.viceProbeSupported === true && typeof c.probe?.run === 'function';
const regularPlaySupported = c => {
  if (!c || isDebugCore(c) || isProbeCore(c) || typeof c.saveState !== 'function' || typeof c.screen !== 'function') return false;
  return c.status.engine === 'vice' ? c.status.stateSupported === true : true;
};
const pictureSize = status => {
  const width = Number.isInteger(status.width) ? status.width : C64_WIDTH;
  const height = Number.isInteger(status.height) ? status.height : C64_HEIGHT;
  return {width, height};
};
const sameBytes = (a, b) => {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return false;
  return true;
};
let queue = Promise.resolve();
// Latest play state slot for the loaded core only. Tokens increase monotonically per worker.
let playSlot = null, playToken = 0;
const rgbaOk = value => value instanceof Uint8ClampedArray;
function playFailure(message, error) {
  self.postMessage({type: 'playStateError', id: message.id, error: String(error?.message || error).slice(0, 300)});
}
// Regular failures are nonfatal. A failed capture keeps the previous slot. A failed
// restore keeps the current core, its token and the slot, and disposes only the candidate.
async function regularPlayStateCommand(message) {
  const capture = message.type === 'capturePlayState';
  let candidate = null;
  try {
    if (!regularPlaySupported(core) || !runContext) throw new Error('C64 play state is not supported by this core.');
    if (capture) {
      core.releaseKeys();
      const status = core.status, {width, height} = pictureSize(status);
      const rgba = core.screen();
      const bytes = await core.saveState();
      if (!(bytes instanceof Uint8Array) || bytes.length < 1) throw new Error('C64 core returned an invalid state.');
      if (!rgbaOk(rgba) || rgba.length !== width * height * 4) throw new Error('C64 core returned an invalid play state frame.');
      if (!Number.isInteger(status.frames) || status.frames < 0) throw new Error('C64 core returned invalid frame count.');
      const token = ++playToken;
      playSlot = {token, regular: true, run: runContext, bytes: bytes.slice(), rgba: rgba.slice(), frames: status.frames, width, height};
      const out = playSlot.rgba.slice();
      self.postMessage({type: 'playStateCaptured', id: message.id, token, frames: status.frames, rgba: out}, [out.buffer]);
      return;
    }
    const slot = playSlot;
    if (!slot || !slot.regular || slot.run !== runContext || message.token !== slot.token) throw new Error('C64 play state token is not the latest saved state.');
    const ctx = runContext, current = core.status;
    candidate = await (ctx.engine === 'vice' ? createC64ViceCore : createC64Core)(undefined, {
      engine: ctx.engine, region: ctx.region, filename: ctx.filename, firmware: cloneFirmware(ctx.firmware),
      state: slot.bytes.slice(), debug: false, diskWritable: false,
    });
    const status = candidate.status;
    if (status.frames !== slot.frames) throw new Error('Restored C64 frame count does not match the saved state.');
    const size = pictureSize(status);
    if (size.width !== slot.width || size.height !== slot.height) throw new Error('Restored C64 picture size does not match the saved state.');
    const pixels = candidate.screen();
    if (!rgbaOk(pixels) || pixels.length !== slot.width * slot.height * 4) throw new Error('Restored C64 picture is invalid.');
    // VICE returns the exact captured picture from the state. The chips core keeps its
    // framebuffer outside the state, so its captured pixels are the authority.
    if (ctx.engine === 'vice' && !sameBytes(pixels, slot.rgba)) throw new Error('Restored C64 picture does not match the saved state.');
    // Keep the host's active input preferences instead of the ones stored in the state.
    if (status.inputMode !== current.inputMode) candidate.setInputMode(current.inputMode);
    if (status.joystickPort !== current.joystickPort) candidate.setJoystickPort(current.joystickPort);
    const final = candidate.status;
    if (final.inputMode !== current.inputMode || final.joystickPort !== current.joystickPort) throw new Error('Restored C64 input settings could not be applied.');
    const out = slot.rgba.slice();
    const meta = {inputMode: final.inputMode, joystickPort: final.joystickPort};
    if (ctx.engine === 'vice') { meta.disk = final.disk; meta.diskReadOnly = final.diskReadOnly; }
    const old = core;
    core = candidate; candidate = null; // Atomic swap; the slot and token stay as they were.
    try { old.dispose(); } catch { /* The replacement is already active. */ }
    self.postMessage({type: 'playStateRestored', id: message.id, token: slot.token, frames: slot.frames, rgba: out, ...meta}, [out.buffer]);
  } catch (error) {
    try { candidate?.dispose(); } catch { /* Only the candidate is discarded. */ }
    playFailure(message, error);
  }
}
async function playStateCommand(message) {
  if (core && !isDebugCore(core)) return regularPlayStateCommand(message);
  return debugPlayStateCommand(message);
}
function debugPlayStateCommand(message) {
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
// Read-only raw RAM page. The core is never touched beyond peeks, and a rejected request never disposes it:
// it answers ramError for this request ID only, so the adapter can keep the paused session.
function inspectRam(message) {
  try {
    if (!core || core.status.engine !== 'vice' || typeof core.inspectRamPage !== 'function') throw new Error('C64 RAM inspection is not supported by this core.');
    if (!Number.isInteger(message.page) || message.page < 0 || message.page > 255) throw new RangeError('C64 RAM page must be an integer from 0 to 255.');
    const frames = core.status.frames, bytes = core.inspectRamPage(message.page);
    if (!(bytes instanceof Uint8Array) || bytes.length !== 256) throw new Error('C64 core returned an invalid RAM page.');
    self.postMessage({type: 'ramPage', id: message.id, page: message.page, frames, bytes}, [bytes.buffer]);
  } catch (error) {
    self.postMessage({type: 'ramError', id: message.id, error: String(error?.message || error).slice(0, 300)});
  }
}
// VICE debug probe commands (opt-in session only). Each command has its own message type and reply type. A refused
// request (boundary rejection, wrong session) answers viceProbeError and keeps the session. Anything else thrown,
// including ViceBoundaryError and a native trap, reaches the fatal catch below, which disposes the core.
const PROBE_COMMAND_NAMES = Object.freeze({viceProbeCapabilities: 'capabilities', viceProbeBreakpoint: 'breakpoint', viceProbeBreakpoints: 'breakpoints', viceProbeCode: 'code', viceProbeRun: 'run', viceProbeStep: 'step', viceProbeResume: 'resume'});
const commandName = type => typeof type === 'string' && Object.hasOwn(PROBE_COMMAND_NAMES, type) ? PROBE_COMMAND_NAMES[type] : String(type);
// 'adapter-failed' means the boundary is unusable and must be discarded, so it is not a nonfatal refusal.
const nonfatalProbe = error => error instanceof ViceProbeRejectedError && error.rejection.code !== 'adapter-failed';
const postToHost = (value, transfer) => self.postMessage(value, transfer);
function postProbeRefusal(message, code, text, post = postToHost) {
  post({type: 'viceProbeError', id: Number.isSafeInteger(message?.id) ? message.id : null, command: commandName(message?.type), code, error: String(text).slice(0, 300)});
}
// `target` and `post` default to the live core and the Worker scope; they are parameters so a test can drive the real routing.
function viceProbeCommand(message, target = core, post = postToHost) {
  if (!isProbeCore(target)) { postProbeRefusal(message, 'not-probe-session', 'This C64 session has no VICE debug probe.', post); return; }
  if (!Number.isSafeInteger(message.id)) { postProbeRefusal(message, 'invalid-argument', 'A VICE probe command needs an integer request ID.', post); return; }
  const probe = target.probe, id = message.id, command = commandName(message.type);
  if (message.type === 'viceProbeCapabilities') { post({type: 'viceProbeCapabilities', id, capabilities: {...probe.capabilities}}); return; }
  if (message.type === 'viceProbeBreakpoint') {
    if (message.pc === null) probe.clearBreakpoint(); else probe.setBreakpoint(message.pc);
    post({type: 'viceProbeBreakpointSet', id, breakpoint: probe.breakpoint});
    return;
  }
  // Optional r4 list. The core refuses (nonfatal 'batch-unsupported') without the capability and validates the list itself.
  if (message.type === 'viceProbeBreakpoints') {
    probe.setBreakpoints(message.addresses);
    post({type: 'viceProbeBreakpointsSet', id, breakpoints: [...probe.breakpoints]});
    return;
  }
  // Optional r5 query. The request carries the host's fingerprint of the stop and a count, never an address or an object. The
  // core compares the fingerprint with the stop this Worker holds. Nothing is cached: each reply is a fresh copy for this request ID.
  if (message.type === 'viceProbeCode') {
    const code = probe.queryCode(message.stop, message.count);
    post({type: 'viceProbeCodeResult', id, code: {kind: code.kind, stop: {...code.stop, registers: {...code.stop.registers}}, pc: code.pc, count: code.count,
      memoryConfig: code.memoryConfig, bytes: [...code.bytes], backing: [...code.backing], source: null}});
    return;
  }
  const result = message.type === 'viceProbeRun' ? probe.run() : message.type === 'viceProbeStep' ? probe.step() : probe.resume();
  // A stop carries no picture or audio: the host keeps its last complete frame. Only a finished frame is published.
  if (result.kind === 'stop') { post({type: 'viceProbeResult', id, command, frames: result.frames, observation: result.observation}); return; }
  const {rgba, audio} = result;
  post({type: 'viceProbeResult', id, command, frames: result.frames, observation: result.observation, rgba, audio,
    sampleRate: result.sampleRate, width: result.width, height: result.height, frameRate: result.frameRate}, [rgba.buffer, audio.buffer]);
}
// Routes one probe message. A typed refusal answers viceProbeError and keeps the session; anything else is rethrown to the fatal catch.
export function handleViceProbeMessage(message, target = core, post = postToHost) {
  try { viceProbeCommand(message, target, post); }
  catch (error) {
    if (target && nonfatalProbe(error)) { postProbeRefusal(message, error.rejection.code, error.message, post); return; }
    throw error;
  }
}
self.onmessage = event => { queue = queue.then(async () => {
  const message = event.data;
  try {
    if (!message || typeof message !== 'object') throw new Error('Invalid C64 worker message.');
    if (message.type === 'load') {
      if (message.viceProbe !== undefined && typeof message.viceProbe !== 'boolean') throw new Error('VICE probe expects a boolean.');
      if (message.viceProbe === true && message.engine !== 'vice') throw new Error('The VICE debug probe needs the VICE engine. The chips core was not substituted.');
      playSlot = null; runContext = null; core?.dispose(); core = await (message.engine==='vice'?createC64ViceCore:createC64Core)(message.program, {engine:message.engine,region:message.region,filename:message.filename,inputMode: message.inputMode, joystickPort: message.joystickPort, firmware:message.firmware, launch:message.launch, entryAddress:message.entryAddress, state:message.state,debug:message.debug===true,...(message.viceProbe===true?{probe:true}:{}),diskWritable:message.diskWritable,t64EntryIndex:message.t64EntryIndex});
      if (message.viceProbe === true && !isProbeCore(core)) throw new Error('The VICE debug probe did not start. Normal VICE was not substituted.');
      runContext = {engine: message.engine === 'vice' ? 'vice' : 'chips', region: message.region, filename: message.filename, firmware: cloneFirmware(message.firmware)};
      const rgba=core.screen();
      const playStateSupported = isDebugCore(core) ? core.status.playStateSupported : regularPlaySupported(core);
      self.postMessage({type: 'ready', ...core.status, playStateSupported,
        // Raw RAM page reads exist only on the VICE core. Absent for chips, so its ready shape is unchanged.
        ...(core.status.engine === 'vice' && typeof core.inspectRamPage === 'function' ? {ramInspectSupported: true} : {}),
        // Explicit booleans for the chips source debugger only; other cores keep the old ready shape.
        ...(isDebugCore(core) ? {debugAdvancedSupported: core.status.debugAdvancedSupported === true, debugWatchesSupported: core.status.debugWatchesSupported === true} : {}),
        rgba},[rgba.buffer]);
    } else if (message.type === 'frame') {
      if (!core) throw new Error('C64 PRG has not been loaded.');
      const watching = message.watches !== undefined;
      if (watching && !(isDebugCore(core) && core.status.debugWatchesSupported === true)) throw new Error('C64 core does not support debug watches.');
      const result = watching ? core.frame(message.count,message.breakpoints,message.address,message.watches,message.watchChanges===true)
        : core.frame(message.count,message.breakpoints,message.address);
      self.postMessage({type: 'frame', id: message.id, ...result}, [result.rgba.buffer, result.audio.buffer]);
    } else if (message.type === 'capturePlayState' || message.type === 'restorePlayState') {
      await playStateCommand(message);
    } else if (Object.hasOwn(PROBE_COMMAND_NAMES, message.type)) {
      handleViceProbeMessage(message);
    } else if (message.type === 'inspectRam') {
      inspectRam(message);
    } else if(message.type==='debug'){
      if(!core?.status.debugSupported)throw new Error('C64 debugger is not running.');
      const advanced = message.mode === 'over' || message.mode === 'out', watching = message.watches !== undefined;
      if (advanced && core.status.debugAdvancedSupported !== true) throw new Error('C64 core does not support advanced debugging.');
      if (watching && core.status.debugWatchesSupported !== true) throw new Error('C64 core does not support debug watches.');
      const result = advanced || watching
        ? core.debugCommand(message.mode, message.address, message.breakpoints ?? [], watching ? message.watches : [], watching && message.watchChanges === true)
        : core.debugCommand(message.mode, message.address);
      self.postMessage({type:'debug',id:message.id,...result});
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
    const capturing = ['saveState', 'captureDisk'].includes(message?.type);
    // A refused probe request keeps the session. Capture requests answer on their existing reply type.
    if (core && nonfatalProbe(error)) {
      if (capturing) self.postMessage({type:'captureError',id:message.id,error:String(error.message||error).slice(0,1000)});
      else postProbeRefusal(message, error.rejection.code, error.message);
      return;
    }
    // Probe sessions fail closed: only a typed refusal above is nonfatal.
    if(core&&!isProbeCore(core)&&capturing){self.postMessage({type:'captureError',id:message.id,error:String(error.message||error).slice(0,1000)});return;}
    // A caught CPU/input error may leave the native filesystem responsive.
    // Recover its current D64 before disposal, never the original import. Hard
    // Worker crashes and timeouts cannot promise this best-effort recovery.
    let disk=null;
    try{disk=core?.captureDisk?.()||null;}catch{/* No verified recovery available. */}
    try{core?.dispose();}catch{/* The adapter will terminate this Worker after receiving the error. */}core = null;
    self.postMessage({type: 'error', error: String(error.message || error).slice(0, 1000),disk},disk?[disk.bytes.buffer]:[]);
  }
}); };
