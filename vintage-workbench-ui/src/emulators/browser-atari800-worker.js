// Disposable worker owns every CPU cycle. Load, input and frames are serialized
// so keys arriving during asynchronous WASM startup cannot race initialization.
import {createAtari800Machine} from './atari800-machine.mjs';
let core = null, queue = Promise.resolve();
// The native handle never leaves this worker. One slot; the app sees only a token.
// The counter is monotonic for the worker instance and survives reloads.
let slot = null, tokenCounter = 0;
const playSupported = () => core?.playStateSupported === true;
const playError = (id, error) => self.postMessage({type: 'playStateError', id, error: String(error?.message || error).slice(0, 300)});
async function dispatch(message) {
  try {
    if (!message || typeof message !== 'object') throw new Error('Invalid Atari800 worker message.');
    if (message.type === 'capturePlayState' || message.type === 'restorePlayState') {
      // Local snapshot failures are reported on their own channel and never take
      // the fatal disk-recovery path below.
      try {
        if (!Number.isSafeInteger(message.id) || message.id < 1) throw new Error('Invalid Atari800 play-state request id.');
        if (!core) throw new Error('Atari800 machine has not been started.');
        if (!playSupported()) throw new Error('Atari800 play state is not supported for this machine.');
        if (message.type === 'capturePlayState') {
          const handle = core.capturePlayState();
          slot = {handle, token: ++tokenCounter, frames: core.inspect().frames};
          self.postMessage({type: 'playStateCaptured', id: message.id, token: slot.token, frames: slot.frames});
        } else {
          if (!slot || message.token !== slot.token) throw new Error('Atari800 play state is no longer available.');
          const result = core.restorePlayState(slot.handle);
          self.postMessage({type: 'playStateRestored', id: message.id, token: slot.token, frames: result.frames, rgba: result.rgba}, [result.rgba.buffer]);
        }
      } catch (error) {
        playError(message.id, error);
      }
      return;
    }
    if (message.type === 'load') {
      core?.dispose(); core = null; slot = null;
      core = await createAtari800Machine(message.program, {filename: message.filename, inputMode: message.inputMode, diskWritable: message.diskWritable, basicEnabled: message.basicEnabled});
      self.postMessage({type: 'ready', disk: core.diskInfo(), playStateSupported: playSupported()});
    } else if (message.type === 'diskSnapshot' || message.type === 'mountDisk') {
      if (!core) throw new Error('Atari800 machine has not been started.');
      if (!Number.isSafeInteger(message.id) || message.id < 1) throw new Error('Invalid Atari800 disk request id.');
      // Validation and disk-copy failures leave the running machine available so
      // a quota/input mistake cannot destroy an otherwise recoverable disk.
      try {
        if (message.type === 'mountDisk') slot = null;
        const disk=message.type==='diskSnapshot'?core.captureDisk():core.mountDisk(message.program,{writable:message.writable,boot:message.boot,basicEnabled:message.basicEnabled});
        self.postMessage({type:message.type==='diskSnapshot'?'diskSnapshot':'diskMounted',id:message.id,disk,playStateSupported:playSupported()},disk?[disk.bytes.buffer]:[]);
      } catch(error) {
        self.postMessage({type:'diskError',id:message.id,error:String(error.message||error).slice(0,1000),playStateSupported:playSupported()});
      }
    } else if (message.type === 'warmReset') {
      if (!core) throw new Error('Atari800 machine has not been started.');
      if (!Number.isSafeInteger(message.id) || message.id < 1) throw new Error('Invalid Atari800 reset request id.');
      slot = null;
      core.warmReset();
      self.postMessage({type: 'warmResetDone', id: message.id, playStateSupported: playSupported()});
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
    // A CPU error must not silently destroy a writable mounted disk. Capture its
    // current bytes before shutdown when the core is still responsive.
    let disk=null;
    try{disk=error?.disk||core?.captureDisk()||null;}catch{/* Worker crashes/timeouts cannot guarantee recovery. */}
    core?.dispose(); core = null; slot = null;
    self.postMessage({type: 'error', error: String(error.message || error).slice(0, 1000),disk},disk?[disk.bytes.buffer]:[]);
  }
}
self.onmessage = event => { queue = queue.then(() => dispatch(event.data)); };
