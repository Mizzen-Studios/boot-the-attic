import {ATARI800_DEBUG_FORMAT,parseAtari800DebugLines} from './cc65-debug.mjs';
import {validateAtari800XEX, ATARI800_MAX_XEX_BYTES} from '../emulators/atari800-format.mjs';
import {COMPILER_VERSION, MAX_SOURCE_BYTES, failure, sha256, createCc65Runner} from './cc65-wasi.mjs';
export {COMPILER_VERSION, MAX_SOURCE_BYTES} from './cc65-wasi.mjs';
export const ATARI800_LOAD_ADDRESS = 0x2000;
export const ATARI800_ENTRY_ADDRESS = 0x2000;
export const MAX_ATARI800_XEX_BYTES = ATARI800_MAX_XEX_BYTES;
// No OS, BASIC, runtime libraries or source rewriting. BSS is allocated in RAM.
export const ATARI800_CONFIG = `MEMORY {
  ZP: start = $0080, size = $0080, type = rw, file = "";
  MAIN: start = $2000, size = $A000, type = rw, file = %O;
}
SEGMENTS {
  ZEROPAGE: load = ZP, type = zp, optional = yes;
  CODE: load = MAIN, type = ro;
  RODATA: load = MAIN, type = ro, optional = yes;
  DATA: load = MAIN, type = rw, optional = yes;
  BSS: load = MAIN, type = bss, optional = yes, define = yes;
}
`;
export function validateAtari800Source(source) {
  if (typeof source !== 'string' || !source.trim()) throw failure('Enter Atari 800 ca65 assembly source.');
  if (new TextEncoder().encode(source).length > MAX_SOURCE_BYTES) throw failure('Source exceeds the 64 KiB limit.');
  if (source.includes('\0')) throw failure('Source contains a NUL character.');
  const code = source.replace(/"(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*'|;[^\n]*/g, '');
  if (/\.(?:include|incbin|macpack)\b/i.test(code)) throw failure('This single-file compiler does not provide .include, .incbin or .macpack files.');
}
export function validateCompiledAtari800(program, map) {
  try { validateAtari800XEX(program); } catch (error) { throw failure(error.message); }
  if (!/^CODE\s+002000\s+[0-9A-F]+\s+0*[1-9A-F][0-9A-F]*\s/mi.test(map)) throw failure('Atari 800 CODE must contain machine code at $2000.');
}
export async function compileAtari800InWorker(source, {wasmBinary = {}} = {}) {
  const diagnostics = [];
  try {
    validateAtari800Source(source);
    const run = createCc65Runner({wasmBinary, diagnostics});
    const asm = await run('ca65', ['--cpu','6502','-g','-o','main.o','main.asm'], {'main.asm':source});
    const object = asm.getFile('main.o')?.getBytes();
    if (!object?.length) throw failure('ca65 did not generate an object file.');
    const linked = await run('ld65', ['-C','atari800.cfg','-o','program.bin','-m','program.map','--dbgfile','program.dbg','main.o'], {'main.o':object,'atari800.cfg':ATARI800_CONFIG});
    const payload = new Uint8Array(linked.getFile('program.bin')?.getBytes() || []);
    if (!payload.length || payload.length > 0xa000) throw failure('Atari 800 program must fit $2000-$BFFF.');
    const end = 0x2000 + payload.length - 1;
    // Native Atari DOS binary records, not a private container or JS opcode subset.
    const program = new Uint8Array(payload.length + 12);
    program.set([0xff,0xff,0x00,0x20,end & 255,end >> 8]);
    program.set(payload, 6);
    program.set([0xe0,0x02,0xe1,0x02,0x00,0x20], payload.length + 6);
    validateCompiledAtari800(program, linked.getFile('program.map')?.getBytesAsString() || '');
    return {program, diagnostics, sourceSha256:await sha256(new TextEncoder().encode(source)), binarySha256:await sha256(program), compilerVersion:COMPILER_VERSION,
      debugInfo:{format:ATARI800_DEBUG_FORMAT,locations:parseAtari800DebugLines(linked.getFile('program.dbg')?.getBytesAsString(),source)}};
  } catch(error) { if (error.diagnostics?.length) throw error; throw failure(error.message || String(error), diagnostics); }
}
