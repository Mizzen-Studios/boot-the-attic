// Validated iNES import contract and standard JSNES controller indices; no emulator code.
export const NES_WIDTH = 256;
export const NES_HEIGHT = 240;
export const NES_FRAMERATE = 60.0988;
export const NES_KEYS = Object.freeze({
  ArrowUp: 4, ArrowDown: 5,
  ArrowLeft: 6, ArrowRight: 7,
  KeyZ: 0, KeyX: 1,
  Enter: 3, ShiftRight: 2,
});

// Import coverage grows only with real CPU/PPU diagnostics. Compilation still
// targets NROM. Do not imply that every upstream mapper or commercial title works.
export const NES_MAX_ROM_BYTES = 16 + 768 * 1024;
export const NES_MAPPERS = Object.freeze({0: 'NROM', 1: 'MMC1B', 2: 'UxROM', 3: 'CNROM', 4: 'MMC3B/C', 7: 'AxROM'});
const powerOfTwo = value => value > 0 && (value & (value - 1)) === 0;

export function inspectNesROM(program) {
  validateNesROM(program);
  const mapper = (program[6] >> 4) | (program[7] & 0xf0);
  return Object.freeze({mapper, board: NES_MAPPERS[mapper], prgBytes: program[4] * 16384,
    chrBytes: program[5] * 8192, region: 'NTSC', battery: false});
}

// Never silently repair a dirty header, crop trailing bytes or substitute a demo.
export function validateNesROM(program) {
  if (!(program instanceof Uint8Array)) throw new TypeError('NES program must be a Uint8Array.');
  if (program.length < 16 || program.length > NES_MAX_ROM_BYTES) throw new Error('NES cartridge must contain a complete iNES header and at most 768 KiB of ROM.');
  if (program[0] !== 0x4e || program[1] !== 0x45 || program[2] !== 0x53 || program[3] !== 0x1a) throw new Error('Invalid NES cartridge signature; expected iNES.');
  if ((program[7] & 0x0c) === 0x08) throw new Error('NES 2.0 cartridges are not supported; use a supported iNES 1.0 board.');
  if (program[7] & 0x0f) throw new Error('Only standard iNES 1.0 NES consoles are supported (no VS/PlayChoice).');
  const mapper = (program[6] >> 4) | (program[7] & 0xf0);
  if (!Object.hasOwn(NES_MAPPERS, mapper)) throw new Error(`Unsupported NES mapper ${mapper}; validated imports support 0 (NROM), 1 (MMC1B), 2 (UxROM), 3 (CNROM), 4 (MMC3B/C) and 7 (AxROM).`);
  if (program[6] & 0x02) throw new Error('Battery-backed NES cartridges are not supported; saves are not persisted.');
  if (program[6] & 0x04) throw new Error('NES trainers are not supported.');
  if ((program[6] & 0x08) && mapper !== 4) throw new Error('Four-screen NES mirroring is not supported; use a supported board with standard mirroring.');
  const prg = program[4], chr = program[5];
  if (mapper === 0) {
    if (prg !== 1 && prg !== 2) throw new Error('NROM requires 16 or 32 KiB PRG ROM.');
    if (chr > 1) throw new Error('NROM accepts 8 KiB CHR ROM or CHR RAM only.');
  } else if (mapper === 1) {
    if (!powerOfTwo(prg) || prg > 16) throw new Error('Standard MMC1B requires 16, 32, 64, 128 or 256 KiB PRG ROM; extended SUROM/SXROM boards are not supported.');
    if (chr !== 0 && (!powerOfTwo(chr) || chr > 16)) throw new Error('Standard MMC1B requires 8 KiB CHR RAM or 8–128 KiB CHR ROM.');
  } else if (mapper === 4) {
    if (!powerOfTwo(prg) || prg < 2 || prg > 32) throw new Error('Standard MMC3B/C requires 32–512 KiB PRG ROM.');
    if (chr !== 0 && (!powerOfTwo(chr) || chr > 32)) throw new Error('Standard MMC3B/C requires 8 KiB CHR RAM or 8–256 KiB CHR ROM.');
  } else if (mapper === 2 || mapper === 7) {
    if (!powerOfTwo(prg) || prg < 2 || prg > 16) throw new Error(`${NES_MAPPERS[mapper]} requires 32, 64, 128 or 256 KiB PRG ROM.`);
    if (chr !== 0) throw new Error(`${NES_MAPPERS[mapper]} requires CHR RAM, not CHR ROM.`);
  } else if (mapper === 3) {
    if (prg !== 1 && prg !== 2) throw new Error('CNROM requires 16 or 32 KiB PRG ROM.');
    if (!powerOfTwo(chr) || chr > 4) throw new Error('CNROM requires 8, 16 or 32 KiB CHR ROM.');
  }
  if (program[8] > 1) throw new Error('Supported NES imports allow at most 8 KiB of volatile PRG RAM.');
  if (program[9] !== 0 || program[10] !== 0) throw new Error('Only NTSC NES timing is supported; PAL/dual-region or reserved timing flags are rejected.');
  if (program.subarray(11, 16).some(byte => byte !== 0)) throw new Error('Reserved iNES header bytes must be zero.');
  const length = 16 + program[4] * 16384 + program[5] * 8192;
  if (program.length !== length) throw new Error(`NES cartridge length does not match the header (expected ${length} bytes).`);
  return program;
}
