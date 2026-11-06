// Disposable worker owns every CPU cycle. Adapter bounds batches and watchdogs.
import {createC64Core} from './c64-core.mjs';
let core = null;
self.onmessage = async event => {
  const message = event.data;
  try {
    if (!message || typeof message !== 'object') throw new Error('Invalid C64 worker message.');
    if (message.type === 'load') {
      core?.dispose(); core = await createC64Core(message.program, {inputMode: message.inputMode, joystickPort: message.joystickPort});
      self.postMessage({type: 'ready'});
    } else if (message.type === 'frame') {
      if (!core) throw new Error('C64 PRG has not been loaded.');
      const result = core.frame(message.count);
      self.postMessage({type: 'frame', id: message.id, ...result}, [result.rgba.buffer, result.audio.buffer]);
    } else if (message.type === 'key') {
      if (!core) throw new Error('C64 PRG has not been loaded.');
      core.key(message.code, message.down);
    } else if (message.type === 'inputMode') {
      if (!core) throw new Error('C64 is not running.');
      core.setInputMode(message.inputMode);
    } else if (message.type === 'joystickPort') {
      if (!core) throw new Error('C64 is not running.');
      core.setJoystickPort(message.joystickPort);
    } else if (message.type === 'release') core?.releaseKeys();
    else throw new Error('Unknown C64 worker command.');
  } catch (error) {
    core?.dispose(); core = null;
    self.postMessage({type: 'error', error: String(error.message || error).slice(0, 1000)});
  }
};
