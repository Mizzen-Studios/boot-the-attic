// Authentic, browser-local JSNES adapter. All CPU work runs in a disposable
// Worker so Stop and watchdogs remain available even for a stalled cartridge.
// Only constants/validation are imported here; the core is loaded in the Worker.
import {NES_WIDTH as WIDTH, NES_HEIGHT as HEIGHT, NES_FRAMERATE, NES_KEYS, validateNesROM, inspectNesROM} from './nes-format.mjs';
import {createNesAudio, validateNesAudio} from './nes-audio.mjs';
export {validateNesROM} from './nes-format.mjs';

// Non-NROM mappers whose play-state round trip is proven by nes-mapper-save.test.mjs through this
// adapter, the real Worker and the pinned core (restored run equals an uninterrupted twin). Only
// mapper 2 (UxROM) is proven. NROM (mapper 0) is not listed and keeps its original, unconditional
// path. Never add a mapper without a passing twin test; the list is fixed and cannot be overridden.
export const NES_PROVEN_PLAY_STATE_MAPPERS = Object.freeze([2]);

// Cheap identity fingerprint of the exact cartridge bytes (two independent 32-bit hashes). It guards
// against loading the wrong bytes into the Worker; it is not a cryptographic digest. Keep identical
// to the copy in browser-nes-worker.js.
export function nesCartridgeDigest(bytes) {
  let a = 0x811c9dc5, b = 5381;
  for (let i = 0; i < bytes.length; i++) {
    a = Math.imul(a ^ bytes[i], 0x01000193) >>> 0;
    b = (Math.imul(b, 33) ^ bytes[i]) >>> 0;
  }
  return `${a.toString(16).padStart(8, '0')}-${b.toString(16).padStart(8, '0')}`;
}

export function createBrowserNesAdapter({onFrame = () => {}, onStatus = () => {}, onOutput = () => {},
  workerFactory = () => new Worker(new URL('./browser-nes-worker.js', import.meta.url), {type: 'module'}),
  audioFactory = () => createNesAudio(),
  createCanvas = () => document.createElement('canvas'),
  requestFrame = callback => requestAnimationFrame(callback), cancelFrame = id => cancelAnimationFrame(id),
  setTimer = (callback, ms) => setTimeout(callback, ms), clearTimer = id => clearTimeout(id),
} = {}) {
  let status = {state: 'idle', frames: 0, width: WIDTH, height: HEIGHT, muted: true, volume: 0.35};
  let generation = 0, resource = null, raf = null, timer = null, lastTime = null, debt = 0;
  let audioIntent = 0, frameId = 0, pendingFrame = null, pendingStart = null;
  let breakpoints=[],watches=[],watchChanges=false;
  // Opt-in startup sprite sampling for the current start() call only; null when not requested or ended.
  const STARTUP_FRAMES = 30;
  let startup = null;
  const held = new Set();
  const playStates = new WeakMap();
  const provenMappers = new Set(NES_PROVEN_PLAY_STATE_MAPPERS);
  // NROM keeps its original rule. Any other mapper needs (1) an explicit proof entry and (2) a Worker
  // handshake echoing the exact mapper, length and digest of the bytes this adapter sent.
  const sameIdentity = (c, identity) => identity !== null && !!c && typeof c === 'object' &&
    c.mapper === identity.mapper && c.length === identity.length && c.digest === identity.digest;
  const playStateGate = (cartridge, message, identity) =>
    cartridge.mapper === 0 || (provenMappers.has(cartridge.mapper) && sameIdentity(message.cartridge, identity));
  const STATE_MAX_CHARS = 24 * 1024 * 1024;
  function validDebug(sample,reasons){
    return sample&&reasons.includes(sample.reason)&&Number.isInteger(sample.pc)&&sample.pc>=0&&sample.pc<=0xffff&&
      Number.isInteger(sample.address)&&sample.address>=0&&sample.address<=0x7f0&&
      ['a','x','y','sp','p'].every(key=>Number.isInteger(sample[key])&&sample[key]>=0&&sample[key]<=255)&&
      sample.ram instanceof Uint8Array&&sample.ram.length===16&&
      (sample.fetchBytes==null||(sample.fetchBytes instanceof Uint8Array&&sample.fetchBytes.length===Math.min(24,0x10000-sample.pc)))&&
      (sample.patternBytes===undefined||(sample.patternBytes instanceof Uint8Array&&sample.patternBytes.length===8192))&&typeof sample.canStepOut==='boolean'&&
      Array.isArray(sample.watches)&&sample.watches.length<=8&&sample.watches.every(w=>
        Number.isInteger(w?.address)&&w.address>=0&&w.address<=0x7ff&&Number.isInteger(w.value)&&w.value>=0&&w.value<=255)&&
      (sample.reason!=='watchpoint'||(sample.watchHit&&[sample.watchHit.value,sample.watchHit.before].every(x=>Number.isInteger(x)&&x>=0&&x<=255)&&
       sample.watches.some(w=>w.address===sample.watchHit.address&&w.value===sample.watchHit.value)));
  }
  // Strict copy of a worker sprite observation; null means fail closed.
  function validSprites(message, frames) {
    const int = (v, lo, hi) => Number.isInteger(v) && v >= lo && v <= hi;
    if (message.frames !== frames || (message.spriteSize !== 8 && message.spriteSize !== 16) ||
        !Array.isArray(message.sprites) || message.sprites.length > 64) return null;
    let last = -1;
    const sprites = [];
    for (const s of message.sprites) {
      if (!s || !int(s.index, last + 1, 63) || !int(s.x, 0, 255) || !int(s.y, 1, 239) || s.width !== 8 || s.height !== message.spriteSize ||
          !int(s.tile, 0, 255) || !int(s.palette, 0, 3) ||
          typeof s.behindBackground !== 'boolean' || typeof s.flipH !== 'boolean' || typeof s.flipV !== 'boolean') return null;
      last = s.index;
      sprites.push(Object.freeze({index: s.index, x: s.x, y: s.y, width: 8, height: s.height, tile: s.tile, palette: s.palette,
        behindBackground: s.behindBackground, flipH: s.flipH, flipV: s.flipV}));
    }
    return Object.freeze({frames, spriteSize: message.spriteSize, sprites: Object.freeze(sprites)});
  }
  // Strict copy of one worker startup sprite sample; null means fail closed.
  function validStartupSprite(s, request, frames) {
    const int = (v, lo, hi) => Number.isInteger(v) && v >= lo && v <= hi;
    if (!s || typeof s !== 'object' || s.index !== request.sprite || s.frames !== frames || !int(frames, 1, STARTUP_FRAMES) ||
        (request.startup.tile !== undefined && s.tile !== request.startup.tile) ||
        !int(s.x, 0, 255) || !int(s.y, 1, 239) || s.width !== 8 || (s.height !== 8 && s.height !== 16) ||
        !int(s.tile, 0, 255) || !int(s.palette, 0, 3) ||
        typeof s.behindBackground !== 'boolean' || typeof s.flipH !== 'boolean' || typeof s.flipV !== 'boolean') return null;
    return Object.freeze({owner: request.startup.owner, index: s.index, frames, coordinateSpace: 'screen', x: s.x, y: s.y,
      width: 8, height: s.height, tile: s.tile, palette: s.palette,
      behindBackground: s.behindBackground, flipH: s.flipH, flipV: s.flipV});
  }
  const safe = (callback, value) => { try { callback(value); } catch { /* Consumer exceptions cannot leak workers. */ } };
  // Play-state requests are refused from inside onFrame so a consumer cannot
  // re-enter a restore/capture while a frame or restored image is being emitted.
  let inFrameCallback = false;
  const emitFrame = canvas => {
    const was = inFrameCallback; inFrameCallback = true;
    try { safe(onFrame, canvas); } finally { inFrameCallback = was; }
  };
  const validImage = data => {
    if (!(data instanceof Uint8ClampedArray) || data.length !== WIDTH * HEIGHT * 4) return false;
    for (let i = 3; i < data.length; i += 4) if (data[i] !== 255) return false;
    return true;
  };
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
    const cancelled = pendingFrame;
    if (raf !== null) cancelFrame(raf);
    raf = null; lastTime = null; debt = 0; pendingFrame = null; startup = null;
    cancelWatchdog(); held.clear();breakpoints=[];watches=[];watchChanges=false;delete status.debug;delete status.debugSupported;delete status.debugBusy;delete status.playStateSupported;
    try { cancelled?.reject?.(new Error('NES play-state request was cancelled.')); } catch { /* Settled already. */ }
    const old = resource; resource = null;
    if (old) {
      old.worker.onmessage = old.worker.onerror = old.worker.onmessageerror = null;
      // Neither teardown step may skip the other or abort stop()/fail().
      try { old.worker.terminate(); } catch { /* Worker is already detached. */ }
      try { old.audio?.dispose(); } catch { /* Audio teardown is best effort. */ }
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
      if (!Number.isFinite(time)) throw new Error('Invalid NES animation timestamp.');
      debt = Math.min(3, debt + (lastTime === null ? 1 : Math.max(0, time - lastTime) * NES_FRAMERATE / 1000));
      lastTime = time;
      const count = Math.floor(debt + 1e-8);
      if (!count) { schedule(token); return; }
      debt -= count;
      pendingFrame = {id: ++frameId, count};
      const message = {type: 'frame', id: pendingFrame.id, count, breakpoints,watches,watchChanges};
      // Ask for a startup sample only inside the window, with no debugger configuration, and until one is delivered.
      if (startup && !startup.done && status.frames < STARTUP_FRAMES && !breakpoints.length && !watches.length) {
        pendingFrame.sprite = message.sprite = startup.index; pendingFrame.startup = startup;
        if (startup.tile !== undefined) message.spriteTile = startup.tile;
      }
      armWatchdog(token, 2000, 'NES frame timed out; the runtime worker was stopped.');
      resource.worker.postMessage(message);
    } catch (error) { if (token === generation) fail(error); }
  }
  async function start({program, filename = 'PROGRAM.NES', startupSprite} = {}) {
    const token = ++generation;
    cleanup(); settleStart(); status.frames = 0; status.volume = 0.35; update('loading');
    // A consumer may synchronously Stop or start another ROM from onStatus.
    if (token !== generation || status.state !== 'loading') return;
    try {
      const bytes = validateNesROM(program).slice();
      const cartridge = inspectNesROM(bytes);
      // Taken before the buffer is transferred to the Worker. NROM does not use it.
      const identity = cartridge.mapper === 0 ? null : {mapper: cartridge.mapper, length: bytes.length, digest: nesCartridgeDigest(bytes)};
      let requested = null;
      if (startupSprite !== undefined) {
        if (startupSprite === null || typeof startupSprite !== 'object' || !Number.isInteger(startupSprite.index) ||
            startupSprite.index < 0 || startupSprite.index > 63 || typeof startupSprite.onSample !== 'function' ||
            (startupSprite.owner !== undefined && (typeof startupSprite.owner !== 'string' || startupSprite.owner.length > 120)))
          throw new Error('NES startup sprite needs an index 0-63, an onSample function and an optional string owner.');
        if (startupSprite.tile !== undefined && (!Number.isInteger(startupSprite.tile) || startupSprite.tile < 0 || startupSprite.tile > 255))
          throw new Error('NES startup sprite tile must be an integer 0-255.');
        // Only NROM supports the direct OAM read; other mappers silently run without sampling.
        if (cartridge.mapper === 0) requested = {index: startupSprite.index, onSample: startupSprite.onSample, owner: startupSprite.owner, tile: startupSprite.tile, done: false};
      }
      const canvas = createCanvas(); canvas.width = WIDTH; canvas.height = HEIGHT;
      const context = canvas.getContext('2d');
      if (!context) throw new Error('Canvas2D is unavailable.');
      const image = context.createImageData(WIDTH, HEIGHT);
      const worker = workerFactory();
      resource = {worker, canvas, context, image, drawn: false, mapper: cartridge.mapper};
      startup = requested;
      const ready = new Promise((resolve, reject) => { pendingStart = {resolve, reject}; });
      // Observe synchronous postMessage failures as well as asynchronous startup.
      ready.catch(() => {});
      worker.onmessage = event => {
        if (token !== generation || !resource) return;
        // A state request whose pendingFrame was already cleared must still settle on a malformed reply.
        let taken = null;
        try {
          const message = event.data;
          if (message?.type === 'error') throw new Error(String(message.error || 'NES worker failed.'));
          if (message?.type === 'ready') {
            if (status.state !== 'loading' || !pendingStart) throw new Error('Unexpected NES worker startup message.');
            cancelWatchdog(); settleStart(); status.debugSupported=message.debugSupported===true&&cartridge.mapper===0;
            status.playStateSupported=message.playStateSupported===true&&playStateGate(cartridge,message,identity);update('running');
            if (token !== generation || status.state !== 'running') return;
            safe(onOutput, `${filename}: running locally in JSNES 2.1.0 (NTSC ${cartridge.board} mapper ${cartridge.mapper}, audio muted).`);
            if (cartridge.mapper === 4) safe(onOutput, 'MMC3 IRQ timing is scanline-approximate; timing-sensitive software is not yet qualified.');
            schedule(token);
          } else if (message?.type === 'sprites' || message?.type === 'spritesError') {
            const request = pendingFrame;
            if (!request?.sprites || message.id !== request.id) throw new Error('Unexpected NES worker sprite response.');
            cancelWatchdog(); pendingFrame = null; taken = request;
            if (message.type === 'spritesError') {
              request.reject(new Error(String(message.error || 'NES sprite observation failed.').slice(0, 500)));
              return;
            }
            const observed = validSprites(message, request.frames);
            if (!observed || status.state !== 'paused' || status.frames !== request.frames) throw new Error('Invalid NES sprite observation.');
            request.resolve(observed);
          } else if (message?.type === 'captured' || message?.type === 'restored' || message?.type === 'stateError') {
            const request = pendingFrame;
            if (!request?.state || message.id !== request.id) throw new Error('Unexpected NES worker state response.');
            cancelWatchdog(); pendingFrame = null; taken = request;
            if (message.type === 'stateError') {
              request.reject(new Error(String(message.error || 'NES state request failed.').slice(0, 500)));
              return;
            }
            if (message.type !== (request.state === 'capture' ? 'captured' : 'restored')) throw new Error('Unexpected NES worker state response.');
            // Non-NROM replies must echo the exact cartridge this adapter loaded.
            if (identity !== null && !sameIdentity(message.cartridge, identity)) throw new Error('NES worker cartridge identity mismatch.');
            if (request.state === 'capture') {
              const s = message.state;
              if (!s || s.version !== 1 || s.mapper !== cartridge.mapper || s.frames !== status.frames || typeof s.json !== 'string' ||
                  !s.json.length || s.json.length > STATE_MAX_CHARS || !Number.isSafeInteger(s.romLength) || !Number.isSafeInteger(s.romSum) ||
                  (identity !== null && s.romLength !== identity.length))
                throw new Error('Invalid NES state from worker.');
              const handle = Object.freeze(Object.create(null));
              if (!validImage(request.image)) throw new Error('Invalid NES screen snapshot.');
              playStates.set(handle, {token, resource, image: request.image, state: Object.freeze({version: 1, mapper: cartridge.mapper, frames: s.frames,
                romLength: s.romLength, romSum: s.romSum, json: s.json})});
              request.resolve(handle);
            } else {
              if (message.frames !== request.frames) throw new Error('Invalid NES restored frame count.');
              if (!validImage(request.image)) throw new Error('Invalid NES screen snapshot.');
              // Commit: drop stale debugger samples and input, then redraw the exact saved image.
              const current = resource;
              audioIntent++; release(); current.audio?.silence(); startup = null;
              status.frames = message.frames; lastTime = null; debt = 0; delete status.debug;
              current.image.data.set(request.image);
              current.context.putImageData(current.image, 0, 0);
              current.drawn = true;
              request.resolve(true);
              emitFrame(current.canvas);
              if (token === generation && resource === current) safe(onStatus, {...status});
            }
          } else if (message?.type === 'frame'||message?.type === 'debug') {
            const request=pendingFrame;
            const isCommand=message.type==='debug';
            if (!request || message.id !== request.id || isCommand!==!!request.mode) throw new Error('Unexpected NES worker response.');
            const delta=message.frames-status.frames,sample=message.debug;
            const hit=!isCommand&&sample!=null;
            if(!Number.isSafeInteger(message.frames)||delta<0||delta>request.count||(!hit&&!isCommand&&delta!==request.count))
              throw new Error('Invalid NES frame count.');
            if((hit||isCommand)&&(!status.debugSupported||!validDebug(sample,hit?['breakpoint','watchpoint']:request.mode==='inspect'?['paused']:
              request.mode==='step'?['step','watchpoint']:['step','breakpoint','watchpoint','return','limit','untracked'])))
              throw new Error('Invalid NES debugger snapshot.');
            if(isCommand&&sample.address!==request.address)throw new Error('Unexpected NES debugger memory address.');
            if(delta>0&&(!(message.rgba instanceof Uint8ClampedArray)||message.rgba.length!==WIDTH*HEIGHT*4))
              throw new Error('Invalid NES RGBA frame buffer.');
            if(message.audio!==undefined)validateNesAudio(message.audio,message.sampleRate);
            // A startup sample is accepted only for the exact request that asked for it, on a plain completed batch.
            let startupSample=null;
            if(message.startupSprite!==undefined){
              if(request.sprite===undefined||request.startup!==startup||startup.done||hit||isCommand||delta<1)
                throw new Error('Unexpected NES startup sprite sample.');
              startupSample=validStartupSprite(message.startupSprite,request,message.frames);
              if(!startupSample)throw new Error('Invalid NES startup sprite sample.');
            }
            cancelWatchdog();pendingFrame=null;status.frames=message.frames;
            delete status.debugBusy;
            if(hit)startup=null;
            if(hit){
              audioIntent++;release();resource.audio?.silence();lastTime=null;debt=0;
            }
            // A frame completed after Pause is painted (silently) only when play state is supported,
            // so pixels match native state for save/restore. Unsupported sessions still discard late frames.
            if(delta>0&&(status.state==='running'||hit||isCommand||status.playStateSupported===true)){
              if(!hit&&!isCommand&&status.state==='running'&&!status.muted&&message.audio){
                try {resource.audio?.play(message.audio,message.sampleRate);}
                catch {resource.audio?.dispose();resource.audio=null;status.muted=true;safe(onOutput,'NES sound unavailable; video continues.');}
              }
              resource.image.data.set(message.rgba);
              resource.context.putImageData(resource.image,0,0);
              resource.drawn=true;
              emitFrame(resource.canvas);
            }
            if(token!==generation||!resource)return;
            if(sample)status.debug={...sample,ram:Array.from(sample.ram)};
            if(hit)update('paused');else safe(onStatus,{...status});
            schedule(token);
            // Deliver after the frame was painted and status published; only while still running in this generation.
            if(startupSample&&status.state==='running'&&token===generation&&resource&&startup===request.startup&&!startup.done){
              const owner=startup;owner.done=true;
              safe(owner.onSample,startupSample);
            }
          } else throw new Error('Invalid NES worker response.');
        } catch (error) {
          if (token === generation) fail(error);
          try { taken?.reject?.(error); } catch { /* Settled already. */ }
        }
      };
      worker.onerror = event => {
        if (token !== generation) return;
        event.preventDefault?.();
        fail(new Error(event.message || 'The local NES worker could not be loaded.'));
      };
      worker.onmessageerror = () => { if (token === generation) fail(new Error('The NES worker returned unreadable data.')); };
      armWatchdog(token, 10000, 'NES startup timed out; check that the local runtime files are available.');
      worker.postMessage({type: 'load', program: bytes}, [bytes.buffer]);
      await ready;
    } catch (error) {
      if (token === generation && status.state !== 'error') fail(error);
      if (token === generation) throw error;
    }
  }
  function stateRequest(kind, state, frames, savedImage) {
    return new Promise((resolve, reject) => {
      if (inFrameCallback) throw new Error('NES play state cannot be requested from a frame callback.');
      if (!resource || status.playStateSupported !== true || status.state !== 'paused' || pendingFrame)
        throw new Error('NES play state requires a paused, idle, supported session.');
      if (kind === 'capture' && !resource.drawn) throw new Error('NES play state requires a drawn frame.');
      // Paused and idle, so the last drawn image cannot change before the reply.
      const image = kind === 'capture' ? resource.image.data.slice() : savedImage;
      if (!validImage(image)) throw new Error('Invalid NES screen snapshot.');
      const token = generation, request = {id: ++frameId, state: kind, count: 0, frames, image, resolve, reject};
      try {
        release(); resource.audio?.silence();
        pendingFrame = request;
        armWatchdog(token, 8000, 'NES play-state request timed out; the runtime worker was stopped.');
        resource.worker.postMessage(kind === 'capture' ? {type: 'capture', id: request.id} : {type: 'restore', id: request.id, state});
      } catch (error) {
        if (token === generation) fail(error);
        reject(error);
      }
    });
  }
  async function stop() {
    const token = ++generation;
    cleanup(); settleStart(); update('stopping');
    if (token === generation) update('idle');
  }
  return {
    start, stop, dispose: stop,
    async setMuted(muted = true) {
      if (typeof muted !== 'boolean') throw new TypeError('NES mute expects a boolean.');
      const current = resource, token = generation, intent = ++audioIntent;
      if (!current || !['running', 'paused'].includes(status.state)) return false;
      if (muted) { current.audio?.silence(); status.muted = true; update(status.state); return true; }
      if (status.state !== 'running') return false;
      try {
        current.audio ||= audioFactory();
        current.audio.setVolume(status.volume);
        await current.audio.resume();
        if (token !== generation || resource !== current || intent !== audioIntent || status.state !== 'running') return false;
        status.muted = false; update(status.state); return true;
      } catch (error) {
        if (token !== generation || resource !== current || intent !== audioIntent) return false;
        current.audio?.dispose(); current.audio = null; status.muted = true;
        safe(onOutput, `NES sound unavailable: ${error.message || error}`); update(status.state); return false;
      }
    },
    setVolume(volume) {
      if (!Number.isFinite(volume) || volume < 0 || volume > 1) throw new RangeError('NES volume must be between 0 and 1.');
      status.volume = volume; resource?.audio?.setVolume(volume); update(status.state);
    },
    get status() { return {...status}; },
    // Opaque same-session handles only; no external bytes are ever accepted.
    capturePlayState() {
      return stateRequest('capture', null, status.frames);
    },
    // One-shot, read-only sprite sample (screen coordinates from the PPU) of the last completed frame.
    // Requires the same paused, idle, supported session as play state and never changes emulation.
    observeSprites() {
      return new Promise((resolve, reject) => {
        if (inFrameCallback) throw new Error('NES sprites cannot be observed from a frame callback.');
        // Direct OAM observation is NROM only; mapper 2 play state does not enable it.
        if (!resource || resource.mapper !== 0 || status.playStateSupported !== true || status.state !== 'paused' || pendingFrame || status.debugBusy ||
            !resource.drawn || !(status.frames > 0))
          throw new Error('NES sprite observation requires a paused, idle session with a completed frame.');
        const token = generation, request = {id: ++frameId, sprites: true, count: 0, frames: status.frames, resolve, reject};
        try {
          pendingFrame = request;
          armWatchdog(token, 8000, 'NES sprite observation timed out; the runtime worker was stopped.');
          resource.worker.postMessage({type: 'sprites', id: request.id});
        } catch (error) {
          if (token === generation) fail(error);
          reject(error);
        }
      });
    },
    async restorePlayState(handle) {
      const entry = handle !== null && typeof handle === 'object' ? playStates.get(handle) : undefined;
      if (!entry || entry.token !== generation || entry.resource !== resource) throw new Error('NES play state does not belong to this session.');
      return stateRequest('restore', entry.state, entry.state.frames, entry.image);
    },
    releaseKeys() { try { release(); } catch (error) { fail(error); } },
    pause(paused = true) {
      if (typeof paused !== 'boolean') throw new TypeError('NES pause expects a boolean.');
      if (!resource || !['running', 'paused'].includes(status.state)) return;
      try {
        if (paused) {
          audioIntent++; release(); resource.audio?.silence(); if (raf !== null) cancelFrame(raf);
          raf = null; lastTime = null; debt = 0; status.debugBusy=!!pendingFrame; update('paused');
        } else if (status.state === 'paused'&&!pendingFrame?.mode&&!pendingFrame?.state&&!pendingFrame?.sprites) {
          delete status.debug;delete status.debugBusy;update('running'); if (pendingFrame === null) schedule(generation);
        }
      } catch (error) { fail(error); }
    },
    setDebugBreakpoints(addresses){
      if(!resource||!status.debugSupported||!Array.isArray(addresses)||addresses.length>32||
        addresses.some(v=>!Number.isInteger(v)||v<0x8000||v>0xffff))return false;
      breakpoints=[...new Set(addresses)];return true;
    },
    setDebugWatches(addresses,stopOnChange=false){
      if(!resource||!status.debugSupported||typeof stopOnChange!=='boolean'||!Array.isArray(addresses)||addresses.length>8||
        addresses.some(v=>!Number.isInteger(v)||v<0||v>0x7ff))return false;
      watches=[...new Set(addresses)];watchChanges=stopOnChange;return true;
    },
    debugCommand(mode,address){
      if(!resource||!status.debugSupported||status.state!=='paused'||pendingFrame||
        !['step','over','out','inspect'].includes(mode)||!Number.isInteger(address)||address<0||address>0x7f0)return false;
      const token=generation;
      startup=null;
      try{
        const req={id:++frameId,mode,address,count:mode==='inspect'?0:mode==='step'?1:3};pendingFrame=req;
        status.debugBusy=true;
        armWatchdog(token,2000,'NES debugger timed out; the runtime worker was stopped.');
        resource.worker.postMessage({type:'debug',id:req.id,mode,address,breakpoints,watches,watchChanges});
        if(token===generation&&pendingFrame===req)update('paused');
        return true;
      }catch(error){if(token===generation)fail(error);return false;}
    },
    key(code, down) {
      if (typeof down !== 'boolean') throw new TypeError('NES key expects a boolean state.');
      if (!Object.hasOwn(NES_KEYS, code) || !resource || status.state !== 'running') return false;
      if (down === held.has(code)) return true;
      try {
        resource.worker.postMessage({type: 'key', code, down});
        if (down) held.add(code); else held.delete(code);
        return true;
      } catch (error) { fail(error); return false; }
    },
  };
}
