// Main-thread client for the local NASM WASI Worker. Candidate for browser Worker
// verification. A fresh Worker serves each build and is terminated when it ends,
// so a late reply from an earlier build can never complete a later one.
import { parseDosComDebug } from './nasm-com-debug.mjs';
import { unsupportedSourceAccess } from '../workspace-source.mjs';

export const NASM_WASI_VERSION = '2.16.03';
export const MAX_DOS_SOURCE_BYTES = 32768, MAX_DOS_COM_BYTES = 65280;
const MAX_DIAGNOSTICS = 131072, MAX_LISTING = 262144;

/** @typedef {{program:Uint8Array,diagnostics:string[],sourceSha256:string,binarySha256:string,compilerVersion:string,syntax:'nasm',filename:'PROGRAM.COM',debugInfo:ReturnType<typeof parseDosComDebug>}} NasmWasiResult */

const errorWithDiagnostics = (message, diagnostics = [message]) => Object.assign(new Error(message), { diagnostics });
const defaultAbortError = () => Object.assign(new Error('The build was cancelled.'), { name: 'AbortError' });
const sha256 = async bytes => [...new Uint8Array(await crypto.subtle.digest('SHA-256', bytes))].map(x => x.toString(16).padStart(2, '0')).join('');
const malformed = () => errorWithDiagnostics('The NASM worker returned an invalid reply.');
const defaultCreateWorker = () => {
  if (typeof Worker !== 'function') throw errorWithDiagnostics('Web Workers are unavailable in this browser.');
  return new Worker(new URL('./nasm-wasi-worker.mjs', import.meta.url), { type: 'module', name: 'nasm-wasi' });
};

/** Diagnostics from the Worker are untrusted: array of strings within the 131072-character cap. */
function checkedDiagnostics(value) {
  if (!Array.isArray(value) || value.length > MAX_DIAGNOSTICS) return null;
  let total = 0;
  for (const line of value) { if (typeof line !== 'string') return null; total += line.length; if (total > MAX_DIAGNOSTICS) return null; }
  return [...value];
}

/**
 * @param {{onStatus?:(status:{state:string,detail?:string})=>void, createWorker?:()=>Worker, abortError?:()=>Error}} [options]
 */
export function createNasmWasiCompiler({ onStatus = () => {}, createWorker = defaultCreateWorker, abortError = defaultAbortError } = {}) {
  let operation = null, disposed = false, nextId = 0;
  const emit = (state, detail) => { try { onStatus({ state, detail }); } catch {} };
  function cancel() { operation?.finish(abortError()); }

  /** @returns {Promise<NasmWasiResult>} */
  async function compile(source, { signal, timeoutMs = 20000, debug = false } = {}) {
    if (disposed) throw errorWithDiagnostics('The DOS compiler has been disposed.');
    if (operation) throw errorWithDiagnostics('A DOS build is already in progress.');
    if (typeof source !== 'string') throw errorWithDiagnostics('NASM source must be text.');
    const sourceBytes = new TextEncoder().encode(source);
    if (sourceBytes.length < 1 || sourceBytes.length > MAX_DOS_SOURCE_BYTES) throw errorWithDiagnostics('NASM source must contain 1–32,768 UTF-8 bytes.');
    if (signal?.aborted) throw abortError();
    if (!Number.isFinite(timeoutMs) || timeoutMs < 1 || timeoutMs > 60000) throw errorWithDiagnostics('Build timeout must be 1–60,000 ms.');
    const unsupported = unsupportedSourceAccess(source, 'dos');
    if (unsupported) throw errorWithDiagnostics(`PROGRAM.ASM:${unsupported.line}: ${unsupported.message}`);
    debug = Boolean(debug);

    const id = ++nextId;
    let resolve, reject;
    const result = new Promise((a, b) => { resolve = a; reject = b; });
    const op = {
      active: true, replied: false, worker: null, timer: null,
      finish(error, value) {
        if (!op.active) return;
        op.active = false; clearTimeout(op.timer); signal?.removeEventListener('abort', onAbort);
        if (op.worker) { op.worker.onmessage = op.worker.onerror = op.worker.onmessageerror = null; try { op.worker.terminate(); } catch {} }
        if (operation === op) operation = null;
        emit(error ? (error.name === 'AbortError' ? 'cancelled' : 'error') : 'complete', error?.message);
        error ? reject(error) : resolve(value);
      },
    };
    const onAbort = () => op.finish(abortError());

    /** Validate an untrusted terminal reply, then hash and finish. */
    async function complete(reply) {
      if (!reply || typeof reply !== 'object' || reply.id !== id) throw malformed();
      if (reply.type === 'error') {
        const message = typeof reply.message === 'string' && reply.message.length <= 1000 ? reply.message : 'NASM build failed.';
        throw errorWithDiagnostics(message, checkedDiagnostics(reply.diagnostics) ?? [message]);
      }
      const { program, listing } = reply, diagnostics = checkedDiagnostics(reply.diagnostics);
      if (reply.type !== 'result' || !(program instanceof Uint8Array) || program.length < 1 || program.length > MAX_DOS_COM_BYTES || !diagnostics ||
          !(listing === null || (debug && typeof listing === 'string' && listing.length <= MAX_LISTING))) throw malformed();
      const [sourceSha256, binarySha256] = await Promise.all([sha256(sourceBytes), sha256(program)]);
      if (!op.active) return;
      op.finish(null, {
        program, debugInfo: debug ? parseDosComDebug(listing, source, program) : null, diagnostics, sourceSha256, binarySha256,
        compilerVersion: 'NASM ' + NASM_WASI_VERSION + ' (pinned WASI build in browser Worker)', syntax: 'nasm', filename: 'PROGRAM.COM',
      });
    }

    operation = op;
    signal?.addEventListener('abort', onAbort, { once: true });
    op.timer = setTimeout(() => op.finish(errorWithDiagnostics('NASM build timed out. Its browser worker was terminated.')), timeoutMs);
    emit('loading', 'Loading verified local NASM WebAssembly in a browser worker.');
    try {
      const worker = op.worker = createWorker();
      worker.onmessage = event => {
        if (!op.active || op.replied) return;
        const data = event?.data;
        if (data && data.type === 'phase' && data.phase === 'assembling') { emit('assembling', 'Running pinned NASM ' + NASM_WASI_VERSION + ' (WASI) in the browser worker.'); return; }
        op.replied = true;
        Promise.resolve().then(() => complete(data)).catch(e => op.finish(e));
      };
      worker.onerror = event => { event?.preventDefault?.(); op.finish(errorWithDiagnostics('The NASM worker failed to run.')); };
      worker.onmessageerror = () => op.finish(malformed());
      worker.postMessage({ type: 'compile', id, source, debug });
    } catch (error) {
      op.finish(error instanceof Error && error.diagnostics ? error : errorWithDiagnostics('Could not start the NASM worker.'));
    }
    return result;
  }
  function dispose() { cancel(); disposed = true; }
  return { compile, cancel, dispose, get busy() { return operation !== null; } };
}
