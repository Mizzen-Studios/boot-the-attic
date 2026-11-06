// Narrow iNES contract and standard JSNES controller indices; no emulator code.
export const NES_WIDTH = 256;
export const NES_HEIGHT = 240;
export const NES_FRAMERATE = 60.0988;
export const NES_KEYS = Object.freeze({
  ArrowUp: 4, ArrowDown: 5,
  ArrowLeft: 6, ArrowRight: 7,
  KeyZ: 0, KeyX: 1,
  Enter: 3, ShiftRight: 2,
});

// Deliberately narrower than upstream mapper support. Never silently coerce a ROM.
export function validateNesROM(program) {
  if (!(program instanceof Uint8Array)) throw new TypeError('NES program must be a Uint8Array.');
  if (program.length < 16 || program.length > 16 + 32768 + 8192) throw new Error('NES cartridge must contain a complete iNES header and at most 40 KiB of ROM.');
  if (program[0] !== 0x4e || program[1] !== 0x45 || program[2] !== 0x53 || program[3] !== 0x1a) throw new Error('Invalid NES cartridge signature; expected iNES.');
  if ((program[7] & 0x0c) === 0x08) throw new Error('NES 2.0 cartridges are not supported; use iNES 1.0 NROM.');
  if (program[7] & 0x0f) throw new Error('Only standard iNES 1.0 NES consoles are supported (no VS/PlayChoice).');
  const mapper = (program[6] >> 4) | (program[7] & 0xf0);
  if (mapper !== 0) throw new Error(`Unsupported NES mapper ${mapper}; this workbench accepts mapper 0 (NROM) only.`);
  if (program[6] & 0x02) throw new Error('Battery-backed NES cartridges are not supported; saves are not persisted.');
  if (program[6] & 0x04) throw new Error('NES trainers are not supported.');
  if (program[6] & 0x08) throw new Error('Four-screen NES mirroring is not supported; use horizontal or vertical NROM mirroring.');
  if (program[4] !== 1 && program[4] !== 2) throw new Error('NROM requires 16 or 32 KiB PRG ROM.');
  if (program[5] > 1) throw new Error('NROM accepts 8 KiB CHR ROM or CHR RAM only.');
  if (program[8] > 1) throw new Error('NROM supports at most 8 KiB of volatile PRG RAM.');
  if (program[9] !== 0 || program[10] !== 0) throw new Error('Only NTSC NES timing is supported; PAL/dual-region or reserved timing flags are rejected.');
  if (program.subarray(11, 16).some(byte => byte !== 0)) throw new Error('Reserved iNES header bytes must be zero.');
  const length = 16 + program[4] * 16384 + program[5] * 8192;
  if (program.length !== length) throw new Error(`NES cartridge length does not match the header (expected ${length} bytes).`);
  return program;
}
