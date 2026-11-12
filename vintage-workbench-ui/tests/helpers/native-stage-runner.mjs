import { Worker } from 'node:worker_threads';
import { performance } from 'node:perf_hooks';

/** Test-only persistent worker. A failed invocation is never replayed. */
export function createNativeStageRunner({ workerUrl, stageNames, timeoutMs = 30_000, startupTimeoutMs = 30_000 }) {
  if (!Array.isArray(stageNames) || !stageNames.length || stageNames.some(n => typeof n !== 'string' || !n) || new Set(stageNames).size !== stageNames.length) throw new TypeError('stageNames must be a nonempty unique list');
  for (const value of [timeoutMs, startupTimeoutMs]) if (!Number.isFinite(value) || value <= 0 || value > 2 ** 31 - 1) throw new TypeError('Timeouts must be positive finite timer durations');
  const names = [...stageNames];
  let worker, ready = false, active, nextId = 0, closed = false, closing, stopping, terminationFailure;
  const error = (name, message) => Object.assign(new Error(message), { name });

  // terminate() resolves only after the exit event. Keep this promise shared so
  // close(), cancellation and a timeout cannot accidentally bypass the join.
  function stop() {
    if (stopping) return stopping;
    if (terminationFailure) return Promise.reject(terminationFailure);
    if (!worker) return Promise.resolve();
    const old = worker;
    worker = undefined;
    ready = false;
    stopping = Promise.resolve().then(() => old.terminate()).then(() => {}).catch(cause => {
      // Termination did not confirm exit. Never permit another invocation.
      closed = true;
      terminationFailure = cause;
      throw cause;
    }).finally(() => { stopping = undefined; });
    return stopping;
  }
  function disarm(run) { clearTimeout(run.timer); run.timer = undefined; }
  function detach(run) { disarm(run); run.signal?.removeEventListener('abort', run.abort); }
  function fail(reason) {
    const run = active;
    if (!run || run.finishing) return;
    run.finishing = true;
    detach(run);
    try { worker?.postMessage({ type: 'cancel', id: run.id }); } catch {}
    stop().then(() => { if (active === run) active = undefined; run.reject(reason); }, terminationError => {
      if (active === run) active = undefined;
      run.reject(new AggregateError([reason, terminationError], 'Worker termination failed'));
    });
  }
  function arm(run, label, ms = timeoutMs) {
    disarm(run);
    run.deadline = performance.now() + ms;
    run.timeoutLabel = `${label} exceeded ${ms}ms`;
    run.timer = setTimeout(() => fail(error('NativeStageTimeoutError', run.timeoutLabel)), ms);
  }
  function protocol(message) { fail(error('NativeStageProtocolError', message)); }
  function begin(run) {
    arm(run, `Waiting for stage ${names[0]}`);
    worker.postMessage({ type: 'run', id: run.id, input: run.input });
  }
  function receive(source, message) {
    if (source !== worker) return;
    const run = active;
    if (!run || run.finishing) { void stop().catch(() => {}); return; }
    if (performance.now() > run.deadline) return fail(error('NativeStageTimeoutError', run.timeoutLabel));
    if (!message || typeof message !== 'object') return protocol('Invalid worker message');
    if (!ready) {
      if (message.type !== 'ready') return protocol('Expected worker ready');
      ready = true;
      begin(run);
      return;
    }
    if (message.id !== run.id) return protocol('Worker invocation id mismatch');
    if (message.type === 'error') {
      if (!message.error || typeof message.error.message !== 'string') return protocol('Malformed worker error');
      const reported = error(message.error.name || 'Error', message.error.message);
      if (typeof message.error.stack === 'string') reported.stack = message.error.stack;
      return fail(reported);
    }
    if (message.type === 'stage-start') {
      if (run.current !== undefined || message.name !== names[run.index] || run.index >= names.length) return protocol('Unexpected, duplicate or out-of-order stage start');
      run.current = message.name;
      arm(run, `Stage ${message.name}`);
      run.onPhase?.({ type: message.type, name: message.name });
    } else if (message.type === 'stage-end') {
      if (run.current === undefined || message.name !== run.current || !Number.isFinite(message.elapsedMs) || message.elapsedMs < 0) return protocol('Unexpected stage end or invalid duration');
      if (message.elapsedMs > timeoutMs) return fail(error('NativeStageTimeoutError', `Stage ${message.name} reported ${message.elapsedMs}ms, exceeding ${timeoutMs}ms`));
      run.current = undefined;
      run.index++;
      arm(run, run.index === names.length ? 'Waiting for result' : `Waiting for stage ${names[run.index]}`);
      run.onPhase?.({ type: message.type, name: message.name, elapsedMs: message.elapsedMs });
    } else if (message.type === 'result') {
      if (run.current !== undefined || run.index !== names.length) return protocol('Result before complete stage inventory');
      detach(run);
      active = undefined;
      run.resolve(message.result);
    } else protocol(`Unexpected worker message type: ${message.type}`);
  }
  function run(input, { signal, onPhase } = {}) {
    if (closed) return Promise.reject(error('NativeStageClosedError', 'Runner is closed'));
    if (active || stopping) return Promise.reject(error('NativeStageBusyError', 'Concurrent invocations are not allowed'));
    if (signal?.aborted) return Promise.reject(signal.reason ?? error('AbortError', 'Invocation aborted'));
    return new Promise((resolve, reject) => {
      const invocation = { id: ++nextId, input, signal, onPhase, resolve, reject, index: 0, current: undefined, finishing: false };
      active = invocation;
      invocation.abort = () => fail(signal.reason ?? error('AbortError', 'Invocation aborted'));
      signal?.addEventListener('abort', invocation.abort, { once: true });
      try {
        if (worker && ready) begin(invocation);
        else {
          worker = new Worker(workerUrl);
          const source = worker;
          source.on('message', message => { try { receive(source, message); } catch (cause) { fail(cause); } });
          source.on('error', cause => { if (source === worker) fail(cause); });
          source.on('exit', code => {
            if (source !== worker) return;
            worker = undefined;
            ready = false;
            if (active) fail(error('NativeStageWorkerExitError', `Worker exited unexpectedly (${code})`));
          });
          arm(invocation, 'Worker startup', startupTimeoutMs);
        }
      } catch (cause) { fail(cause); }
    });
  }
  function close() {
    if (closing) return closing;
    closed = true;
    if (active) fail(error('NativeStageClosedError', 'Runner closed during invocation'));
    closing = stop();
    return closing;
  }
  return { run, close };
}
