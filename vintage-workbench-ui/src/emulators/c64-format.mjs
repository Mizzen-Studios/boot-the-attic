// Bounded native C64 SYS PRGs; disk/cartridge and unrestricted BASIC are not inferred.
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
export const C64_KEYBOARD_SHORTCUTS = Object.freeze({ArrowUp: 11, ArrowDown: 10, ArrowLeft: 8, ArrowRight: 9, Space: 32});
export function validateC64InputMode(mode) {
  if (!['joystick', 'keyboard'].includes(mode)) throw new Error('C64 input mode must be joystick or keyboard.');
  return mode;
}
export function validateC64JoystickPort(port) {
  if (port !== 1 && port !== 2) throw new Error('C64 joystick port must be 1 or 2.');
  return port;
}
export function inspectC64PRG(program) {
  if (!(program instanceof Uint8Array)) throw new TypeError('C64 PRG must be a Uint8Array.');
  if (program.length < 15) throw new Error('C64 PRG needs a load address, a BASIC SYS line and machine code.');
  if (program.length > C64_MAX_PRG_BYTES) throw new Error('C64 PRG payload must end below $A000 (maximum 38913 file bytes).');
  if (program[0] !== 1 || program[1] !== 8) throw new Error('Only C64 PRGs loaded at $0801 are supported.');
  const loadAddress = 0x0801, endAddress = loadAddress + program.length - 2;
  const nextAddress = program[2] | program[3] << 8, next = nextAddress - loadAddress + 2;
  // Exactly one tokenized BASIC line, followed by its end-of-program marker.
  // Never run expressions, extra BASIC commands or links outside the supplied bytes.
  if (next < 12 || next + 2 >= program.length || program[next - 1] !== 0 || program[next] !== 0 || program[next + 1] !== 0 || (program[4] | program[5] << 8) > 63999)
    throw new Error('C64 PRG requires one valid linked BASIC SYS line and an end-of-program marker.');
  let at = 6;
  while (at < next - 1 && program[at] === 32) at++;
  if (program[at++] !== 0x9e) throw new Error('C64 PRG startup must be a tokenized BASIC SYS command.');
  while (at < next - 1 && program[at] === 32) at++;
  const first = at; let entryAddress = 0;
  while (at < next - 1 && program[at] >= 48 && program[at] <= 57) entryAddress = entryAddress * 10 + program[at++] - 48;
  if (at === first || at - first > 5) throw new Error('C64 SYS entry must be a decimal address.');
  while (at < next - 1 && program[at] === 32) at++;
  if (at !== next - 1) throw new Error('C64 SYS startup cannot include expressions or other BASIC commands.');
  if (entryAddress < nextAddress + 2 || entryAddress >= endAddress) throw new Error('C64 SYS entry must point to machine code after the BASIC marker within the loaded PRG.');
  return {loadAddress, entryAddress, payloadLength: program.length - 2, endAddress};
}
export function validateC64PRG(program) {
  inspectC64PRG(program);
  return program;
}
