import {C64_DEBUG_FORMAT,parseC64DebugLines} from './cc65-debug.mjs';
import { validateC64PRG, C64_MAX_PRG_BYTES, C64_PRG_STUB } from '../emulators/c64-format.mjs';
import { COMPILER_VERSION, MAX_SOURCE_BYTES, failure, sha256, createCc65Runner } from './cc65-wasi.mjs';

export { COMPILER_VERSION, MAX_SOURCE_BYTES } from './cc65-wasi.mjs';
export const C64_LOAD_ADDRESS = 0x0801;
export const C64_ENTRY_ADDRESS = 0x080d;
export const MAX_C64_PRG_BYTES = C64_MAX_PRG_BYTES;
// Header and BASIC startup are an explicit, separate internal ca65 object. User
// source is neither prefixed nor edited, preserving its bytes and line numbers.
export const C64_STARTUP_SOURCE = `.segment "__SL_LOADADDR"
.word $0801
.segment "__SL_BASIC"
.word $080B
.word 10
.byte $9E
.byte "2061", 0
.word 0
`;
export const C64_PRG_PREFIX = C64_PRG_STUB;

// Keep executable/data/BSS in RAM below BASIC ROM. No runtime library is linked.
// $0000/$0001 belong to the 6510 port; $0100-$01FF is the CPU stack.
export const C64_CONFIG = `MEMORY {
  ZP: start = $0002, size = $00FE, type = rw, file = "";
  LOADADDR: start = $0000, size = $0002, file = %O;
  BASIC: start = $0801, size = $000C, file = %O;
  MAIN: start = $080D, size = $97F3, type = rw, file = %O;
}
SEGMENTS {
  __SL_LOADADDR: load = LOADADDR, type = ro;
  __SL_BASIC: load = BASIC, type = ro;
  ZEROPAGE: load = ZP, type = zp, optional = yes;
  CODE: load = MAIN, type = ro;
  RODATA: load = MAIN, type = ro, optional = yes;
  DATA: load = MAIN, type = rw, optional = yes;
  BSS: load = MAIN, type = bss, optional = yes, define = yes;
}
`;

export function validateC64Source(source) {
  if (typeof source !== 'string' || !source.trim()) throw failure('Enter C64 ca65 assembly source.');
  if (new TextEncoder().encode(source).length > MAX_SOURCE_BYTES) throw failure('Source exceeds the 64 KiB limit.');
  if (source.includes('\0')) throw failure('Source contains a NUL character.');
  const code = source.replace(/"(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*'|;[^\n]*/g, '');
  if (/\.(?:include|incbin|macpack)\b/i.test(code)) throw failure('This single-file compiler does not provide .include, .incbin or .macpack files.');
}

export function validateCompiledC64(program, map) {
  try { validateC64PRG(program); } catch (error) { throw failure(`C64 PRG: ${error.message}`); }
  if (C64_PRG_STUB.some((byte, i) => program[i] !== byte)) throw failure('Compiled C64 PRG requires the fixed BASIC 10 SYS2061 startup stub.');
  for (const [segment, address, length] of [['__SL_LOADADDR', 0, 2], ['__SL_BASIC', C64_LOAD_ADDRESS, 12], ['CODE', C64_ENTRY_ADDRESS, null]]) {
    const match = new RegExp(`^${segment}\\s+([0-9A-F]+)\\s+[0-9A-F]+\\s+([0-9A-F]+)\\s`, 'mi').exec(map);
    if (!match || parseInt(match[1], 16) !== address || (length === null ? parseInt(match[2], 16) < 1 : parseInt(match[2], 16) !== length)) throw failure(`C64 ${segment} must ${length === null ? 'contain machine code' : `contain exactly ${length} bytes`} at $${address.toString(16).toUpperCase().padStart(4, '0')}.`);
  }
}

export async function compileC64InWorker(source, { wasmBinary = {} } = {}) {
  const diagnostics = [];
  try {
    validateC64Source(source);
    const run = createCc65Runner({ wasmBinary, diagnostics });
    const asm = await run('ca65', ['--cpu', '6502', '-g', '-o', 'main.o', 'main.asm'], { 'main.asm': source });
    const object = asm.getFile('main.o')?.getBytes();
    if (!object?.length) throw failure('ca65 did not generate an object file.');
    const startup = await run('ca65', ['--cpu', '6502', '-o', 'startup.o', 'startup.asm'], { 'startup.asm': C64_STARTUP_SOURCE });
    const startupObject = startup.getFile('startup.o')?.getBytes();
    if (!startupObject?.length) throw failure('ca65 did not generate the C64 startup object.');
    const linked = await run('ld65', ['-C', 'c64.cfg', '-o', 'program.prg', '-m', 'program.map', '--dbgfile', 'program.dbg', 'startup.o', 'main.o'], {
      'main.o': object, 'startup.o': startupObject, 'c64.cfg': C64_CONFIG,
    });
    const program = new Uint8Array(linked.getFile('program.prg')?.getBytes() || []);
    validateCompiledC64(program, linked.getFile('program.map')?.getBytesAsString() || '');
    return { program, diagnostics, sourceSha256: await sha256(new TextEncoder().encode(source)), binarySha256: await sha256(program), compilerVersion: COMPILER_VERSION,
      debugInfo:{format:C64_DEBUG_FORMAT,locations:parseC64DebugLines(linked.getFile('program.dbg')?.getBytesAsString(),source)} };
  } catch (error) {
    if (error.diagnostics?.length) throw error;
    throw failure(error.message || String(error), diagnostics);
  }
}
