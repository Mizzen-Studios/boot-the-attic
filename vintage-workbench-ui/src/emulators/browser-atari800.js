// Browser-local genuine Atari800 adapter with bundled replacement OS/BASIC. All CPU work runs in a disposable
// Worker so Stop and watchdogs remain available even for a stalled program.
// Only constants/validation are imported here; the core is loaded in the Worker.
import {ATARI800_WIDTH as WIDTH, ATARI800_HEIGHT as HEIGHT, ATARI800_FRAMERATE, ATARI800_KEYS} from './atari800-format.mjs';
import {ATARI800_MACHINE_KEYS, ATARI800_MAX_ATR_BYTES, validateAtari800Media} from './atari800-media.mjs';
import {createAtari800Audio} from './atari800-audio.mjs';
export {validateAtari800Media} from './atari800-media.mjs';
export {validateAtari800XEX} from './atari800-format.mjs';
const JOYSTICK_KEYS = Object.freeze({...ATARI800_KEYS, F2: true, F3: true, F4: true, F7: true});

export function createBrowserAtari800Adapter({onFrame = () => {}, onStatus = () => {}, onOutput = () => {},
  workerFactory = () => new Worker(new URL('./browser-atari800-worker.js', import.meta.url), {type: 'module'}),
  debugWorkerFactory = () => new Worker(new URL('./browser-atari800-debug-worker.js', import.meta.url), {type: 'module'}),
  audioFactory = () => createAtari800Audio(),
  createCanvas = () => document.createElement('canvas'),
  requestFrame = callback => requestAnimationFrame(callback), cancelFrame = id => cancelAnimationFrame(id),
  setTimer = (callback, ms) => setTimeout(callback, ms), clearTimer = id => clearTimeout(id),
} = {}) {
  let status = {state: 'idle', frames: 0, width: WIDTH, height: HEIGHT, muted: true, inputMode: 'joystick'};
  let generation = 0, resource = null, raf = null, timer = null, lastTime = null, debt = 0;
  let audioIntent = 0, frameId = 0, pendingFrame = null, pendingStart = null;
  let debugAction=null, stepBudget=0, watches=[];
  const STEPPING=['step','over','out'], ADVANCED_REASONS=['over','return','untracked','limit'], ADVANCED_FRAMES=32;
  let diskId = 0, pendingDisk = null, recoveryDisk = null;
  /** @type {{id:number, resolve:(value:boolean)=>void, timer:ReturnType<typeof setTimeout>}|null} */
  let pendingReset = null;
  let resetId = 0, retiredResetId = 0;
  const retiredDiskIds = new Set();
  // Play State: opaque handles map to adapter-private records. Only the latest capture is valid.
  /** @type {{id:number, kind:'capture'|'restore', frames:number, record?:{generation:number, owner:object, token:number, frames:number}, owner:object, resolve:(value:object|boolean)=>void, reject:(reason:Error)=>void, timer:ReturnType<typeof setTimeout>}|null} */
  let pendingPlay = null;
  /** @type {{generation:number, owner:object, token:number, frames:number}|null} */
  let playSlot = null;
  let playId = 0;
  const playHandles = new WeakMap(), retiredPlayIds = new Set();
  const PLAY_TIMEOUT_MS = 5000;
  const cancelled = () => Object.assign(new Error('Atari800 disk request cancelled because the runtime changed.'), {name: 'AbortError'});
  const settleDisk = (error, disk) => {
    const pending = pendingDisk; pendingDisk = null;
    if (!pending) return;
    clearTimer(pending.timer);
    retiredDiskIds.add(pending.id);
    if (retiredDiskIds.size > 128) retiredDiskIds.delete(retiredDiskIds.values().next().value);
    if (error) pending.reject(error); else pending.resolve(disk);
  };
  // Live SIO formats can produce geometry outside the import/storage contract.
  // Recovery/export preserve exact bounded bytes rather than revalidating imports.
  const validDiskSnapshot = disk => disk && disk.bytes instanceof Uint8Array && disk.bytes.length >= 16 && disk.bytes.length <= ATARI800_MAX_ATR_BYTES && typeof disk.writable === 'boolean' && (disk.byteLength === undefined || disk.byteLength === disk.bytes.length);
  const held = new Set();
  const safe = (callback, value) => { try { callback(value); } catch { /* Consumer exceptions cannot leak workers. */ } };
  const update = (state, error) => {
    status = {...status, state};
    if (status.playStateSupported !== undefined) status.playStateBusy = status.playStateSupported === true && state === 'paused' && !!(pendingPlay || pendingFrame);
    if (error) status.error = String(error.message || error); else delete status.error;
    safe(onStatus, {...status});
  };
  const cancelWatchdog = () => { if (timer !== null) clearTimer(timer); timer = null; };
  const release = () => {
    audioIntent++; held.clear(); resource?.audio?.silence();
    if (resource) resource.worker.postMessage({type: 'release'});
  };
  /** @param {boolean} completed */
  const settleReset = completed => {
    const pending = pendingReset; pendingReset = null;
    if (pending) {
      retiredResetId = pending.id;
      clearTimer(pending.timer); pending.resolve(completed);
    }
  };
  const settlePlay = (error, value) => {
    const pending = pendingPlay; pendingPlay = null;
    if (!pending) return;
    clearTimer(pending.timer);
    retiredPlayIds.add(pending.id);
    if (retiredPlayIds.size > 128) retiredPlayIds.delete(retiredPlayIds.values().next().value);
    if (error) pending.reject(error); else pending.resolve(value);
  };
  // Normal play (XEX-only, or XEX/ATR with a mounted disk) may be snapshot-eligible, but only when the
  // worker confirms it. The debugger never is. Disk bytes never cross to the UI; only size/writable do.
  const playEligible = () => !!resource && !status.debugSupported;
  const playDisk = value => {
    if (!value || typeof value !== 'object' || Array.isArray(value) || 'bytes' in value || !Number.isSafeInteger(value.byteLength) ||
        value.byteLength < 16 || value.byteLength > ATARI800_MAX_ATR_BYTES || typeof value.writable !== 'boolean')
      throw new Error('Invalid Atari800 play state disk metadata.');
    return {byteLength: value.byteLength, writable: value.writable};
  };
  const sameDisk = (a, b) => a === b || (!!a && !!b && a.byteLength === b.byteLength && a.writable === b.writable);
  const applyPlaySupport = value => {
    if (value !== undefined && typeof value !== 'boolean') throw new Error('Invalid Atari800 play state support flag.');
    status.playStateSupported = value === true && playEligible();
  };
  // A media attempt or reset makes any saved state unusable; support returns only from a later worker reply.
  const invalidatePlay = () => {
    playSlot = null;
    if (status.playStateSupported !== undefined) status.playStateSupported = false;
  };
  const cleanup = () => {
    settlePlay(cancelled()); playSlot = null; retiredPlayIds.clear();
    delete status.playStateSupported; delete status.playStateBusy;
    debugAction=null;stepBudget=0;watches=[];delete status.debugWatchesSupported;delete status.debugAdvancedSupported;status.debugSupported=false;status.debugBusy=false;status.debug=null;
    audioIntent++; status.muted = true;
    settleDisk(cancelled()); retiredDiskIds.clear();
    settleReset(false);
    if (raf !== null) cancelFrame(raf);
    raf = null; lastTime = null; debt = 0; pendingFrame = null;
    cancelWatchdog(); held.clear();
    const old = resource; resource = null;
    if (old) {
      old.worker.onmessage = old.worker.onerror = old.worker.onmessageerror = null;
      old.worker.terminate();
      old.audio?.dispose();
    }
  };
  const settleStart = error => {
    const pending = pendingStart; pendingStart = null;
    if (pending) { if (error) pending.reject(error); else pending.resolve(); }
  };
  const fail = error => {
    settlePlay(error);
    if (status.disk?.writable && !recoveryDisk && !/unsaved disk writes may be lost/.test(error.message)) error = new Error(`${error.message || error} Runtime recovery is unavailable; unsaved disk writes may be lost.`);
    cleanup(); settleStart(error); update('error', error);
  };
  const armWatchdog = (token, ms, message) => {
    cancelWatchdog(); timer = setTimer(() => {
      timer = null;
      if (token === generation) fail(new Error(message));
    }, ms);
  };
  const schedule = token => {
    if (raf === null && resource && token === generation && status.state === 'running' && !pendingDisk && !pendingReset) raf = requestFrame(time => tick(time, token));
  };
  function tick(time, token) {
    raf = null;
    if (token !== generation || status.state !== 'running' || !resource || pendingFrame !== null || pendingReset) return;
    try {
      if (!Number.isFinite(time)) throw new Error('Invalid Atari800 animation timestamp.');
      debt = Math.min(3, debt + (lastTime === null ? 1 : Math.max(0, time - lastTime) * ATARI800_FRAMERATE / 1000));
      lastTime = time;
      const count = Math.floor(debt + 1e-8);
      if (!count) { schedule(token); return; }
      debt -= count;
      pendingFrame = {id: ++frameId, count, audioIntent, discard: false};
      armWatchdog(token, 2000, 'Atari800 frame timed out; the runtime worker was stopped.');
      resource.worker.postMessage({type: 'frame', id: pendingFrame.id, count});
    } catch (error) { if (token === generation) fail(error); }
  }
  async function start({program, filename, inputMode = 'joystick', diskWritable = false, basicEnabled = false, debug = false} = {}) {
    const token = ++generation;
    cleanup(); recoveryDisk = null; settleStart(); status.disk = null; status.frames = 0; update('loading');
    // A consumer may synchronously Stop or start another XEX from onStatus.
    if (token !== generation || status.state !== 'loading') return;
    try {
      if (!['joystick', 'keyboard'].includes(inputMode)) throw new TypeError('Atari800 input mode must be joystick or keyboard.');
      if (typeof diskWritable !== 'boolean' || typeof basicEnabled !== 'boolean') throw new TypeError('Atari800 disk/BASIC options must be booleans.');
      status.inputMode = inputMode;
      const format = filename?.split('.').at(-1).toLowerCase();
      const bytes = program === undefined ? undefined : new Uint8Array(validateAtari800Media(program, {format}));
      if(debug&&(format!=='xex'||!bytes))throw new Error('Atari800 source debugging requires an XEX build.');
      status.debugSupported=debug;status.debugBusy=debug;
      if (format === 'atr') status.disk = {byteLength: bytes.length, writable: diskWritable && bytes[15] === 0};
      const canvas = createCanvas(); canvas.width = WIDTH; canvas.height = HEIGHT;
      const context = canvas.getContext('2d');
      if (!context) throw new Error('Canvas2D is unavailable.');
      const image = context.createImageData(WIDTH, HEIGHT);
      const worker = debug ? debugWorkerFactory() : workerFactory();
      resource = {worker, canvas, context, image, xex: format === 'xex' && !!bytes && !debug, paintedFrames: -1, playToken: 0};
      const ready = new Promise((resolve, reject) => { pendingStart = {resolve, reject}; });
      // Observe synchronous postMessage failures as well as asynchronous startup.
      ready.catch(() => {});
      worker.onmessage = event => {
        if (token !== generation || !resource) return;
        try {
          const message = event.data;
          if (message?.type === 'diskSnapshot' || message?.type === 'diskMounted' || message?.type === 'diskError') {
            if (retiredDiskIds.has(message.id)) return;
            if (!pendingDisk || message.id !== pendingDisk.id) throw new Error('Unexpected Atari800 disk response.');
            const owner = resource;
            if (message.type === 'diskError') {
              settleDisk(new Error(String(message.error || 'Atari800 disk request failed.'))); applyPlaySupport(message.playStateSupported); update(status.state);
              if (token === generation && resource === owner) schedule(token);
              return;
            }
            if (message.type !== pendingDisk.reply) throw new Error('Invalid Atari800 disk response type.');
            const disk = message.disk;
            if (disk !== null && !validDiskSnapshot(disk)) throw new Error('Invalid Atari800 disk snapshot.');
            status.disk = disk && {byteLength: disk.bytes.length, writable: disk.writable};
            applyPlaySupport(message.playStateSupported);
            settleDisk(null, disk && {bytes: new Uint8Array(disk.bytes), writable: disk.writable});
            // Publish so consumers see the media change and any disabled play state capability.
            update(status.state);
            if (token === generation && resource === owner) schedule(token);
            return;
          }
          if (message?.type === 'warmResetDone') {
            if (Number.isSafeInteger(message.id) && message.id > 0 && message.id <= retiredResetId) return;
            if (!pendingReset || message.id !== pendingReset.id) throw new Error('Unexpected Atari800 warm reset response.');
            applyPlaySupport(message.playStateSupported);
            const owner = resource;
            settleReset(true); update(status.state);
            if (token === generation && resource === owner) schedule(token);
            return;
          }
          if (message?.type === 'playStateCaptured' || message?.type === 'playStateRestored' || message?.type === 'playStateError') {
            if (Number.isSafeInteger(message.id) && retiredPlayIds.has(message.id)) return;
            const op = pendingPlay;
            if (!op || message.id !== op.id || op.owner !== resource || status.state !== 'paused' || pendingFrame || pendingDisk || pendingReset)
              throw new Error('Unexpected Atari800 play state response.');
            if (message.type === 'playStateError') {
              const reason = String(message.error || 'Atari800 play state operation failed.').slice(0, 300);
              // Only an explicit recoverable 103/106 with the slot retained keeps the paused runtime and old slot.
              if (message.recoverable === true && (message.coreCode === 103 || message.coreCode === 106) && message.slotRetained === true &&
                  (op.kind === 'capture' || op.record === playSlot)) {
                settlePlay(new Error(reason)); update('paused'); return;
              }
              // 105 (lost D1 mount) is only handled by the worker's fatal error message carrying recovered bytes.
              if (message.coreCode === 105) { op.fatalPending = true; return; }
              // A failed restore may leave the machine out of step with the screen: stop rather than allow resume.
              if (op.kind === 'restore') throw new Error(`Atari800 play state restore failed; the runtime was stopped. ${reason}`);
              // The worker slot is ambiguous after a failed capture: drop the saved state.
              playSlot = null;
              settlePlay(new Error(reason)); update('paused'); return;
            }
            if (message.type !== (op.kind === 'capture' ? 'playStateCaptured' : 'playStateRestored')) throw new Error('Invalid Atari800 play state response type.');
            if (!playEligible() || !status.playStateSupported || !Number.isSafeInteger(message.token) || message.token < 1 ||
                !Number.isSafeInteger(message.frames) || message.frames < 0 || message.frames !== op.frames)
              throw new Error('Invalid Atari800 play state response.');
            if (op.kind === 'capture') {
              if (status.frames !== op.frames || resource.paintedFrames !== op.frames) throw new Error('Atari800 play state capture lost frame synchronization.');
              // Each capture must carry a strictly newer token than any this worker has issued.
              if (message.token <= resource.playToken) throw new Error('Atari800 reused a previous play state token.');
              resource.playToken = message.token;
              const handle = Object.freeze(Object.create(null));
              const disk = message.disk !== undefined && message.disk !== null ? playDisk(message.disk) : status.disk ? {...status.disk} : null;
              if (disk && !status.disk) throw new Error('Invalid Atari800 play state disk metadata.');
              const record = {generation: token, owner: resource, token: message.token, frames: message.frames, disk};
              playHandles.set(handle, record); playSlot = record;
              settlePlay(null, handle); update('paused'); return;
            }
            if (message.token !== op.record.token || op.record !== playSlot) throw new Error('Atari800 restored an unexpected play state.');
            if (!(message.rgba instanceof Uint8ClampedArray) || message.rgba.length !== WIDTH * HEIGHT * 4) throw new Error('Invalid Atari800 restored RGBA frame buffer.');
            // Validate any restored disk metadata before mutating anything, then apply it with the frame.
            let restoredDisk = null;
            if (message.disk !== undefined && message.disk !== null) {
              restoredDisk = playDisk(message.disk);
              if (!status.disk || !sameDisk(restoredDisk, op.record.disk)) throw new Error('Atari800 restored disk metadata does not match the saved state.');
            }
            const current = resource;
            current.audio?.silence(); held.clear();
            if (restoredDisk) status.disk = restoredDisk;
            current.image.data.set(message.rgba);
            current.context.putImageData(current.image, 0, 0);
            current.paintedFrames = message.frames;
            status.frames = message.frames; lastTime = null; debt = 0;
            settlePlay(null, true);
            safe(onFrame, current.canvas);
            // onFrame may synchronously Stop or restart; never touch newer state.
            if (token === generation && resource === current && status.state === 'paused') update('paused');
            return;
          }
          if (message?.type === 'error') {
            if (validDiskSnapshot(message.disk)) {
              recoveryDisk = {bytes: new Uint8Array(message.disk.bytes), writable: message.disk.writable};
            }
            throw new Error(String(message.error || 'Atari800 worker failed.') + (recoveryDisk ? ' Current ATR recovered; export or save it before stopping.' : status.disk?.writable ? ' Runtime recovery is unavailable; unsaved disk writes may be lost.' : ''));
          }
          if (message?.type === 'ready') {
            if (status.state !== 'loading' || !pendingStart) throw new Error('Unexpected Atari800 worker startup message.');
            if (message.disk !== undefined && message.disk !== null && (typeof message.disk.writable !== 'boolean' || !Number.isSafeInteger(message.disk.byteLength))) throw new Error('Invalid Atari800 disk metadata.');
            status.disk = message.disk ? {...message.disk} : null;
            applyPlaySupport(message.playStateSupported);
            if(message.debugWatchesSupported!==undefined&&typeof message.debugWatchesSupported!=='boolean')throw new Error('Invalid Atari800 debug watch support flag.');
            // Only source-debug sessions expose the flag; normal play and legacy workers never gain it.
            if(debug&&message.debugWatchesSupported!==undefined)status.debugWatchesSupported=message.debugWatchesSupported;
            if(message.debugAdvancedSupported!==undefined&&typeof message.debugAdvancedSupported!=='boolean')throw new Error('Invalid Atari800 debug advanced support flag.');
            // Source-debug sessions only; normal play and legacy workers never advertise advanced stepping.
            if(debug&&message.debugAdvancedSupported!==undefined)status.debugAdvancedSupported=message.debugAdvancedSupported;
            cancelWatchdog(); if(!debug)settleStart(); update('running');
            if (token !== generation || status.state !== 'running') return;
            safe(onOutput, `${filename || (bytes ? 'Native XEX' : 'Replacement BASIC')}: running locally in Atari800 7.2.1 (GPL-2.0-or-later), with Altirra replacement OS/BASIC. POKEY audio muted. Browser and general-game compatibility acceptance remains unverified.`);
            if(debug)tick(0,token);else schedule(token);
          } else if (debug&&message?.type==='debug') {
            if(!pendingFrame)throw new Error('Unexpected Atari800 debugger stop.');
            const sample=message.debug;
            if(!validSample(sample))throw new Error('Invalid Atari800 debugger sample.');
            if(raf!==null)cancelFrame(raf);
            raf=null;lastTime=null;debt=0;
            // A watch install settles only on its own paused reply: an inspect stop, or a native stop carrying a hit.
            if(debugAction==='watches'&&(!Array.isArray(sample.watchValues)||(sample.reason!=='inspect'&&sample.watchHit===undefined)))
              throw new Error('Atari800 debugger did not acknowledge the watch list.');
            cancelWatchdog();debugAction=null;
            status.debug=sample;status.debugBusy=false;
            if(status.state!=='paused')release();
            settleStart();update('paused');
          } else if (message?.type === 'frame') {
            if (!pendingFrame || message.id !== pendingFrame.id) throw new Error('Unexpected Atari800 worker frame.');
            if (!Number.isSafeInteger(message.frames) || message.frames !== status.frames + pendingFrame.count) throw new Error('Invalid Atari800 frame count.');
            if (!(message.rgba instanceof Uint8ClampedArray) || message.rgba.length !== WIDTH * HEIGHT * 4) throw new Error('Invalid Atari800 RGBA frame buffer.');
            if (message.audio !== undefined && (!(message.audio instanceof Float32Array) || message.audio.length > 4096 || message.sampleRate !== 44100 || message.audio.some(value => !Number.isFinite(value) || Math.abs(value) > 1))) throw new Error('Invalid Atari800 audio frame.');
            // Legacy workers omit the flag and leave support unchanged; a present flag is validated and applied.
            const hasSupport = message.playStateSupported !== undefined;
            if (hasSupport) applyPlaySupport(message.playStateSupported);
            const completed = pendingFrame;
            cancelWatchdog(); pendingFrame = null; status.frames = message.frames;
            // An ordinary frame started before eligibility may be observed after Pause once support flips true.
            // Paint it silently so the screenshot and counter match for Play State capture.
            const paintPaused = hasSupport && status.playStateSupported === true && !status.debugSupported;
            if (!completed.discard && (status.state === 'running' || (status.state === 'paused' && (completed.drain || paintPaused)))) {
              // A drained or newly eligible paused frame finishes silently so the picture matches the counter.
              const wasRunning = status.state === 'running';
              if (!wasRunning) resource.audio?.silence();
              if (wasRunning && !status.muted && completed.audioIntent === audioIntent && message.audio) resource.audio?.play(message.audio, message.sampleRate);
              const current = resource;
              resource.image.data.set(message.rgba);
              resource.context.putImageData(resource.image, 0, 0);
              resource.paintedFrames = message.frames;
              safe(onFrame, resource.canvas);
              if (token !== generation || resource !== current) return;
              if (status.state === 'running') safe(onStatus, {...status});
              else if (status.state === 'paused') { update('paused'); return; }
            } else if (status.state === 'paused' && status.playStateSupported !== undefined) update('paused');
            // Each open-frame continuation is one frame at a time (tick never overlaps a pending frame).
            if(STEPPING.includes(debugAction)&&--stepBudget<=0)throw new Error(debugAction==='step'?'Atari800 did not retire another instruction within the step limit.':`Atari800 did not finish the ${debugAction} command within the frame limit.`);
            schedule(token);
          } else throw new Error('Invalid Atari800 worker response.');
        } catch (error) { if (token === generation) fail(error); }
      };
      worker.onerror = event => {
        if (token !== generation) return;
        event.preventDefault?.();
        fail(new Error(event.message || 'The local Atari800 worker could not be loaded.'));
      };
      worker.onmessageerror = () => { if (token === generation) fail(new Error('The Atari800 worker returned unreadable data.')); };
      armWatchdog(token, 10000, 'Atari800 startup timed out; check that the local runtime files are available.');
      worker.postMessage({type: 'load', program: bytes, filename, inputMode, diskWritable, basicEnabled}, bytes ? [bytes.buffer] : []);
      await ready;
    } catch (error) {
      if (token === generation && status.state !== 'error') fail(error);
      if (token === generation) throw error;
    }
  }
  async function stop() {
    const token = ++generation;
    cleanup(); recoveryDisk = null; settleStart(); update('stopping');
    if (token === generation) update('idle');
  }
  function requestDisk(type, extra = {}) {
    if(status.debugSupported)return Promise.reject(new Error('Stop Atari800 debugging before mounting or saving a disk.'));
    if (!resource || !['running', 'paused'].includes(status.state)) return Promise.reject(new Error('Start the Atari800 before using its disk.'));
    if (pendingReset) return Promise.reject(new Error('Wait for Atari800 warm reset to finish before using the disk.'));
    if (pendingPlay) return Promise.reject(new Error('Wait for the Atari800 play state operation to finish before using the disk.'));
    if (pendingDisk) return Promise.reject(new Error('An Atari800 disk request is already in progress.'));
    const current = resource, token = generation, id = ++diskId;
    // Only a mutating mount invalidates saved play state; a read-only snapshot leaves it intact.
    if (type === 'mountDisk') invalidatePlay();
    if (raf !== null) cancelFrame(raf);
    raf = null;
    const promise = new Promise((resolve, reject) => {
      pendingDisk = {id, resolve, reject, reply: type === 'diskSnapshot' ? 'diskSnapshot' : 'diskMounted', timer: setTimer(() => {
        if (generation !== token || resource !== current || pendingDisk?.id !== id) return;
        retiredDiskIds.add(id);
        const error = new Error('Atari800 disk request timed out. The runtime is paused; retry capture before discarding any disk.');
        settleDisk(error);
        if (type === 'mountDisk') fail(error);
        else { if (raf !== null) cancelFrame(raf); raf = null; try { release(); update('paused'); } catch (failure) { fail(failure); } }
      }, 10000)};
      try { current.worker.postMessage({type, id, ...extra}); }
      catch (error) { settleDisk(error); schedule(token); }
    });
    // Publish only after the request is registered; onStatus may synchronously Stop or restart.
    if (type === 'mountDisk' && token === generation && resource === current) update(status.state);
    return promise;
  }
  const word=(value,max=0xffff)=>Number.isInteger(value)&&value>=0&&value<=max;
  function startPlay(kind, handle) {
    const current = resource, token = generation;
    if (!current || !status.playStateSupported || !playEligible() || status.state !== 'paused')
      return Promise.reject(new Error('Atari800 play state needs a paused normal-play XEX session that supports it.'));
    if (pendingFrame || pendingPlay || pendingDisk || pendingReset)
      return Promise.reject(new Error('Atari800 is busy; wait for the pending frame, reset or media operation to finish.'));
    let record, frames;
    if (kind === 'capture') {
      // The picture must be exactly the frame being saved; a discarded frame leaves them out of step.
      if (!(status.frames > 0) || current.paintedFrames !== status.frames)
        return Promise.reject(new Error('Atari800 has not displayed its current frame yet; resume briefly and pause again.'));
      frames = status.frames;
    } else {
      record = handle && typeof handle === 'object' ? playHandles.get(handle) : undefined;
      if (!record || record !== playSlot || record.generation !== token || record.owner !== current)
        return Promise.reject(new Error('Atari800 play state handle is not valid for this session.'));
      frames = record.frames;
    }
    return new Promise((resolve, reject) => {
      const id = ++playId;
      const timeout = setTimer(() => {
        if (generation !== token || resource !== current || pendingPlay?.id !== id) return;
        if (kind === 'restore' || pendingPlay.fatalPending) { fail(new Error('Atari800 play state restore timed out; the runtime was stopped.')); return; }
        // A lost capture leaves the worker slot unknown: drop the saved state and stay paused.
        playSlot = null;
        settlePlay(new Error('Atari800 play state capture timed out.'));
        update('paused');
      }, PLAY_TIMEOUT_MS);
      pendingPlay = {id, kind, frames, record, owner: current, resolve, reject, timer: timeout};
      try {
        current.worker.postMessage(kind === 'capture' ? {type: 'capturePlayState', id} : {type: 'restorePlayState', id, token: record.token});
        if (token === generation && resource === current) update('paused');
      } catch (error) { if (token === generation) fail(error); }
    });
  }
  const bytes=(list,min,max)=>Array.isArray(list)&&list.length>=min&&list.length<=max&&list.every(value=>word(value,255));
  const watchOk=value=>Number.isInteger(value)&&value>=0x2000&&value<=0xbfff;
  const plain=value=>!!value&&typeof value==='object'&&!Array.isArray(value);
  // Watch fields are checked against the list most recently sent to this worker; legacy samples omit them.
  const validWatch=value=>{
    const on=status.debugWatchesSupported===true, {watchValues,watchHit,watchStatus}=value;
    if(!on)return watchValues===undefined&&watchHit===undefined&&watchStatus===undefined&&value.reason!=='watch';
    if(watchValues!==undefined&&(!Array.isArray(watchValues)||watchValues.length!==watches.length||
      !watchValues.every((entry,index)=>plain(entry)&&entry.address===watches[index]&&word(entry.value,255))))return false;
    // Only numeric 2 (native rejection) is a valid watch status.
    if(watchStatus!==undefined&&watchStatus!==2)return false;
    if(watchHit===undefined)return value.reason!=='watch';
    // A hit may accompany the watch reason or a higher-priority pause/step/breakpoint stop.
    if(!['watch','pause','step','breakpoint',...(status.debugAdvancedSupported===true?ADVANCED_REASONS:[])].includes(value.reason)||!plain(watchHit)||!watches.includes(watchHit.address)||
      !word(watchHit.before,255)||!word(watchHit.after,255)||watchHit.before===watchHit.after||!Array.isArray(watchValues))return false;
    return watchValues.find(entry=>entry.address===watchHit.address)?.value===watchHit.after;
  };
  const validSample=value=>value&&word(value.pc)&&word(value.address,0xfff0)&&
    ['a','x','y','sp','flags'].every(key=>word(value[key],255))&&bytes(value.memory,16,16)&&
    bytes(value.instruction,1,3)&&value.atInstruction===true&&
    ['entry','pause','step','breakpoint','watch','inspect',...(status.debugAdvancedSupported===true?ADVANCED_REASONS:[])].includes(value.reason)&&
    (value.canStepOut===undefined||(status.debugAdvancedSupported===true&&typeof value.canStepOut==='boolean'))&&validWatch(value);
  function debugCommand(mode,address=status.debug?.address??0x4000){
    if(!resource||!status.debugSupported||status.debugBusy||!word(address))return false;
    const paused=status.state==='paused';
    const advanced=mode==='over'||mode==='out';
    if(advanced&&(status.debugAdvancedSupported!==true||!paused||(mode==='out'&&status.debug?.canStepOut!==true)))return false;
    if(mode==='pause'?status.state!=='running':!paused||!['step','resume','inspect','over','out'].includes(mode))return false;
    try {
      resource.worker.postMessage({type:'debugCommand',mode,address});
      debugAction=mode==='resume'?null:mode;
      status.debugBusy=mode!=='resume';
      if(mode==='step')stepBudget=12;
      if(advanced)stepBudget=ADVANCED_FRAMES;
      if(mode==='step'||mode==='resume'||advanced){
        status.debug=null;lastTime=null;debt=0;
        armWatchdog(generation,2000,'Atari800 debugger did not resume its suspended frame.');
        update('running');
      }else update(status.state);
      return true;
    }catch(error){fail(error);return false;}
  }
  return {
    start, stop, dispose: stop,debugCommand,
    setDebugBreakpoints(addresses){
      if(!resource||!status.debugSupported||!Array.isArray(addresses)||addresses.length>32||!addresses.every(value=>word(value)))return false;
      try{resource.worker.postMessage({type:'debugBreakpoints',addresses});return true;}
      catch(error){fail(error);return false;}
    },
    /** Replace the debugger watch list (max 8 distinct addresses in 2000-BFFF; [] clears). Paused only. */
    setDebugWatches(addresses){
      if(!resource||!status.debugSupported||status.debugWatchesSupported!==true||status.state!=='paused'||status.debugBusy||
        !Array.isArray(addresses)||addresses.length>8||!addresses.every(watchOk)||new Set(addresses).size!==addresses.length)return false;
      const list=[...addresses];
      // Pending is recorded before posting. The open frame stays suspended; only a matching paused sample settles it.
      const {watchStatus,watchHit,...rest}=status.debug||{};
      watches=list;debugAction='watches';status.debugBusy=true;
      if(status.debug)status.debug=rest;
      try{
        resource.worker.postMessage({type:'debugWatches',addresses:list});
        armWatchdog(generation,2000,'Atari800 debugger did not acknowledge the watch list.');
        update('paused');return true;
      }catch(error){fail(error);return false;}
    },
    /** @returns {Promise<boolean>} Whether the current worker acknowledged the warm start. */
    warmReset() {
      const current = resource, token = generation;
      if (!current || status.debugSupported || !['running', 'paused'].includes(status.state) || pendingDisk || pendingReset || pendingPlay) return Promise.resolve(false);
      return new Promise(resolve => {
        const id = ++resetId;
        invalidatePlay();
        pendingReset = {id, resolve, timer: setTimer(() => {
          if (token !== generation || resource !== current || pendingReset?.id !== id) return;
          settleReset(false);
          // Keep the only live writable ATR available for a capture retry.
          update('paused', new Error('Atari800 warm reset timed out. Save or export the mounted disk before stopping.'));
        }, 2500)};
        try {
          release();
          if (pendingFrame) pendingFrame.discard = true;
          if (raf !== null) cancelFrame(raf);
          raf = null; lastTime = null; debt = 0;
          current.worker.postMessage({type: 'warmReset', id});
        } catch (error) { fail(error); }
      });
    },
    captureDisk() { return recoveryDisk ? Promise.resolve({bytes: new Uint8Array(recoveryDisk.bytes), writable: recoveryDisk.writable}) : requestDisk('diskSnapshot'); },
    mountDisk(program, {writable = false, boot = false, basicEnabled = false} = {}) {
      if ([writable, boot, basicEnabled].some(value => typeof value !== 'boolean')) return Promise.reject(new TypeError('Atari800 disk options must be booleans.'));
      try { program = new Uint8Array(validateAtari800Media(program, {format: 'atr'})); }
      catch (error) { return Promise.reject(error); }
      return requestDisk('mountDisk', {program, writable, boot, basicEnabled});
    },
    async setMuted(muted = true) {
      if (typeof muted !== 'boolean') throw new TypeError('Atari800 mute expects a boolean.');
      const current = resource, token = generation, intent = ++audioIntent;
      if (!current || !['running', 'paused'].includes(status.state)) return false;
      if (muted) { current.audio?.silence(); status.muted = true; update(status.state); return true; }
      if (status.state !== 'running') return false;
      try {
        current.audio ||= audioFactory();
        await current.audio.resume();
        if (token !== generation || resource !== current || intent !== audioIntent || status.state !== 'running') return false;
        status.muted = false; update(status.state); return true;
      } catch (error) {
        if (token !== generation || resource !== current || intent !== audioIntent) return false;
        current.audio?.dispose(); current.audio = null; status.muted = true;
        safe(onOutput, `POKEY audio unavailable: ${error.message || error}`); update(status.state); return false;
      }
    },
    setInputMode(inputMode) {
      if (!['joystick', 'keyboard'].includes(inputMode)) throw new TypeError('Atari800 input mode must be joystick or keyboard.');
      if (!resource || !['running', 'paused'].includes(status.state) || pendingReset || pendingPlay) return false;
      try {
        release();
        resource.worker.postMessage({type: 'inputMode', inputMode});
        status.inputMode = inputMode; update(status.state); return true;
      } catch (error) { fail(error); return false; }
    },
    capturePlayState() { return startPlay('capture'); },
    restorePlayState(handle) { return startPlay('restore', handle); },
    get status() { return {...status, ...(status.disk ? {disk: {...status.disk}} : {})}; },
    releaseKeys() { try { release(); } catch (error) { fail(error); } },
    pause(paused = true) {
      if (typeof paused !== 'boolean') throw new TypeError('Atari800 pause expects a boolean.');
      if (!resource || !['running', 'paused'].includes(status.state)) return;
      if(status.debugSupported){debugCommand(paused?'pause':'resume');return;}
      // A snapshot request owns the paused machine until the worker answers.
      if (pendingPlay) return;
      try {
        if (paused) {
          release();
          // Supported sessions finish the in-flight frame silently so a later snapshot is not mislabeled.
          if (pendingFrame) { if (status.playStateSupported) pendingFrame.drain = true; else pendingFrame.discard = true; }
          if (raf !== null) cancelFrame(raf);
          raf = null; lastTime = null; debt = 0; update('paused');
        } else if (status.state === 'paused') {
          update('running'); if (pendingFrame === null) schedule(generation);
        }
      } catch (error) { fail(error); }
    },
    key(code, down) {
      if (typeof down !== 'boolean') throw new TypeError('Atari800 key expects a boolean state.');
      if (!Object.hasOwn(status.inputMode === 'keyboard' ? ATARI800_MACHINE_KEYS : JOYSTICK_KEYS, code) || !resource || status.state !== 'running' || pendingReset) return false;
      if (down === held.has(code)) return true;
      try {
        resource.worker.postMessage({type: 'key', code, down});
        if (down) held.add(code); else held.delete(code);
        return true;
      } catch (error) { fail(error); return false; }
    },
  };
}
