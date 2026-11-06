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
    dispose() { if (!disposed) releaseKeys(); disposed = true; latest = null; nes = null; },
  };
}
