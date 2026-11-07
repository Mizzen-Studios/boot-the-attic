// Deliberately narrow lane: NTSC, unbanked 4 KiB ROM, 160x192 visible crop.
export const ATARI2600_WIDTH = 160;
export const ATARI2600_HEIGHT = 192;
export const ATARI2600_FRAMERATE = 60;
export const ATARI2600_KEYS = Object.freeze({ArrowUp:'up', ArrowDown:'down', ArrowLeft:'left', ArrowRight:'right', Space:'fire', Enter:'reset', ShiftRight:'select'});
export function validateAtari2600ROM(program) {
  if (!(program instanceof Uint8Array)) throw new TypeError('Atari 2600 program must be a Uint8Array.');
  if (program.length !== 4096) throw new Error('Only unbanked 4 KiB Atari 2600 .A26 cartridges are supported.');
  for (let offset = 0xffa; offset < 0x1000; offset += 2) {
    const address = program[offset] | program[offset + 1] << 8;
    if (address < 0xf000 || address >= 0xfffa) throw new Error('Atari 2600 vectors must point to cartridge code at $F000–$FFF9.');
  }
  return program;
}
