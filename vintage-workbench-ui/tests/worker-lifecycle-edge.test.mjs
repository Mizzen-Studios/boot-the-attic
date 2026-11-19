import test from 'node:test';
import assert from 'node:assert/strict';
import {runWorkerBuild} from '../src/compilers/browser-worker-runner.js';
import {runFoundryPixelProof} from '../src/foundry-pixel-client.mjs';

function testWorker() {
  return {sent: [], terminated: 0, onmessage: null,
    postMessage(payload) { this.sent.push(payload); },
    terminate() { this.terminated++; }};
}
const messages = {empty: 'empty', tooLarge: 'too large', failed: 'failed',
  loadFailed: 'load failed', unreadable: 'unreadable reply'};

test('compiler worker rejects a success envelope without a result', async () => {
  const worker = testWorker();
  const pending = runWorkerBuild({createWorker: () => worker, maxBytes: 64, messages}, 'nop');
  assert.deepEqual(worker.sent, [{source: 'nop'}]);
  worker.onmessage({data: {ok: true}});
  await assert.rejects(pending, {message: messages.unreadable, diagnostics: [messages.unreadable]});
  assert.equal(worker.terminated, 1);
});
test('compiler worker preserves a real success result and settles once', async () => {
  const worker = testWorker();
  const pending = runWorkerBuild({createWorker: () => worker, maxBytes: 64, messages}, 'nop');
  const result = {program: new Uint8Array([0xea]), diagnostics: []};
  worker.onmessage({data: {ok: true, result}});
  worker.onmessage({data: {ok: false, error: 'late'}});
  assert.equal(await pending, result);
  assert.equal(worker.terminated, 1);
});
test('pixel proof aborts if cancelled while creating the worker', async () => {
  const worker = testWorker(), controller = new AbortController();
  const pending = runFoundryPixelProof(Array(64).fill(0), {
    signal: controller.signal, timeoutMs: 100,
    createWorker() { controller.abort(); return worker; }
  });
  await assert.rejects(pending, {name: 'AbortError'});
  assert.deepEqual(worker.sent, []);
  assert.equal(worker.terminated, 1);
});

