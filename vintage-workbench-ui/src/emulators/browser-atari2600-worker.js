// No timers or animation loop live here. The owning adapter sends bounded work
// and terminates this disposable Worker if the core hangs or the user stops.
import {createAtari2600Core} from './atari2600-core.mjs';
let core = null;
self.onmessage = event => {
  const message = event.data;
  try {
    if (!message || typeof message !== 'object') throw new Error('Invalid Atari 2600 worker message.');
    if (message.type === 'load') {
      core?.dispose(); core = createAtari2600Core(message.program, {board:message.board});
      self.postMessage({type: 'ready'});
    } else if (message.type === 'frame') {
      if (!core) throw new Error('Atari 2600 cartridge has not been loaded.');
      const result = core.frame(message.count);
      self.postMessage({type: 'frame', id: message.id, frames: result.frames, rgba: result.rgba}, [result.rgba.buffer]);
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
