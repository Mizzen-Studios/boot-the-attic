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
import {createAtari2600Core} from './atari2600-core.mjs';
let core = null;
let playSlot = null, playToken = 0;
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
      core?.dispose(); core = null; playSlot = null;
      core = createAtari2600Core(message.program, {board:message.board}, {audio:message.audio === true});
      self.postMessage({type: 'ready', debugSupported: core.debugSupported, ...(core.playStateSupported !== undefined ? {playStateSupported: core.playStateSupported === true} : {}), ...(core.audioSupported ? {audioSupported:true, audioSampleRate:core.audioSampleRate} : {})});
    } else if (message.type === 'capturePlayState' || message.type === 'restorePlayState') {
      playState(message, message.type === 'restorePlayState');
    } else if (message.type === 'frame') {
      if (!core) throw new Error('Atari 2600 cartridge has not been loaded.');
      if (core.debugSupported) core.setDebugBreakpoints(message.breakpoints || []);
      const before = core.frames;
      const result = core.frame(message.count, {audio: message.audio === true});
      const debug = result.debug && {...core.inspectDebug(message.address ?? 0x80), reason:result.debug.reason};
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
      const before=core.frames;
      const stop=message.mode==='pause'?core.pauseDebug():message.mode==='step'?core.stepDebug():null;
      if (!stop && message.mode!=='inspect') throw new Error('Unknown Atari 2600 debug command.');
      const sample={...core.inspectDebug(message.address),reason:stop?.reason || 'inspect'};
      const rgba=core.frames!==before ? core.currentFrame().rgba : null;
      self.postMessage({type:'debug',id:message.id,frames:core.frames,debug:sample,rgba},rgba?[rgba.buffer]:[]);
    } else if (message.type === 'key') {
      if (!core) throw new Error('Atari 2600 cartridge has not been loaded.');
      core.key(message.code, message.down);
    } else if (message.type === 'release') {
      core?.releaseKeys();
    } else throw new Error('Unknown Atari 2600 worker command.');
  } catch (error) {
    core?.dispose(); core = null; playSlot = null;
    self.postMessage({type: 'error', error: String(error.message || error).slice(0, 1000)});
  }
};
