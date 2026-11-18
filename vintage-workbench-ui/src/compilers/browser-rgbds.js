// One disposable worker per build: cancellation always terminates compiler execution.
/** @typedef {import('./browser-worker-runner.js').NativeCompilerBuild & {debugInfo?: {format: string, symbols: string}}} GameBoyBuild */
/** @typedef {{ok?: boolean, result?: GameBoyBuild, error?: string, diagnostics?: unknown}} WorkerReply */
/** @param {unknown} error @returns {Error} */
function compilerError(error) {
  return error instanceof Error ? error : new Error(typeof error === 'string' ? error : 'The local compiler failed.');
}
/**
 * @param {unknown} source
 * @param {import('./browser-worker-runner.js').WorkerRunOptions} [options]
 * @returns {Promise<GameBoyBuild>}
 */
export function compileGameBoy(source, { signal, timeoutMs = 15000 } = {}) {
  if (signal?.aborted) return Promise.reject(new DOMException('Build cancelled.', 'AbortError'));
  if (typeof source !== 'string' || new TextEncoder().encode(source).length > 32768) return Promise.reject(new Error('Source must be a string no larger than 32 KiB.'));
  return new Promise((resolve, reject) => {
    /** @type {Worker | undefined} */ let worker;
    /** @type {ReturnType<typeof setTimeout> | undefined} */ let timer;
    let settled = false;
    /** @param {Error | null} error @param {GameBoyBuild} [result] */
    const finish = (error, result) => {
      if (settled) return;
      settled = true;
      try {
        clearTimeout(timer);
        try { signal?.removeEventListener('abort', abort); }
        finally { worker?.terminate(); }
      } catch (cleanupError) { reject(error || compilerError(cleanupError)); return; }
      if (error) reject(error); else resolve(/** @type {GameBoyBuild} */ (result));
    };
    const abort = () => finish(new DOMException('Build cancelled.', 'AbortError'));
    try {
      worker = new Worker(new URL('./rgbds-worker.js', import.meta.url), { type: 'module', name: 'second-life-rgbds' });
      signal?.addEventListener('abort', abort, { once: true });
      if (signal?.aborted) { abort(); return; }
      worker.onmessage = event => {
        /** @type {WorkerReply | null | undefined} */ const data = event.data;
        if (data?.ok) finish(null, data.result);
        else { const error = Object.assign(new Error(data?.error || 'RGBDS compilation failed.'), {diagnostics: data?.diagnostics || []}); finish(error); }
      };
      worker.onerror = event => { event.preventDefault(); finish(new Error(event.message || 'The local compiler could not load.')); };
      worker.onmessageerror = () => finish(new Error('The local compiler returned an unreadable result.'));
      timer = setTimeout(() => finish(new Error('Compilation timed out. Simplify the source and try again.')), Math.min(30000, Math.max(100, Number(timeoutMs) || 15000)));
      worker.postMessage({ source });
    } catch (error) {
      // Falsy thrown values must not be mistaken for the success sentinel in finish.
      finish(compilerError(error));
    }
  });
}
