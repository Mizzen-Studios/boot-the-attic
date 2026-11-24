import {ATARI2600_DEBUG_FORMAT,parseAtari2600DebugLines} from './cc65-debug.mjs';
import {validateAtari2600ROM} from '../emulators/atari2600-format.mjs';
import {COMPILER_VERSION, MAX_SOURCE_BYTES, failure, sha256, createCc65Runner} from './cc65-wasi.mjs';
export {COMPILER_VERSION, MAX_SOURCE_BYTES} from './cc65-wasi.mjs';
export const ATARI2600_CONFIG = `MEMORY {
  RAM: start = $0080, size = $0060, type = rw, file = "";
  ROM: start = $F000, size = $0FFA, file = %O, fill = yes, fillval = $FF;
  VEC: start = $FFFA, size = $0006, file = %O, fill = yes, fillval = $FF;
}
SEGMENTS {
  ZEROPAGE: load = RAM, type = zp, optional = yes;
  BSS: load = RAM, type = bss, optional = yes;
  CODE: load = ROM, type = ro;
  RODATA: load = ROM, type = ro, optional = yes;
  DATA: load = ROM, type = ro, optional = yes;
  VECTORS: load = VEC, type = ro;
}
`;
export function validateAtari2600Source(source) {
  if (typeof source !== 'string' || !source.trim()) throw failure('Enter Atari 2600 ca65 assembly source.');
  if (new TextEncoder().encode(source).length > MAX_SOURCE_BYTES) throw failure('Source exceeds the 64 KiB limit.');
  if (source.includes('\0')) throw failure('Source contains a NUL character.');
  const code = source.replace(/"(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*'|;[^\n]*/g, '');
  if (/\.(?:include|incbin|macpack)\b/i.test(code)) throw failure('This single-file compiler does not provide .include, .incbin or .macpack files.');
}
export async function compileAtari2600InWorker(source, {wasmBinary = {}} = {}) {
  const diagnostics = [];
  try {
    validateAtari2600Source(source);
    const run = createCc65Runner({wasmBinary, diagnostics});
    const asm = await run('ca65', ['--cpu','6502','-g','-o','main.o','main.asm'], {'main.asm':source});
    const object = asm.getFile('main.o')?.getBytes();
    if (!object?.length) throw failure('ca65 did not generate an object file.');
    const linked = await run('ld65', ['-C','atari2600.cfg','-o','program.a26','-m','program.map','--dbgfile','program.dbg','main.o'], {'main.o':object,'atari2600.cfg':ATARI2600_CONFIG});
    const program = new Uint8Array(linked.getFile('program.a26')?.getBytes() || []);
    validateAtari2600ROM(program, {board:'4k'});
    // Keep the source-linker contract distinct from broader native imports.
    for(let offset=0xffa;offset<0x1000;offset+=2) {
      const address=program[offset] | program[offset+1]<<8;
      if(address<0xf000 || address>=0xfffa)throw failure('Source vectors must point to cartridge code at $F000–$FFF9.');
    }
    const map = linked.getFile('program.map')?.getBytesAsString() || '';
    if (!/^VECTORS\s+00FFFA\s+00FFFF\s+000006\s/mi.test(map)) throw failure('VECTORS must contain exactly three .word vectors at $FFFA.');
    if (!/^CODE\s+00F000\s+[0-9A-F]+\s+0*[1-9A-F][0-9A-F]*\s/mi.test(map)) throw failure('CODE must contain the cartridge program at $F000.');
    return {program, diagnostics, sourceSha256:await sha256(new TextEncoder().encode(source)), binarySha256:await sha256(program), compilerVersion:COMPILER_VERSION,
      debugInfo:{format:ATARI2600_DEBUG_FORMAT,locations:parseAtari2600DebugLines(linked.getFile('program.dbg')?.getBytesAsString(),source)}};
  } catch(error) { if (error.diagnostics?.length) throw error; throw failure(error.message || String(error), diagnostics); }
}
