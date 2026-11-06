// One disposable worker per build: cancellation always terminates compiler execution.
export function compileGameBoy(source, { signal, timeoutMs = 15000 } = {}) {
  if (signal?.aborted) return Promise.reject(new DOMException('Build cancelled.', 'AbortError'));
  if (typeof source !== 'string' || new TextEncoder().encode(source).length > 32768) return Promise.reject(new Error('Source must be a string no larger than 32 KiB.'));
  return new Promise((resolve, reject) => {
    let worker, timer, settled = false;
    const finish = (error, result) => {
      if (settled) return;
      settled = true; clearTimeout(timer); signal?.removeEventListener('abort', abort); worker?.terminate();
      if (error) reject(error); else resolve(result);
    };
    const abort = () => finish(new DOMException('Build cancelled.', 'AbortError'));
    try {
      worker = new Worker(new URL('./rgbds-worker.js', import.meta.url), { type: 'module', name: 'second-life-rgbds' });
      signal?.addEventListener('abort', abort, { once: true });
      if (signal?.aborted) { abort(); return; }
      worker.onmessage = ({ data }) => {
        if (data?.ok) finish(null, data.result);
        else { const error = new Error(data?.error || 'RGBDS compilation failed.'); error.diagnostics = data?.diagnostics || []; finish(error); }
      };
      worker.onerror = event => { event.preventDefault(); finish(new Error(event.message || 'The local compiler could not load.')); };
      worker.onmessageerror = () => finish(new Error('The local compiler returned an unreadable result.'));
      timer = setTimeout(() => finish(new Error('Compilation timed out. Simplify the source and try again.')), Math.min(30000, Math.max(100, Number(timeoutMs) || 15000)));
      worker.postMessage({ source });
    } catch (error) { finish(error); }
  });
}
