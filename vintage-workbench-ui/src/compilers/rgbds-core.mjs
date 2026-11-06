import asm from '../vendor/rgbds/rgbasm.mjs';
import link from '../vendor/rgbds/rgblink.mjs';
import fix from '../vendor/rgbds/rgbfix.mjs';
export const COMPILER_VERSION = 'RGBDS v1.0.4 (f7b8207322aa; rgbds-live a8eb8bbbad57)';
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
      const module = await factory({ arguments: ['--color', 'never', ...args], wasmBinary: wasmBinary[name],
        preRun(m) { for (const [path, data] of Object.entries(files)) m.FS.writeFile(path, data); },
        print: log, printErr: log, onExit(code) { exit = code; } });
      if (exit) throw new Error(`${name} exited with ${exit}`);
      return new Uint8Array(module.FS.readFile(output));
    } catch (error) {
      const failure = new Error(diagnostics.join('\n') || `${name} failed: ${error.message || 'no output generated'}`);
      failure.diagnostics = diagnostics; throw failure;
    }
  }
  const object = await run(asm, 'rgbasm', ['-Wall', '-o', 'main.o', 'main.asm'], { 'main.asm': source }, 'main.o');
  const raw = await run(link, 'rgblink', ['-o', 'program.gb', 'main.o'], { 'main.o': object }, 'program.gb');
  if (raw.length > 32768) throw new Error('ROM exceeds 32 KiB; this workbench supports ROM-only cartridges.');
  const program = await run(fix, 'rgbfix', ['-v', '-p', '0xff', 'program.gb'], { 'program.gb': raw }, 'program.gb');
  if (program.length !== 32768 || program[0x147] !== 0 || program[0x148] !== 0 || program[0x149] !== 0) throw new Error('Only 32 KiB ROM-only cartridges without external RAM are supported.');
  const hash = async bytes => [...new Uint8Array(await crypto.subtle.digest('SHA-256', bytes))].map(x => x.toString(16).padStart(2, '0')).join('');
  return { program, diagnostics, sourceSha256: await hash(new TextEncoder().encode(source)), binarySha256: await hash(program), compilerVersion: COMPILER_VERSION };
}
