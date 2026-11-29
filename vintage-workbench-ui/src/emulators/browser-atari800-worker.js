// Disposable worker owns every CPU cycle. Load, input and frames are serialized
// so keys arriving during asynchronous WASM startup cannot race initialization.
import {createAtari800Machine} from './atari800-machine.mjs';
let core = null, queue = Promise.resolve();
// The native handle never leaves this worker. One slot; the app sees only a token.
// The counter is monotonic for the worker instance and survives reloads.
let slot = null, tokenCounter = 0;
const playSupported = () => core?.playStateSupported === true;
const coreCodeOf = error => Number.isSafeInteger(error?.coreCode) ? error.coreCode : undefined;
const playError = (id, error, extra = {}) => self.postMessage({type: 'playStateError', id, error: String(error?.message || error).slice(0, 300), ...extra});
async function dispatch(message) {
  try {
    if (!message || typeof message !== 'object') throw new Error('Invalid Atari800 worker message.');
    if (message.type === 'capturePlayState' || message.type === 'restorePlayState') {
      // Local snapshot failures are reported on their own channel and never take
      // the fatal disk-recovery path below.
      // reachedCore stays false for worker-side preflight failures (bad id, no core,
      // temporarily unsupported, stale token); those never touch the saved slot.
      let reachedCore = false, diskKnown = false;
      const failedCore = core, failedSlot = slot;
      try {
        if (!Number.isSafeInteger(message.id) || message.id < 1) throw new Error('Invalid Atari800 play-state request id.');
        if (!core) throw new Error('Atari800 machine has not been started.');
        // Metadata only, never ATR bytes. A mounted disk must be known for the
        // recoverable tag; no-media machines keep the legacy non-recoverable path.
        try { diskKnown = !!core.diskInfo(); } catch { diskKnown = false; }
        if (message.type === 'capturePlayState') {
          // Capture keeps its support check; restore defers to the native result so a
          // temporary 106 is reported by the core instead of hidden by a JS preflight.
          if (!playSupported()) throw new Error('Atari800 play state is not supported for this machine.');
          reachedCore = true;
          const handle = core.capturePlayState();
          // Current metadata (including exact ATR byteLength, which a guest format can
          // change) is read after the capture. Never bytes; null when no disk is mounted.
          const disk = core.diskInfo() ?? null;
          slot = {handle, token: ++tokenCounter, frames: core.inspect().frames};
          self.postMessage({type: 'playStateCaptured', id: message.id, token: slot.token, frames: slot.frames, disk});
        } else {
          if (!slot || message.token !== slot.token) throw new Error('Atari800 play state is no longer available.');
          // The native transaction does its own byte-verified rollback.
          reachedCore = true;
          const result = core.restorePlayState(slot.handle);
          const disk = core.diskInfo(); // metadata only, never bytes
          self.postMessage({type: 'playStateRestored', id: message.id, token: slot.token, frames: result.frames, rgba: result.rgba, disk}, [result.rgba.buffer]);
        }
      } catch (error) {
        const coreCode = coreCodeOf(error);
        if (reachedCore && coreCode === 105) {
          // Fatal: the outer handler calls core.captureDisk() while the core is still
          // alive for the authoritative prior bytes, then disposes the core and drops
          // the slot (old memory sequestered). No frame or rgba is posted.
          throw error;
        }
        const live = core === failedCore && slot === failedSlot;
        const retained = !reachedCore ? live && !!slot
          : live && error?.playSlotRetained === true && !!slot;
        if (reachedCore && !retained && live) slot = null; // Native slot was lost with the failure.
        const extra = {slotRetained: retained};
        if (coreCode !== undefined) extra.coreCode = coreCode;
        if (reachedCore && (coreCode === 103 || coreCode === 106) && diskKnown && retained) extra.recoverable = true;
        playError(message.id, error, extra);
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
      self.postMessage({type: 'frame', id: message.id, ...result, playStateSupported: playSupported()}, [result.rgba.buffer, result.audio.buffer]);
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
