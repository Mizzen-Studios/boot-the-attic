import { WASIRunner, WASIFileDescriptor } from '../vendor/cc65/wasishim.mjs';

export const COMPILER_VERSION = 'ca65/ld65 V2.19 (cc65 d8a486acd; pinned WASI SDK 31.0)';
export const MAX_SOURCE_BYTES = 65536;
export const MAX_FILE_BYTES = 2 * 1024 * 1024;
export const MAX_WASM_PAGES = 1024; // 64 MiB per compiler; a fresh instance for each stage.
export const MAX_DIAGNOSTICS_BYTES = 16384;
export const COMPILER_SHA256 = Object.freeze({
  ca65: '818eb4335d7c6984e6850cfd98419bf85d863a0819e714939d7282ff1a0b9f64',
  ld65: '9b9406c7d42ebff940a3136f4d73a9941443609a52d363291c686911c1bef5c3',
});

export function failure(message, diagnostics = []) {
  return Object.assign(new Error(message), { diagnostics: diagnostics.length ? [...diagnostics] : [message] });
}

export const sha256 = async bytes => [...new Uint8Array(await crypto.subtle.digest('SHA-256', bytes))].map(x => x.toString(16).padStart(2, '0')).join('');

// Set an execution resource limit, not an opcode implementation. The rebuilt binaries
// declare one unbounded private memory. On load only its maximum is added; instructions
// and compiler data are unchanged. Disk copies match the pinned local build evidence.
export function boundWasmMemory(input) {
  const bytes = new Uint8Array(input.buffer || input, input.byteOffset || 0, input.byteLength);
  let pos = 8, changed = false;
  const chunks = [bytes.subarray(0, 8)];
  function read() {
    let value = 0, shift = 0, byte;
    do { if (pos >= bytes.length || shift > 28) throw failure('Invalid compiler WASM section.'); byte = bytes[pos++]; value += (byte & 127) * 2 ** shift; shift += 7; } while (byte & 128);
    return value;
  }
  const leb = value => { const out = []; do { const byte = value & 127; value >>>= 7; out.push(byte | (value ? 128 : 0)); } while (value); return out; };
  while (pos < bytes.length) {
    const start = pos, id = bytes[pos++], length = read(), end = pos + length;
    if (end > bytes.length) throw failure('Truncated compiler WASM section.');
    if (id === 5) {
      const count = read(), flags = read(), minimum = read();
      if (count !== 1 || flags !== 0 || pos !== end || minimum > MAX_WASM_PAGES) throw failure('Unexpected compiler memory declaration.');
      const section = [1, 1, ...leb(minimum), ...leb(MAX_WASM_PAGES)];
      chunks.push(Uint8Array.from([5, ...leb(section.length), ...section]));
      changed = true;
    } else chunks.push(bytes.subarray(start, end));
    pos = end;
  }
  if (!changed) throw failure('Compiler memory declaration not found.');
  const result = new Uint8Array(chunks.reduce((n, chunk) => n + chunk.length, 0));
  let offset = 0; for (const chunk of chunks) { result.set(chunk, offset); offset += chunk.length; }
  return result;
}

const originalCapacity = WASIFileDescriptor.prototype.ensureCapacity;
WASIFileDescriptor.prototype.ensureCapacity = function (size) {
  if (!Number.isSafeInteger(size) || size < 0 || size > MAX_FILE_BYTES) throw failure('Compiler output exceeds the 2 MiB working-file limit.');
  return originalCapacity.call(this, size);
};

// Each call gets a fresh WASI filesystem and WebAssembly instance. Callers own
// stage ordering, fixed linker configuration and target-specific output checks.
export function createCc65Runner({ wasmBinary = {}, diagnostics = [] } = {}) {
  return async function run(tool, args, files) {
    let bytes = wasmBinary[tool];
    if (!bytes) {
      const response = await fetch(new URL(`../vendor/cc65/${tool}.wasm`, import.meta.url));
      if (!response.ok) throw failure(`Could not load the local ${tool} compiler (HTTP ${response.status}).`);
      bytes = new Uint8Array(await response.arrayBuffer());
    }
    if (bytes.byteLength > MAX_FILE_BYTES) throw failure('Compiler asset exceeds its expected size limit.');
    // Own the exact bytes verified below: callers may mutate their input while hashing awaits.
    const view = ArrayBuffer.isView(bytes) ? new Uint8Array(bytes.buffer, bytes.byteOffset, bytes.byteLength) : new Uint8Array(bytes);
    bytes = new Uint8Array(view);
    if (await sha256(bytes) !== COMPILER_SHA256[tool]) throw failure(`${tool} compiler integrity check failed. Reload the original local assets.`);
    const runner = new WASIRunner();
    await runner.loadAsync(boundWasmMemory(bytes));
    runner.addPreopenDirectory('.');
    for (const [name, content] of Object.entries(files)) runner.fs.putFile(name, content);
    let printedBytes = 0, truncated = false;
    for (const stream of [runner.stdout, runner.stderr]) {
      const write = stream.write.bind(stream);
      stream.write = chunk => {
        const available = Math.max(0, MAX_DIAGNOSTICS_BYTES - printedBytes);
        write(chunk.subarray(0, available));
        printedBytes += Math.min(chunk.length, available);
        if (chunk.length > available) truncated = true;
      };
    }
    runner.setArgs([tool, ...args]);
    let exit, trapped;
    try { exit = runner.run(); } catch (error) { trapped = error; }
    for (const stream of [runner.stdout, runner.stderr]) {
      const text = stream.getBytesAsString().replace(/\x1b\[[0-9;]*m/g, '').trim();
      if (text) diagnostics.push(...text.split(/\r?\n/));
    }
    if (truncated) diagnostics.push('[Further compiler diagnostics truncated.]');
    if (trapped) throw failure(`${tool} failed: ${trapped.message || trapped}`, diagnostics);
    if (exit !== 0) throw failure(diagnostics.join('\n') || `${tool} exited with ${exit}.`, diagnostics);
    return runner.fs;
  }
}
