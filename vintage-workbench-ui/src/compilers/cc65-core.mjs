import {NES_DEBUG_FORMAT,parseNesDebugLines} from './cc65-debug.mjs';
import { COMPILER_VERSION, MAX_SOURCE_BYTES, failure, sha256 as hash, createCc65Runner } from './cc65-wasi.mjs';
// Preserve the NES compiler's existing public API after sharing only WASI mechanics.
export { COMPILER_VERSION, MAX_SOURCE_BYTES, MAX_FILE_BYTES, MAX_WASM_PAGES, COMPILER_SHA256, boundWasmMemory } from './cc65-wasi.mjs';

// NROM-256: header + 32 KiB PRG + 8 KiB CHR, no runtime/startup library.
export const NROM_CONFIG = `MEMORY {
  ZP: start = $0000, size = $0100, type = rw, file = "";
  RAM: start = $0200, size = $0600, type = rw, file = "";
  HEADER: start = $0000, size = $0010, file = %O, fill = yes;
  PRG: start = $8000, size = $7FFA, file = %O, fill = yes, fillval = $FF;
  VEC: start = $FFFA, size = $0006, file = %O, fill = yes, fillval = $FF;
  CHR: start = $0000, size = $2000, file = %O, fill = yes, fillval = $00;
}
SEGMENTS {
  HEADER: load = HEADER, type = ro;
  ZEROPAGE: load = ZP, type = zp, optional = yes;
  BSS: load = RAM, type = bss, optional = yes;
  CODE: load = PRG, type = ro;
  RODATA: load = PRG, type = ro, optional = yes;
  DATA: load = PRG, type = ro, optional = yes;
  VECTORS: load = VEC, type = ro;
  CHARS: load = CHR, type = ro;
}
`;

export function validateSource(source) {
  if (typeof source !== 'string' || !source.trim()) throw failure('Enter NES ca65 assembly source.');
  if (new TextEncoder().encode(source).length > MAX_SOURCE_BYTES) throw failure('Source exceeds the 64 KiB limit.');
  if (source.includes('\0')) throw failure('Source contains a NUL character.');
  // Ignore literal strings and comments. Even a generated include has no host files to read:
  // the WASI filesystem is fresh in-memory data with no network or host mounts.
  const code = source.replace(/"(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*'|;[^\n]*/g, '');
  if (/\.(?:include|incbin|macpack)\b/i.test(code)) throw failure('This single-file compiler does not provide .include, .incbin or .macpack files.');
}

export function validateNrom(program, map) {
  if (program.length !== 40976) throw failure('Expected a 40,976-byte NROM-256 cartridge.');
  if (program[0] !== 0x4e || program[1] !== 0x45 || program[2] !== 0x53 || program[3] !== 0x1a) throw failure('HEADER must begin with the iNES signature ($4E,$45,$53,$1A).');
  if (program[4] !== 2 || program[5] !== 1 || (program[6] & 0xfe) !== 0 || program.slice(7, 16).some(x => x !== 0)) throw failure('Only iNES mapper 0, 32 KiB PRG + 8 KiB CHR, no battery/trainer/extra RAM is supported.');
  for (const [segment, expected] of [['HEADER', 16], ['VECTORS', 6], ['CHARS', 8192]]) {
    const match = new RegExp(`^${segment}\\s+[0-9A-F]+\\s+[0-9A-F]+\\s+([0-9A-F]+)\\s`, 'mi').exec(map);
    if (!match || parseInt(match[1], 16) !== expected) throw failure(`${segment} must contain exactly ${expected} bytes.`);
  }
  if (!/^CODE\s+[0-9A-F]+\s+[0-9A-F]+\s+0*[1-9A-F][0-9A-F]*\s/mi.test(map)) throw failure('CODE must contain the cartridge program.');
  for (let i = 32778; i < 32784; i += 2) {
    const address = program[i] | program[i + 1] << 8;
    if (address < 0x8000 || address >= 0xfffa) throw failure('NMI, RESET and IRQ vectors must point into PRG ROM ($8000–$FFF9).');
  }
}

export async function compileInWorker(source, { wasmBinary = {} } = {}) {
  const diagnostics = [];
  try {
    validateSource(source);
    const run = createCc65Runner({ wasmBinary, diagnostics });
    const asm = await run('ca65', ['--cpu', '6502', '-g', '-o', 'main.o', 'main.asm'], { 'main.asm': source });
    const object = asm.getFile('main.o')?.getBytes();
    if (!object?.length) throw failure('ca65 did not generate an object file.');
    const linked = await run('ld65', ['-C', 'nrom.cfg', '-o', 'program.nes', '-m', 'program.map', '--dbgfile', 'program.dbg', 'main.o'], { 'main.o': object, 'nrom.cfg': NROM_CONFIG });
    const program = new Uint8Array(linked.getFile('program.nes')?.getBytes() || []);
    validateNrom(program, linked.getFile('program.map')?.getBytesAsString() || '');
    return { program, diagnostics, sourceSha256: await hash(new TextEncoder().encode(source)), binarySha256: await hash(program), compilerVersion: COMPILER_VERSION, debugInfo:{format:NES_DEBUG_FORMAT,locations:parseNesDebugLines(linked.getFile('program.dbg')?.getBytesAsString(),source)} };
  } catch (error) {
    if (error.diagnostics?.length) throw error;
    throw failure(error.message || String(error), diagnostics);
  }
}
