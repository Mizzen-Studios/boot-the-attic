import {createGameBoyDebugModule} from './gameboy-debug-module.mjs';
import {createNesAudio, validateNesAudio} from './nes-audio.mjs';
// Browser-local binjgb WASM adapter. Vendor source is unchanged and MIT licensed.
const WIDTH = 160, HEIGHT = 144, CLOCK = 4194304;
// binjgb audio: 4096 stereo frames at 48 kHz, interleaved unsigned 8-bit PCM.
const AUDIO_RATE = 48000, AUDIO_FRAMES = 4096, AUDIO_VALUES = AUDIO_FRAMES * 2, AUDIO_CAPACITY_MAX = 8704;
const KEYS = Object.freeze({ArrowUp:'up', ArrowDown:'down', ArrowLeft:'left', ArrowRight:'right', KeyZ:'A', KeyX:'B', Enter:'start', ShiftRight:'select'});
// Optional lesson position probe: sprite 0's real OAM bytes (FE00 = Y, FE01 = X), read once at a genuine
// VBlank boundary (directly after the core's NEW_FRAME event). The core PPU-guards OAM reads, so a read is
// trusted only when LY says VBlank (144..153) and, when STAT is readable, the mode is 1. Blank, 0, 255 and
// off-screen values are ignored and retried for a bounded number of frames; nothing is ever substituted.
const OAM_Y_ADDRESS = 0xfe00, OAM_X_ADDRESS = 0xfe01, LY_ADDRESS = 0xff44, STAT_ADDRESS = 0xff41;
const PROBE_FRAMES_MAX = 120;
// Fully visible 8x8 sprite: screen X 0..152 and screen Y 0..136 (OAM X-8, Y-16).
const PROBE_X_MIN = 8, PROBE_X_MAX = 160, PROBE_Y_MIN = 16, PROBE_Y_MAX = 152;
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

export function createBrowserGameBoyAdapter({onFrame = () => {}, onStatus = () => {}, onOutput = () => {}, onLessonPosition = () => {},
  // Dependency injection supports lifecycle and real-WASM tests without claiming browser QA.
  runtimeFactory, debugFactory=createGameBoyDebugModule, createCanvas = () => document.createElement('canvas'),
  requestFrame = callback => requestAnimationFrame(callback), cancelFrame = id => cancelAnimationFrame(id),
  audioFactory = () => createNesAudio(),
} = {}) {
  let status = {state:'idle', frames:0, width:WIDTH, height:HEIGHT, muted:true, volume:0.35, audioSupported:false};
  let generation = 0, resource = null, raf = null, lastTime = null, audioIntent = 0;
  const held = new Set();
  // Handles are opaque frozen objects; payloads live only here and never leave the adapter.
  const playStates = new WeakMap();
  const STATE_EXPORTS = ['state_file_data_new', 'emulator_read_state', 'emulator_write_state', 'get_file_data_ptr', 'get_file_data_size', 'file_data_delete'];
  const hasStateApi = m => STATE_EXPORTS.every(name => typeof m['_' + name] === 'function');
  // Debug checkpoints are opaque, same-run, and only one (the latest) handle is valid.
  const debugStates = new WeakMap();
  let latestDebugHandle = null;
  const CHECKPOINT_MAX = 16 * 1024 * 1024;
  const hasCheckpointApi = m => typeof m._attic_debug_abi === 'function' && m._attic_debug_abi() === 2 &&
    ['size', 'write', 'read'].every(name => typeof m['_attic_debug_checkpoint_' + name] === 'function') &&
    typeof m._malloc === 'function' && typeof m._free === 'function';
  const safe = (callback, value) => { try { callback(value); } catch { /* UI exceptions cannot leak WASM allocations. */ } };
  const update = (state, error) => { status = {...status, state}; if (error) status.error = String(error.message || error); else delete status.error; safe(onStatus, {...status}); };
  // Clears the host-side set first, then zeroes every held button. One trapping call cannot leave the
  // remaining buttons stuck: all are attempted and the first error is rethrown afterwards.
  // Returns the released key codes so a caller can clear its own pressed-state visuals.
  const release = () => {
    const codes = [...held]; held.clear();
    const r = resource; let failure = null, failed = false;
    if (r) for (const code of codes) {
      try { r.module['_set_joyp_' + KEYS[code]](r.emulator, 0); }
      catch (error) { if (!failed) { failed = true; failure = error; } }
    }
    if (failed) throw failure;
    return codes;
  };
  const cleanup = () => {
    audioIntent++; status.muted = true; status.audioSupported = false; status.playStateSupported = false; delete status.lessonPositionSupported;
    if (resource?.probe) { resource.probe.done = true; resource.probe.pending = null; }
    if (raf !== null) cancelFrame(raf);
    raf = null; lastTime = null;
    delete status.debug;delete status.debugSupported;delete status.debugCheckpointSupported;delete status.debugAdvancedSupported;delete status.debugWatchesSupported;delete status.debugWatches;delete status.debugRefused;
    if (latestDebugHandle) debugStates.delete(latestDebugHandle);
    latestDebugHandle = null;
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
    r.context.putImageData(r.image,0,0);r.painted=true;safe(onFrame,r.canvas);
  }
  function sample(address,reason,target=resource){
    const {module:m,emulator}=target, pc=m._emulator_get_PC(emulator);
    const vram=m._attic_debug_vram?.(emulator);
    const patternBytes=Number.isInteger(vram)&&vram>0&&vram+6144<=m.HEAPU8.length?m.HEAPU8.slice(vram,vram+6144):null;
    return {reason,pc,a:m._emulator_get_A(emulator),sp:m._emulator_get_SP(emulator),flags:m._emulator_get_F(emulator),
      bc:m._emulator_get_BC(emulator),de:m._emulator_get_DE(emulator),hl:m._emulator_get_HL(emulator),
      atInstruction:!m._attic_debug_waiting(emulator),address,canStepOut:canStepOut(target),
      fetchBytes:pc<0x8000?Uint8Array.from({length:Math.min(24,0x8000-pc)},(_,i)=>m._emulator_read_mem(emulator,pc+i)):null,
      patternBytes,
      ram:Array.from({length:16},(_,i)=>m._emulator_read_mem(emulator,address+i))};
  }
  function setPoints(points,m=resource.module){
    new Uint16Array(m.HEAPU8.buffer,m._attic_debug_points(),32).set(points);
    if(!m._attic_debug_count(points.length))throw new Error('Game Boy breakpoint list rejected.');
  }
  // ---- Source-debug watches and bounded Step Over / Out (host-side; no native watch ABI is assumed). ----
  // Watches and call-frame tracking are adapter state. They are never stored in a checkpoint, so a
  // restore re-reads baselines from the restored core and drops frame tracking.
  // Budgets: one Game Boy frame is 70224 ticks. Armed play does at most one frame of work per RAF;
  // Step Over / Out does at most two frames of emulated time, synchronously, then refuses with 'limit'.
  const FRAME_TICKS = 70224;
  const WATCH_MAX = 8, ARMED_STEPS = FRAME_TICKS, NAV_STEPS = 2 * FRAME_TICKS, NAV_TICKS = 2 * FRAME_TICKS, NAV_RETIRED = FRAME_TICKS / 2, UNSAFE_STEPS = 64, FRAMES_MAX = 16;
  const ILLEGAL_OPCODES = new Set([0xd3,0xdb,0xdd,0xe3,0xe4,0xeb,0xec,0xed,0xf4,0xfc,0xfd]);
  const NAV_EXPORTS = ['_attic_debug_retired','_attic_debug_waiting','_attic_debug_skip','_emulator_read_mem','_emulator_get_SP','_emulator_get_PC','_emulator_run_until_f64','_emulator_get_ticks_f64'];
  const hasNavCore = m => NAV_EXPORTS.every(name => typeof m[name] === 'function');
  // Only plain WRAM reads: 0xC000-0xCFFF always, 0xD000-0xDFFF only when the cartridge is not CGB-capable (banked).
  const watchable = (r, a) => Number.isInteger(a) && a >= 0xc000 && (a <= 0xcfff || (!r.cgb && a <= 0xdfff));
  const mem = (r, a) => r.module._emulator_read_mem(r.emulator, a) & 255;
  const atBoundary = r => !r.module._attic_debug_waiting(r.emulator);
  function syncWatches(r) {
    if (r.watches.length) status.debugWatches = r.watches.map(w => ({address: w.address, value: w.value}));
    else delete status.debugWatches;
  }
  function watchHits(r) {
    const hits = [];
    for (const w of r.watches) { const value = mem(r, w.address); if (value !== w.value) hits.push({address: w.address, before: w.value, after: value}); }
    return hits;
  }
  function commitHits(r, hits) {
    for (const h of hits) { const w = r.watches.find(x => x.address === h.address); if (w) w.value = h.after; }
    syncWatches(r);
  }
  function stackWord(r, sp) {
    const ok = a => (a >= 0xc000 && a <= 0xdfff) || (a >= 0xff80 && a <= 0xfffe);
    if (!Number.isInteger(sp) || !ok(sp) || !ok(sp + 1)) return null;
    return mem(r, sp) | (mem(r, sp + 1) << 8);
  }
  // Step Out is offered only when the innermost tracked frame still matches the real stack:
  // SP is below the call site's SP and the return address stored there is the one recorded.
  function canStepOut(t) {
    try {
      const f = t.calls?.at(-1);
      if (!f || !hasNavCore(t.module) || t.module._attic_debug_waiting(t.emulator)) return false;
      const sp = t.module._emulator_get_SP(t.emulator);
      return sp < f.sp && stackWord(t, f.sp - 2) === f.ret;
    } catch { return false; }
  }
  // A breakpoint stop remembers its PC so only a consumed breakpoint is skipped when resuming.
  function markStop(r, reason) { r.bpPc = reason === 'breakpoint' ? r.module._emulator_get_PC(r.emulator) : null; }
  function classifyCall(r, pc) {
    if (pc >= 0x8000) return null;
    const op = mem(r, pc);
    if (op === 0xcd || op === 0xc4 || op === 0xcc || op === 0xd4 || op === 0xdc) {
      if (pc + 2 >= 0x8000) return null;
      return {conditional: op !== 0xcd, target: mem(r, pc + 1) | (mem(r, pc + 2) << 8), ret: pc + 3};
    }
    if ((op & 0xc7) === 0xc7) return {conditional: false, target: op & 0x38, ret: pc + 1};
    return null;
  }
  // One emulated tick of progress; counts frames the way the normal loop does.
  function micro(r, acc) {
    const m = r.module, e = r.emulator;
    const event = m._emulator_run_until_f64(e, m._emulator_get_ticks_f64(e) + 1);
    if (event & 16) throw new Error('Game Boy CPU reached an invalid opcode.');
    if (event & 1) { status.frames++; acc.changed = true; }
    return event;
  }
  // Existing single-step semantics: run only while at an instruction boundary until one instruction retires.
  function stepOne(r, acc) {
    const m = r.module, e = r.emulator, before = m._attic_debug_retired(), pc = m._emulator_get_PC(e);
    let reason = 'halted';
    setPoints([]);
    try {
      for (let attempts = 0; attempts < 8 && !m._attic_debug_waiting(e); attempts++) {
        micro(r, acc);
        if (m._attic_debug_retired() !== before) { reason = 'step'; break; }
        if (m._emulator_get_PC(e) !== pc) { reason = 'interrupt'; break; }
      }
    } finally { setPoints(r.points); }
    return reason;
  }
  // Armed play: runs tick by tick and stops only when a watched byte changed AND the core is at an instruction boundary.
  function runArmed(r, target) {
    const m = r.module, e = r.emulator, acc = {changed: false};
    let unsafe = 0;
    const halt = (reason, extra) => {
      audioIntent++; r.audio?.silence();
      markStop(r, reason);
      status.debug = {...sample(r.address, reason), ...extra}; release(); lastTime = null; update('paused');
    };
    for (let i = 0; i < ARMED_STEPS && m._emulator_get_ticks_f64(e) < target; i++) {
      const event = micro(r, acc);
      const hits = watchHits(r);
      if (event & 8) { commitHits(r, hits); halt('breakpoint', hits.length ? {watch: hits} : {}); break; }
      if (hits.length) {
        if (atBoundary(r)) { commitHits(r, hits); halt('watch', {watch: hits}); break; }
        if (++unsafe > UNSAFE_STEPS) {
          // Cannot prove an opcode boundary: stop watching rather than report a guess.
          r.watches = []; syncWatches(r); status.debugRefused = 'unknown-boundary';
          halt('watch-refused'); safe(onOutput, 'Game Boy watch disarmed: no safe instruction boundary.'); break;
        }
      } else unsafe = 0;
    }
    return acc;
  }
  // Runs until the call whose return address is `ret` and whose pre-call SP is `sp0` has returned.
  function runToReturn(r, ret, sp0, acc) {
    const m = r.module, e = r.emulator, start = m._attic_debug_retired(), t0 = m._emulator_get_ticks_f64(e);
    let unsafe = 0;
    for (let i = 0; i < NAV_STEPS; i++) {
      if (m._emulator_get_ticks_f64(e) - t0 > NAV_TICKS) break;
      const event = micro(r, acc);
      const hits = watchHits(r), ok = atBoundary(r);
      if (event & 8) { commitHits(r, hits); return {why: 'breakpoint', hits}; }
      if (hits.length) {
        if (ok) { commitHits(r, hits); return {why: 'watch', hits}; }
        if (++unsafe > UNSAFE_STEPS) { r.watches = []; syncWatches(r); return {why: 'unknown-boundary', hits: []}; }
      }
      if (ok) {
        const pc = m._emulator_get_PC(e), sp = m._emulator_get_SP(e);
        if (pc === ret && sp === sp0) return {why: 'done', hits: []};
        // SP back at or above the call site without the matching return: identity lost.
        if (sp >= sp0) return {why: 'return-mismatch', hits: []};
      }
      if (((m._attic_debug_retired() - start) >>> 0) > NAV_RETIRED) return {why: 'limit', hits: []};
    }
    return {why: 'limit', hits: []};
  }
  function refuse(r, why, mode) {
    status.debugRefused = why;
    safe(onOutput, `Game Boy debugger refused ${mode}: ${why}.`);
    safe(onStatus, {...status});
    return false;
  }
  // Pre-flight for Step Over / Out. Returns a refusal reason or null. Does not touch the core.
  function navRefusal(r, mode) {
    const m = r.module;
    if (!hasNavCore(m)) return 'unsupported-core';
    if (r.romBytes.length !== 32768 || r.romBytes[0x147] !== 0) return 'unsupported-cartridge';
    if (!atBoundary(r)) return 'unknown-boundary';
    const pc = m._emulator_get_PC(r.emulator), sp = m._emulator_get_SP(r.emulator);
    if (!Number.isInteger(pc) || pc < 0 || pc >= 0x8000) return 'unsupported-code';
    const op = mem(r, pc);
    if (op === 0x76 || op === 0x10 || ILLEGAL_OPCODES.has(op)) return 'unsupported-opcode';
    if (mode === 'out') {
      const f = r.calls.at(-1);
      if (!f) return 'no-frame';
      if (!(sp < f.sp) || stackWord(r, f.sp - 2) !== f.ret) return 'return-mismatch';
    } else if (classifyCall(r, pc) && stackWord(r, sp - 2) === null) return 'unsupported-stack';
    return null;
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
  // Called only directly after a NEW_FRAME event of the normal (non-debug, unarmed) loop.
  function probeFrame(r) {
    const p = r.probe;
    if (!p || p.done || p.pending) return;
    if (++p.attempts > PROBE_FRAMES_MAX) { p.done = true; return; }
    try {
      const m = r.module, e = r.emulator, read = address => m._emulator_read_mem(e, address);
      const ly = read(LY_ADDRESS);
      if (!Number.isInteger(ly) || ly < 144 || ly > 153) return;
      const stat = read(STAT_ADDRESS);
      if (Number.isInteger(stat) && (stat & 3) !== 1) return;
      const oamY = read(OAM_Y_ADDRESS), oamX = read(OAM_X_ADDRESS);
      if (!Number.isInteger(oamY) || !Number.isInteger(oamX) || oamY < PROBE_Y_MIN || oamY > PROBE_Y_MAX || oamX < PROBE_X_MIN || oamX > PROBE_X_MAX) return;
      const ticks = m._emulator_get_ticks_f64(e);
      p.pending = {oamX, oamY, ly, mode: Number.isInteger(stat) ? stat & 3 : null, frame: status.frames, ticks: Number.isFinite(ticks) ? ticks : null};
      p.done = true;
    } catch { p.done = true; }
  }
  // Delivered after the frame is painted, never from inside the emulation loop, so a callback that stops
  // the session cannot free the core while it is still being read.
  function deliverProbe(r, token) {
    const p = r.probe, found = p?.pending;
    if (!found) return;
    p.pending = null;
    if (token !== generation || resource !== r || r.probe !== p || status.state !== 'running') return;
    safe(p.onSample || onLessonPosition, Object.freeze({...found, screenX: found.oamX - 8, screenY: found.oamY - 16, probe: p.id}));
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
      // Unarmed play keeps the original fast path; only armed watches use tick-by-tick checking.
      if (r.debug && r.watches.length) { changed = runArmed(r, target).changed; ended = true; }
      // Both emulated time and event count are bounded, including faulty runtimes.
      else for (let events = 0; events < 128; events++) {
        const event = r.module._emulator_run_until_f64(r.emulator, target);
        if (event & 1) { status.frames++; changed = true; if (r.probe && !r.probe.done) probeFrame(r); }
        if (event & 2 && !r.debug && r.audio && !status.muted) {
          try { r.audio.play(readAudio(r), AUDIO_RATE); }
          catch (error) { dropAudio(r, error?.message); audioChanged = true; }
        }
        if(r.debug&&(event&16))throw new Error('Game Boy CPU reached an invalid opcode.');
        if(r.debug&&(event&8)){
          audioIntent++;r.audio?.silence();
          markStop(r,'breakpoint');status.debug=sample(r.address,'breakpoint');release();lastTime=null;update('paused');ended=true;break;
        }
        if (event & 4) { ended = true; break; }
      }
      if (!ended) throw new Error('Game Boy runtime exceeded its frame event budget.');
      if (audioChanged && token === generation && resource === r) update(status.state);
      if(changed&&token===generation&&resource===r){
        paint(r);
        if(token===generation&&status.state==='running')safe(onStatus,{...status});
      }
      deliverProbe(r, token);
      if (token === generation && status.state === 'running') schedule(token);
    } catch (error) { if (token === generation) fail(error); }
  }
  async function start({program, filename = 'PROGRAM.GB', debug=false, positionProbe = null} = {}) {
    const token = ++generation;
    cleanup(); status.frames = 0; status.volume = 0.35; update('loading');
    try {
      const bytes = validateGameBoyROM(program).slice();
      if(debug&&(bytes.length!==32768||bytes[0x147]!==0))throw new Error('Game Boy source debugging requires a 32 KiB ROM-only build.');
      const factory = debug?debugFactory:runtimeFactory || await loadFactory();
      if (token !== generation) return;
      // Kept so a restore can build its candidate in a fresh, separate WASM module.
      const options = {locateFile: name => new URL('../vendor/binjgb/' + name, import.meta.url).href,
        print: line => { if (token === generation) safe(onOutput, String(line)); },
        printErr: line => { if (token === generation) safe(onOutput, String(line)); }};
      const module = await factory({...options});
      if (token !== generation) return;
      resource = {module, rom:0, emulator:0, joypad:0, steps:0,debug,address:0xc000,points:[],watches:[],calls:[],bpPc:null,cgb:(bytes[0x143]&0x80)!==0, romBytes:bytes, factory, options, busy:false};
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
      if(debug){
        status.debugSupported=true;status.debugCheckpointSupported=hasCheckpointApi(module);
        // Advanced stepping and watches need the native navigation exports and the 32 KiB ROM-only runtime (checked above).
        const advanced=hasNavCore(module)&&typeof module._attic_debug_points==='function'&&typeof module._attic_debug_count==='function'&&
          bytes.length===32768&&bytes[0x147]===0;
        if(advanced){status.debugAdvancedSupported=true;status.debugWatchesSupported=true;}
        status.debug=sample(0xc000,'pause');
      }
      // The debug build can lack the audio exports; never offer sound there.
      status.audioSupported = !debug && typeof module._get_audio_buffer_ptr === 'function' && typeof module._get_audio_buffer_capacity === 'function';
      status.playStateSupported = debug ? status.debugCheckpointSupported === true : hasStateApi(module);
      // Opt-in, normal play only, and only when the core can really be read. Never a fallback value.
      if (!debug && positionProbe !== null && typeof positionProbe === 'object' && typeof module._emulator_read_mem === 'function') {
        resource.probe = {id: positionProbe, onSample: typeof positionProbe.onSample === 'function' ? positionProbe.onSample : null, attempts: 0, done: false, pending: null};
        status.lessonPositionSupported = true;
      }
      update(debug?'paused':'running');
      if (token !== generation || !resource) return;
      safe(onOutput, `${filename}: running locally in binjgb WASM (${debug?'audio unavailable in debug mode':status.audioSupported?'audio muted':'audio unavailable'}).`);
      if(token===generation&&debug)paint(resource);
      if(token===generation&&status.state==='running')schedule(token);
    } catch (error) { if (token === generation) { fail(error); throw error; } }
  }
  async function stop() { ++generation; update('stopping'); cleanup(); update('idle'); }
  const api = {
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
    /** Snapshot native core state of the active paused normal-play session. */
    async capturePlayState() {
      if (resource?.debug) return saveDebugCheckpoint();
      const r = resource, token = generation;
      if (!r || r.debug || r.busy || !status.playStateSupported || status.state !== 'paused') throw new Error('Game Boy snapshots need a paused, loaded normal-play session that is not busy.');
      // Frame-ready gate: only output that was actually drawn can be recaptured.
      if (!r.painted) throw new Error('Game Boy snapshot needs a displayed frame; resume until one is drawn, then pause.');
      const m = r.module;
      let fd = 0;
      try {
        fd = m._state_file_data_new(r.emulator);
        if (!fd) throw new Error('Game Boy state buffer allocation failed.');
        if (m._emulator_write_state(r.emulator, fd) !== 0) throw new Error('Game Boy core could not write its state.');
        const ptr = m._get_file_data_ptr(fd), size = m._get_file_data_size(fd);
        if (!Number.isInteger(ptr) || !Number.isInteger(size) || size <= 0 || ptr < 0 || ptr + size > m.HEAPU8.length) throw new Error('Invalid Game Boy state buffer.');
        const state = m.HEAPU8.slice(ptr, ptr + size);
        // The last drawn pixels, not the native buffer, which is blank in a freshly restored core.
        const frame = Uint8ClampedArray.from(r.image.data);
        if (frame.length !== WIDTH * HEIGHT * 4) throw new Error('Invalid Game Boy frame buffer.');
        if (token !== generation || resource !== r || status.state !== 'paused') throw new Error('Game Boy session changed during capture.');
        const handle = Object.freeze(Object.create(null));
        playStates.set(handle, {token, resource: r, state, frame, frames: status.frames});
        return handle;
      } finally { if (fd) try { m._file_data_delete(fd); } catch { /* best effort */ } }
    },
    /** Restore a handle from this same session; the current emulator is replaced only after success. */
    async restorePlayState(handle) {
      if (resource?.debug) return restoreDebugCheckpoint(handle);
      const snap = handle !== null && typeof handle === 'object' ? playStates.get(handle) : undefined;
      const r = resource, token = generation;
      if (!snap || !r || snap.resource !== r || snap.token !== token) throw new Error('Game Boy snapshot does not belong to this session.');
      if (r.busy) throw new Error('Game Boy restore is already in progress.');
      if (r.debug || !status.playStateSupported || status.state !== 'paused') throw new Error('Game Boy restore needs a paused, loaded normal-play session.');
      const current = () => token === generation && resource === r && status.state === 'paused';
      // Set before the first await so a second call, capture or resume sees the busy state.
      r.busy = true;
      // The candidate lives in its own WASM module, so a native exit() or heap fault
      // there cannot poison the active module. Every address below belongs to `m`.
      let m = null, rom = 0, emulator = 0, joypad = 0, fd = 0;
      const freeCandidate = () => {
        if (!m) return;
        try { if (fd) m._file_data_delete(fd); } catch { /* best effort */ }
        try { if (emulator) m._emulator_delete(emulator); } catch { /* best effort */ }
        try { if (joypad) m._joypad_delete(joypad); } catch { /* best effort */ }
        try { if (rom) m._free(rom); } catch { /* best effort */ }
        fd = emulator = joypad = rom = 0;
      };
      try {
        m = await r.factory({...r.options});
        if (!current()) throw new Error('Game Boy session changed during restore.');
        if (!hasStateApi(m)) throw new Error('Game Boy restore core lacks state support.');
        rom = m._malloc(r.romBytes.length);
        if (!rom) throw new Error('Game Boy ROM allocation failed.');
        m.HEAPU8.set(r.romBytes, rom);
        emulator = m._emulator_new_simple(rom, r.romBytes.length, AUDIO_RATE, AUDIO_FRAMES, 2);
        if (!emulator) throw new Error('Game Boy restore could not create an emulator.');
        joypad = m._joypad_new();
        if (!joypad) throw new Error('Game Boy joypad allocation failed.');
        m._emulator_set_default_joypad_callback(emulator, joypad);
        m._emulator_set_builtin_palette(emulator, 79);
        fd = m._state_file_data_new(emulator);
        if (!fd) throw new Error('Game Boy state buffer allocation failed.');
        const ptr = m._get_file_data_ptr(fd), size = m._get_file_data_size(fd);
        if (size !== snap.state.length || !Number.isInteger(ptr) || ptr < 0 || ptr + size > m.HEAPU8.length) throw new Error('Game Boy snapshot does not match this core.');
        m.HEAPU8.set(snap.state, ptr);
        if (m._emulator_read_state(emulator, fd) !== 0) throw new Error('Game Boy core rejected the snapshot.');
        if (!current()) throw new Error('Game Boy session changed during restore.');
      } catch (error) {
        freeCandidate();
        r.busy = false;
        throw error;
      }
      // No await from the final check to the end of the commit.
      try { m._file_data_delete(fd); } catch { /* best effort */ }
      fd = 0;
      // Commit: module and its three addresses swap together; the old ones are freed
      // with the old module only.
      const old = {module: r.module, emulator: r.emulator, joypad: r.joypad, rom: r.rom};
      Object.assign(r, {module: m, emulator, joypad, rom, steps: 0});
      r.busy = false;
      // A restored core is no longer the startup state.
      if (r.probe) { r.probe.done = true; r.probe.pending = null; }
      audioIntent++; try { r.audio?.silence(); } catch { /* best effort after commit */ }
      lastTime = null; status.frames = snap.frames;
      // Cleanup of the replaced core cannot undo or fail a committed restore.
      // Like upstream, delete the emulator and also free its ROM allocation.
      try { old.module._emulator_delete(old.emulator); } catch { /* best effort */ }
      try { old.module._joypad_delete(old.joypad); } catch { /* best effort */ }
      try { old.module._free(old.rom); } catch { /* best effort */ }
      // The captured frame is shown because a paused core is never advanced to redraw.
      try { r.image.data.set(snap.frame); r.context.putImageData(r.image, 0, 0); r.painted = true; } catch { /* keep prior canvas */ }
      // onFrame may call stop(); only report state if this session is still current.
      safe(onFrame, r.canvas);
      if (token === generation && resource === r && status.state === 'paused') update('paused');
      return true;
    },
  };
  /** Save an opaque same-run checkpoint of the paused source debugger. Returns a handle; only the latest stays valid. */
  async function saveDebugCheckpoint() {
      const r = resource, token = generation;
      if (!r || !r.debug || r.busy || !status.debugCheckpointSupported || status.state !== 'paused') throw new Error('Game Boy debugger checkpoints need a paused debug session that is not busy.');
      if (!r.painted) throw new Error('Game Boy checkpoint needs a displayed frame.');
      const m = r.module;
      let ptr = 0;
      try {
        const size = m._attic_debug_checkpoint_size(r.emulator);
        if (!Number.isInteger(size) || size <= 0 || size > CHECKPOINT_MAX) throw new Error('Invalid Game Boy checkpoint size.');
        ptr = m._malloc(size);
        if (!ptr) throw new Error('Game Boy checkpoint allocation failed.');
        if (!Number.isInteger(ptr) || ptr < 0 || ptr + size > m.HEAPU8.length) throw new Error('Invalid Game Boy checkpoint buffer.');
        if (m._attic_debug_checkpoint_write(r.emulator, ptr, size) !== 1) throw new Error('Game Boy core refused the checkpoint.');
        const bytes = m.HEAPU8.slice(ptr, ptr + size);
        // Exactly what is displayed, not the native framebuffer, which can be partial.
        const frame = Uint8ClampedArray.from(r.image.data);
        if (frame.length !== WIDTH * HEIGHT * 4) throw new Error('Invalid Game Boy frame buffer.');
        if (token !== generation || resource !== r || r.module !== m || status.state !== 'paused') throw new Error('Game Boy session changed during checkpoint.');
        const handle = Object.freeze(Object.create(null));
        // Drop the previous payload so a held old handle retains nothing.
        if (latestDebugHandle) debugStates.delete(latestDebugHandle);
        debugStates.set(handle, {token, resource: r, bytes, frame, frames: status.frames, address: r.address});
        latestDebugHandle = handle;
        return handle;
      } finally { if (ptr) try { m._free(ptr); } catch { /* best effort */ } }
  }
  /** Restore the latest checkpoint of this run; the live core is replaced only after the candidate is fully ready. */
  async function restoreDebugCheckpoint(handle) {
      const snap = handle !== null && typeof handle === 'object' ? debugStates.get(handle) : undefined;
      const r = resource, token = generation;
      if (!snap || !r || snap.resource !== r || snap.token !== token || handle !== latestDebugHandle) throw new Error('Game Boy checkpoint does not belong to this run or is not the latest.');
      if (r.busy) throw new Error('Game Boy restore is already in progress.');
      if (!r.debug || !status.debugCheckpointSupported || status.state !== 'paused') throw new Error('Game Boy restore needs a paused debug session.');
      const current = () => token === generation && resource === r && status.state === 'paused' && handle === latestDebugHandle;
      r.busy = true;
      let m = null, rom = 0, emulator = 0, joypad = 0, buffer = 0, view = null, watchValues = [];
      const freeCandidate = () => {
        if (!m) return;
        try { if (buffer) m._free(buffer); } catch { /* best effort */ }
        try { if (emulator) m._emulator_delete(emulator); } catch { /* best effort */ }
        try { if (joypad) m._joypad_delete(joypad); } catch { /* best effort */ }
        try { if (rom) m._free(rom); } catch { /* best effort */ }
        buffer = emulator = joypad = rom = 0;
      };
      try {
        m = await r.factory({...r.options});
        if (!current()) throw new Error('Game Boy session changed during restore.');
        if (!hasCheckpointApi(m)) throw new Error('Game Boy restore core lacks checkpoint support.');
        rom = m._malloc(r.romBytes.length);
        if (!rom) throw new Error('Game Boy ROM allocation failed.');
        m.HEAPU8.set(r.romBytes, rom);
        emulator = m._emulator_new_simple(rom, r.romBytes.length, AUDIO_RATE, AUDIO_FRAMES, 2);
        if (!emulator) throw new Error('Game Boy restore could not create an emulator.');
        joypad = m._joypad_new();
        if (!joypad) throw new Error('Game Boy joypad allocation failed.');
        m._emulator_set_default_joypad_callback(emulator, joypad);
        m._emulator_set_builtin_palette(emulator, 79);
        if (m._attic_debug_checkpoint_size(emulator) !== snap.bytes.length) throw new Error('Game Boy checkpoint does not match this core.');
        buffer = m._malloc(snap.bytes.length);
        if (!buffer || !Number.isInteger(buffer) || buffer < 0 || buffer + snap.bytes.length > m.HEAPU8.length) throw new Error('Game Boy checkpoint allocation failed.');
        m.HEAPU8.set(snap.bytes, buffer);
        if (m._attic_debug_checkpoint_read(emulator, buffer, snap.bytes.length) !== 1) throw new Error('Game Boy core rejected the checkpoint.');
        // Current breakpoint definitions, not whatever the checkpoint held.
        setPoints(r.points, m);
        for (const key of Object.values(KEYS)) m['_set_joyp_' + key](emulator, 0);
        view = sample(snap.address, 'pause', {module: m, emulator});
        // Baselines come from the restored core, never from before the restore.
        watchValues = r.watches.map(w => m._emulator_read_mem(emulator, w.address) & 255);
        if (!current()) throw new Error('Game Boy session changed during restore.');
      } catch (error) {
        freeCandidate();
        r.busy = false;
        throw error;
      }
      // No await from the final check to the end of the commit; nothing below may throw before the swap.
      try { m._free(buffer); } catch { /* best effort */ }
      buffer = 0;
      const old = {module: r.module, emulator: r.emulator, joypad: r.joypad, rom: r.rom};
      Object.assign(r, {module: m, emulator, joypad, rom, steps: 0, address: snap.address});
      // The candidate's keys were zeroed above; only the host-side held set needs clearing.
      // The old core is never touched here, so nothing can throw before it is replaced.
      held.clear();
      r.busy = false;
      // Watch definitions persist; baselines are rebuilt and call-frame tracking is dropped (not in checkpoints).
      r.watches = r.watches.map((w, i) => ({address: w.address, value: watchValues[i]}));
      r.calls = []; r.bpPc = null; delete status.debugRefused; syncWatches(r);
      audioIntent++; try { r.audio?.silence(); } catch { /* best effort */ }
      lastTime = null; status.frames = snap.frames; status.debug = view;
      try { old.module._emulator_delete(old.emulator); } catch { /* best effort */ }
      try { old.module._joypad_delete(old.joypad); } catch { /* best effort */ }
      try { old.module._free(old.rom); } catch { /* best effort */ }
      // Show the saved image only now; the candidate's native framebuffer is not the display.
      try { r.image.data.set(snap.frame); r.context.putImageData(r.image, 0, 0); r.painted = true; } catch { /* keep prior canvas */ }
      safe(onFrame, r.canvas);
      if (token === generation && resource === r && status.state === 'paused') update('paused');
      return true;
  }
  Object.assign(api, {
    saveDebugCheckpoint, restoreDebugCheckpoint,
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
        // A restore awaiting its candidate module must stay paused.
        if(resource.busy)return;
        if(resource.debug&&status.debug?.atInstruction)resource.module._attic_debug_skip();
        // Free-running code invalidates any tracked call frames.
        resource.calls=[];delete status.debugRefused;
        delete status.debug;update('running');if(status.state==='running')schedule(generation);
      }
    },
    setDebugBreakpoints(points){
      if(!resource?.debug||resource.busy||!Array.isArray(points)||points.length>32||points.some(pc=>!Number.isInteger(pc)||pc<0||pc>=0x8000))return false;
      resource.points=[...new Set(points)];setPoints(resource.points);return true;
    },
    /** Arm up to eight distinct unbanked WRAM bytes for value-change stops. [] disarms. Needs a paused debug session at an instruction boundary. */
    setDebugWatches(addresses){
      const r=resource;
      if(!r?.debug||r.busy||status.state!=='paused'||!Array.isArray(addresses)||addresses.length>WATCH_MAX||
         new Set(addresses).size!==addresses.length||!addresses.every(a=>watchable(r,a)))return false;
      try{
        if(addresses.length&&(!hasNavCore(r.module)||!atBoundary(r)))return false;
        r.watches=addresses.map(address=>({address,value:mem(r,address)}));
        syncWatches(r);delete status.debugRefused;update('paused');return true;
      }catch(error){fail(error);return false;}
    },
    /** Modes: step, over, out, inspect. over/out return false (with status.debugRefused) when refused. */
    debugCommand(mode,address=0xc000){
      const nav=mode==='over'||mode==='out';
      if(!resource?.debug||resource.busy||status.state!=='paused'||!['step','over','out','inspect'].includes(mode)||
         !Number.isInteger(address)||address<0xc000||address>0xdff0){
        return nav&&resource?.debug?refuse(resource,resource.busy?'busy':status.state==='paused'?'bad-address':'normal-play',mode):false;
      }
      const r=resource, {module:m,emulator}=r;
      try{
        if(nav){const why=navRefusal(r,mode);if(why)return refuse(r,why,mode);}
        r.address=address;delete status.debugRefused;
        const acc={changed:false};
        let reason='inspect', refused=null, hits=[];
        if(mode==='step'||mode==='over'){
          const pc0=m._emulator_get_PC(emulator), sp0=m._emulator_get_SP(emulator);
          const call=hasNavCore(m)?classifyCall(r,pc0):null;
          reason=stepOne(r,acc);
          hits=r.watches.length&&atBoundary(r)?watchHits(r):[];if(hits.length)commitHits(r,hits);
          const pc=m._emulator_get_PC(emulator), sp=m._emulator_get_SP(emulator);
          if(reason!=='step'){r.calls=[];if(mode==='over')refused=reason;}
          else if(call){
            if(pc===call.ret&&sp===sp0){/* conditional call not taken: ordinary step */}
            else if(sp===sp0-2&&pc===call.target&&stackWord(r,sp)===call.ret){
              if(mode==='over'&&!hits.length){
                const run=runToReturn(r,call.ret,sp0,acc);
                hits=run.hits;
                if(run.why==='done')reason='over';
                else if(run.why==='breakpoint'||run.why==='watch')reason=run.why;
                else refused=reason=run.why;
              }else if(mode==='over')reason='watch';
              else{r.calls.push({ret:call.ret,sp:sp0});if(r.calls.length>FRAMES_MAX)r.calls.shift();}
            }else{r.calls=[];reason='interrupt';if(mode==='over')refused='interrupt';}
          }else{
            const top=r.calls.at(-1);
            if(top&&sp>=top.sp){if(pc===top.ret&&sp===top.sp)r.calls.pop();else r.calls=[];}
          }
        }else if(mode==='out'){
          const f=r.calls.at(-1);
          // Skip only a breakpoint this stop actually consumed; after Step into, a breakpoint at the
          // callee's first instruction has not fired yet and must still stop Step Out.
          if(r.bpPc===m._emulator_get_PC(emulator))m._attic_debug_skip();
          const run=runToReturn(r,f.ret,f.sp,acc);
          hits=run.hits;
          if(run.why==='done'){r.calls.pop();reason='out';}
          else if(run.why==='breakpoint'||run.why==='watch')reason=run.why;
          else refused=reason=run.why;
        }
        if(mode!=='inspect')markStop(r,reason);
        status.debug={...sample(address,reason),...(hits.length?{watch:hits}:{})};
        if(refused){status.debugRefused=refused;safe(onOutput,`Game Boy debugger stopped ${mode}: ${refused}.`);}
        if(acc.changed)paint(r);
        if(resource===r)update('paused');
        return !refused;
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
      // A pressed key means the screen may no longer show the startup position; stop probing.
      if (down && resource.probe) { resource.probe.done = true; resource.probe.pending = null; }
      resource.module['_set_joyp_' + KEYS[code]](resource.emulator, down ? 1 : 0);
      return true;
    },
    /**
     * Release every held Game Boy button (keyboard, touch or controller). Same path as pause and teardown.
     * Safe in any state, including idle and after stop. Returns the key codes that were held, so the room
     * can clear its pressed visuals. Never throws: a trapping core is reported through onOutput.
     */
    releaseKeys() {
      const codes = [...held];
      try { release(); }
      catch (error) { safe(onOutput, `Game Boy key release failed: ${error?.message || error}`); }
      return codes;
    },
  });
  return api;
}
