// No timers or animation loop live here. The owning adapter sends bounded work
// and terminates this disposable Worker if the core hangs or the user stops.
//
// Play State (private, optional): when the core reports playStateSupported, `ready`
// repeats it. `capturePlayState {id, generation, address}` calls the core, keeps the
// opaque core handle in a single slot here and replies `playStateCaptured` with only
// a fresh numeric token, frames, scanlines and the exact pixels. `restorePlayState
// {id, generation, address, token}` restores only the slot whose token matches. 4k
// replies include a fresh inspectDebug sample for `address`. No PCM is returned.
// Failures reply `playStateError`; a failed capture also drops the slot.
//
// Banked debug (f8/f6/f4): `ready` adds debugBankSupported:true; samples keep the core's
// zero-based bank and fetchBytes:null. For those boards the core factory receives
// {bankedCalls:true} (third argument); `ready` adds debugBankedCallsSupported:true only when
// core.debugCallsSupported===true. over/out need core.debugCallsSupported===true.
// Advanced debugger (optional). `ready` adds debugOverSupported,
// debugOutSupported and debugWatchSupported when the core has stepOverDebug,
// stepOutDebug and setDebugWatches. `debug` modes: pause, step, over, out, inspect
// and watch. `watch` carries `watches` (up to 8 distinct $80-$FF addresses) and
// calls the core only when the list differs from the armed one, so the baseline
// is read again only on a list change. Samples keep the core's depth, canStepOut,
// watchValues and fetchBytes, and add `watches` (hits) and `detail` when reported.
// TIA activity: the factory always receives tiaActivity:true. `ready` adds
// debugTiaActivitySupported:true only when debugSupported is true. The core's
// inspectDebug returns an owned optional `tiaWrites` array (up to 32 {address,register,
// value,clock}); existing samples (frame, debug, play state) carry it unchanged, with no
// extra run messages. After a successful restore the core has cleared history, so it is [].
import {createAtari2600Core} from './atari2600-core.mjs';
let core = null;
let playSlot = null, playToken = 0;
let armedWatches = [];
const debugAddress = value => Number.isInteger(value) && value >= 0x80 && value <= 0xf0;
const watchList = value => Array.isArray(value) && value.length <= 8 && new Set(value).size === value.length &&
  value.every(address => Number.isInteger(address) && address >= 0x80 && address <= 0xff);
const extras = stop => ({...(Array.isArray(stop?.watches) && stop.watches.length ? {watches: stop.watches.map(({address, before, after}) => ({address, before, after}))} : {}),
  ...(typeof stop?.detail === 'string' ? {detail: stop.detail} : {})});
function playState(message, restore) {
  const base = {id: message.id, generation: message.generation};
  try {
    if (!core) throw new Error('Atari 2600 cartridge has not been loaded.');
    if (core.playStateSupported !== true) throw new Error('This Atari 2600 core does not support play state.');
    let result, token;
    if (restore) {
      if (!playSlot || message.token !== playSlot.token) throw new Error('Atari 2600 play state token is not the saved state.');
      result = core.restorePlayState(playSlot.handle); token = playSlot.token;
    } else {
      playSlot = null;
      result = core.capturePlayState(); token = ++playToken;
      playSlot = {token, handle: result.handle};
    }
    const rgba = result.rgba instanceof Uint8ClampedArray ? result.rgba.slice() : result.rgba;
    const debug = core.debugSupported ? {...core.inspectDebug(message.address ?? 0x80), reason: 'inspect'} : undefined;
    self.postMessage({type: restore ? 'playStateRestored' : 'playStateCaptured', ...base, token, frames: result.frames,
      scanlines: result.scanlines, rgba, playStateSupported: true, ...(debug ? {debug} : {})}, rgba instanceof Uint8ClampedArray ? [rgba.buffer] : []);
  } catch (error) {
    if (!restore) playSlot = null;
    self.postMessage({type: 'playStateError', ...base, error: String(error.message || error).slice(0, 300)});
  }
}
self.onmessage = event => {
  const message = event.data;
  try {
    if (!message || typeof message !== 'object') throw new Error('Invalid Atari 2600 worker message.');
    if (message.type === 'load') {
      core?.dispose(); core = null; playSlot = null; armedWatches = [];
      const bankedBoard = ['f8', 'f6', 'f4'].includes(String(message.board).toLowerCase());
      core = createAtari2600Core(message.program, {board:message.board}, {audio:message.audio === true, tiaActivity:true, ...(bankedBoard ? {bankedCalls:true} : {})});
      const advanced = core.debugSupported === true;
      const calls = advanced && core.debugCallsSupported === true;
      const banked = advanced && bankedBoard;
      self.postMessage({type: 'ready', debugSupported: core.debugSupported,
        ...(advanced ? {debugTiaActivitySupported: true} : {}),
        ...(banked ? {debugBankSupported: true} : {}),
        ...(banked && core.debugCallsSupported === true ? {debugBankedCallsSupported: true} : {}),
        ...(advanced ? {debugOverSupported: calls && typeof core.stepOverDebug === 'function', debugOutSupported: calls && typeof core.stepOutDebug === 'function',
          debugWatchSupported: typeof core.setDebugWatches === 'function'} : {}), ...(core.playStateSupported !== undefined ? {playStateSupported: core.playStateSupported === true} : {}), ...(core.audioSupported ? {audioSupported:true, audioSampleRate:core.audioSampleRate} : {})});
    } else if (message.type === 'capturePlayState' || message.type === 'restorePlayState') {
      playState(message, message.type === 'restorePlayState');
    } else if (message.type === 'frame') {
      if (!core) throw new Error('Atari 2600 cartridge has not been loaded.');
      if (core.debugSupported) core.setDebugBreakpoints(message.breakpoints || []);
      const before = core.frames;
      const result = core.frame(message.count, {audio: message.audio === true});
      const debug = result.debug && {...core.inspectDebug(message.address ?? 0x80), reason:result.debug.reason, ...extras(result.debug)};
      const rgba = !debug || result.frames > before ? result.rgba : null;
      // Fresh audio only from completed game frames; never with a debugger stop.
      const audio = !debug && result.audio ? result.audio.samples : undefined;
      const transfer = [...(rgba ? [rgba.buffer] : []), ...(audio ? [audio.buffer] : [])];
      self.postMessage({type:'frame', id:message.id, frames:result.frames, rgba, debug, ...(audio ? {audio, sampleRate:result.audio.sampleRate} : {})}, transfer);
    } else if (message.type === 'resume-debug') {
      if (!core) throw new Error('Atari 2600 cartridge has not been loaded.');
      core.resumeDebug();
    } else if (message.type === 'debug') {
      if (!core) throw new Error('Atari 2600 cartridge has not been loaded.');
      const mode=message.mode;
      if (!['pause','step','over','out','inspect','watch'].includes(mode)) throw new Error('Unknown Atari 2600 debug command.');
      if (!debugAddress(message.address)) throw new Error('Invalid Atari 2600 debug address.');
      // Raw over/out is gated on the core's debugCallsSupported flag. The protocol has no
      // recoverable reply, so an unsupported request is ignored and the guest is kept.
      if ((mode==='over' || mode==='out') && core.debugCallsSupported!==true) return;
      if ((mode==='over' && typeof core.stepOverDebug!=='function') || (mode==='out' && typeof core.stepOutDebug!=='function') ||
          (mode==='watch' && typeof core.setDebugWatches!=='function')) throw new Error('This Atari 2600 core does not support that debug command.');
      const before=core.frames;
      if (mode==='watch') {
        if (!watchList(message.watches)) throw new Error('Use up to 8 distinct RIOT RAM addresses from $80 to $FF.');
        const same=message.watches.length===armedWatches.length && message.watches.every((address,i)=>address===armedWatches[i]);
        if (!same) { core.setDebugWatches(message.watches); armedWatches=message.watches.slice(); }
      }
      const stop=mode==='pause'?core.pauseDebug():mode==='step'?core.stepDebug():mode==='over'?core.stepOverDebug():mode==='out'?core.stepOutDebug():null;
      const sample={...core.inspectDebug(message.address),reason:stop?.reason || 'inspect',...extras(stop)};
      const rgba=core.frames!==before ? core.currentFrame().rgba : null;
      self.postMessage({type:'debug',id:message.id,frames:core.frames,debug:sample,rgba},rgba?[rgba.buffer]:[]);
    } else if (message.type === 'key') {
      if (!core) throw new Error('Atari 2600 cartridge has not been loaded.');
      core.key(message.code, message.down);
    } else if (message.type === 'release') {
      core?.releaseKeys();
    } else throw new Error('Unknown Atari 2600 worker command.');
  } catch (error) {
    core?.dispose(); core = null; playSlot = null; armedWatches = [];
    self.postMessage({type: 'error', error: String(error.message || error).slice(0, 1000)});
  }
};
