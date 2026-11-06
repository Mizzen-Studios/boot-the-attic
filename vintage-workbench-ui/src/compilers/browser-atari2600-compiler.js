// Disposable browser Worker per build. No network compiler or native executable.
export function compileAtari2600(source, { signal, timeoutMs = 15000 } = {}) {
  const fail = (message, name = 'Error') => Object.assign(new Error(message), { name, diagnostics: [message] });
  if (signal?.aborted) return Promise.reject(fail('Build cancelled.', 'AbortError'));
  if (typeof source !== 'string' || !source.trim()) return Promise.reject(fail('Enter Atari 2600 ca65 assembly source.'));
  if (new TextEncoder().encode(source).length > 65536) return Promise.reject(fail('Source exceeds the 64 KiB limit.'));
  return new Promise((resolve, reject) => {
    let worker, timer, settled = false;
    const finish = (error, result) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      signal?.removeEventListener('abort', abort);
      worker?.terminate();
      if (error) reject(error); else resolve(result);
    };
    const abort = () => finish(fail('Build cancelled.', 'AbortError'));
    try {
      worker = new Worker(new URL('./atari2600-compiler-worker.js', import.meta.url), { type: 'module', name: 'second-life-ca65-atari2600' });
      signal?.addEventListener('abort', abort, { once: true });
      if (signal?.aborted) { abort(); return; }
      worker.onmessage = ({ data }) => {
        if (data?.ok) finish(null, data.result);
        else {
          const error = fail(data?.error || 'Atari2600 compilation failed.');
          if (Array.isArray(data?.diagnostics) && data.diagnostics.length) error.diagnostics = data.diagnostics;
          finish(error);
        }
      };
      worker.onerror = event => { event.preventDefault(); finish(fail(event.message || 'The local Atari 2600 compiler could not load.')); };
      worker.onmessageerror = () => finish(fail('The local Atari 2600 compiler returned an unreadable result.'));
      timer = setTimeout(() => finish(fail('Compilation timed out. Simplify the source and try again.')), Math.min(30000, Math.max(100, Number(timeoutMs) || 15000)));
      worker.postMessage({ source });
    } catch (error) {
      finish(error.diagnostics ? error : Object.assign(error, { diagnostics: [error.message || String(error)] }));
    }
  });
}
