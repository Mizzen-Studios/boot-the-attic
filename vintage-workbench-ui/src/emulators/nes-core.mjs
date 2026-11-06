// SECOND LIFE host-independent NES runtime. Upstream JSNES source stays unchanged.
import NES from '../vendor/jsnes/src/nes.js';

import {NES_WIDTH, NES_HEIGHT, NES_KEYS, validateNesROM} from './nes-format.mjs';
export {NES_WIDTH, NES_HEIGHT, NES_FRAMERATE, NES_KEYS, validateNesROM} from './nes-format.mjs';

// JSNES pixels are packed BGR integers, not RGB. Explicit byte writes avoid
// dependence on the host's Uint32Array endianness.
export function nesFrameToRGBA(frame) {
  if (!frame || frame.length !== NES_WIDTH * NES_HEIGHT) throw new Error('Invalid NES frame buffer.');
  const rgba = new Uint8ClampedArray(NES_WIDTH * NES_HEIGHT * 4);
  for (let i = 0, offset = 0; i < frame.length; i++, offset += 4) {
    const pixel = frame[i];
    rgba[offset] = pixel & 255;
    rgba[offset + 1] = (pixel >>> 8) & 255;
    rgba[offset + 2] = (pixel >>> 16) & 255;
    rgba[offset + 3] = 255;
  }
  return rgba;
}

export function createNesCore(program) {
  validateNesROM(program);
  let latest = null, frames = 0, disposed = false;
  // The APU is emulated for CPU/IRQ correctness, but no audio callback/device is
  // opened. Muted means no audio output, not omission of emulated hardware.
  let nes = new NES({onFrame: frame => { latest = frame; }, onAudioSample: null});
  nes.loadROM(program);
  // JSNES 2.1.0 maps $2400/$2800/$2C00 to the selected upper single-screen
  // page, but leaves $2000 on the lower page and $3000 mirrors unresolved.
  // Keep upstream bytes intact: correct this instance's nametable address
  // table after its ordinary mirroring setup. Real CPU/PPU regression covers
  // writes, buffered reads and preservation of both AxROM CIRAM pages.
  if ((program[6] >> 4) === 7) {
    const setMirroring = nes.ppu.setMirroring.bind(nes.ppu);
    nes.ppu.setMirroring = mode => {
      const previous = nes.ppu.currentMirroring;
      setMirroring(mode);
      if (previous === mode) return;
      if (mode === nes.rom.SINGLESCREEN_MIRRORING || mode === nes.rom.SINGLESCREEN_MIRRORING2) {
        const page = mode === nes.rom.SINGLESCREEN_MIRRORING2 ? 0x2400 : 0x2000;
        for (let address = 0x2000; address < 0x3f00; address++) nes.ppu.vramMirrorTable[address] = page + (address & 0x3ff);
      }
    };
    // AxROM owns CIRAM A10; the header H/V bit is not its power-on mapping.
    nes.ppu.setMirroring(nes.rom.SINGLESCREEN_MIRRORING);
  }
  // Preserve all 256×240 emulated pixels, including the normally clipped border.
  nes.ppu.clipToTvSize = false;
  const alive = () => { if (disposed) throw new Error('NES core is disposed.'); };
  const releaseKeys = () => {
    if (disposed) return;
    for (const button of Object.values(NES_KEYS)) nes.buttonUp(1, button);
  };
  return {
    frame(count = 1) {
      alive();
      if (!Number.isInteger(count) || count < 1 || count > 3) throw new Error('NES frame batch must be between 1 and 3.');
      latest = null;
      for (let i = 0; i < count; i++) { nes.frame(); frames++; }
      if (!latest) throw new Error('NES runtime produced no frame.');
      return {rgba: nesFrameToRGBA(latest), frames};
    },
    key(code, down) {
      alive();
      if (typeof down !== 'boolean') throw new TypeError('NES key expects a boolean state.');
      if (!Object.hasOwn(NES_KEYS, code)) return false;
      if (down) nes.buttonDown(1, NES_KEYS[code]); else nes.buttonUp(1, NES_KEYS[code]);
      return true;
    },
    releaseKeys,
    // Read-only CPU address-space snapshot for original hardware diagnostics.
    // No mutable references, debugger writes or alternate execution path.
    inspect(address = 0, length = 128) {
      alive();
      if (!Number.isInteger(address) || !Number.isInteger(length) || address < 0 || length < 1 || address + length > 65536) throw new RangeError('Invalid NES memory range.');
      return {frames, mapper: nes.rom.mapperType, ram: Uint8Array.from(nes.cpu.mem.slice(address, address + length))};
    },
    dispose() { if (!disposed) releaseKeys(); disposed = true; latest = null; nes = null; },
  };
}
