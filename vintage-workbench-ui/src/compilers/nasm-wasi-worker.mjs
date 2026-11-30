// Local-only NASM 2.16.03 WASI build for DOS .COM output. Candidate for Worker
// verification, not an approved distribution asset. One message in, one reply out.
// The module sees only a fixed in-memory PROGRAM.ASM and writes only fixed in-memory
// outputs. No host files, no network from WASI. The single fetch below loads the
// pinned same-origin WASM before any source is run.
import { WASIRunner } from '../vendor/cc65/wasishim.mjs';
import { boundWasmMemory, failure, sha256 } from './cc65-wasi.mjs'; // also applies the shared 2 MiB file cap

export const NASM_WASM_BYTES = 1456366;
export const NASM_WASM_SHA256 = '606b339d5230143017350f7f79d095020c228d235b5c1cf5b1b616a8119b25f1';
const NASM_VERSION = '2.16.03';
const MAX_SOURCE_BYTES = 32768, MAX_COM_BYTES = 65280, MAX_DIAGNOSTIC_BYTES = 131072, MAX_LISTING_BYTES = 262144, MAX_STDIO_BYTES = 16384;

/** Per-output caps enforced while NASM writes, before bytes are buffered. */
const LIMITS = new Map([
  ['PROGRAM.COM', { max: MAX_COM_BYTES, message: 'Compiled output exceeds the 65,280-byte DOS .COM limit.' }],
  ['ERRORS.TXT', { max: MAX_DIAGNOSTIC_BYTES, message: 'NASM diagnostics exceeded the build limit.' }],
  ['PROGRAM.LST', { max: MAX_LISTING_BYTES, omit: true }],
]);

/** Fetch the pinned asset with a hard size cap, then verify its exact length and SHA-256. */
async function loadNasmWasm(signal) {
  const url = new URL('../vendor/nasm/nasm-wasi.wasm', import.meta.url);
  if (url.origin !== globalThis.location?.origin) throw failure('The NASM compiler asset must be same-origin.');
  const response = await fetch(url, { credentials: 'same-origin', redirect: 'error', referrerPolicy: 'no-referrer', signal });
  if (!response.ok) throw failure(`Could not load the local NASM compiler (HTTP ${response.status}).`);
  const declared = response.headers.get('content-length');
  if (!response.headers.get('content-encoding') && declared !== null && Number(declared) !== NASM_WASM_BYTES) throw failure('NASM compiler asset has an unexpected size.');
  if (!response.body) throw failure('Could not read the local NASM compiler.');
  const bytes = new Uint8Array(NASM_WASM_BYTES), reader = response.body.getReader();
  let length = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    if (!(value instanceof Uint8Array) || length + value.length > NASM_WASM_BYTES) { await reader.cancel().catch(() => {}); throw failure('NASM compiler asset has an unexpected size.'); }
    bytes.set(value, length); length += value.length;
  }
  if (length !== NASM_WASM_BYTES) throw failure('NASM compiler asset has an unexpected size.');
  if (await sha256(bytes) !== NASM_WASM_SHA256) throw failure('NASM compiler integrity check failed. Reload the original local assets.');
  return boundWasmMemory(bytes); // shared 64 MiB linear-memory maximum
}

/** Fresh WASI filesystem and instance. `state` records cap violations. */
async function createRunner(wasm, args, files, state) {
  const runner = new WASIRunner();
  const putFile = runner.fs.putFile.bind(runner.fs);
  runner.fs.putFile = (name, data, rights) => {
    const file = putFile(name, data, rights), limit = LIMITS.get(file.name);
    if (limit) {
      const ensure = file.ensureCapacity.bind(file);
      if (limit.omit) {
        const write = file.write.bind(file);
        file.write = chunk => { if (file.offset + chunk.byteLength > limit.max) state.listingOverflow = true; else write(chunk); };
        file.ensureCapacity = size => { if (size > limit.max) state.listingOverflow = true; else ensure(size); };
      } else file.ensureCapacity = size => {
        if (size > limit.max) { state.exceeded ??= limit.message; throw failure(limit.message); }
        return ensure(size);
      };
    }
    return file;
  };
  await runner.loadAsync(wasm);
  runner.addPreopenDirectory('.');
  for (const [name, content] of Object.entries(files)) runner.fs.putFile(name, content);
  for (const stream of [runner.stdout, runner.stderr]) {
    const write = stream.write.bind(stream);
    stream.write = chunk => {
      const room = Math.max(0, MAX_STDIO_BYTES - state.stdio);
      write(chunk.subarray(0, room)); state.stdio += Math.min(chunk.length, room);
    };
  }
  runner.setArgs(args);
  return runner;
}

function execute(runner) {
  try { return { exit: runner.run() }; } catch (error) { return { trapped: error }; }
}

const lines = bytes => new TextDecoder().decode(bytes).replace(/\r\n/g, '\n').split('\n').filter(Boolean);

async function compile({ source, debug }, { signal, onPhase } = {}) {
  if (typeof source !== 'string') throw failure('NASM source must be text.');
  const sourceBytes = new TextEncoder().encode(source);
  if (sourceBytes.length < 1 || sourceBytes.length > MAX_SOURCE_BYTES) throw failure('NASM source must contain 1–32,768 UTF-8 bytes.');
  signal?.throwIfAborted();
  const wasm = await loadNasmWasm(signal);
  signal?.throwIfAborted();
  onPhase?.('assembling');

  const versionState = { stdio: 0 };
  const versionRunner = await createRunner(wasm, ['nasm', '-v'], {}, versionState);
  execute(versionRunner);
  if (!new RegExp(`^NASM version ${NASM_VERSION.replaceAll('.', '\\.')}(?:\\s|$)`, 'm').test(versionRunner.stdout.getBytesAsString())) throw failure('The expected NASM version did not run.');

  const state = { stdio: 0, exceeded: null, listingOverflow: false };
  const args = ['nasm', '--reproducible', '--limit-passes', '100', '--limit-lines', '100000', '-f', 'bin', ...(debug ? ['-l', 'PROGRAM.LST'] : []), '-o', 'PROGRAM.COM', '-Z', 'ERRORS.TXT', 'PROGRAM.ASM'];
  const runner = await createRunner(wasm, args, { 'PROGRAM.ASM': sourceBytes }, state);
  const { exit, trapped } = execute(runner);
  if (state.exceeded) throw failure(state.exceeded);
  const diagnostics = lines(runner.fs.getFile('ERRORS.TXT')?.getBytes() ?? new Uint8Array());
  if (trapped) throw failure('The NASM WASI module stopped unexpectedly.', [...diagnostics, String(trapped?.message || trapped).slice(0, 200)]);
  if (exit !== 0) throw failure('NASM could not assemble this source.', diagnostics.length ? diagnostics : ['NASM returned an error without diagnostics.']);
  const output = runner.fs.getFile('PROGRAM.COM');
  if (!output?.size) throw failure('NASM did not produce a non-empty DOS .COM file.', diagnostics);
  const program = output.getBytes().slice();
  const listingFile = debug && !state.listingOverflow ? runner.fs.getFile('PROGRAM.LST') : null;
  const listing = listingFile && listingFile.size <= MAX_LISTING_BYTES ? new TextDecoder().decode(listingFile.getBytes()) : null;
  return { program, listing, diagnostics };
}

const inWorkerScope = () => typeof WorkerGlobalScope !== 'undefined' && globalThis instanceof WorkerGlobalScope;

/**
 * Internal, worker-only: assemble inside an already off-UI Worker (no nested Worker).
 * The caller's own termination/time cap remains the hard watchdog. Posts nothing.
 */
export async function compileNasmInWorker(source, { signal, debug = false, onPhase } = {}) {
  if (!inWorkerScope()) throw failure('The direct NASM compiler runs only inside a Worker.');
  if (typeof source !== 'string') throw failure('NASM source must be text.');
  signal?.throwIfAborted();
  const { program, listing, diagnostics } = await compile({ source, debug: debug === true }, { signal, onPhase: typeof onPhase === 'function' ? onPhase : undefined });
  signal?.throwIfAborted();
  if (!(program instanceof Uint8Array) || !program.length || program.length > MAX_COM_BYTES) throw failure('NASM returned an incomplete result.');
  const sourceSha256 = await sha256(new TextEncoder().encode(source));
  const binarySha256 = await sha256(program);
  signal?.throwIfAborted();
  return { program, listing, diagnostics, sourceSha256, binarySha256 };
}

let started = false;
// Attach the standalone handler only when this module is itself the Worker script.
if (inWorkerScope() && globalThis.location?.href === import.meta.url) globalThis.addEventListener('message', async event => {
  const data = event.data;
  if (started) return; // one job per Worker
  if (!data || data.type !== 'compile' || !Number.isSafeInteger(data.id) || typeof data.source !== 'string' || typeof data.debug !== 'boolean') return;
  started = true;
  const { id } = data;
  try {
    const { program, listing, diagnostics } = await compile(data, { onPhase: phase => globalThis.postMessage({ type: 'phase', phase }) });
    globalThis.postMessage({ type: 'result', id, program, listing, diagnostics }, [program.buffer]);
  } catch (error) {
    const message = String(error?.message || 'NASM build failed.').slice(0, 500);
    const diagnostics = Array.isArray(error?.diagnostics) && error.diagnostics.every(line => typeof line === 'string') ? error.diagnostics : [message];
    globalThis.postMessage({ type: 'error', id, message, diagnostics });
  }
});
