// Native cartridge selection is independent of the single-bank source linker.
// Raw .A26 files have no board metadata. Never infer bank switching from size.
export const ATARI2600_WIDTH = 160;
export const ATARI2600_HEIGHT = 192;
export const ATARI2600_FRAMERATE = 60;
export const ATARI2600_MAX_ROM_BYTES = 32768;
export const ATARI2600_BOARDS = Object.freeze({ '2k': 2048, '4k': 4096, f8: 8192, f6: 16384, f4: 32768 });
export const ATARI2600_KEYS = Object.freeze({ArrowUp:'up', ArrowDown:'down', ArrowLeft:'left', ArrowRight:'right', Space:'fire', Enter:'reset', ShiftRight:'select'});
export function atari2600CartridgeInfo(program, {board = 'auto'} = {}) {
  if (!(program instanceof Uint8Array)) throw new TypeError('Atari 2600 program must be a Uint8Array.');
  if (board === 'auto') {
    if (program.length === 2048) board = '2k';
    else if (program.length === 4096) board = '4k';
    else throw new Error('Unbanked Atari 2600 imports require 2 or 4 KiB. Select F8 (8 KiB), F6 (16 KiB) or F4 (32 KiB) before importing a banked cartridge.');
  }
  if (typeof board !== 'string' || !Object.hasOwn(ATARI2600_BOARDS, board)) throw new Error('Unsupported Atari 2600 cartridge board. Choose unbanked 2K/4K, F8, F6 or F4; RAM and other board variants are not supported.');
  if (program.length !== ATARI2600_BOARDS[board]) throw new Error(`Atari 2600 ${board.toUpperCase()} requires exactly ${ATARI2600_BOARDS[board]} bytes. No headers, padding or extra bytes are accepted.`);
  // The 6507 exposes only A0-A12 and has no external IRQ/NMI inputs. Native
  // reset vectors may use any cartridge mirror, not just the source linker's F000.
  const reset = program[program.length - 4] | program[program.length - 3] << 8;
  if (!(reset & 0x1000)) throw new Error('Atari 2600 reset vectors must point into the cartridge address space (A12 set).');
  return Object.freeze({board, byteLength:program.length, banks:Math.max(1, program.length / 4096), reset});
}
export function validateAtari2600ROM(program, options) {
  atari2600CartridgeInfo(program, options);
  return program;
}
