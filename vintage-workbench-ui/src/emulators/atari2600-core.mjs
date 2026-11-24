// SECOND LIFE integration of pinned 6502.ts CPU/TIA/RIOT hardware (MIT).
// No BIOS, commercial cartridge, DOM, network or high-level game simulation.
import {Board, Config, ArrayBufferSurface} from '../vendor/6502ts/hardware.mjs';
import {Atari2600Cartridge} from './atari2600-cartridge.mjs';
import {ATARI2600_WIDTH, ATARI2600_HEIGHT, atari2600CartridgeInfo} from './atari2600-format.mjs';
// The pinned 6502.ts bundle does not export its execution-state enum.
const FETCH = 1, EXECUTE = 2;
const FRAME_CLOCK_CAP = 300 * 228;
const STEP_CLOCK_CAP = 3 * 228;

export function createAtari2600Core(program, options) {
  const {board: boardId} = atari2600CartridgeInfo(program, options);
  const bytes = program.slice();
  let disposed = false, frames = 0, generation = 0, scanlines = 0, clocks = 0;
  let paused = false, resumeAddress = null;
  /** @type {Set<number>} */
  let points = new Set();
  const pixels = new Uint32Array(ATARI2600_WIDTH * ATARI2600_HEIGHT).fill(0xff000000);
  const board = new Board(Config.create({enableAudio:false, randomSeed:2600, frameStart:36}), new Atari2600Cartridge(bytes, options));
  board.setAudioEnabled(false);
  const cpu = board.getCpu(), bus = board.getBus();
  const video = board.getVideoOutput();
  video.setSurfaceFactory(() => ArrayBufferSurface.createFromArrayBuffer(video.getWidth(), video.getHeight(), new ArrayBuffer(video.getWidth() * video.getHeight() * 4)).fill(0xff000000));
  video.newFrame.addHandler(surface => { pixels.set(surface.getBuffer().subarray(0, pixels.length)); generation++; });
  const stick = board.getJoystick0(), panel = board.getControlPanel();
  const switches = {ArrowUp:stick.getUp(), ArrowDown:stick.getDown(), ArrowLeft:stick.getLeft(), ArrowRight:stick.getRight(), Space:stick.getFire(), Enter:panel.getResetButton(), ShiftRight:panel.getSelectSwitch()};
  const alive = () => { if (disposed) throw new Error('Atari 2600 core is disposed.'); };
  const debugSupported = boardId === '4k';
  const requireDebug = () => {
    alive();
    if (!debugSupported) throw new Error('Debugging is available for unbanked 4 KiB cartridges only.');
  };
  const releaseKeys = () => { if (!disposed) for (const control of Object.values(switches)) control.toggle(false); };
  const atFetch = () => cpu.executionState === FETCH;
  function tick() {
    const before = generation;
    board.tick(1);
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
    return {pc:p, a, x, y, sp:s, flags, halted:cpu.isHalt(), atInstruction:atFetch()};
  }
  function result() {
    const rgba = new Uint8ClampedArray(pixels.length * 4);
    // TIA palette words are ABGR. Conversion does not depend on host endian.
    for (let i = 0; i < pixels.length; i++) { const p = pixels[i], j = i * 4; rgba[j] = p & 255; rgba[j+1] = p >>> 8 & 255; rgba[j+2] = p >>> 16 & 255; rgba[j+3] = 255; }
    return {rgba, frames, scanlines};
  }
  return {
    debugSupported,
    get frames() { return frames; },
    currentFrame() { alive(); return result(); },
    frame(count = 1) {
      alive();
      if (!Number.isInteger(count) || count < 1 || count > 3) throw new Error('Atari 2600 frame batch must be between 1 and 3.');
      const until = frames + count;
      while (!paused && frames < until) {
        if (points.size && atFetch() && !cpu.isHalt() && resumeAddress !== cpu.state.p && points.has(cpu.state.p)) {
          paused = true; resumeAddress = cpu.state.p;
          return {...result(), debug:{...snapshot(), reason:'breakpoint'}};
        }
        tick();
      }
      return result();
    },
    setDebugBreakpoints(addresses) {
      requireDebug();
      if (!Array.isArray(addresses) || addresses.length > 32 || addresses.some(address => !Number.isInteger(address) || address < 0 || address > 65535 || !(address & 0x1000))) throw new RangeError('Use up to 32 cartridge addresses.');
      points = new Set(addresses);
    },
    /** Finish only an already-started instruction to stop at a safe fetch boundary. */
    pauseDebug() {
      requireDebug();
      for (let n=0; !atFetch() && n<STEP_CLOCK_CAP; n++) tick();
      paused = true;
      return {...snapshot(), reason:atFetch() ? 'pause' : 'unavailable'};
    },
    resumeDebug() { requireDebug(); paused = false; },
    stepDebug() {
      requireDebug();
      if (!paused || !atFetch()) throw new Error('Pause at an instruction boundary before stepping.');
      const initial = cpu.state.p;
      let executed = false;
      for (let n=0; n<STEP_CLOCK_CAP; n++) {
        tick();
        if (cpu.executionState === EXECUTE) executed = true;
        else if (atFetch() && executed) return {...snapshot(), reason:'step'};
        else if (atFetch() && cpu.state.p !== initial) break; // An unsupported opcode did not retire.
      }
      return {...snapshot(), reason:'unavailable'};
    },
    inspectDebug(address) {
      requireDebug();
      if (!paused || !Number.isInteger(address) || address < 0x80 || address > 0xf0) throw new RangeError('Pause and choose an internal RAM address from $80 to $F0.');
      const cpuState=snapshot(),pc=cpuState.pc;
      return {...cpuState,address,bytes:Uint8Array.from({length:16},(_,i)=>bus.peek(address+i)),
        fetchBytes:pc&0x1000?Uint8Array.from({length:Math.min(24,0x1000-(pc&0xfff))},(_,i)=>bus.peek(pc+i)):null};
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
