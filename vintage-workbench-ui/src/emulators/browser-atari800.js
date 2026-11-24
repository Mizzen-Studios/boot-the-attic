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
  let debugAction=null, stepBudget=0;
  let diskId = 0, pendingDisk = null, recoveryDisk = null;
  /** @type {{id:number, resolve:(value:boolean)=>void, timer:ReturnType<typeof setTimeout>}|null} */
  let pendingReset = null;
  let resetId = 0, retiredResetId = 0;
  const retiredDiskIds = new Set();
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
  const cleanup = () => {
    debugAction=null;stepBudget=0;status.debugSupported=false;status.debugBusy=false;status.debug=null;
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
      resource = {worker, canvas, context, image};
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
            if (message.type === 'diskError') { settleDisk(new Error(String(message.error || 'Atari800 disk request failed.'))); schedule(token); return; }
            if (message.type !== pendingDisk.reply) throw new Error('Invalid Atari800 disk response type.');
            const disk = message.disk;
            if (disk !== null && !validDiskSnapshot(disk)) throw new Error('Invalid Atari800 disk snapshot.');
            status.disk = disk && {byteLength: disk.bytes.length, writable: disk.writable};
            settleDisk(null, disk && {bytes: new Uint8Array(disk.bytes), writable: disk.writable}); schedule(token); return;
          }
          if (message?.type === 'warmResetDone') {
            if (Number.isSafeInteger(message.id) && message.id > 0 && message.id <= retiredResetId) return;
            if (!pendingReset || message.id !== pendingReset.id) throw new Error('Unexpected Atari800 warm reset response.');
            settleReset(true); schedule(token); return;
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
            cancelWatchdog();debugAction=null;
            status.debug=sample;status.debugBusy=false;
            if(status.state!=='paused')release();
            settleStart();update('paused');
          } else if (message?.type === 'frame') {
            if (!pendingFrame || message.id !== pendingFrame.id) throw new Error('Unexpected Atari800 worker frame.');
            if (!Number.isSafeInteger(message.frames) || message.frames !== status.frames + pendingFrame.count) throw new Error('Invalid Atari800 frame count.');
            if (!(message.rgba instanceof Uint8ClampedArray) || message.rgba.length !== WIDTH * HEIGHT * 4) throw new Error('Invalid Atari800 RGBA frame buffer.');
            if (message.audio !== undefined && (!(message.audio instanceof Float32Array) || message.audio.length > 4096 || message.sampleRate !== 44100 || message.audio.some(value => !Number.isFinite(value) || Math.abs(value) > 1))) throw new Error('Invalid Atari800 audio frame.');
            const completed = pendingFrame;
            cancelWatchdog(); pendingFrame = null; status.frames = message.frames;
            if (status.state === 'running' && !completed.discard) {
              if (!status.muted && completed.audioIntent === audioIntent && message.audio) resource.audio?.play(message.audio, message.sampleRate);
              resource.image.data.set(message.rgba);
              resource.context.putImageData(resource.image, 0, 0);
              safe(onFrame, resource.canvas);
              if (token === generation && status.state === 'running') safe(onStatus, {...status});
            }
            if(debugAction==='step'&&--stepBudget<=0)throw new Error('Atari800 did not retire another instruction within the step limit.');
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
    if (pendingDisk) return Promise.reject(new Error('An Atari800 disk request is already in progress.'));
    const current = resource, token = generation, id = ++diskId;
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
    return promise;
  }
  const word=(value,max=0xffff)=>Number.isInteger(value)&&value>=0&&value<=max;
  const bytes=(list,min,max)=>Array.isArray(list)&&list.length>=min&&list.length<=max&&list.every(value=>word(value,255));
  const validSample=value=>value&&word(value.pc)&&word(value.address,0xfff0)&&
    ['a','x','y','sp','flags'].every(key=>word(value[key],255))&&bytes(value.memory,16,16)&&
    bytes(value.instruction,1,3)&&value.atInstruction===true&&['entry','pause','step','breakpoint'].includes(value.reason);
  function debugCommand(mode,address=status.debug?.address??0x4000){
    if(!resource||!status.debugSupported||status.debugBusy||!word(address))return false;
    const paused=status.state==='paused';
    if(mode==='pause'?status.state!=='running':!paused||!['step','resume','inspect'].includes(mode))return false;
    try {
      resource.worker.postMessage({type:'debugCommand',mode,address});
      debugAction=mode==='resume'?null:mode;
      status.debugBusy=mode!=='resume';
      if(mode==='step')stepBudget=12;
      if(mode==='step'||mode==='resume'){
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
    /** @returns {Promise<boolean>} Whether the current worker acknowledged the warm start. */
    warmReset() {
      const current = resource, token = generation;
      if (!current || status.debugSupported || !['running', 'paused'].includes(status.state) || pendingDisk || pendingReset) return Promise.resolve(false);
      return new Promise(resolve => {
        const id = ++resetId;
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
      if (!resource || !['running', 'paused'].includes(status.state) || pendingReset) return false;
      try {
        release();
        resource.worker.postMessage({type: 'inputMode', inputMode});
        status.inputMode = inputMode; update(status.state); return true;
      } catch (error) { fail(error); return false; }
    },
    get status() { return {...status, ...(status.disk ? {disk: {...status.disk}} : {})}; },
    releaseKeys() { try { release(); } catch (error) { fail(error); } },
    pause(paused = true) {
      if (typeof paused !== 'boolean') throw new TypeError('Atari800 pause expects a boolean.');
      if (!resource || !['running', 'paused'].includes(status.state)) return;
      if(status.debugSupported){debugCommand(paused?'pause':'resume');return;}
      try {
        if (paused) {
          release(); if (pendingFrame) pendingFrame.discard = true;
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
