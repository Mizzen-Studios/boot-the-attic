// Authentic, browser-local 6502.ts adapter. All CPU work runs in a disposable
// Worker so Stop and watchdogs remain available even for a stalled cartridge.
// Only constants/validation are imported here; the core is loaded in the Worker.
import {ATARI2600_WIDTH as WIDTH, ATARI2600_HEIGHT as HEIGHT, ATARI2600_FRAMERATE, ATARI2600_KEYS, atari2600CartridgeInfo} from './atari2600-format.mjs';
import {createAtari800Audio} from './atari800-audio.mjs';
export {validateAtari2600ROM} from './atari2600-format.mjs';

const word = value => Number.isInteger(value) && value >= 0 && value <= 0xffff;
const byte = value => Number.isInteger(value) && value >= 0 && value <= 0xff;
const ramAddress = value => byte(value) && value >= 0x80 && value <= 0xf0;
function validateDebugSample(sample, address, reasons) {
  if (!sample || !word(sample.pc) || !['a','x','y','sp','flags'].every(key=>byte(sample[key])) ||
      typeof sample.atInstruction!=='boolean' || typeof sample.halted!=='boolean' ||
      sample.address!==address || !reasons.includes(sample.reason) ||
      !(sample.bytes instanceof Uint8Array) || sample.bytes.length!==16)
    throw new Error('Invalid Atari 2600 debug snapshot.');
  return sample;
}
export function createBrowserAtari2600Adapter({onFrame = () => {}, onStatus = () => {}, onOutput = () => {},
  workerFactory = () => new Worker(new URL('./browser-atari2600-worker.js', import.meta.url), {type: 'module'}),
  audioFactory = options => createAtari800Audio(options),
  createCanvas = () => document.createElement('canvas'),
  requestFrame = callback => requestAnimationFrame(callback), cancelFrame = id => cancelAnimationFrame(id),
  setTimer = (callback, ms) => setTimeout(callback, ms), clearTimer = id => clearTimeout(id),
} = {}) {
  let status = {state: 'idle', frames: 0, width: WIDTH, height: HEIGHT};
  let generation = 0, resource = null, raf = null, timer = null, lastTime = null, debt = 0;
  let frameId = 0, pendingFrame = null, pendingStart = null;
  let pendingDebug = null, points = [], debugAddress = 0x80;
  let audioIntent = 0, audioEnabled = false;
  const held = new Set();
  const safe = (callback, value) => { try { callback(value); } catch { /* Consumer exceptions cannot leak workers. */ } };
  const update = (state, error) => {
    status = {...status, state};
    if (error) status.error = String(error.message || error); else delete status.error;
    safe(onStatus, {...status});
  };
  const cancelWatchdog = () => { if (timer !== null) clearTimer(timer); timer = null; };
  const release = () => {
    held.clear(); audioIntent++; resource?.audio?.silence();
    if (resource) resource.worker.postMessage({type: 'release'});
  };
  const cleanup = () => {
    audioIntent++; audioEnabled = false; delete status.muted; delete status.audioSupported;
    if (raf !== null) cancelFrame(raf);
    raf = null; lastTime = null; debt = 0; pendingFrame = null;
    cancelWatchdog(); held.clear(); pendingDebug = null; points = []; debugAddress = 0x80;
    delete status.debug; delete status.debugSupported; delete status.debugBusy;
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
      if (!Number.isFinite(time)) throw new Error('Invalid Atari 2600 animation timestamp.');
      debt = Math.min(3, debt + (lastTime === null ? 1 : Math.max(0, time - lastTime) * ATARI2600_FRAMERATE / 1000));
      lastTime = time;
      const count = Math.floor(debt + 1e-8);
      if (!count) { schedule(token); return; }
      debt -= count;
      pendingFrame = {id: ++frameId, count, address:debugAddress, audioIntent, wantAudio: audioEnabled && status.muted === false};
      armWatchdog(token, 2000, 'Atari 2600 frame timed out; the runtime worker was stopped.');
      resource.worker.postMessage({type:'frame', id:pendingFrame.id, count, breakpoints:points, address:debugAddress, ...(pendingFrame.wantAudio ? {audio:true} : {})});
    } catch (error) { if (token === generation) fail(error); }
  }
  function sendDebug(mode, address=debugAddress) {
    if (!resource || pendingFrame || pendingDebug || status.state !== 'paused' || !status.debugSupported) return false;
    const token=generation;
    try {
      pendingDebug={id:++frameId,mode,address}; status.debugBusy=true;
      armWatchdog(token,2000,'Atari 2600 debugger timed out; the runtime worker was stopped.');
      resource.worker.postMessage({type:'debug',...pendingDebug});
      if (token===generation) safe(onStatus,{...status});
      return true;
    } catch(error) { if(token===generation)fail(error); return false; }
  }
  function paint(buffer) {
    if (!(buffer instanceof Uint8ClampedArray) || buffer.length!==WIDTH*HEIGHT*4) throw new Error('Invalid Atari 2600 RGBA frame buffer.');
    resource.image.data.set(buffer);
    resource.context.putImageData(resource.image,0,0);
    safe(onFrame,resource.canvas);
  }
  async function start({program, filename = 'PROGRAM.A26', board = 'auto', audio = false} = {}) {
    const token = ++generation;
    cleanup(); settleStart(); status.frames = 0; delete status.board; update('loading');
    // A consumer may synchronously Stop or start another ROM from onStatus.
    if (token !== generation || status.state !== 'loading') return;
    try {
      if (typeof audio !== 'boolean') throw new TypeError('Atari 2600 audio option must be a boolean.');
      const cartridge = atari2600CartridgeInfo(program, {board});
      const bytes = program.slice();
      status.board = cartridge.board;
      if (audio) { audioEnabled = true; status.muted = true; status.audioSupported = false; }
      const canvas = createCanvas(); canvas.width = WIDTH; canvas.height = HEIGHT;
      const context = canvas.getContext('2d');
      if (!context) throw new Error('Canvas2D is unavailable.');
      const image = context.createImageData(WIDTH, HEIGHT);
      const worker = workerFactory();
      resource = {worker, canvas, context, image, audio: null, audioRate: 0};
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
            status.debugSupported=cartridge.board==='4k' && message.debugSupported===true;
            if (audio) {
              if (message.audioSupported !== true || !Number.isInteger(message.audioSampleRate) || message.audioSampleRate < 8000 || message.audioSampleRate > 96000)
                throw new Error('The Atari 2600 worker did not report a usable PCM audio channel.');
              resource.audioRate = message.audioSampleRate; status.audioSupported = true;
            }
            cancelWatchdog(); settleStart(); update('running');
            if (token !== generation || status.state !== 'running') return;
            safe(onOutput, `${filename}: running locally in 6502.ts (NTSC ${cartridge.board.toUpperCase()}, ${cartridge.byteLength} bytes, audio muted).`);
            schedule(token);
          } else if (message?.type === 'frame') {
            if (!pendingFrame || message.id !== pendingFrame.id) throw new Error('Unexpected Atari 2600 worker frame.');
            const stopped = message.debug !== undefined;
            const advanced=message.frames-status.frames;
            if (!Number.isSafeInteger(message.frames) || (stopped
              ? !status.debugSupported || advanced<0 || advanced>=pendingFrame.count
              : advanced!==pendingFrame.count)) throw new Error('Invalid Atari 2600 frame count.');
            if (message.audio !== undefined && (!pendingFrame.wantAudio || stopped || !(message.audio instanceof Float32Array) || message.audio.length > 4096 ||
                message.sampleRate !== resource.audioRate || message.audio.some(value => !Number.isFinite(value) || Math.abs(value) > 1)))
              throw new Error('Invalid Atari 2600 audio frame.');
            const sample=stopped?validateDebugSample(message.debug,pendingFrame.address,['breakpoint']):null;
            const completed=pendingFrame;
            cancelWatchdog();pendingFrame=null;status.frames=message.frames;
            if (sample) {
              status.debug=sample;status.debugBusy=false;
              if(raf!==null)cancelFrame(raf);raf=null;lastTime=null;debt=0;
              release();update('paused');
            }
            if(token!==generation||!resource)return;
            if(message.rgba || !stopped || advanced>0) {
              if(status.state==='running'||sample)paint(message.rgba);
              else if (!(message.rgba instanceof Uint8ClampedArray) || message.rgba.length!==WIDTH*HEIGHT*4)
                throw new Error('Invalid Atari 2600 RGBA frame buffer.');
            }
            if(token!==generation||!resource)return;
            if (message.audio && status.state==='running' && status.muted===false && completed.audioIntent===audioIntent)
              resource.audio?.play(message.audio, message.sampleRate);
            if(status.state==='running'){safe(onStatus,{...status});schedule(token);}
            else if(!sample&&status.debugSupported)sendDebug('pause');
          } else if(message?.type==='debug') {
            if(!pendingDebug || message.id!==pendingDebug.id || status.state!=='paused')throw new Error('Unexpected Atari 2600 debug response.');
            const {mode,address}=pendingDebug;
            const reasons=mode==='inspect'?['inspect']:[mode,'unavailable'];
            const sample=validateDebugSample(message.debug,address,reasons);
            const advanced=message.frames-status.frames;
            if(!Number.isSafeInteger(message.frames)||advanced<0||advanced>(mode==='inspect'?0:1))
              throw new Error('Invalid Atari 2600 debug frame count.');
            cancelWatchdog();pendingDebug=null;status.frames=message.frames;status.debug=sample;status.debugBusy=false;
            if(advanced||message.rgba)paint(message.rgba);
            if(token===generation&&resource)update('paused');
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
      worker.postMessage({type: 'load', program: bytes, board:cartridge.board, ...(audio ? {audio:true} : {})}, [bytes.buffer]);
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
    /** Optional audio only; resolves true when audible. Must be called from a user gesture to unmute. */
    async setMuted(muted = true) {
      if (typeof muted !== 'boolean') throw new TypeError('Atari 2600 mute expects a boolean.');
      const current = resource, token = generation, intent = ++audioIntent;
      if (!current || !audioEnabled || !status.audioSupported || !['running', 'paused'].includes(status.state)) return false;
      if (muted) { current.audio?.silence(); status.muted = true; update(status.state); return true; }
      if (status.state !== 'running') return false;
      try {
        current.audio ||= audioFactory({sampleRate: current.audioRate});
        await current.audio.resume();
        if (token !== generation || resource !== current || intent !== audioIntent || status.state !== 'running') return false;
        status.muted = false; update(status.state); return true;
      } catch (error) {
        if (token !== generation || resource !== current || intent !== audioIntent) return false;
        current.audio?.dispose(); current.audio = null; status.muted = true;
        safe(onOutput, `Atari 2600 audio unavailable: ${error.message || error}`); update(status.state); return false;
      }
    },
    releaseKeys() { try { release(); } catch (error) { fail(error); } },
    setDebugBreakpoints(addresses) {
      if (!status.debugSupported || !resource || !['running','paused'].includes(status.state) ||
          !Array.isArray(addresses) || addresses.length>32 || addresses.some(address=>!word(address)||!(address&0x1000))) return false;
      points=[...new Set(addresses)]; return true;
    },
    debugCommand(mode,address=0x80) {
      if (!['step','inspect'].includes(mode) || !ramAddress(address) ||
          !status.debug || (mode==='step'&&!status.debug.atInstruction))return false;
      if (!sendDebug(mode,address))return false;
      debugAddress=address;return true;
    },
    pause(paused = true) {
      if (typeof paused !== 'boolean') throw new TypeError('Atari 2600 pause expects a boolean.');
      if (!resource || !['running', 'paused'].includes(status.state)) return;
      try {
        if (paused && status.state==='running') {
          const token=generation;
          release(); if (raf !== null) cancelFrame(raf);
          raf=null; lastTime=null; debt=0;
          if(status.debugSupported)status.debugBusy=true;
          update('paused');
          if(token===generation && status.debugSupported && !pendingFrame)sendDebug('pause');
        } else if (!paused && status.state==='paused' && !status.debugBusy) {
          if(status.debugSupported)resource.worker.postMessage({type:'resume-debug'});
          delete status.debug;update('running');if(pendingFrame===null)schedule(generation);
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
