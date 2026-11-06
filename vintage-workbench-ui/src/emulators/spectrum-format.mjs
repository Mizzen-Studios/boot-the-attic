export const SPECTRUM_WIDTH = 320, SPECTRUM_HEIGHT = 240, SPECTRUM_FRAMERATE = 50;
export const SPECTRUM_SNA_BYTES = 49179;
export const SPECTRUM_KEYS = Object.freeze(Object.fromEntries([
  'ArrowLeft','ArrowRight','ArrowUp','ArrowDown','Space','Enter','ShiftLeft','ShiftRight',
  ...'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('').map(x=>'Key'+x), ...'0123456789'.split('').map(x=>'Digit'+x),
].map(x=>[x,true])));
export function validateSpectrumSNA(input) {
  if (!(input instanceof Uint8Array) || input.length !== SPECTRUM_SNA_BYTES) throw new Error('Spectrum requires an exact 49,179-byte 48K .SNA snapshot.');
  if ((input[19] & ~4) || input[25] > 2 || input[26] > 7) throw new Error('Invalid Spectrum snapshot register header.');
  const sp = input[23] | input[24] << 8;
  if (sp < 0x4000 || sp > 0xfffe) throw new Error('Spectrum .SNA stack must contain a RAM entry address.');
  const offset = 27 + sp - 0x4000, pc = input[offset] | input[offset + 1] << 8;
  if (pc < 0x4000) throw new Error('ROM-dependent snapshots are not supported. Use ROM-free 48K homebrew.');
  return input;
}
export function makeSpectrumSNA(code, origin = 0x8000) {
  if (!(code instanceof Uint8Array) || !code.length || origin < 0x6000 || origin + code.length > 0xff00) throw new Error('Spectrum code must fit in RAM at $6000–$FEFF, leaving stack space.');
  const sna = new Uint8Array(SPECTRUM_SNA_BYTES);
  sna[23] = 0xfe; sna[24] = 0xff; // SP = $FFFE; RETN pops initial PC.
  sna[25] = 1; // IM 1, interrupts disabled. Programs must not call missing ROM.
  sna.set(code, 27 + origin - 0x4000);
  sna[27 + 0xbffe] = origin & 255; sna[27 + 0xbfff] = origin >> 8;
  return validateSpectrumSNA(sna);
}
