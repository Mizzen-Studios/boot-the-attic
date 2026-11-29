import {createGameBoyDebugModule} from './gameboy-debug-module.mjs';
import {createNesAudio, validateNesAudio} from './nes-audio.mjs';
// Browser-local binjgb WASM adapter. Vendor source is unchanged and MIT licensed.
const WIDTH = 160, HEIGHT = 144, CLOCK = 4194304;
// binjgb audio: 4096 stereo frames at 48 kHz, interleaved unsigned 8-bit PCM.
const AUDIO_RATE = 48000, AUDIO_FRAMES = 4096, AUDIO_VALUES = AUDIO_FRAMES * 2, AUDIO_CAPACITY_MAX = 8704;
const KEYS = Object.freeze({ArrowUp:'up', ArrowDown:'down', ArrowLeft:'left', ArrowRight:'right', KeyZ:'A', KeyX:'B', Enter:'start', ShiftRight:'select'});
let factoryPromise;
function loadFactory() {
  if (!factoryPromise) factoryPromise = new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = new URL('../vendor/binjgb/binjgb.js', import.meta.url).href;
    script.async = true;
    script.onload = () => typeof globalThis.Binjgb === 'function' ? resolve(globalThis.Binjgb) : reject(new Error('Game Boy runtime did not initialize.'));
    script.onerror = () => { script.remove(); reject(new Error('Local Game Boy runtime could not be loaded.')); };
    document.head.appendChild(script);
  }).catch(error => { factoryPromise = null; throw error; });
  return factoryPromise;
}
export function validateGameBoyROM(program) {
  if (!(program instanceof Uint8Array)) throw new Error('Game Boy program must be a Uint8Array.');
  if (program.length < 32768 || program.length > 8 * 1024 * 1024) throw new Error('Game Boy ROM must be between 32 KiB and 8 MiB.');
  const sizeCode = program[0x148];
  const size = sizeCode <= 8 ? 32768 * 2 ** sizeCode : ({0x52:72,0x53:80,0x54:96}[sizeCode] || 0) * 16384;
  if (!size || size !== program.length) throw new Error('Game Boy ROM size does not match its cartridge header.');
  let checksum = 0;
  for (let i = 0x134; i <= 0x14c; i++) checksum = (checksum - program[i] - 1) & 255;
  if (checksum !== program[0x14d]) throw new Error('Game Boy cartridge header checksum is invalid.');
  // Let the real core determine supported cartridge controllers; never substitute a demo.
  return program;
}

export function createBrowserGameBoyAdapter({onFrame = () => {}, onStatus = () => {}, onOutput = () => {},
  // Dependency injection supports lifecycle and real-WASM tests without claiming browser QA.
  runtimeFactory, debugFactory=createGameBoyDebugModule, createCanvas = () => document.createElement('canvas'),
  requestFrame = callback => requestAnimationFrame(callback), cancelFrame = id => cancelAnimationFrame(id),
  audioFactory = () => createNesAudio(),
} = {}) {
  let status = {state:'idle', frames:0, width:WIDTH, height:HEIGHT, muted:true, volume:0.35, audioSupported:false};
  let generation = 0, resource = null, raf = null, lastTime = null, audioIntent = 0;
  const held = new Set();
  const safe = (callback, value) => { try { callback(value); } catch { /* UI exceptions cannot leak WASM allocations. */ } };
  const update = (state, error) => { status = {...status, state}; if (error) status.error = String(error.message || error); else delete status.error; safe(onStatus, {...status}); };
  const release = () => { const codes = [...held]; held.clear(); if (resource) for (const code of codes) resource.module['_set_joyp_' + KEYS[code]](resource.emulator, 0); };
  const cleanup = () => {
    audioIntent++; status.muted = true; status.audioSupported = false;
    if (raf !== null) cancelFrame(raf);
    raf = null; lastTime = null;
    delete status.debug;delete status.debugSupported;
    // Teardown must reach the frees and the idle state even if the core traps on a key release.
    try { release(); } catch { /* best effort */ } finally {
      const old = resource; resource = null;
      if (old) { try { old.audio?.dispose(); } catch { /* audio teardown is best effort */ }
        old.audio = null;
        try { if (old.emulator) old.module._emulator_delete(old.emulator); } finally { try { if (old.joypad) old.module._joypad_delete(old.joypad); } finally { if (old.rom) old.module._free(old.rom); } } }
    }
  };
  const fail = error => { try { cleanup(); } finally { update('error', error); } };
  const schedule = token => { raf = requestFrame(time => tick(time, token)); };
  function paint(r) {
    const ptr=r.module._get_frame_buffer_ptr(r.emulator),length=r.module._get_frame_buffer_size(r.emulator);
    if(length!==WIDTH*HEIGHT*4||ptr<0||ptr+length>r.module.HEAPU8.length)throw new Error('Invalid Game Boy frame buffer.');
    r.image.data.set(r.module.HEAPU8.subarray(ptr,ptr+length));
    r.context.putImageData(r.image,0,0);safe(onFrame,r.canvas);
  }
  function sample(address,reason){
    const {module:m,emulator}=resource, pc=m._emulator_get_PC(emulator);
    const vram=m._attic_debug_vram?.(emulator);
    const patternBytes=Number.isInteger(vram)&&vram>0&&vram+6144<=m.HEAPU8.length?m.HEAPU8.slice(vram,vram+6144):null;
    return {reason,pc,a:m._emulator_get_A(emulator),sp:m._emulator_get_SP(emulator),flags:m._emulator_get_F(emulator),
      bc:m._emulator_get_BC(emulator),de:m._emulator_get_DE(emulator),hl:m._emulator_get_HL(emulator),
      atInstruction:!m._attic_debug_waiting(emulator),address,
      fetchBytes:pc<0x8000?Uint8Array.from({length:Math.min(24,0x8000-pc)},(_,i)=>m._emulator_read_mem(emulator,pc+i)):null,
      patternBytes,
      ram:Array.from({length:16},(_,i)=>m._emulator_read_mem(emulator,address+i))};
  }
  function setPoints(points){
    const {module:m}=resource;
    new Uint16Array(m.HEAPU8.buffer,m._attic_debug_points(),32).set(points);
    if(!m._attic_debug_count(points.length))throw new Error('Game Boy breakpoint list rejected.');
  }
  function readAudio(r) {
    const m = r.module, capacity = m._get_audio_buffer_capacity(r.emulator), ptr = m._get_audio_buffer_ptr(r.emulator);
    const heap = m.HEAPU8;
    // Real ABI reports 8704 bytes for 4096 stereo frames; upstream reads only AUDIO_VALUES samples.
    if (!Number.isInteger(capacity) || !Number.isInteger(ptr) || capacity < AUDIO_VALUES || capacity > AUDIO_CAPACITY_MAX ||
        capacity % 2 || ptr < 0 || !heap || ptr + capacity > heap.length) throw new Error('Invalid Game Boy audio buffer.');
    const samples = new Float32Array(AUDIO_VALUES);
    for (let i = 0; i < AUDIO_VALUES; i++) samples[i] = heap[ptr + i] / 255;
    validateNesAudio(samples, AUDIO_RATE);
    return samples;
  }
  // Audio faults never stop video: drop sound, stay muted and tell the UI.
  function dropAudio(r, why) {
    audioIntent++;
    try { r.audio?.dispose(); } catch { /* best effort */ }
    r.audio = null; status.muted = true;
    safe(onOutput, `Game Boy sound unavailable${why ? ': ' + why : ''}; video continues.`);
  }
  function tick(time, token) {
    raf = null;
    if (token !== generation || status.state !== 'running' || !resource) return;
    try {
      const r = resource;
      // The upstream callback records input history. We do not rewind, so recycle
      // it every 600 animation callbacks to keep memory bounded for long sessions.
      if (++r.steps >= 600) {
        const next = r.module._joypad_new();
        if (!next) throw new Error('Game Boy joypad allocation failed.');
        r.module._emulator_set_default_joypad_callback(r.emulator, next);
        r.module._joypad_delete(r.joypad); r.joypad = next; r.steps = 0;
      }
      const seconds = lastTime === null ? 1 / 60 : Math.max(0, Math.min((time - lastTime) / 1000, 5 / 60));
      lastTime = time;
      const target = r.module._emulator_get_ticks_f64(r.emulator) + Math.floor(seconds * CLOCK);
      let ended = false, changed = false, audioChanged = false;
      // Both emulated time and event count are bounded, including faulty runtimes.
      for (let events = 0; events < 128; events++) {
        const event = r.module._emulator_run_until_f64(r.emulator, target);
        if (event & 1) { status.frames++; changed = true; }
        if (event & 2 && !r.debug && r.audio && !status.muted) {
          try { r.audio.play(readAudio(r), AUDIO_RATE); }
          catch (error) { dropAudio(r, error?.message); audioChanged = true; }
        }
        if(r.debug&&(event&16))throw new Error('Game Boy CPU reached an invalid opcode.');
        if(r.debug&&(event&8)){
          audioIntent++;r.audio?.silence();
          status.debug=sample(r.address,'breakpoint');release();lastTime=null;update('paused');ended=true;break;
        }
        if (event & 4) { ended = true; break; }
      }
      if (!ended) throw new Error('Game Boy runtime exceeded its frame event budget.');
      if (audioChanged && token === generation && resource === r) update(status.state);
      if(changed&&token===generation&&resource===r){
        paint(r);
        if(token===generation&&status.state==='running')safe(onStatus,{...status});
      }
      if (token === generation && status.state === 'running') schedule(token);
    } catch (error) { if (token === generation) fail(error); }
  }
  async function start({program, filename = 'PROGRAM.GB', debug=false} = {}) {
    const token = ++generation;
    cleanup(); status.frames = 0; status.volume = 0.35; update('loading');
    try {
      const bytes = validateGameBoyROM(program).slice();
      if(debug&&(bytes.length!==32768||bytes[0x147]!==0))throw new Error('Game Boy source debugging requires a 32 KiB ROM-only build.');
      const factory = debug?debugFactory:runtimeFactory || await loadFactory();
      if (token !== generation) return;
      const module = await factory({locateFile: name => new URL('../vendor/binjgb/' + name, import.meta.url).href,
        print: line => { if (token === generation) safe(onOutput, String(line)); },
        printErr: line => { if (token === generation) safe(onOutput, String(line)); }});
      if (token !== generation) return;
      resource = {module, rom:0, emulator:0, joypad:0, steps:0,debug,address:0xc000,points:[]};
      resource.rom = module._malloc(bytes.length);
      if (!resource.rom) throw new Error('Game Boy ROM allocation failed.');
      module.HEAPU8.set(bytes, resource.rom);
      resource.emulator = module._emulator_new_simple(resource.rom, bytes.length, 48000, 4096, 2);
      if (!resource.emulator) throw new Error('Unsupported or invalid Game Boy cartridge.');
      resource.joypad = module._joypad_new();
      if (!resource.joypad) throw new Error('Game Boy joypad allocation failed.');
      module._emulator_set_default_joypad_callback(resource.emulator, resource.joypad);
      module._emulator_set_builtin_palette(resource.emulator, 79);
      resource.canvas = createCanvas(); resource.canvas.width = WIDTH; resource.canvas.height = HEIGHT;
      resource.context = resource.canvas.getContext('2d');
      if (!resource.context) throw new Error('Canvas2D is unavailable.');
      resource.image = resource.context.createImageData(WIDTH, HEIGHT);
      if(debug){status.debugSupported=true;status.debug=sample(0xc000,'pause');}
      // The debug build can lack the audio exports; never offer sound there.
      status.audioSupported = !debug && typeof module._get_audio_buffer_ptr === 'function' && typeof module._get_audio_buffer_capacity === 'function';
      update(debug?'paused':'running');
      if (token !== generation || !resource) return;
      safe(onOutput, `${filename}: running locally in binjgb WASM (${debug?'audio unavailable in debug mode':status.audioSupported?'audio muted':'audio unavailable'}).`);
      if(token===generation&&debug)paint(resource);
      if(token===generation&&status.state==='running')schedule(token);
    } catch (error) { if (token === generation) { fail(error); throw error; } }
  }
  async function stop() { ++generation; update('stopping'); cleanup(); update('idle'); }
  return {
    start, stop, dispose: stop,
    async setMuted(muted = true) {
      if (typeof muted !== 'boolean') throw new TypeError('Game Boy mute expects a boolean.');
      const current = resource, token = generation, intent = ++audioIntent;
      if (!current || !['running', 'paused'].includes(status.state)) return false;
      if (muted) { current.audio?.silence(); status.muted = true; update(status.state); return true; }
      if (!status.audioSupported || current.debug || status.state !== 'running') return false;
      try {
        // Created synchronously so the browser sees the user gesture.
        current.audio ||= audioFactory();
        current.audio.setVolume(status.volume);
        await current.audio.resume();
        if (token !== generation || resource !== current || intent !== audioIntent || status.state !== 'running') return false;
        status.muted = false; update(status.state); return true;
      } catch (error) {
        if (token !== generation || resource !== current || intent !== audioIntent) return false;
        try { current.audio?.dispose(); } catch { /* best effort */ }
        current.audio = null; status.muted = true;
        safe(onOutput, `Game Boy sound unavailable: ${error?.message || error}`); update(status.state); return false;
      }
    },
    setVolume(volume) {
      if (!Number.isFinite(volume) || volume < 0 || volume > 1) throw new RangeError('Game Boy volume must be between 0 and 1.');
      status.volume = volume; resource?.audio?.setVolume(volume); update(status.state);
    },
    get status() { return {...status}; },
    pause(paused = true) {
      if (typeof paused !== 'boolean') throw new TypeError('Game Boy pause expects a boolean.');
      if (!resource || !['running','paused'].includes(status.state)) return;
      if (paused) {
        if(status.state==='paused')return;
        audioIntent++;resource.audio?.silence();
        release();if(raf!==null)cancelFrame(raf);raf=null;lastTime=null;
        if(resource.debug)status.debug=sample(resource.address,'pause');
        update('paused');
      }else if(status.state==='paused'){
        if(resource.debug&&status.debug?.atInstruction)resource.module._attic_debug_skip();
        delete status.debug;update('running');if(status.state==='running')schedule(generation);
      }
    },
    setDebugBreakpoints(points){
      if(!resource?.debug||!Array.isArray(points)||points.length>32||points.some(pc=>!Number.isInteger(pc)||pc<0||pc>=0x8000))return false;
      resource.points=[...new Set(points)];setPoints(resource.points);return true;
    },
    debugCommand(mode,address=0xc000){
      if(!resource?.debug||status.state!=='paused'||!['step','inspect'].includes(mode)||
         !Number.isInteger(address)||address<0xc000||address>0xdff0)return false;
      const r=resource, {module:m,emulator}=r;
      try{
        r.address=address;
        let reason='inspect', changed=false;
        if(mode==='step'){
          const before=m._attic_debug_retired(), pc=m._emulator_get_PC(emulator);
          reason='halted';
          setPoints([]);
          try{
            for(let attempts=0;attempts<8&&!m._attic_debug_waiting(emulator);attempts++){
              const event=m._emulator_run_until_f64(emulator,m._emulator_get_ticks_f64(emulator)+1);
              if(event&16)throw new Error('Game Boy CPU reached an invalid opcode.');
              if(event&1){status.frames++;changed=true;}
              if(m._attic_debug_retired()!==before){reason='step';break;}
              if(m._emulator_get_PC(emulator)!==pc){reason='interrupt';break;}
            }
          }finally{setPoints(r.points);}
        }
        status.debug=sample(address,reason);
        if(changed)paint(r);
        if(resource===r)update('paused');
        return true;
      }catch(error){fail(error);return false;}
    },
    /** Copy a bounded WRAM window; never read memory-mapped I/O. */
    inspectDebug(address = null) {
      if(!resource||!['running','paused'].includes(status.state))return null;
      const {module:m,emulator}=resource;
      if(typeof m._emulator_get_PC!=='function'||typeof m._emulator_get_A!=='function')return null;
      const pc=m._emulator_get_PC(emulator),a=m._emulator_get_A(emulator);
      if(!Number.isInteger(pc)||pc<0||pc>0xffff||!Number.isInteger(a)||a<0||a>255)return null;
      const ram=Number.isInteger(address)&&address>=0xc000&&address<=0xdff0&&typeof m._emulator_read_mem==='function'
        ?Uint8Array.from({length:16},(_,i)=>m._emulator_read_mem(emulator,address+i)):null;
      return {pc,a,address,ram};
    },
    key(code, down) {
      if (typeof down !== 'boolean') throw new TypeError('Game Boy key expects a boolean state.');
      if (!Object.hasOwn(KEYS, code) || !resource || status.state !== 'running') return false;
      if (down) held.add(code); else held.delete(code);
      resource.module['_set_joyp_' + KEYS[code]](resource.emulator, down ? 1 : 0);
      return true;
    },
  };
}
