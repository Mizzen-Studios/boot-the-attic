// Native imports are deliberately independent of the compiler's strict SYS2061 PRG.
export const C64_MAX_NATIVE_PRG_BYTES = 65538;
export function inspectC64NativePRG(program) {
  if (!(program instanceof Uint8Array)) throw new TypeError('C64 PRG must be a Uint8Array.');
  if (program.length < 3 || program.length > C64_MAX_NATIVE_PRG_BYTES) throw new Error('C64 PRG needs a two-byte load address and 1–65536 payload bytes.');
  const loadAddress = program[0] | program[1] << 8, endAddress = loadAddress + program.length - 2;
  if (endAddress > 65536) throw new Error('C64 PRG payload wraps beyond $FFFF.');
  return {loadAddress, endAddress, payloadLength: program.length - 2};
}
export function validateC64NativePRG(program) { inspectC64NativePRG(program); return program; }
export function validateC64Launch(mode = 'auto', entryAddress = null, program) {
  if (!['auto','load','run','sys'].includes(mode)) throw new Error('C64 launch mode must be auto, load, run or sys.');
  if (mode === 'sys' && (!Number.isInteger(entryAddress) || entryAddress < 0 || entryAddress > 65535)) throw new Error('C64 SYS entry must be a decimal address from 0 to 65535.');
  if (program && mode === 'run' && inspectC64NativePRG(program).loadAddress !== 0x0801) throw new Error('BASIC RUN requires a PRG loaded at $0801. Choose Load only or SYS for another address.');
  return mode;
}
export function validateC64Firmware(firmware) {
  if (!firmware || typeof firmware !== 'object') throw new Error('Choose all three C64 firmware files.');
  if (Object.keys(firmware).some(name=>!['basic','kernal','chargen'].includes(name))) throw new Error('C64 firmware accepts only basic, kernal and chargen ROM files.');
  for (const [name, size] of [['basic',8192],['kernal',8192],['chargen',4096]]) {
    if (!(firmware[name] instanceof Uint8Array) || firmware[name].length !== size) throw new Error(`C64 ${name} firmware must be exactly ${size} bytes.`);
  }
  return firmware;
}
