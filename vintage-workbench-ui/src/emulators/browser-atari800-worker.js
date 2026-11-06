// Disposable worker owns every CPU cycle. Load, input and frames are serialized
// so keys arriving during asynchronous WASM startup cannot race initialization.
import {createAtari800Machine} from './atari800-machine.mjs';
let core = null, queue = Promise.resolve();
async function dispatch(message) {
  try {
    if (!message || typeof message !== 'object') throw new Error('Invalid Atari800 worker message.');
    if (message.type === 'load') {
      core?.dispose(); core = null;
      core = await createAtari800Machine(message.program, {filename: message.filename, inputMode: message.inputMode});
      self.postMessage({type: 'ready'});
    } else if (message.type === 'frame') {
      if (!core) throw new Error('Atari800 machine has not been started.');
      const result = core.frame(message.count);
      self.postMessage({type: 'frame', id: message.id, ...result}, [result.rgba.buffer, result.audio.buffer]);
    } else if (message.type === 'key') {
      if (!core) throw new Error('Atari800 machine has not been started.');
      core.key(message.code, message.down);
    } else if (message.type === 'inputMode') {
      if (!core) throw new Error('Atari800 machine has not been started.');
      core.setInputMode(message.inputMode);
    } else if (message.type === 'release') core?.releaseKeys();
    else throw new Error('Unknown Atari800 worker command.');
  } catch (error) {
    core?.dispose(); core = null;
    self.postMessage({type: 'error', error: String(error.message || error).slice(0, 1000)});
  }
}
self.onmessage = event => { queue = queue.then(() => dispatch(event.data)); };
