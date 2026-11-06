// A deliberately bounded C64 PRG lane, not arbitrary disk/cartridge emulation.
export const C64_WIDTH = 392;
export const C64_HEIGHT = 272;
export const C64_FRAMERATE = 985248 / (63 * 312);
export const C64_MAX_PRG_BYTES = 0xa000 - 0x0801 + 2;
export const C64_PRG_STUB = Object.freeze([1, 8, 11, 8, 10, 0, 0x9e, 50, 48, 54, 49, 0, 0, 0]);
export const C64_JOYSTICK_KEYS = Object.freeze({ArrowUp: 1, ArrowDown: 2, ArrowLeft: 4, ArrowRight: 8, Space: 16});
export const C64_KEYBOARD_KEYS = Object.freeze({
  ...Object.fromEntries(Array.from({length: 26}, (_, i) => ['Key' + String.fromCharCode(65 + i), 65 + i])),
  ...Object.fromEntries(Array.from({length: 10}, (_, i) => ['Digit' + i, 48 + i])),
  C64Space: 32, C64CursorLeft: 8, C64CursorRight: 9, C64CursorDown: 10, C64CursorUp: 11, C64Restore: 255,
  Enter: 13, Backspace: 1, Home: 12, Escape: 3, ShiftLeft: 0x80, ShiftRight: 0x81,
  ControlLeft: 14, ControlRight: 14, AltLeft: 15, Insert: 16, Delete: 1,
  Minus: 45, Equal: 61, Semicolon: 59, Comma: 44, Period: 46, Slash: 47,
  F1: 0xf1, F2: 0xf2, F3: 0xf3, F4: 0xf4, F5: 0xf5, F6: 0xf6, F7: 0xf7, F8: 0xf8,
});
export const C64_KEYS = Object.freeze({...C64_KEYBOARD_KEYS, ...C64_JOYSTICK_KEYS});
export function validateC64PRG(program) {
  if (!(program instanceof Uint8Array)) throw new TypeError('C64 PRG must be a Uint8Array.');
  if (program.length < 15) throw new Error('C64 PRG needs a 2-byte load address, SYS2061 stub and machine code.');
  if (program.length > C64_MAX_PRG_BYTES) throw new Error('C64 PRG payload must end below $A000 (maximum 38913 file bytes).');
  if (program[0] !== 1 || program[1] !== 8) throw new Error('Only C64 PRGs loaded at $0801 are supported.');
  if (C64_PRG_STUB.some((byte, i) => program[i] !== byte)) throw new Error('C64 PRG requires the supported BASIC 10 SYS2061 startup stub; machine code starts at $080D.');
  return program;
}
export function inspectC64PRG(program) {
  validateC64PRG(program);
  return {loadAddress: 0x0801, entryAddress: 0x080d, payloadLength: program.length - 2, endAddress: 0x0801 + program.length - 2};
}
