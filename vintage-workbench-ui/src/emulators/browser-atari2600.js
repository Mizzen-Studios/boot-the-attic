// Authentic, browser-local 6502.ts adapter. All CPU work runs in a disposable
// Worker so Stop and watchdogs remain available even for a stalled cartridge.
// Only constants/validation are imported here; the core is loaded in the Worker.
import {ATARI2600_WIDTH as WIDTH, ATARI2600_HEIGHT as HEIGHT, ATARI2600_FRAMERATE, ATARI2600_KEYS, validateAtari2600ROM, atari2600CartridgeInfo} from './atari2600-format.mjs';
export {validateAtari2600ROM} from './atari2600-format.mjs';

export function createBrowserAtari2600Adapter({onFrame = () => {}, onStatus = () => {}, onOutput = () => {},
  workerFactory = () => new Worker(new URL('./browser-atari2600-worker.js', import.meta.url), {type: 'module'}),
  createCanvas = () => document.createElement('canvas'),
  requestFrame = callback => requestAnimationFrame(callback), cancelFrame = id => cancelAnimationFrame(id),
  setTimer = (callback, ms) => setTimeout(callback, ms), clearTimer = id => clearTimeout(id),
} = {}) {
  let status = {state: 'idle', frames: 0, width: WIDTH, height: HEIGHT};
  let generation = 0, resource = null, raf = null, timer = null, lastTime = null, debt = 0;
  let frameId = 0, pendingFrame = null, pendingStart = null;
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
    if (raf !== null) cancelFrame(raf);
    raf = null; lastTime = null; debt = 0; pendingFrame = null;
    cancelWatchdog(); held.clear();
    const old = resource; resource = null;
    if (old) {
      old.worker.onmessage = old.worker.onerror = old.worker.onmessageerror = null;
      old.worker.terminate();
    }
  };
  const settleStart = error => {
    const pending = pendingStart; pendingStart = null;
    if (pending) { if (error) pending.reject(error); else pending.resolve(); }
  };
  const fail = error => {
    cleanup(); settleStart(error); update('error', error);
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
      if (!Number.isFinite(time)) throw new Error('Invalid Atari 2600 animation timestamp.');
      debt = Math.min(3, debt + (lastTime === null ? 1 : Math.max(0, time - lastTime) * ATARI2600_FRAMERATE / 1000));
      lastTime = time;
      const count = Math.floor(debt + 1e-8);
      if (!count) { schedule(token); return; }
      debt -= count;
      pendingFrame = {id: ++frameId, count};
      armWatchdog(token, 2000, 'Atari 2600 frame timed out; the runtime worker was stopped.');
      resource.worker.postMessage({type: 'frame', id: pendingFrame.id, count});
    } catch (error) { if (token === generation) fail(error); }
  }
  async function start({program, filename = 'PROGRAM.A26', board = 'auto'} = {}) {
    const token = ++generation;
    cleanup(); settleStart(); status.frames = 0; delete status.board; update('loading');
    // A consumer may synchronously Stop or start another ROM from onStatus.
    if (token !== generation || status.state !== 'loading') return;
    try {
      const cartridge = atari2600CartridgeInfo(program, {board});
      const bytes = program.slice();
      status.board = cartridge.board;
      const canvas = createCanvas(); canvas.width = WIDTH; canvas.height = HEIGHT;
      const context = canvas.getContext('2d');
      if (!context) throw new Error('Canvas2D is unavailable.');
      const image = context.createImageData(WIDTH, HEIGHT);
      const worker = workerFactory();
      resource = {worker, canvas, context, image};
      const ready = new Promise((resolve, reject) => { pendingStart = {resolve, reject}; });
      // Observe synchronous postMessage failures as well as asynchronous startup.
      ready.catch(() => {});
      worker.onmessage = event => {
        if (token !== generation || !resource) return;
        try {
          const message = event.data;
          if (message?.type === 'error') throw new Error(String(message.error || 'Atari 2600 worker failed.'));
          if (message?.type === 'ready') {
            if (status.state !== 'loading' || !pendingStart) throw new Error('Unexpected Atari 2600 worker startup message.');
            cancelWatchdog(); settleStart(); update('running');
            if (token !== generation || status.state !== 'running') return;
            safe(onOutput, `${filename}: running locally in 6502.ts (NTSC ${cartridge.board.toUpperCase()}, ${cartridge.byteLength} bytes, audio muted).`);
            schedule(token);
          } else if (message?.type === 'frame') {
            if (!pendingFrame || message.id !== pendingFrame.id) throw new Error('Unexpected Atari 2600 worker frame.');
            if (!Number.isSafeInteger(message.frames) || message.frames !== status.frames + pendingFrame.count) throw new Error('Invalid Atari 2600 frame count.');
            if (!(message.rgba instanceof Uint8ClampedArray) || message.rgba.length !== WIDTH * HEIGHT * 4) throw new Error('Invalid Atari 2600 RGBA frame buffer.');
            cancelWatchdog(); pendingFrame = null; status.frames = message.frames;
            if (status.state === 'running') {
              resource.image.data.set(message.rgba);
              resource.context.putImageData(resource.image, 0, 0);
              safe(onFrame, resource.canvas);
              if (token === generation && status.state === 'running') safe(onStatus, {...status});
            }
            schedule(token);
          } else throw new Error('Invalid Atari 2600 worker response.');
        } catch (error) { if (token === generation) fail(error); }
      };
      worker.onerror = event => {
        if (token !== generation) return;
        event.preventDefault?.();
        fail(new Error(event.message || 'The local Atari 2600 worker could not be loaded.'));
      };
      worker.onmessageerror = () => { if (token === generation) fail(new Error('The Atari 2600 worker returned unreadable data.')); };
      armWatchdog(token, 10000, 'Atari 2600 startup timed out; check that the local runtime files are available.');
      worker.postMessage({type: 'load', program: bytes, board:cartridge.board}, [bytes.buffer]);
      await ready;
    } catch (error) {
      if (token === generation && status.state !== 'error') fail(error);
      if (token === generation) throw error;
    }
  }
  async function stop() {
    const token = ++generation;
    cleanup(); settleStart(); update('stopping');
    if (token === generation) update('idle');
  }
  return {
    start, stop, dispose: stop,
    get status() { return {...status}; },
    releaseKeys() { try { release(); } catch (error) { fail(error); } },
    pause(paused = true) {
      if (typeof paused !== 'boolean') throw new TypeError('Atari 2600 pause expects a boolean.');
      if (!resource || !['running', 'paused'].includes(status.state)) return;
      try {
        if (paused) {
          release(); if (raf !== null) cancelFrame(raf);
          raf = null; lastTime = null; debt = 0; update('paused');
        } else if (status.state === 'paused') {
          update('running'); if (pendingFrame === null) schedule(generation);
        }
      } catch (error) { fail(error); }
    },
    key(code, down) {
      if (typeof down !== 'boolean') throw new TypeError('Atari 2600 key expects a boolean state.');
      if (!Object.hasOwn(ATARI2600_KEYS, code) || !resource || status.state !== 'running') return false;
      if (down === held.has(code)) return true;
      try {
        resource.worker.postMessage({type: 'key', code, down});
        if (down) held.add(code); else held.delete(code);
        return true;
      } catch (error) { fail(error); return false; }
    },
  };
}
