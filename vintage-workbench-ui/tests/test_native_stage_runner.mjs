import test from 'node:test';
import assert from 'node:assert/strict';
import { Worker } from 'node:worker_threads';
import { performance } from 'node:perf_hooks';
import { createNativeStageRunner } from './helpers/native-stage-runner.mjs';
const fixture = new URL('./helpers/native-stage-fixture.mjs', import.meta.url);
function make(t, options = {}) {
  const runner = createNativeStageRunner({ workerUrl: fixture, stageNames: ['one', 'two'], timeoutMs: 1000, startupTimeoutMs: 3000, ...options });
  t.after(() => runner.close());
  return runner;
}
test('successful invocations retain worker/cache and report ordered phases', async t => {
  const runner = make(t), phases = [];
  const first = await runner.run({}, { signal: t.signal, onPhase: phase => phases.push(phase) });
  const second = await runner.run({});
  assert.equal(first.threadId, second.threadId);
  assert.equal(first.count, 1);
  assert.equal(second.count, 2);
  assert.deepEqual(phases, [{ type: 'stage-start', name: 'one' }, { type: 'stage-end', name: 'one', elapsedMs: 1 }, { type: 'stage-start', name: 'two' }, { type: 'stage-end', name: 'two', elapsedMs: 2 }]);
});
test('phase timeout joins worker before rejection and next invocation has no overlap', async t => {
  const runner = make(t, { timeoutMs: 100 });
  const before = await runner.run({});
  const shared = new SharedArrayBuffer(4), view = new Int32Array(shared);
  await assert.rejects(runner.run({ mode: 'hang', shared }), { name: 'NativeStageTimeoutError' });
  const stopped = Atomics.load(view, 0);
  assert.ok(stopped > 0);
  for (let i = 0; i < 3; i++) {
    const after = await runner.run({ shared });
    assert.notEqual(after.threadId, before.threadId);
    assert.equal(after.count, i + 1);
    assert.equal(after.previousCounter, stopped);
    assert.equal(Atomics.load(view, 0), stopped);
  }
});
for (const mode of ['skip', 'duplicate', 'missing', 'wrong-id', 'bad-duration', 'end-only', 'ready-again', 'duplicate-end', 'missing-last']) {
  test(`invalid protocol (${mode}) rejects and permits fresh invocation`, async t => {
    const runner = make(t);
    await assert.rejects(runner.run({ mode }), { name: 'NativeStageProtocolError' });
    assert.equal((await runner.run({})).count, 1);
  });
}
for (const mode of ['transition-hang', 'result-hang']) {
  test(`${mode} has a finite bound`, async t => {
    const runner = make(t, { timeoutMs: 100 });
    await assert.rejects(runner.run({ mode }), { name: 'NativeStageTimeoutError' });
    assert.equal((await runner.run({})).count, 1);
  });
}
test('startup timeout is bounded and close is idempotent', async t => {
  const runner = make(t, { workerUrl: new URL('data:text/javascript,import { parentPort } from "node:worker_threads"; parentPort.on("message", () => {});'), startupTimeoutMs: 100 });
  await assert.rejects(runner.run({}), { name: 'NativeStageTimeoutError' });
  assert.equal(runner.close(), runner.close());
  await runner.close();
  await assert.rejects(runner.run({}), { name: 'NativeStageClosedError' });
});
test('cancellation kills active work before rejecting; fresh worker can run', async t => {
  const runner = make(t), controller = new AbortController();
  const shared = new SharedArrayBuffer(4), view = new Int32Array(shared);
  const reason = new Error('cancel requested');
  const pending = runner.run({ mode: 'hang', shared }, { signal: controller.signal, onPhase: () => controller.abort(reason) });
  await assert.rejects(pending, e => e === reason);
  const stopped = Atomics.load(view, 0);
  const next = await runner.run({ shared });
  assert.equal(next.count, 1);
  assert.equal(next.previousCounter, stopped);
});
test('concurrent calls reject without disturbing active invocation', async t => {
  const runner = make(t);
  const first = runner.run({});
  await assert.rejects(runner.run({}), { name: 'NativeStageBusyError' });
  assert.equal((await first).count, 1);
});
test('worker-reported errors and unexpected exits discard workers', async t => {
  const runner = make(t);
  await assert.rejects(runner.run({ mode: 'error' }), { name: 'FixtureError', message: 'fixture failure', stack: 'fixture stack' });
  assert.equal((await runner.run({})).count, 1);
  await assert.rejects(runner.run({ mode: 'exit' }), { name: 'NativeStageWorkerExitError' });
  assert.equal((await runner.run({})).count, 1);
});
test('module setup errors reject', async t => {
  const runner = make(t, { workerUrl: new URL('data:text/javascript,throw new Error("startup explosion");') });
  await assert.rejects(runner.run({}), /startup explosion/);
});
test('closing active invocation joins worker and rejects pending run', async t => {
  const runner = make(t);
  let started;
  const start = new Promise(resolve => { started = resolve; });
  const shared = new SharedArrayBuffer(4), view = new Int32Array(shared);
  const pending = runner.run({ mode: 'hang', shared }, { onPhase: started });
  const rejected = assert.rejects(pending, { name: 'NativeStageClosedError' });
  await start;
  await runner.close();
  const stopped = Atomics.load(view, 0);
  await rejected;
  assert.equal(Atomics.load(view, 0), stopped);
});
test('pre-aborted signal never starts work and callback failures terminate work', async t => {
  const runner = make(t), controller = new AbortController();
  controller.abort(new Error('already cancelled'));
  await assert.rejects(runner.run({}, { signal: controller.signal }), /already cancelled/);
  await assert.rejects(runner.run({}, { onPhase() { throw new Error('callback failed'); } }), /callback failed/);
  assert.equal((await runner.run({})).count, 1);
});
test('invalid stage inventories and timeout settings are rejected', () => {
  for (const stageNames of [[], ['one', 'one'], [''], [3]]) assert.throws(() => createNativeStageRunner({ workerUrl: fixture, stageNames }), TypeError);
  for (const timeoutMs of [NaN, Infinity, 0, -1, 2 ** 31]) assert.throws(() => createNativeStageRunner({ workerUrl: fixture, stageNames: ['one'], timeoutMs }), TypeError);
});

test('abort during startup terminates startup before rejection', async t => {
  const runner = make(t, { workerUrl: new URL('data:text/javascript,import { parentPort } from "node:worker_threads"; parentPort.on("message", () => {});') });
  const controller = new AbortController();
  const pending = runner.run({}, { signal: controller.signal });
  controller.abort(new Error('startup cancelled'));
  await assert.rejects(pending, /startup cancelled/);
  await runner.close();
});

test('finite over-budget reported stage duration cannot pass', async t => {
  const runner = make(t);
  await assert.rejects(runner.run({ mode: 'over-budget' }), { name: 'NativeStageTimeoutError' });
  assert.equal((await runner.run({})).count, 1);
});
test('late completion cannot outrun a delayed parent timer', async t => {
  const runner = make(t, { timeoutMs: 50 });
  await assert.rejects(runner.run({}, { onPhase(phase) {
    if (phase.type === 'stage-start') {
      const until = performance.now() + 80;
      while (performance.now() < until) { /* Deliberately delay parent timers. */ }
    }
  } }), { name: 'NativeStageTimeoutError' });
});
test('timeout prevents a delayed async assertion after next case releases its gate', async t => {
  const runner = make(t, { timeoutMs: 100 });
  const shared = new SharedArrayBuffer(8), view = new Int32Array(shared);
  await assert.rejects(runner.run({ mode: 'async-gate', shared }), { name: 'NativeStageTimeoutError' });
  assert.equal(Atomics.load(view, 0), 0);
  const next = await runner.run({ mode: 'release-gate', shared });
  assert.equal(next.count, 1);
  assert.equal(Atomics.load(view, 1), 1);
  assert.equal(next.previousCounter, 0);
  for (let i = 0; i < 3; i++) assert.equal((await runner.run({ shared })).previousCounter, 0);
});
test('async assertion fixture executes when gate released before timeout', async t => {
  const runner = make(t);
  const shared = new SharedArrayBuffer(8), view = new Int32Array(shared);
  const result = await runner.run({ mode: 'async-gate', shared }, { onPhase(phase) {
    if (phase.type === 'stage-start' && phase.name === 'one') {
      Atomics.store(view, 1, 1);
      Atomics.notify(view, 1);
    }
  } });
  assert.equal(result.previousCounter, 1);
});
test('termination failure poisons runner rather than permitting possible overlap', async t => {
  const runner = createNativeStageRunner({ workerUrl: fixture, stageNames: ['one', 'two'], timeoutMs: 1000, startupTimeoutMs: 3000 }), original = Worker.prototype.terminate;
  const failure = new Error('synthetic termination failure');
  let affected;
  const restore = t.mock.method(Worker.prototype, 'terminate', function () {
    affected = this;
    return Promise.reject(failure);
  });
  try {
    await assert.rejects(runner.run({ mode: 'error' }), error => error instanceof AggregateError && error.errors.includes(failure));
    await assert.rejects(runner.run({}), { name: 'NativeStageClosedError' });
    await assert.rejects(runner.close(), error => error === failure);
  } finally {
    restore.mock.restore();
    if (affected) await original.call(affected);
  }
  // close intentionally remains rejected after an uncertain termination, so
  // consume that expected diagnostic instead of the usual success-only hook.
});
