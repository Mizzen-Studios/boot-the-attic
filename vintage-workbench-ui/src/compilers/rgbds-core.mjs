import asm from '../vendor/rgbds/rgbasm.mjs';
import link from '../vendor/rgbds/rgblink.mjs';
import fix from '../vendor/rgbds/rgbfix.mjs';
import { COMPILER_VERSION, SYMBOL_FORMAT, parseRGBDSSymbols } from './rgbds-symbols.mjs';
import { loadBoundedRgbdsWasm, limitRgbdsFilesystem } from './rgbds-resources.mjs';
export { COMPILER_VERSION } from './rgbds-symbols.mjs';
export const MAX_SOURCE_BYTES = 32768;
export function validateSource(source) {
  if (typeof source !== 'string' || !source.trim()) throw new Error('Enter Game Boy assembly source.');
  if (new TextEncoder().encode(source).length > MAX_SOURCE_BYTES) throw new Error('Source exceeds the 32 KiB limit.');
  if (/\b(?:INCLUDE|INCBIN)\b/i.test(source.replace(/;[^\n]*/g, ''))) throw new Error('This single-file compiler does not allow INCLUDE or INCBIN.');
}
export async function compileInWorker(source, { wasmBinary = {} } = {}) {
  validateSource(source);
  const diagnostics = [];
  let logBytes = 0;
  const log = value => { const line = String(value).replace(/\x1b\[[0-9;]*m/g, ''); if (logBytes < 16384) { diagnostics.push(line.slice(0, 2048)); logBytes += line.length; } };
  async function run(factory, name, args, files, output) {
    let exit = 0;
    try {
      const module = await factory({ arguments: ['--color', 'never', ...args], wasmBinary: await loadBoundedRgbdsWasm(name, wasmBinary[name]),
        preRun(m) { limitRgbdsFilesystem(m.FS); for (const [path, data] of Object.entries(files)) m.FS.writeFile(path, data); },
        print: log, printErr: log, onExit(code) { exit = code; } });
      if (exit) throw new Error(`${name} exited with ${exit}`);
      return Array.isArray(output) ? output.map(path => new Uint8Array(module.FS.readFile(path))) : new Uint8Array(module.FS.readFile(output));
    } catch (error) {
      // Earlier PRINT/WARN output is not the reason a later allocation or
      // integrity check failed. Keep that cause visible even after log capping.
      const cause = typeof error?.message === 'string' ? error.message.slice(0, 2048) : '';
      if (cause && !diagnostics.includes(cause)) diagnostics.push(`${name} failed: ${cause}`);
      const failure = new Error(diagnostics.join('\n') || `${name} failed: no output generated`);
      failure.diagnostics = diagnostics; throw failure;
    }
  }
  const object = await run(asm, 'rgbasm', ['-Wall', '-o', 'main.o', 'main.asm'], { 'main.asm': source }, 'main.o');
  const [raw, symbolBytes] = await run(link, 'rgblink', ['-o', 'program.gb', '-n', 'program.sym', 'main.o'], { 'main.o': object }, ['program.gb', 'program.sym']);
  let debugInfo = null;
  // Unusual or oversized metadata must never prevent an ordinary valid build.
  try {
    if (symbolBytes.length > 131072) throw new Error('Debug metadata too large.');
    const symbols = new TextDecoder('utf-8', { fatal: true }).decode(symbolBytes);
    parseRGBDSSymbols(symbols);
    debugInfo = { format: SYMBOL_FORMAT, symbols };
  } catch { /* The optional byte lens fails closed when debugInfo is absent. */ }
  if (raw.length > 32768) throw new Error('ROM exceeds 32 KiB; this workbench supports ROM-only cartridges.');
  const program = await run(fix, 'rgbfix', ['-v', '-p', '0xff', 'program.gb'], { 'program.gb': raw }, 'program.gb');
  if (program.length !== 32768 || program[0x147] !== 0 || program[0x148] !== 0 || program[0x149] !== 0) throw new Error('Only 32 KiB ROM-only cartridges without external RAM are supported.');
  const hash = async bytes => [...new Uint8Array(await crypto.subtle.digest('SHA-256', bytes))].map(x => x.toString(16).padStart(2, '0')).join('');
  return { program, diagnostics, debugInfo, sourceSha256: await hash(new TextEncoder().encode(source)), binarySha256: await hash(program), compilerVersion: COMPILER_VERSION };
}
