import assert from 'node:assert/strict';
import { parentPort, threadId } from 'node:worker_threads';
parentPort.postMessage({ type: 'ready' });
let count = 0;
parentPort.on('message', async ({ type, id, input }) => {
  if (type !== 'run') return;
  const send = (type, fields = {}) => parentPort.postMessage({ type, id, ...fields });
  count++;
  if (input.mode === 'error') return send('error', { error: { name: 'FixtureError', message: 'fixture failure', stack: 'fixture stack' } });
  if (input.mode === 'exit') process.exit(0);
  if (input.mode === 'wrong-id') return parentPort.postMessage({ type: 'stage-start', id: id + 1, name: 'one' });
  if (input.mode === 'skip') return send('stage-start', { name: 'two' });
  if (input.mode === 'end-only') return send('stage-end', { name: 'one', elapsedMs: 1 });
  if (input.mode === 'ready-again') return send('ready');
  if (input.mode === 'missing') return send('result', { result: 'invalid' });
  if (input.mode === 'transition-hang') return;
  send('stage-start', { name: 'one' });
  if (input.mode === 'duplicate') return send('stage-start', { name: 'one' });
  if (input.mode === 'hang') {
    const view = new Int32Array(input.shared);
    for (;;) Atomics.add(view, 0, 1);
  }
  if (input.mode === 'async-gate') {
    const view = new Int32Array(input.shared);
    // An explicitly released gate, rather than a wall-clock sleep, delays the
    // assertion until the next case. A dead worker cannot run this continuation.
    await Atomics.waitAsync(view, 1, 0).value;
    assert.equal(Atomics.load(view, 1), 1);
    Atomics.add(view, 0, 1);
  }
  if (input.mode === 'release-gate') {
    const view = new Int32Array(input.shared);
    Atomics.store(view, 1, 1);
    Atomics.notify(view, 1);
  }
  send('stage-end', { name: 'one', elapsedMs: input.mode === 'bad-duration' ? NaN : input.mode === 'over-budget' ? 1_000_001 : 1 });
  if (input.mode === 'duplicate-end') return send('stage-end', { name: 'one', elapsedMs: 1 });
  if (input.mode === 'missing-last') return send('result', { result: 'invalid' });
  send('stage-start', { name: 'two' });
  send('stage-end', { name: 'two', elapsedMs: 2 });
  if (input.mode === 'result-hang') return;
  send('result', { result: { threadId, count, previousCounter: input.shared ? Atomics.load(new Int32Array(input.shared), 0) : null } });
});
