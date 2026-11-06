// Authentic, browser-local chips WASM adapter. All CPU work runs in a disposable
// Worker so Stop and watchdogs remain available even for a stalled program.
// Only constants/validation are imported here; the core is loaded in the Worker.
import {C64_WIDTH as WIDTH, C64_HEIGHT as HEIGHT, C64_FRAMERATE, C64_KEYS, validateC64InputMode, validateC64JoystickPort, validateC64PRG} from './c64-format.mjs';
import {createC64Audio} from './c64-audio.mjs';
export {validateC64PRG} from './c64-format.mjs';

export function createBrowserC64Adapter({onFrame = () => {}, onStatus = () => {}, onOutput = () => {},
  workerFactory = () => new Worker(new URL('./browser-c64-worker.js', import.meta.url), {type: 'module'}),
  audioFactory = () => createC64Audio(),
  createCanvas = () => document.createElement('canvas'),
  requestFrame = callback => requestAnimationFrame(callback), cancelFrame = id => cancelAnimationFrame(id),
  setTimer = (callback, ms) => setTimeout(callback, ms), clearTimer = id => clearTimeout(id),
} = {}) {
  let status = {state: 'idle', frames: 0, width: WIDTH, height: HEIGHT, muted: true, inputMode: 'joystick', joystickPort: 2};
  let generation = 0, resource = null, raf = null, timer = null, lastTime = null, debt = 0;
  let audioIntent = 0, frameId = 0, pendingFrame = null, pendingStart = null;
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
    audioIntent++; status.muted = true;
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
      if (!Number.isFinite(time)) throw new Error('Invalid C64 animation timestamp.');
      debt = Math.min(3, debt + (lastTime === null ? 1 : Math.max(0, time - lastTime) * C64_FRAMERATE / 1000));
      lastTime = time;
      const count = Math.floor(debt + 1e-8);
      if (!count) { schedule(token); return; }
      debt -= count;
      pendingFrame = {id: ++frameId, count};
      armWatchdog(token, 2000, 'C64 frame timed out; the runtime worker was stopped.');
      resource.worker.postMessage({type: 'frame', id: pendingFrame.id, count});
    } catch (error) { if (token === generation) fail(error); }
  }
  async function start({program, filename, inputMode = 'joystick', joystickPort = 2} = {}) {
    const token = ++generation;
    cleanup(); settleStart(); status.frames = 0; update('loading');
    // A consumer may synchronously Stop or start another PRG from onStatus.
    if (token !== generation || status.state !== 'loading') return;
    try {
      validateC64InputMode(inputMode); validateC64JoystickPort(joystickPort);
      status.inputMode = inputMode; status.joystickPort = joystickPort;
      const bytes = program === undefined ? undefined : validateC64PRG(program).slice();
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
          if (message?.type === 'error') throw new Error(String(message.error || 'C64 worker failed.'));
          if (message?.type === 'ready') {
            if (status.state !== 'loading' || !pendingStart) throw new Error('Unexpected C64 worker startup message.');
            cancelWatchdog(); settleStart(); update('running');
            if (token !== generation || status.state !== 'running') return;
            safe(onOutput, `${filename || (bytes ? 'PROGRAM.PRG' : 'Replacement firmware')}: running locally in chips WASM (PAL C64, MEGA65 Open ROMs, audio muted).`);
            schedule(token);
          } else if (message?.type === 'frame') {
            if (!pendingFrame || message.id !== pendingFrame.id) throw new Error('Unexpected C64 worker frame.');
            if (!Number.isSafeInteger(message.frames) || message.frames !== status.frames + pendingFrame.count) throw new Error('Invalid C64 frame count.');
            if (!(message.rgba instanceof Uint8ClampedArray) || message.rgba.length !== WIDTH * HEIGHT * 4) throw new Error('Invalid C64 RGBA frame buffer.');
            if (message.audio !== undefined && (!(message.audio instanceof Float32Array) || message.audio.length > 3072 || message.sampleRate !== 44100 || message.audio.some(x => !Number.isFinite(x) || Math.abs(x) > 1))) throw new Error('Invalid C64 audio frame.');
            cancelWatchdog(); pendingFrame = null; status.frames = message.frames;
            if (status.state === 'running') {
              if (!status.muted && message.audio) resource.audio?.play(message.audio, message.sampleRate);
              resource.image.data.set(message.rgba);
              resource.context.putImageData(resource.image, 0, 0);
              safe(onFrame, resource.canvas);
              if (token === generation && status.state === 'running') safe(onStatus, {...status});
            }
            schedule(token);
          } else throw new Error('Invalid C64 worker response.');
        } catch (error) { if (token === generation) fail(error); }
      };
      worker.onerror = event => {
        if (token !== generation) return;
        event.preventDefault?.();
        fail(new Error(event.message || 'The local C64 worker could not be loaded.'));
      };
      worker.onmessageerror = () => { if (token === generation) fail(new Error('The C64 worker returned unreadable data.')); };
      armWatchdog(token, 10000, 'C64 startup timed out; check that the local runtime files are available.');
      worker.postMessage({type: 'load', program: bytes, inputMode, joystickPort}, bytes ? [bytes.buffer] : []);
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
    async setMuted(muted = true) {
      if (typeof muted !== 'boolean') throw new TypeError('C64 mute expects a boolean.');
      const current = resource, token = generation, intent = ++audioIntent;
      if (!current || !['running', 'paused'].includes(status.state)) return false;
      if (muted) { current.audio?.silence(); status.muted = true; update(status.state); return true; }
      try {
        current.audio ||= audioFactory();
        await current.audio.resume();
        if (token !== generation || resource !== current || intent !== audioIntent) return false;
        status.muted = false; update(status.state); return true;
      } catch (error) {
        if (token !== generation || resource !== current || intent !== audioIntent) return false;
        current.audio?.dispose(); current.audio = null; status.muted = true;
        safe(onOutput, `SID audio unavailable: ${error.message || error}`); update(status.state); return false;
      }
    },
    setInputMode(inputMode) {
      validateC64InputMode(inputMode);
      if (!resource || !['running', 'paused'].includes(status.state)) return false;
      try { release(); resource.worker.postMessage({type: 'inputMode', inputMode}); status.inputMode = inputMode; update(status.state); return true; }
      catch (error) { fail(error); return false; }
    },
    setJoystickPort(joystickPort) {
      validateC64JoystickPort(joystickPort);
      if (!resource || !['running', 'paused'].includes(status.state)) return false;
      try { release(); resource.worker.postMessage({type: 'joystickPort', joystickPort}); status.joystickPort = joystickPort; update(status.state); return true; }
      catch (error) { fail(error); return false; }
    },
    get status() { return {...status}; },
    releaseKeys() { try { release(); } catch (error) { fail(error); } },
    pause(paused = true) {
      if (typeof paused !== 'boolean') throw new TypeError('C64 pause expects a boolean.');
      if (!resource || !['running', 'paused'].includes(status.state)) return;
      try {
        if (paused) {
          release(); resource.audio?.silence(); if (raf !== null) cancelFrame(raf);
          raf = null; lastTime = null; debt = 0; update('paused');
        } else if (status.state === 'paused') {
          update('running'); if (pendingFrame === null) schedule(generation);
        }
      } catch (error) { fail(error); }
    },
    key(code, down) {
      if (typeof down !== 'boolean') throw new TypeError('C64 key expects a boolean state.');
      if (!Object.hasOwn(C64_KEYS, code) || !resource || status.state !== 'running') return false;
      if (down === held.has(code)) return true;
      try {
        resource.worker.postMessage({type: 'key', code, down});
        if (down) held.add(code); else held.delete(code);
        return true;
      } catch (error) { fail(error); return false; }
    },
  };
}
