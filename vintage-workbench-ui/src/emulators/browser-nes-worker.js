// No timers or animation loop live here. The owning adapter sends bounded work
// and terminates this disposable Worker if the core hangs or the user stops.
import {createNesCore} from './nes-core.mjs';
let core = null;
self.onmessage = event => {
  const message = event.data;
  try {
    if (!message || typeof message !== 'object') throw new Error('Invalid NES worker message.');
    if (message.type === 'load') {
      core?.dispose(); core = createNesCore(message.program);
      self.postMessage({type: 'ready'});
    } else if (message.type === 'frame') {
      if (!core) throw new Error('NES cartridge has not been loaded.');
      const result = core.frame(message.count);
      self.postMessage({type: 'frame', id: message.id, frames: result.frames, rgba: result.rgba, audio: result.audio, sampleRate: result.sampleRate}, [result.rgba.buffer, result.audio.buffer]);
    } else if (message.type === 'key') {
      if (!core) throw new Error('NES cartridge has not been loaded.');
      core.key(message.code, message.down);
    } else if (message.type === 'release') {
      core?.releaseKeys();
    } else throw new Error('Unknown NES worker command.');
  } catch (error) {
    core?.dispose(); core = null;
    self.postMessage({type: 'error', error: String(error.message || error).slice(0, 1000)});
  }
};
