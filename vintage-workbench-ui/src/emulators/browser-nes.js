// Authentic, browser-local JSNES adapter. All CPU work runs in a disposable
// Worker so Stop and watchdogs remain available even for a stalled cartridge.
// Only constants/validation are imported here; the core is loaded in the Worker.
import {NES_WIDTH as WIDTH, NES_HEIGHT as HEIGHT, NES_FRAMERATE, NES_KEYS, validateNesROM, inspectNesROM} from './nes-format.mjs';
import {createNesAudio, validateNesAudio} from './nes-audio.mjs';
export {validateNesROM} from './nes-format.mjs';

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
  const held = new Set();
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
    cancelWatchdog(); held.clear();breakpoints=[];watches=[];watchChanges=false;delete status.debug;delete status.debugSupported;delete status.debugBusy;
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
      armWatchdog(token, 2000, 'NES frame timed out; the runtime worker was stopped.');
      resource.worker.postMessage({type: 'frame', id: pendingFrame.id, count, breakpoints,watches,watchChanges});
    } catch (error) { if (token === generation) fail(error); }
  }
  async function start({program, filename = 'PROGRAM.NES'} = {}) {
    const token = ++generation;
    cleanup(); settleStart(); status.frames = 0; status.volume = 0.35; update('loading');
    // A consumer may synchronously Stop or start another ROM from onStatus.
    if (token !== generation || status.state !== 'loading') return;
    try {
      const bytes = validateNesROM(program).slice();
      const cartridge = inspectNesROM(bytes);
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
          if (message?.type === 'error') throw new Error(String(message.error || 'NES worker failed.'));
          if (message?.type === 'ready') {
            if (status.state !== 'loading' || !pendingStart) throw new Error('Unexpected NES worker startup message.');
            cancelWatchdog(); settleStart(); status.debugSupported=message.debugSupported===true&&cartridge.mapper===0;update('running');
            if (token !== generation || status.state !== 'running') return;
            safe(onOutput, `${filename}: running locally in JSNES 2.1.0 (NTSC ${cartridge.board} mapper ${cartridge.mapper}, audio muted).`);
            if (cartridge.mapper === 4) safe(onOutput, 'MMC3 IRQ timing is scanline-approximate; timing-sensitive software is not yet qualified.');
            schedule(token);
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
            cancelWatchdog();pendingFrame=null;status.frames=message.frames;
            delete status.debugBusy;
            if(hit){
              audioIntent++;release();resource.audio?.silence();lastTime=null;debt=0;
            }
            if(delta>0&&(status.state==='running'||hit||isCommand)){
              if(!hit&&!isCommand&&!status.muted&&message.audio){
                try {resource.audio?.play(message.audio,message.sampleRate);}
                catch {resource.audio?.dispose();resource.audio=null;status.muted=true;safe(onOutput,'NES sound unavailable; video continues.');}
              }
              resource.image.data.set(message.rgba);
              resource.context.putImageData(resource.image,0,0);
              safe(onFrame,resource.canvas);
            }
            if(token!==generation||!resource)return;
            if(sample)status.debug={...sample,ram:Array.from(sample.ram)};
            if(hit)update('paused');else safe(onStatus,{...status});
            schedule(token);
          } else throw new Error('Invalid NES worker response.');
        } catch (error) { if (token === generation) fail(error); }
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
    releaseKeys() { try { release(); } catch (error) { fail(error); } },
    pause(paused = true) {
      if (typeof paused !== 'boolean') throw new TypeError('NES pause expects a boolean.');
      if (!resource || !['running', 'paused'].includes(status.state)) return;
      try {
        if (paused) {
          audioIntent++; release(); resource.audio?.silence(); if (raf !== null) cancelFrame(raf);
          raf = null; lastTime = null; debt = 0; status.debugBusy=!!pendingFrame; update('paused');
        } else if (status.state === 'paused'&&!pendingFrame?.mode) {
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
