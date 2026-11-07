import { captureByteBuild } from './ghost-byte-proof.mjs';
// Worker termination bounds even WASM startup and unresponsive runtime calls.
export function runGhostByteProof(pair, { signal, timeoutMs = 20000, createWorker = () => new Worker(new URL('./ghost-byte-worker.js', import.meta.url), { name: 'second-life-byte-replay' }) } = {}) {
  return new Promise((resolve, reject) => {
    let worker, timer, settled = false;
    const finish = (error, result) => {
      if (settled) return;
      settled = true; clearTimeout(timer); signal?.removeEventListener('abort', abort); worker?.terminate();
      if (error) reject(error); else resolve(result);
    };
    const abort = () => finish(new DOMException('Byte replay cancelled.', 'AbortError'));
    try {
      if (signal?.aborted) { abort(); return; }
      const captured = { original: captureByteBuild(pair.original), edited: captureByteBuild(pair.edited) };
      worker = createWorker();
      signal?.addEventListener('abort', abort, { once: true });
      worker.onmessage = ({ data }) => data?.ok ? finish(null, data.result) : finish(new Error(data?.error || 'Byte replay failed.'));
      worker.onerror = event => { event.preventDefault?.(); finish(new Error(event.message || 'Local byte replay could not load.')); };
      worker.onmessageerror = () => finish(new Error('Unreadable byte replay result.'));
      timer = setTimeout(() => finish(new Error('Byte replay timed out. The live game is unchanged.')), Math.min(20000, Math.max(100, timeoutMs)));
      worker.postMessage(captured, [captured.original.program.buffer, captured.edited.program.buffer]);
    } catch (error) { finish(error); }
  });
}
