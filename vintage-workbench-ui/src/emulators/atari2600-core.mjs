// SECOND LIFE integration of pinned 6502.ts CPU/TIA/RIOT hardware (MIT).
// No BIOS, commercial cartridge, DOM, network or high-level game simulation.
import {Board, Config, ArrayBufferSurface} from '../vendor/6502ts/hardware.mjs';
import {Atari2600Cartridge} from './atari2600-cartridge.mjs';
import {ATARI2600_WIDTH, ATARI2600_HEIGHT, atari2600CartridgeInfo} from './atari2600-format.mjs';
// The pinned 6502.ts bundle does not export its execution-state enum.
const FETCH = 1, EXECUTE = 2;
const FRAME_CLOCK_CAP = 300 * 228;
const STEP_CLOCK_CAP = 3 * 228;
// Step Over/Out stop at the next fetch boundary after this many color clocks (three frame batches).
const RUN_CLOCK_CAP = 3 * FRAME_CLOCK_CAP;
const WATCH_LIMIT = 8, FRAME_LIMIT = 64, JSR = 0x20, RTS = 0x60;

// One game frame is about 524 samples; a 3-frame batch plus one partial buffer fits well below this.
const MAX_AUDIO_SAMPLES = 4096, MAX_PCM_BUFFER = 2048;

/**
 * @param {Uint8Array} program
 * @param {object} [options] Cartridge options, unchanged.
 * @param {{audio?: boolean, bankedCalls?: boolean, tiaActivity?: boolean}} [features] All are opt-in and off for every existing caller.
 * tiaActivity keeps the newest 32 observed CPU bus writes that decode to TIA ($00..$2c) and reports them as
 * optional inspectDebug().tiaWrites. The clock is observation time (core color clocks since load or the last
 * successful restore) at the bus-write call. It is not a raster position and not when TIA applies the write.
 * bankedCalls (detached proof prototype) enables Step Over/Out on F8/F6/F4 from opcodes observed on the real CPU
 * bus read. It has no effect on 2K/4K boards.
 */
export function createAtari2600Core(program, options, {audio = false, bankedCalls = false, tiaActivity = false} = {}) {
  if (typeof audio !== 'boolean') throw new TypeError('Atari 2600 audio option must be a boolean.');
  if (typeof tiaActivity !== 'boolean') throw new TypeError('Atari 2600 tiaActivity option must be a boolean.');
  if (typeof bankedCalls !== 'boolean') throw new TypeError('Atari 2600 bankedCalls option must be a boolean.');
  const {board: boardId} = atari2600CartridgeInfo(program, options);
  const bytes = program.slice();
  let disposed = false, frames = 0, generation = 0, scanlines = 0, clocks = 0;
  let paused = false, resumeAddress = null;
  // Debug-only state. Watches are read-only byte comparisons at fetch boundaries. Call tracking is a shadow
  // of real JSR/RTS retirements, proven against the 6507 stack bytes. It is dropped whenever continuity is unknown.
  let totalClocks = 0, observed = false, lost = false, pending = null;
  let watchAddrs = [], watchBase = [];
  /** @type {{sp: number, ret: number, bank?: number}[]} */
  const callFrames = [];
  // Banked proof only: the instruction fetched by the real CPU since the last boundary classification, and the
  // read probe that exists only while one bracketed board.tick runs.
  let inflight = null, probe = null, lostDetail = 'frame-lost';
  // True only inside an existing debugger observation window (retireInstruction, pauseDebug, or a frame with
  // watches/points). Free-running banked frames with no observers take the plain board.tick path.
  let proofWindow = false;
  // Audio is accepted only from ticks inside frame(); any other tick makes the partly filled buffer stale.
  let capturing = false, stale = false, audioCount = 0;
  /** @type {Set<number>} */
  let points = new Set();
  const pixels = new Uint32Array(ATARI2600_WIDTH * ATARI2600_HEIGHT).fill(0xff000000);
  const cartridge = new Atari2600Cartridge(bytes, options);
  const board = new Board(audio
    ? Config.create({enableAudio:true, pcmAudio:true, randomSeed:2600, frameStart:36})
    : Config.create({enableAudio:false, randomSeed:2600, frameStart:36}), cartridge);
  let audioRate = 0;
  const audioOut = audio ? new Float32Array(MAX_AUDIO_SAMPLES) : null;
  if (audio) {
    const channel = board.getPCMChannel();
    const size = channel?.getFrameSize?.(), rate = channel?.getSampleRate?.();
    if (!channel || !channel.newFrame || typeof channel.setFrameBufferFactory !== 'function' ||
        !Number.isInteger(size) || size < 1 || size > MAX_PCM_BUFFER || !Number.isInteger(rate) || rate < 8000 || rate > 96000)
      throw new Error('This 6502.ts build does not expose a usable PCM audio channel.');
    audioRate = rate;
    // The upstream AudioOutputBuffer interface. One reused buffer: the handler copies synchronously.
    const content = new Float32Array(size);
    const pcmBuffer = {getLength: () => size, getContent: () => content, getSampleRate: () => rate, replaceUnderlyingBuffer() {}};
    channel.setFrameBufferFactory(() => pcmBuffer);
    channel.newFrame.addHandler(buffer => {
      const wasStale = stale; stale = false;
      if (disposed || !capturing || wasStale) return;
      const samples = buffer.getContent(), length = buffer.getLength();
      if (!(samples instanceof Float32Array) || length !== size || buffer.getSampleRate() !== rate) return;
      if (audioCount + length > MAX_AUDIO_SAMPLES) audioCount = 0; // Keep only the newest bounded span.
      audioOut.set(samples.subarray(0, length), audioCount); audioCount += length;
    });
  }
  board.setAudioEnabled(audio);
  if (audio) board.resume();
  const cpu = board.getCpu(), bus = board.getBus();
  const video = board.getVideoOutput();
  video.setSurfaceFactory(() => ArrayBufferSurface.createFromArrayBuffer(video.getWidth(), video.getHeight(), new ArrayBuffer(video.getWidth() * video.getHeight() * 4)).fill(0xff000000));
  video.newFrame.addHandler(surface => { pixels.set(surface.getBuffer().subarray(0, pixels.length)); generation++; });
  const stick = board.getJoystick0(), panel = board.getControlPanel();
  const switches = {ArrowUp:stick.getUp(), ArrowDown:stick.getDown(), ArrowLeft:stick.getLeft(), ArrowRight:stick.getRight(), Space:stick.getFire(), Enter:panel.getResetButton(), ShiftRight:panel.getSelectSwitch()};
  const alive = () => { if (disposed) throw new Error('Atari 2600 core is disposed.'); };
  // Unbanked 2K and 4K only. A 2K image is visible at both $1000-$17FF and $1800-$1FFF (plus 13-bit mirrors),
  // so every PC, breakpoint and call return address below is the actual CPU address, never a ROM-byte offset.
  // Raw debug (pause/step/inspect/watch/breakpoints on exact 16-bit CPU PC) also covers banked F8/F6/F4.
  // Banked boards have no call tracking, no fetch bytes and no step over/out: the visible ROM bank can change
  // under the CPU, so peeked code bytes and shadow call frames cannot be proven.
  const peekCalls = boardId === '4k' || boardId === '2k';
  const banked = boardId === 'f8' || boardId === 'f6' || boardId === 'f4';
  const proofCalls = bankedCalls && banked;
  const debugCallsSupported = peekCalls || proofCalls;
  const debugSupported = peekCalls || banked;
  // Bank select hotspots (13-bit addresses). A return address here cannot be proven.
  const hotspot = !banked ? null : boardId === 'f8' ? [0x1ff8, 0x1ff9] : boardId === 'f6' ? [0x1ff6, 0x1ff9] : [0x1ff4, 0x1ffb];
  const inHotspot = address => { const a = address & 0x1fff; return hotspot !== null && a >= hotspot[0] && a <= hotspot[1]; };
  const requireDebug = () => {
    alive();
    if (!debugSupported) throw new Error('Debugging is available for 2K, 4K, F8, F6 and F4 cartridges only.');
  };
  const requireCalls = () => {
    requireDebug();
    if (!debugCallsSupported) throw new Error('Step over and step out are available for unbanked 2 KiB and 4 KiB cartridges only.');
  };
  const activeBank = () => {
    const bank = cartridge.activeBank;
    if (!Number.isInteger(bank) || bank < 0) throw new Error('Cartridge did not report a valid zero-based active bank.');
    return bank;
  };
  const releaseKeys = () => { if (!disposed) for (const control of Object.values(switches)) control.toggle(false); };
  const atFetch = () => cpu.executionState === FETCH;
  // Opt-in TIA write history: fixed ring of the newest TIA_WRITE_LIMIT events. No subscription unless enabled.
  // The clock origin is rebased on restore, so totalClocks (used by the debugger) is never altered.
  const TIA_WRITE_LIMIT = 32;
  let tiaBase = 0, tiaHead = 0, tiaCount = 0;
  const tiaRing = tiaActivity ? Array.from({length: TIA_WRITE_LIMIT}, () => ({address: 0, register: 0, value: 0, clock: 0})) : null;
  if (tiaActivity) {
    bus.event.write.addHandler(() => {
      if (disposed) return;
      const address = bus.getLastAddresBusValue() & 0x1fff;
      if ((address & 0x1080) !== 0) return;
      const register = address & 0x3f;
      if (register > 0x2c) return;
      const slot = tiaRing[(tiaHead + tiaCount) % TIA_WRITE_LIMIT];
      slot.address = address; slot.register = register; slot.value = bus.getLastDataBusValue() & 255; slot.clock = totalClocks - tiaBase;
      if (tiaCount < TIA_WRITE_LIMIT) tiaCount++; else tiaHead = (tiaHead + 1) % TIA_WRITE_LIMIT;
    });
  }
  const tiaHistory = () => Array.from({length: tiaCount}, (_, i) => {
    const {address, register, value, clock} = tiaRing[(tiaHead + i) % TIA_WRITE_LIMIT];
    return {address, register, value, clock};
  });
  if (proofCalls) {
    // Records the first actual opcode read of a bracketed tick: CPU in FETCH, no IRQ/NMI, address bus at raw PC.
    bus.event.read.addHandler(() => {
      const q = probe;
      if (!q || q.hit || disposed || cpu.executionState !== FETCH || cpu.state.irq || cpu.state.nmi) return;
      if ((bus.getLastAddresBusValue() & 0x1fff) !== q.pc) return;
      const bank = cartridge.activeBank; // After the read, so a bank switch by this very read is seen.
      if (!Number.isInteger(bank) || bank < 0) return;
      q.hit = {op: bus.getLastDataBusValue() & 255, bank};
    });
  }
  function proofTick() {
    const {p, s, irq, nmi} = cpu.state, start = atFetch() && !cpu.isHalt();
    if (start && (irq || nmi)) { loseFrames('interrupt'); inflight = null; }
    probe = start && (p & 0x1000) && !irq && !nmi ? {pc: p & 0x1fff, hit: null} : null;
    let hit = null;
    try { board.tick(1); } finally { hit = probe?.hit ?? null; probe = null; }
    if (hit) {
      if (inflight) loseFrames('opcode-unretired');
      inflight = {op: hit.op, pc: p, s, bank: hit.bank, executed: false};
    } else if (start && (cpu.executionState !== FETCH || cpu.state.p !== p)) {
      loseFrames(p & 0x1000 ? 'opcode-unobserved' : 'non-cart');
      inflight = null;
    }
    if (inflight && cpu.executionState === EXECUTE) inflight.executed = true;
  }
  function tick() {
    const before = generation;
    if (audio && !capturing) stale = true;
    if (proofWindow) proofTick(); else board.tick(1);
    observed = false; totalClocks++;
    clocks++;
    if (generation !== before || clocks === FRAME_CLOCK_CAP) {
      if (generation === before) pixels.fill(0xff000000);
      scanlines = clocks / 228;
      frames++;
      clocks = 0;
    }
    if (resumeAddress !== null && (!atFetch() || cpu.state.p !== resumeAddress)) resumeAddress = null;
  }
  function snapshot() {
    const {p, a, x, y, s, flags} = cpu.state;
    return {pc:p, a, x, y, sp:s, flags, halted:cpu.isHalt(), atInstruction:atFetch(), ...(banked ? {bank:activeBank()} : {})};
  }
  function dropTracking() { callFrames.length = 0; pending = null; inflight = null; observed = false; lost = false; lostDetail = 'frame-lost'; }
  function loseFrames(detail = 'frame-lost') { callFrames.length = 0; if (!lost) lostDetail = detail; lost = true; }
  // Stack slot s lives at $0100+s. The 6507 decodes only A7 and A9 for RIOT RAM, so slots $80-$FF are the
  // same bytes as $0080-$00FF. Slots below $80 would hit TIA mirrors and cannot be proven.
  const stackIsRam = slot => (slot & 0x80) !== 0;
  function returnPushed(sp0, callPc, spNow) {
    const lo = (sp0 - 1) & 255;
    if (spNow !== ((sp0 - 2) & 255) || !stackIsRam(sp0) || !stackIsRam(lo)) return false;
    return (((bus.peek(sp0) << 8) | bus.peek(lo)) & 0x1fff) === ((callPc + 2) & 0x1fff);
  }
  /** Idempotent per fetch boundary. Classifies the instruction that just retired, then records the next one. */
  function observeBanked() {
    observed = true;
    const prev = inflight; inflight = null;
    if (!prev) return;
    if (!prev.executed) { loseFrames('opcode-unretired'); return; }
    const {p, s} = cpu.state;
    if (prev.op === JSR) {
      const ret = (prev.pc + 3) & 0xffff;
      if (callFrames.length >= FRAME_LIMIT) loseFrames('frame-limit');
      else if (!(prev.pc & 0x1000) || !(ret & 0x1000)) loseFrames('non-cart');
      else if (inHotspot(prev.pc) || inHotspot(prev.pc + 1) || inHotspot(prev.pc + 2) || inHotspot(ret)) loseFrames('hotspot-return');
      else if (!returnPushed(prev.s, prev.pc, s)) loseFrames('stack-not-ram');
      else callFrames.push({sp: prev.s, ret, bank: prev.bank});
    } else if (callFrames.length) {
      const top = callFrames[callFrames.length - 1], depth = (top.sp - s) & 255;
      if (prev.op === RTS) {
        const bank = cartridge.activeBank;
        if (s !== top.sp) loseFrames();
        else if (p === top.ret && bank === top.bank) callFrames.pop();
        else if ((p & 0x1fff) === (top.ret & 0x1fff) && bank !== top.bank) loseFrames('bank-mismatch');
        else loseFrames();
      } else if (depth < 2 || depth >= 0x80) loseFrames();
    }
  }
  function observe() {
    if (!debugCallsSupported || observed) return;
    if (proofCalls) { observeBanked(); return; }
    observed = true;
    const prev = pending; pending = null;
    const {p, s} = cpu.state;
    if (prev) {
      if (prev.op === JSR) {
        if (callFrames.length < FRAME_LIMIT && returnPushed(prev.s, prev.pc, s)) callFrames.push({sp: prev.s, ret: (prev.pc + 3) & 0x1fff});
        else loseFrames();
      } else if (prev.op < 0) loseFrames();
      else if (callFrames.length) {
        const top = callFrames[callFrames.length - 1], depth = (top.sp - s) & 255;
        if (prev.op === RTS) {
          if (s === top.sp && (p & 0x1fff) === top.ret) callFrames.pop(); else loseFrames();
        } else if (depth < 2 || depth >= 0x80) loseFrames();
      }
    }
    // A WSYNC halt at a real fetch only delays this instruction. Keep its opcode so JSR/RTS classify after release.
    pending = {op: p & 0x1000 ? bus.peek(p) : -1, pc: p, s};
  }
  function readWatchBaseline() { watchBase = watchAddrs.map(address => bus.peek(address)); }
  /** Value comparison against the last reported baseline. Same-value writes never differ. Updates the baseline. */
  function watchChanges() {
    let out = null;
    for (let i = 0; i < watchAddrs.length; i++) {
      const after = bus.peek(watchAddrs[i]);
      if (after !== watchBase[i]) { (out ??= []).push({address: watchAddrs[i], before: watchBase[i], after}); watchBase[i] = after; }
    }
    return out;
  }
  function needBoundary() { if (!paused || !atFetch()) throw new Error('Pause at an instruction boundary before stepping.'); }
  /** Runs one started-at-fetch instruction to its next fetch boundary. False if it did not retire. */
  function retireInstruction() {
    const initial = cpu.state.p, outer = proofWindow;
    proofWindow = proofCalls;
    try {
      let executed = false;
      for (let n=0; n<STEP_CLOCK_CAP; n++) {
        tick();
        if (cpu.executionState === EXECUTE) executed = true;
        else if (atFetch() && executed) return true;
        else if (atFetch() && cpu.state.p !== initial) return false; // An unsupported opcode did not retire.
      }
      return false;
    } finally { proofWindow = outer; }
  }
  function stepOnce() {
    observe();
    const ok = retireInstruction();
    let changes = null;
    if (atFetch()) { observe(); changes = watchChanges(); }
    return {...snapshot(), reason: ok ? 'step' : 'unavailable', ...(changes ? {watches: changes} : {})};
  }
  function report(reason, changes, detail) {
    return {...snapshot(), reason, depth: callFrames.length, ...(detail ? {detail} : {}), ...(changes ? {watches: changes} : {})};
  }
  /** Runs whole instructions until the tracked call depth is at most target. Watches outrank lost-frame failure. */
  function runToDepth(target) {
    const start = totalClocks;
    for (;;) {
      if (!retireInstruction()) return report('unavailable', atFetch() ? watchChanges() : null, 'not-retired');
      observe();
      const changes = watchChanges(), pc = cpu.state.p;
      if (!lost && callFrames.length <= target) return report('step', changes);
      if (changes) return report('watch', changes);
      if (points.has(pc) && resumeAddress !== pc) { resumeAddress = pc; return report('breakpoint', null); }
      if (lost) return report('unavailable', null, lostDetail);
      if (totalClocks - start >= RUN_CLOCK_CAP) return report('limit', null);
    }
  }
  const playStateSupported = typeof board.canCaptureCheckpoint === 'function' && typeof board.captureCheckpoint === 'function' &&
    typeof board.restoreCheckpoint === 'function' && typeof cartridge.saveBankState === 'function' &&
    typeof cartridge.restoreBankState === 'function' && typeof cartridge.canRestoreBankState === 'function';
  /** @type {null|{handle: object, bank: object, pixels: Uint32Array, generation: number, clocks: number, frames: number, scanlines: number, paused: boolean, resumeAddress: number|null}} */
  let latest = null; // Private. Only the newest same-run handle is valid.
  function result() {
    const rgba = new Uint8ClampedArray(pixels.length * 4);
    // TIA palette words are ABGR. Conversion does not depend on host endian.
    for (let i = 0; i < pixels.length; i++) { const p = pixels[i], j = i * 4; rgba[j] = p & 255; rgba[j+1] = p >>> 8 & 255; rgba[j+2] = p >>> 16 & 255; rgba[j+3] = 255; }
    return {rgba, frames, scanlines};
  }
  return {
    debugSupported,
    debugCallsSupported,
    playStateSupported,
    /** Capture at an instruction fetch boundary. Finishes at most 3 scanlines of a started instruction (never when the debugger is paused, banked F8/F6/F4 included: a paused stop is captured exactly as is, with the active bank saved separately). Host input is released first. */
    capturePlayState() {
      alive();
      if (!playStateSupported) throw new Error('This 6502.ts build does not support play-state checkpoints.');
      latest = null;
      if (debugSupported && paused) {
        if (!atFetch()) throw new Error('Paused debugger is not at an instruction boundary.');
      } else {
        for (let n = 0; !atFetch() && n < STEP_CLOCK_CAP; n++) tick();
      }
      if (!atFetch() || !board.canCaptureCheckpoint()) throw new Error('Atari 2600 is not at a checkpointable instruction boundary.');
      releaseKeys(); // Controller input is not part of the checkpoint.
      const handle = board.captureCheckpoint();
      const bank = cartridge.saveBankState();
      latest = {handle, bank, pixels: pixels.slice(), generation, clocks, frames, scanlines, paused, resumeAddress};
      return {handle, ...result()};
    },
    /** Restores hardware, bank and presentation state. Runs no ticks and emits no audio. */
    restorePlayState(handle) {
      alive();
      if (!playStateSupported) throw new Error('This 6502.ts build does not support play-state checkpoints.');
      if (!latest || latest.handle !== handle) throw new Error('Play-state handle is not the latest checkpoint of this core.');
      if (!cartridge.canRestoreBankState(latest.bank)) throw new Error('Cartridge state no longer matches this checkpoint.');
      releaseKeys();
      board.restoreCheckpoint(handle);
      cartridge.restoreBankState(latest.bank);
      pixels.set(latest.pixels);
      ({generation, clocks, frames, scanlines, paused, resumeAddress} = latest);
      stale = audio; capturing = false; audioCount = 0; // Any partial PCM buffer predates the restore.
      dropTracking(); readWatchBaseline(); // Old call frames and watch values belong to the replaced timeline.
      if (tiaActivity) { tiaHead = 0; tiaCount = 0; tiaBase = totalClocks; }
      return result();
    },
    audioSupported: audio,
    audioSampleRate: audioRate,
    get frames() { return frames; },
    currentFrame() { alive(); return result(); },
    /** @param {number} [count] @param {{audio?: boolean}} [request] Audio is returned only for completed game frames. */
    frame(count = 1, {audio: wantAudio = false} = {}) {
      alive();
      if (!Number.isInteger(count) || count < 1 || count > 3) throw new Error('Atari 2600 frame batch must be between 1 and 3.');
      const until = frames + count;
      capturing = audio && wantAudio === true; audioCount = 0;
      const watching = debugSupported && (points.size > 0 || watchAddrs.length > 0);
      if (debugSupported && !watching && !paused) dropTracking(); // Unobserved instructions would break call tracking.
      proofWindow = proofCalls && watching;
      try {
        while (!paused && frames < until) {
          if (watching && atFetch() && !cpu.isHalt()) {
            observe();
            const changes = watchChanges(), pc = cpu.state.p;
            const hit = points.size > 0 && resumeAddress !== pc && points.has(pc);
            if (hit || changes) {
              paused = true; if (hit) resumeAddress = pc; stale = audio;
              return {...result(), debug:{...snapshot(), reason: hit ? 'breakpoint' : 'watch', ...(changes ? {watches: changes} : {})}};
            }
          }
          tick();
        }
        const done = result();
        if (capturing) done.audio = {samples: audioOut.slice(0, audioCount), sampleRate: audioRate};
        return done;
      } finally { capturing = false; audioCount = 0; proofWindow = false; }
    },
    setDebugBreakpoints(addresses) {
      requireDebug();
      if (!Array.isArray(addresses) || addresses.length > 32 || addresses.some(address => !Number.isInteger(address) || address < 0 || address > 65535 || !(address & 0x1000))) throw new RangeError('Use up to 32 cartridge addresses.');
      points = new Set(addresses);
    },
    /** Finish only an already-started instruction to stop at a safe fetch boundary. */
    pauseDebug() {
      requireDebug();
      // Finishing a started instruction continues a window that frame() may have left mid-instruction.
      const outer = proofWindow;
      proofWindow = proofCalls;
      try { for (let n=0; !atFetch() && n<STEP_CLOCK_CAP; n++) tick(); } finally { proofWindow = outer; }
      paused = true;
      const changes = atFetch() && watchAddrs.length ? watchChanges() : null;
      return {...snapshot(), reason:atFetch() ? 'pause' : 'unavailable', ...(changes ? {watches: changes} : {})};
    },
    resumeDebug() { requireDebug(); paused = false; stale = audio; },
    stepDebug() {
      requireDebug(); needBoundary();
      return stepOnce();
    },
    /** Up to eight read-only watches on $0080-$00FF. [] clears. Baseline is read now. */
    setDebugWatches(addresses) {
      requireDebug();
      if (!Array.isArray(addresses) || addresses.length > WATCH_LIMIT || new Set(addresses).size !== addresses.length ||
          addresses.some(address => !Number.isInteger(address) || address < 0x80 || address > 0xff)) throw new RangeError('Use up to 8 distinct RIOT RAM addresses from $80 to $FF.');
      watchAddrs = addresses.slice();
      readWatchBaseline();
      return {watches: watchAddrs.map((address, i) => ({address, value: watchBase[i]}))};
    },
    /** Steps one instruction. A JSR runs to its matching RTS (same stack pointer and return address). */
    stepOverDebug() {
      requireCalls(); needBoundary();
      observe(); lost = false; lostDetail = 'frame-lost';
      if (proofCalls) {
        // The opcode is only known once the real CPU fetches it. Run from the start: a non-JSR retires after one
        // instruction at the same depth, a JSR opens a proven frame that runToDepth then closes.
        if (callFrames.length >= FRAME_LIMIT) return report('unavailable', null, 'frame-limit');
        return runToDepth(callFrames.length);
      }
      const pc = cpu.state.p;
      if (!(pc & 0x1000) || bus.peek(pc) !== JSR) return stepOnce();
      const sp = cpu.state.s;
      if (!stackIsRam(sp) || !stackIsRam((sp - 1) & 255)) return report('unavailable', null, 'stack-not-ram');
      if (callFrames.length >= FRAME_LIMIT) return report('unavailable', null, 'frame-limit');
      return runToDepth(callFrames.length);
    },
    /** Runs until the innermost tracked frame returns. Fails closed when no frame was observed entering. */
    stepOutDebug() {
      requireCalls(); needBoundary();
      observe(); lost = false; lostDetail = 'frame-lost';
      if (!callFrames.length) return report('unavailable', null, 'no-tracked-frame');
      return runToDepth(callFrames.length - 1);
    },
    inspectDebug(address) {
      requireDebug();
      if (!paused || !Number.isInteger(address) || address < 0x80 || address > 0xf0) throw new RangeError('Pause and choose an internal RAM address from $80 to $F0.');
      const cpuState=snapshot(),pc=cpuState.pc;
      return {...cpuState,address,depth:callFrames.length,canStepOut:callFrames.length>0&&!lost,
        watchValues:watchAddrs.map((a,i)=>({address:a,value:bus.peek(a)})),bytes:Uint8Array.from({length:16},(_,i)=>bus.peek(address+i)),
        fetchBytes:peekCalls&&(pc&0x1000)?Uint8Array.from({length:Math.min(24,0x1000-(pc&0xfff))},(_,i)=>bus.peek(pc+i)):null,
        ...(tiaActivity ? {tiaWrites: tiaHistory()} : {})};
    },
    key(code, down) {
      alive(); if (typeof down !== 'boolean') throw new TypeError('Atari 2600 key expects a boolean state.');
      if (!Object.hasOwn(switches, code)) return false;
      switches[code].toggle(down); return true;
    },
    releaseKeys,
    // Read-only bus inspection for reproducible Node tests. No forced CPU entry.
    read(address) { alive(); if (!Number.isInteger(address) || address < 0 || address > 65535) throw new RangeError('Invalid Atari address.'); return board.getBus().peek(address); },
    dispose() { if (!disposed) { releaseKeys(); board.suspend(); board.getTimer().stop(); disposed = true; pixels.fill(0); } },
  };
}
