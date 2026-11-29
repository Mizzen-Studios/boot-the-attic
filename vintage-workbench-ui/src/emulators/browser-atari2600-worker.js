// No timers or animation loop live here. The owning adapter sends bounded work
// and terminates this disposable Worker if the core hangs or the user stops.
import {createAtari2600Core} from './atari2600-core.mjs';
let core = null;
self.onmessage = event => {
  const message = event.data;
  try {
    if (!message || typeof message !== 'object') throw new Error('Invalid Atari 2600 worker message.');
    if (message.type === 'load') {
      core?.dispose(); core = null;
      core = createAtari2600Core(message.program, {board:message.board}, {audio:message.audio === true});
      self.postMessage({type: 'ready', debugSupported: core.debugSupported, ...(core.audioSupported ? {audioSupported:true, audioSampleRate:core.audioSampleRate} : {})});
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
    core?.dispose(); core = null;
    self.postMessage({type: 'error', error: String(error.message || error).slice(0, 1000)});
  }
};
