// One disposable local Worker per build. Target factories remain in their wrappers.
/** @typedef {Error & { diagnostics: string[] }} WorkerRunError */
/** @typedef {{signal?: AbortSignal, timeoutMs?: number}} WorkerRunOptions */
/**
 * @typedef {object} WorkerRunTarget
 * @property {() => Worker} createWorker
 * @property {number} maxBytes
 * @property {{empty: string, tooLarge: string, failed: string, loadFailed: string, unreadable: string}} messages
 */
/** @typedef {{program: Uint8Array, diagnostics: string[], compilerVersion: string, sourceSha256: string, binarySha256: string}} NativeCompilerBuild */
/** @typedef {{program: Uint8Array, diagnostics: string[], compilerVersion: string, origin: number, codeBytes: number, debugInfo: {format: string, locations: [number, number, number][]}}} SpectrumCompilerBuild */

/**
 * @param {string} message
 * @param {string} [name]
 * @returns {WorkerRunError}
 */
function fail(message, name = 'Error') {
  return Object.assign(new Error(message), {name, diagnostics: [message]});
}
/** @param {unknown} value @returns {value is Record<string, unknown>} */
const isRecord = value => typeof value === 'object' && value !== null;
/** @param {unknown} value @returns {value is string[]} */
const isDiagnostics = value => Array.isArray(value) && value.every(line => typeof line === 'string');
/** @param {unknown} thrown @returns {WorkerRunError} */
function normalizeError(thrown) {
  if (thrown instanceof Error) {
    if ('diagnostics' in thrown && isDiagnostics(thrown.diagnostics)) return /** @type {WorkerRunError} */ (thrown);
    const message = thrown.message || String(thrown);
    try { return Object.assign(thrown, {diagnostics: [message]}); }
    catch { return fail(message, thrown.name); }
  }
  // No property access or coercion on arbitrary thrown objects: even those may throw.
  return fail(typeof thrown === 'string' ? thrown : 'The local compiler failed.');
}

/**
 * Shared transport lifecycle; target workers remain responsible for their build result.
 * @template TResult
 * @param {WorkerRunTarget} target
 * @param {unknown} source
 * @param {WorkerRunOptions} [options]
 * @returns {Promise<TResult>}
 */
export function runWorkerBuild(target, source, {signal, timeoutMs = 15000} = {}) {
  const {messages} = target;
  if (signal?.aborted) return Promise.reject(fail('Build cancelled.', 'AbortError'));
  if (typeof source !== 'string' || !source.trim()) return Promise.reject(fail(messages.empty));
  if (new TextEncoder().encode(source).length > target.maxBytes) return Promise.reject(fail(messages.tooLarge));
  return new Promise((resolve, reject) => {
    /** @type {Worker | undefined} */ let worker;
    /** @type {ReturnType<typeof setTimeout> | undefined} */ let timer;
    let settled = false;
    /** @param {WorkerRunError | null} error @param {TResult} [result] */
    const finish = (error, result) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      try { signal?.removeEventListener('abort', abort); }
      finally {
        try { worker?.terminate(); }
        finally { if (error) reject(error); else resolve(/** @type {TResult} */ (result)); }
      }
    };
    const abort = () => finish(fail('Build cancelled.', 'AbortError'));
    try {
      worker = target.createWorker();
      signal?.addEventListener('abort', abort, {once: true});
      if (signal?.aborted) { abort(); return; }
      worker.onmessage = event => {
        /** @type {unknown} */ const data = event.data;
        // Validate the transport envelope; build-result semantics stay with the worker.
        if (isRecord(data) && data.ok === true) {
          if (data.result === undefined) finish(fail(messages.unreadable));
          else finish(null, /** @type {TResult} */ (data.result));
        } else {
          const error = fail(isRecord(data) && typeof data.error === 'string' && data.error ? data.error : messages.failed);
          if (isRecord(data) && isDiagnostics(data.diagnostics) && data.diagnostics.length) error.diagnostics = data.diagnostics;
          finish(error);
        }
      };
      worker.onerror = event => { event.preventDefault(); finish(fail(event.message || messages.loadFailed)); };
      worker.onmessageerror = () => finish(fail(messages.unreadable));
      timer = setTimeout(() => finish(fail('Compilation timed out. Simplify the source and try again.')), Math.min(30000, Math.max(100, Number(timeoutMs) || 15000)));
      worker.postMessage({source});
    } catch (error) { finish(normalizeError(error)); }
  });
}
