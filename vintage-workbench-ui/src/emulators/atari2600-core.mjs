// SECOND LIFE integration of pinned 6502.ts CPU/TIA/RIOT hardware (MIT).
// No BIOS, commercial cartridge, DOM, network or high-level game simulation.
import {Board, Config, ArrayBufferSurface} from '../vendor/6502ts/hardware.mjs';
import {Atari2600Cartridge} from './atari2600-cartridge.mjs';
import {ATARI2600_WIDTH, ATARI2600_HEIGHT, validateAtari2600ROM} from './atari2600-format.mjs';
export function createAtari2600Core(program, options) {
  const bytes = validateAtari2600ROM(program, options).slice();
  let disposed = false, frames = 0, generation = 0, scanlines = 0;
  const pixels = new Uint32Array(ATARI2600_WIDTH * ATARI2600_HEIGHT);
  const board = new Board(Config.create({enableAudio:false, randomSeed:2600, frameStart:36}), new Atari2600Cartridge(bytes, options));
  board.setAudioEnabled(false);
  const video = board.getVideoOutput();
  video.setSurfaceFactory(() => ArrayBufferSurface.createFromArrayBuffer(video.getWidth(), video.getHeight(), new ArrayBuffer(video.getWidth() * video.getHeight() * 4)).fill(0xff000000));
  video.newFrame.addHandler(surface => { pixels.set(surface.getBuffer().subarray(0, pixels.length)); generation++; });
  const stick = board.getJoystick0(), panel = board.getControlPanel();
  const switches = {ArrowUp:stick.getUp(), ArrowDown:stick.getDown(), ArrowLeft:stick.getLeft(), ArrowRight:stick.getRight(), Space:stick.getFire(), Enter:panel.getResetButton(), ShiftRight:panel.getSelectSwitch()};
  const alive = () => { if (disposed) throw new Error('Atari 2600 core is disposed.'); };
  const releaseKeys = () => { if (!disposed) for (const control of Object.values(switches)) control.toggle(false); };
  return {
    frame(count = 1) {
      alive();
      if (!Number.isInteger(count) || count < 1 || count > 3) throw new Error('Atari 2600 frame batch must be between 1 and 3.');
      for (let n = 0; n < count; n++) {
        const before = generation;
        pixels.fill(0xff000000);
        let clocks = 0;
        // Each tick is one TIA color clock. The cap also bounds cartridges that
        // never produce VSYNC. A separate owning Worker watchdog remains active.
        while (generation === before && clocks < 300 * 228) { board.tick(1); clocks++; }
        scanlines = clocks / 228;
        frames++;
      }
      const rgba = new Uint8ClampedArray(pixels.length * 4);
      // TIA palette words are ABGR. Conversion does not depend on host endian.
      for (let i = 0; i < pixels.length; i++) { const p = pixels[i], j = i * 4; rgba[j] = p & 255; rgba[j+1] = p >>> 8 & 255; rgba[j+2] = p >>> 16 & 255; rgba[j+3] = 255; }
      return {rgba, frames, scanlines};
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
