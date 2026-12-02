// Browser-local 48K Spectrum adapter with optional caller-supplied firmware. All CPU work runs in a disposable
// Worker so Stop and watchdogs remain available even for a stalled program.
// Only constants/validation are imported here; the core is loaded in the Worker.
import {SPECTRUM_WIDTH as WIDTH, SPECTRUM_HEIGHT as HEIGHT, SPECTRUM_FRAMERATE, SPECTRUM_KEYS, validateSpectrumSNA, validateSpectrumSnapshot, validateSpectrumROM, SPECTRUM_SCREEN_BYTES} from './spectrum-format.mjs';
import {createSpectrumAudio} from './spectrum-audio.mjs';
export {validateSpectrumSNA, validateSpectrumSnapshot} from './spectrum-format.mjs';

const validWord = value => Number.isInteger(value) && value >= 0 && value <= 0xffff;
const validRamAddress = value => validWord(value) && value >= 0x4000 && value <= 0xfff0;
const validByte = value => Number.isInteger(value) && value >= 0 && value <= 255;
// Opt-in startup ULA attribute sample. These mirror the core's constants; the core is only loaded in the Worker.
const STARTUP_ATTRIBUTE_ADDRESS = 0x598f, STARTUP_ATTRIBUTE_FRAMES = 60;
// Opt-in startup cell scan over the whole 32 x 24 attribute map; mirrors the core's constants.
const STARTUP_CELL_BASE = 0x5800, STARTUP_CELL_COUNT = 768;
function validateWatches(sample, watch) {
  const addresses = watch?.addresses || [], hit = sample.watchHit;
  if (addresses.length) {
    if (!Array.isArray(sample.watches) || sample.watches.length !== addresses.length ||
        !sample.watches.every((item, i) => item && item.address === addresses[i] && validByte(item.value))) throw new Error('Invalid Spectrum debug watches.');
  } else if (sample.watches !== undefined && !(Array.isArray(sample.watches) && !sample.watches.length)) throw new Error('Invalid Spectrum debug watches.');
  if (sample.reason === 'watchpoint') {
    if (!addresses.length || watch.stop !== true || !hit || typeof hit !== 'object' || !addresses.includes(hit.address) ||
        !validByte(hit.before) || !validByte(hit.value) || hit.before === hit.value ||
        !['instruction','interrupt'].includes(hit.writer) || !validWord(hit.pc) ||
        sample.watches.find(item => item.address === hit.address).value !== hit.value) throw new Error('Invalid Spectrum watchpoint.');
  } else if (hit !== undefined) throw new Error('Unexpected Spectrum watchpoint data.');
}
function validateDebugSample(sample, reasons, address, watch) {
  if (!sample || !reasons.includes(sample.reason) || sample.address !== address || typeof sample.atInstruction !== 'boolean' ||
      !['pc','sp','ix','iy'].every(key => validWord(sample[key])) ||
      !['a','b','c','d','e','h','l'].every(key => Number.isInteger(sample[key]) && sample[key]>=0 && sample[key]<=255) ||
      typeof sample.screenFlash !== 'boolean' || !(sample.screenBytes instanceof Uint8Array) || sample.screenBytes.length !== SPECTRUM_SCREEN_BYTES ||
      !(sample.ram instanceof Uint8Array) || sample.ram.length !== 16 ||
      !(sample.opcode instanceof Uint8Array) || sample.opcode.length !== Math.min(3,0x10000-sample.pc) ||
      (sample.canStepOut !== undefined && typeof sample.canStepOut !== 'boolean')) throw new Error('Invalid Spectrum debug sample.');
  validateWatches(sample, watch);
  // Fakes and older cores omit canStepOut; absent means false.
  if (sample.canStepOut === undefined) sample.canStepOut = false;
  return sample;
}

export function createBrowserSpectrumAdapter({onFrame = () => {}, onStatus = () => {}, onOutput = () => {},
  workerFactory = () => new Worker(new URL('./browser-spectrum-worker.js', import.meta.url), {type: 'module'}),
  audioFactory = () => createSpectrumAudio(),
  createCanvas = () => document.createElement('canvas'),
  requestFrame = callback => requestAnimationFrame(callback), cancelFrame = id => cancelAnimationFrame(id),
  setTimer = (callback, ms) => setTimeout(callback, ms), clearTimer = id => clearTimeout(id),
} = {}) {
  let status = {state: 'idle', frames: 0, width: WIDTH, height: HEIGHT, muted:true, volume:1};
  let generation = 0, resource = null, raf = null, timer = null, lastTime = null, debt = 0;
  let breakpoints = [], debugAddress = 0x4000, pendingDebug = null;
  let watchAddresses = [], watchStop = false;
  // Snapshot of the active watch request, or null so older cores and mocks see unchanged messages.
  const watchRequest = () => status.debugWatchesSupported === true && watchAddresses.length ? {addresses: [...watchAddresses], stop: watchStop} : null;
  let audioIntent = 0, frameId = 0, pendingFrame = null, pendingStart = null;
  let pendingPlay = null, playSlot = null;
  // Startup sampling request for the current start() call only; null when not requested or ended.
  let startup = null;
  const playHandles = new WeakMap();
  const held = new Set();
  const safe = (callback, value) => { try { callback(value); } catch { /* Consumer exceptions cannot leak workers. */ } };
  const update = (state, error) => {
    status = {...status, state};
    if (error) status.error = String(error.message || error); else delete status.error;
    safe(onStatus, {...status});
  };
  const cancelWatchdog = () => { if (timer !== null) clearTimer(timer); timer = null; };
  const release = () => {
    held.clear();
    if (resource) resource.worker.postMessage({type: 'release'});
  };
  const cleanup = () => {
    settlePlay(new Error('Spectrum play state operation was cancelled.')); playSlot = null;
    audioIntent++; status.muted = true;
    if (raf !== null) cancelFrame(raf);
    raf = null; lastTime = null; debt = 0; pendingFrame = null; startup = null;
    cancelWatchdog(); held.clear(); pendingDebug = null; breakpoints = []; debugAddress = 0x4000; watchAddresses = []; watchStop = false;
    delete status.debug; delete status.debugBusy; delete status.debugSupported; delete status.debugAdvancedSupported; delete status.debugWatchesSupported; delete status.debugRom; delete status.playStateSupported;
    const old = resource; resource = null;
    if (old) {
      old.worker.onmessage = old.worker.onerror = old.worker.onmessageerror = null;
      // A throwing terminate/dispose must not skip settlement, status updates or the other disposal.
      try { old.worker.terminate(); } catch { /* Worker is already detached from the adapter. */ }
      try { old.audio?.dispose(); } catch { /* Audio failure cannot block shutdown. */ }
    }
  };
  const settleStart = error => {
    const pending = pendingStart; pendingStart = null;
    if (pending) { if (error) pending.reject(error); else pending.resolve(); }
  };
  const settlePlay = (error, value) => {
    const pending = pendingPlay; pendingPlay = null;
    if (pending) { if (error) pending.reject(error); else pending.resolve(value); }
  };
  const fail = error => {
    settlePlay(error); cleanup(); settleStart(error); update('error', error);
  };
  const armWatchdog = (token, ms, message) => {
    cancelWatchdog(); timer = setTimer(() => {
      timer = null;
      if (token === generation) fail(new Error(message));
    }, ms);
  };
  const schedule = token => {
    if (raf === null && resource && token === generation && status.state === 'running') raf = requestFrame(time => tick(time, token));
  };
  function tick(time, token) {
    raf = null;
    if (token !== generation || status.state !== 'running' || !resource || pendingFrame !== null) return;
    try {
      if (!Number.isFinite(time)) throw new Error('Invalid Spectrum animation timestamp.');
      debt = Math.min(3, debt + (lastTime === null ? 1 : Math.max(0, time - lastTime) * SPECTRUM_FRAMERATE / 1000));
      lastTime = time;
      const due = Math.floor(debt + 1e-8);
      if (!due) { schedule(token); return; }
      const watch = watchRequest();
      // Ask only inside the early window, with no debugger configuration, and until one sample is delivered.
      const ask = startup !== null && !startup.done && status.frames < STARTUP_ATTRIBUTE_FRAMES && !breakpoints.length && !watch;
      // The cell witness needs every frame of its window in turn. Once one is not asked for, no later frame may stand in for startup.
      if (!ask && startup !== null && startup.kind === 'cell') startup.done = true;
      // The cell witness samples completed frames one at a time, so a request never spans several frames. The rest of the time debt is kept.
      const count = ask && startup.kind === 'cell' ? 1 : due;
      debt -= count;
      pendingFrame = {id: ++frameId, count, address:debugAddress, watch, startup: ask ? startup : null};
      armWatchdog(token, 2000, 'Spectrum frame timed out; the runtime worker was stopped.');
      resource.worker.postMessage({type: 'frame', id: pendingFrame.id, count, breakpoints, address:debugAddress,
        ...(watch ? {watches: watch.addresses, watchChanges: watch.stop} : {}),
        ...(ask ? (startup.kind === 'cell' ? {startupCell: true} : {startupAttribute: true}) : {})});
    } catch (error) { if (token === generation) fail(error); }
  }
  // Strict copy of one worker startup attribute sample; anything unexpected throws so the session fails closed.
  function validStartupAttribute(sample, request, frames, hit, advanced) {
    if (!request.startup || request.startup !== startup || startup.done || startup.kind !== 'attribute' || hit || advanced < 1)
      throw new Error('Unexpected Spectrum startup attribute sample.');
    if (!sample || typeof sample !== 'object' || sample.frames !== frames || !Number.isSafeInteger(frames) || frames < 1 ||
        frames > STARTUP_ATTRIBUTE_FRAMES || sample.address !== STARTUP_ATTRIBUTE_ADDRESS || !validByte(sample.attribute) ||
        (sample.attribute & 0x40) === 0) throw new Error('Invalid Spectrum startup attribute sample.');
    const attribute = sample.attribute;
    return Object.freeze({owner: request.startup.owner, frames, address: STARTUP_ATTRIBUTE_ADDRESS, attribute,
      bright: true, flash: (attribute & 0x80) !== 0, paper: (attribute >> 3) & 7, ink: attribute & 7});
  }
  // Strict copy of one worker startup cell sample. The row and column are derived here again from the address and must agree with
  // the worker's; the request must have been a single completed frame asked by this very cell owner. Anything else fails closed.
  function validStartupCell(sample, request, frames, hit, advanced) {
    if (!request.startup || request.startup !== startup || startup.done || startup.kind !== 'cell' || hit || advanced !== 1 || request.count !== 1)
      throw new Error('Unexpected Spectrum startup cell sample.');
    if (!sample || typeof sample !== 'object' || sample.frames !== frames || !Number.isSafeInteger(frames) || frames < 1 || frames > STARTUP_ATTRIBUTE_FRAMES ||
        !Number.isInteger(sample.address) || sample.address < STARTUP_CELL_BASE || sample.address >= STARTUP_CELL_BASE + STARTUP_CELL_COUNT ||
        !validByte(sample.attribute) || (sample.attribute & 0x40) === 0 ||
        sample.row !== ((sample.address - STARTUP_CELL_BASE) >> 5) || sample.column !== ((sample.address - STARTUP_CELL_BASE) & 31))
      throw new Error('Invalid Spectrum startup cell sample.');
    const attribute = sample.attribute;
    return Object.freeze({owner: request.startup.owner, frames, address: sample.address, attribute, row: sample.row, column: sample.column,
      bright: true, flash: (attribute & 0x80) !== 0, paper: (attribute >> 3) & 7, ink: attribute & 7});
  }
  function paint(rgba) {
    const current = resource;
    current.image.data.set(rgba);
    current.painted = true;
    current.context.putImageData(current.image, 0, 0);
    safe(onFrame, current.canvas);
  }
  function validateVideo(rgba, expected) {
    if (expected ? !(rgba instanceof Uint8ClampedArray) || rgba.length !== WIDTH * HEIGHT * 4 : rgba !== null)
      throw new Error('Invalid Spectrum RGBA frame buffer.');
  }
  async function start({program, filename, rom, startupAttribute, startupCell} = {}) {
    const token = ++generation;
    cleanup(); settleStart(); status.frames = 0; status.muted = true; update('loading');
    // A consumer may synchronously Stop or start another SNA from onStatus.
    if (token !== generation || status.state !== 'loading') return;
    try {
      const firmware = rom === undefined ? undefined : validateSpectrumROM(rom).slice();
      const format = filename?.split('.').at(-1).toLowerCase();
      const bytes = program === undefined && firmware ? undefined : validateSpectrumSnapshot(program, {format,allowROM:!!firmware}).slice();
      let requested = null;
      if (startupAttribute !== undefined && startupCell !== undefined)
        throw new Error('Spectrum startup attribute and startup cell cannot both be requested.');
      if (startupAttribute !== undefined) {
        if (startupAttribute === null || typeof startupAttribute !== 'object' || typeof startupAttribute.onSample !== 'function' ||
            (startupAttribute.owner !== undefined && (typeof startupAttribute.owner !== 'string' || startupAttribute.owner.length > 120)))
          throw new Error('Spectrum startup attribute needs an onSample function and an optional string owner.');
        requested = {kind: 'attribute', onSample: startupAttribute.onSample, owner: startupAttribute.owner, done: false};
      }
      if (startupCell !== undefined) {
        if (startupCell === null || typeof startupCell !== 'object' || typeof startupCell.onSample !== 'function' ||
            (startupCell.owner !== undefined && (typeof startupCell.owner !== 'string' || startupCell.owner.length > 120)))
          throw new Error('Spectrum startup cell needs an onSample function and an optional string owner.');
        requested = {kind: 'cell', onSample: startupCell.onSample, owner: startupCell.owner, done: false};
      }
      const canvas = createCanvas(); canvas.width = WIDTH; canvas.height = HEIGHT;
      const context = canvas.getContext('2d');
      if (!context) throw new Error('Canvas2D is unavailable.');
      const image = context.createImageData(WIDTH, HEIGHT);
      const worker = workerFactory();
      resource = {worker, canvas, context, image};
      startup = requested;
      const ready = new Promise((resolve, reject) => { pendingStart = {resolve, reject}; });
      // Observe synchronous postMessage failures as well as asynchronous startup.
      ready.catch(() => {});
      worker.onmessage = event => {
        if (token !== generation || !resource) return;
        try {
          const message = event.data;
          if (message?.type === 'error') throw new Error(String(message.error || 'Spectrum worker failed.'));
          if (message?.type === 'ready') {
            if (status.state !== 'loading' || !pendingStart) throw new Error('Unexpected Spectrum worker startup message.');
            cancelWatchdog(); settleStart(); status.debugSupported = true; status.debugRom = !!firmware;
            status.debugAdvancedSupported = message.debugAdvancedSupported === true;
            status.debugWatchesSupported = message.debugWatchesSupported === true;
            status.playStateSupported = message.playStateSupported === true; update('running');
            if (token !== generation || status.state !== 'running') return;
            safe(onOutput, `${filename || (bytes ? '48K snapshot' : 'User-supplied firmware')}: running locally in MIT Z80 core (48K Spectrum, ${firmware ? 'local user-supplied firmware' : 'no firmware'}, audio muted).`);
            schedule(token);
          } else if (message?.type === 'frame') {
            if (!pendingFrame || message.id !== pendingFrame.id) throw new Error('Unexpected Spectrum worker frame.');
            const hit = message.debug == null ? null : validateDebugSample(message.debug, ['breakpoint','watchpoint'], pendingFrame.address, pendingFrame.watch);
            const advanced = message.frames - status.frames;
            // A breakpoint stops strictly before the requested count; only a post-instruction watchpoint may use all of it.
            if (!Number.isSafeInteger(message.frames) || advanced < 0 ||
                (hit ? advanced > pendingFrame.count - (hit.reason === 'watchpoint' ? 0 : 1) : advanced !== pendingFrame.count)) throw new Error('Invalid Spectrum frame count.');
            validateVideo(message.rgba, advanced > 0);
            if (message.audio !== undefined && (!(message.audio instanceof Float32Array) || message.audio.length > 4096 || message.sampleRate !== 44100 ||
                message.audio.some(x => !Number.isFinite(x) || Math.abs(x) > 1))) throw new Error('Invalid Spectrum audio frame.');
            // A startup sample is accepted only for the exact request that asked for it, on a plain completed batch.
            const request = pendingFrame;
            if (message.startupAttribute !== undefined && message.startupCell !== undefined) throw new Error('Unexpected Spectrum startup sample.');
            const startupSample = message.startupAttribute !== undefined ? validStartupAttribute(message.startupAttribute, request, message.frames, hit, advanced)
              : message.startupCell !== undefined ? validStartupCell(message.startupCell, request, message.frames, hit, advanced) : null;
            cancelWatchdog(); pendingFrame = null; status.frames = message.frames;
            if (hit) {
              startup = null;
              status.debug = hit; status.debugBusy = false;
              release(); resource.audio?.silence(); lastTime = null; debt = 0;
              if (message.rgba) paint(message.rgba);
              if (token === generation && resource) update('paused');
              return;
            }
            if (status.state === 'paused') {
              // Supported sessions finish the in-flight frame silently so the image matches the counter.
              const current = resource;
              if (status.playStateSupported && message.rgba) paint(message.rgba);
              // onFrame may synchronously Stop or start another run; never touch that newer state.
              if (token !== generation || resource !== current || status.state !== 'paused') return;
              status.debugBusy = false; update('paused'); return;
            }
            if (status.state === 'running') {
              if(message.audio!==undefined && (!(message.audio instanceof Float32Array) || message.audio.length>4096 || message.sampleRate!==44100 || message.audio.some(x=>!Number.isFinite(x)||Math.abs(x)>1)))throw new Error('Invalid Spectrum audio frame.');
              if(!status.muted && message.audio) {
                try { resource.audio?.play(message.audio,message.sampleRate); }
                catch {
                  const failedAudio = resource.audio;
                  resource.audio = null; status.muted = true; audioIntent++;
                  try { failedAudio?.dispose(); } catch { /* Video owns an independent lifetime. */ }
                  safe(onOutput, 'Spectrum sound unavailable; video continues.');
                  if (token !== generation || !resource || status.state !== 'running') return;
                }
              }
              paint(message.rgba);
              if (token === generation && status.state === 'running') safe(onStatus, {...status});
            }
            schedule(token);
            // Deliver once, after the frame was painted and status published, only while this exact owner still runs.
            if (startupSample && status.state === 'running' && token === generation && resource && startup === request.startup && !startup.done) {
              const owner = startup; owner.done = true;
              safe(owner.onSample, startupSample);
            }
          } else if (message?.type === 'capture' || message?.type === 'restore') {
            const op = pendingPlay;
            if (!op || op.kind !== message.type || message.id !== op.id || status.state !== 'paused' || pendingFrame || pendingDebug)
              throw new Error('Unexpected Spectrum play state response.');
            cancelWatchdog();
            if (message.ok === false) {
              // Ordinary failure: the session and the existing save slot stay as they were.
              settlePlay(new Error(String(message.error || 'Spectrum play state operation failed.').slice(0, 300)));
              status.debugBusy = false; update('paused'); return;
            }
            if (message.ok !== true || !Number.isSafeInteger(message.frames) || message.frames < 0) throw new Error('Invalid Spectrum play state response.');
            if (message.type === 'capture') {
              if (typeof message.token !== 'string' || !message.token || message.frames !== op.frames) throw new Error('Invalid Spectrum play state capture.');
              const handle = Object.freeze(Object.create(null));
              const record = {session: token, owner: resource, token: message.token, frames: message.frames, image: op.image};
              playHandles.set(handle, record); playSlot = record;
              settlePlay(null, handle);
            } else {
              if (message.frames !== op.record.frames) throw new Error('Spectrum restored an unexpected frame counter.');
              const current = resource;
              current.image.data.set(op.record.image);
              current.context.putImageData(current.image, 0, 0);
              current.painted = true;
              current.audio?.silence();
              status.frames = message.frames; delete status.debug; lastTime = null; debt = 0; startup = null;
              safe(onFrame, current.canvas);
              settlePlay(null, true);
            }
            if (token === generation && resource) { status.debugBusy = false; update('paused'); }
          } else if (message?.type === 'debug') {
            if (!pendingDebug || message.id !== pendingDebug.id || status.state !== 'paused') throw new Error('Unexpected Spectrum debug response.');
            const mode = pendingDebug.mode, isAdvanced = mode === 'over' || mode === 'out';
            const reasons = mode === 'inspect' ? ['paused'] : isAdvanced ? ['step','breakpoint','watchpoint','return','limit','untracked','halted'] : ['step','watchpoint','halted'];
            const sample = validateDebugSample(message.debug, reasons, pendingDebug.address, pendingDebug.watch);
            const advanced = message.frames - status.frames;
            const budget = isAdvanced ? 3 : sample.reason === 'step' || sample.reason === 'watchpoint' ? 1 : 0;
            if (!Number.isSafeInteger(message.frames) || advanced < 0 || advanced > budget)
              throw new Error('Invalid Spectrum debug frame count.');
            validateVideo(message.rgba, advanced > 0);
            pendingDebug = null; cancelWatchdog(); status.frames = message.frames;
            status.debug = sample; status.debugBusy = false;
            if (message.rgba) paint(message.rgba);
            if (token === generation && resource) update('paused');
          } else throw new Error('Invalid Spectrum worker response.');
        } catch (error) { if (token === generation) fail(error); }
      };
      worker.onerror = event => {
        if (token !== generation) return;
        event.preventDefault?.();
        fail(new Error(event.message || 'The local Spectrum worker could not be loaded.'));
      };
      worker.onmessageerror = () => { if (token === generation) fail(new Error('The Spectrum worker returned unreadable data.')); };
      armWatchdog(token, 10000, 'Spectrum startup timed out; check that the local runtime files are available.');
      worker.postMessage({type: 'load', program: bytes, rom: firmware, format}, [bytes?.buffer, firmware?.buffer].filter(Boolean));
      await ready;
    } catch (error) {
      if (token === generation && status.state !== 'error') fail(error);
      if (token === generation) throw error;
    }
  }
  function startPlay(kind, handle) {
    return new Promise((resolve, reject) => {
      const current = resource, token = generation;
      if (!current || !status.playStateSupported || status.state !== 'paused' || pendingFrame || pendingDebug || pendingPlay)
        throw new Error('Spectrum play state needs a paused, drained session that supports it.');
      const op = {id: ++frameId, kind, resolve, reject};
      if (kind === 'capture') {
        if (!current.painted || !(status.frames > 0)) throw new Error('Spectrum has not rendered a frame yet.');
        op.frames = status.frames; op.image = current.image.data.slice();
      } else {
        const record = handle && typeof handle === 'object' ? playHandles.get(handle) : undefined;
        if (!record || record !== playSlot || record.session !== token || record.owner !== current)
          throw new Error('Spectrum play state handle is not valid for this session.');
        op.record = record;
      }
      pendingPlay = op; status.debugBusy = true;
      try {
        armWatchdog(token, 2000, 'Spectrum play state command timed out.');
        current.worker.postMessage(kind === 'capture' ? {type: 'capture', id: op.id} : {type: 'restore', id: op.id, token: op.record.token});
      } catch (error) { if (token === generation) fail(error); }
    });
  }
  async function stop() {
    const token = ++generation;
    cleanup(); settleStart(); update('stopping');
    if (token === generation) update('idle');
  }
  return {
    start, stop, dispose: stop,
    async setMuted(muted=true) {
      if(typeof muted!=='boolean')throw new TypeError('Spectrum mute expects a boolean.');
      const current=resource,token=generation,intent=++audioIntent;
      if(!current || !['running','paused'].includes(status.state))return false;
      if(muted){current.audio?.silence();status.muted=true;update(status.state);return true;}
      try {
        current.audio ||= audioFactory();
        current.audio.setVolume?.(status.volume);
        await current.audio.resume();
        if(token!==generation || resource!==current || intent!==audioIntent)return false;
        status.muted=false;update(status.state);return true;
      } catch(error) {
        if(token!==generation || resource!==current || intent!==audioIntent)return false;
        current.audio?.dispose();current.audio=null;status.muted=true;
        safe(onOutput,`Beeper unavailable: ${error.message || error}`);update(status.state);return false;
      }
    },
    get status() { return {...status}; },
    setVolume(volume) {
      if (typeof volume !== 'number' || !Number.isFinite(volume) || volume < 0 || volume > 1) throw new RangeError('Spectrum volume must be a number from 0 to 1.');
      status.volume = volume; resource?.audio?.setVolume?.(volume); update(status.state); return true;
    },
    capturePlayState() {
      return startPlay('capture');
    },
    restorePlayState(handle) {
      return startPlay('restore', handle);
    },
    releaseKeys() { try { release(); } catch (error) { fail(error); } },
    setDebugBreakpoints(points) {
      if (!resource || !status.debugSupported || !['running','paused'].includes(status.state) ||
          !Array.isArray(points) || points.length > 32 ||
          points.some(point => !validWord(point) || (!status.debugRom && point < 0x4000))) return false;
      breakpoints = [...new Set(points)]; return true;
    },
    setDebugWatches(addresses, stopOnChange = false) {
      if (!resource || status.debugWatchesSupported !== true || !['running','paused'].includes(status.state) ||
          !Array.isArray(addresses) || addresses.length > 8 || typeof stopOnChange !== 'boolean' ||
          addresses.some(address => !validWord(address) || address < 0x4000)) return false;
      watchAddresses = [...new Set(addresses)]; watchStop = watchAddresses.length ? stopOnChange : false; return true;
    },
    debugCommand(mode, address = 0x4000) {
      if (!resource || status.state !== 'paused' || pendingFrame || pendingDebug || pendingPlay ||
          !['inspect','step','over','out'].includes(mode) || !validRamAddress(address)) return false;
      const advanced = mode === 'over' || mode === 'out';
      if (advanced && (status.debugAdvancedSupported !== true ||
          (mode === 'over' ? status.debug?.atInstruction !== true : status.debug?.canStepOut !== true))) return false;
      const token = generation, worker = resource.worker;
      startup = null;
      try {
        const watch = watchRequest();
        debugAddress = address; pendingDebug = {id: ++frameId, mode, address, watch};
        status.debugBusy = true; armWatchdog(token, 2000, 'Spectrum debug command timed out.');
        const {watch: _watch, ...request} = pendingDebug;
        worker.postMessage({type:'debug', ...request,
          ...(advanced || watch ? {breakpoints:[...breakpoints]} : {}),
          ...(watch ? {watches: watch.addresses, watchChanges: watch.stop} : {})});
        update('paused'); return true;
      } catch (error) { if (token === generation) fail(error); return false; }
    },
    pause(paused = true) {
      if (typeof paused !== 'boolean') throw new TypeError('Spectrum pause expects a boolean.');
      if (!resource || !['running', 'paused'].includes(status.state)) return;
      try {
        if (paused) {
          release(); resource.audio?.silence(); if (raf !== null) cancelFrame(raf);
          raf = null; lastTime = null; debt = 0; status.debugBusy = !!(pendingFrame || pendingDebug); update('paused');
        } else if (status.state === 'paused' && !pendingDebug && !pendingPlay) {
          delete status.debug; status.debugBusy = false; update('running'); if (pendingFrame === null) schedule(generation);
        }
      } catch (error) { fail(error); }
    },
    key(code, down) {
      if (typeof down !== 'boolean') throw new TypeError('Spectrum key expects a boolean state.');
      if (!Object.hasOwn(SPECTRUM_KEYS, code) || !resource || status.state !== 'running') return false;
      if (down === held.has(code)) return true;
      try {
        resource.worker.postMessage({type: 'key', code, down});
        if (down) held.add(code); else held.delete(code);
        return true;
      } catch (error) { fail(error); return false; }
    },
  };
}
