import test from 'node:test';
import assert from 'node:assert/strict';
import { Worker } from 'node:worker_threads';
import { createBrowserAtari800Adapter } from '../src/emulators/browser-atari800.js';
import { makeBootATR, sectorPattern, sectorOffset } from './fixtures/atari800-disk-fixtures.mjs';

test('adapter warm reset preserves a CPU-written writable ATR and subsequent cumulative frames', { timeout: 15000 }, async () => {
  const worker = new Worker(new URL('./fixtures/atari800-node-worker.mjs', import.meta.url));
  const queued = new Map();
  let next = 0, frameCount = 0;
  const adapter = createBrowserAtari800Adapter({
    workerFactory: () => {
      const port = {
        /** @type {((event: {data: unknown}) => void) | undefined} */
        onmessage: undefined,
        /** @type {((event: {message: string}) => void) | undefined} */
        onerror: undefined,
        /** @param {unknown} data @param {ArrayBuffer[]} [transfer] */
        postMessage(data, transfer) { worker.postMessage(data, transfer); },
        terminate() { void worker.terminate(); },
      };
      worker.on('message', data => port.onmessage?.({ data }));
      worker.on('error', error => port.onerror?.({ message: error.message }));
      return port;
    },
    requestFrame: callback => { queued.set(++next, callback); return next; },
    cancelFrame: id => queued.delete(id),
    createCanvas: () => ({ getContext: () => ({
      createImageData: () => ({ data: new Uint8ClampedArray(384 * 240 * 4) }),
      putImageData() {},
    }) }),
    onFrame: () => { frameCount++; },
  });
  let time = 0;
  const frame = async () => {
    const want = frameCount + 1;
    assert.equal(queued.size, 1, 'a frame must be scheduled');
    const [id, callback] = queued.entries().next().value;
    queued.delete(id);
    callback(time);
    time += 21;
    for (let tries = 0; tries < 300 && frameCount < want && adapter.status.state === 'running'; tries++) {
      await new Promise(resolve => setTimeout(resolve, 5));
    }
    assert.equal(adapter.status.state, 'running');
    assert.equal(frameCount, want, 'frame crossed the adapter boundary');
  };
  const original = makeBootATR();
  try {
    await adapter.start({ program: original, filename: 'PROBE.ATR', diskWritable: true });
    assert.equal(adapter.key('ArrowLeft', true), true);
    for (let i = 0; i < 12; i++) await frame();
    assert.equal(adapter.key('ArrowLeft', false), true);
    const expected = original.slice();
    expected.set(sectorPattern(), sectorOffset({ sectorSize: 128 }));
    const before = await adapter.captureDisk();
    assert.equal(before.writable, true);
    assert.deepEqual(before.bytes, expected);
    const previousFrames = adapter.status.frames;
    assert.ok(previousFrames > 0);
    assert.equal(await adapter.warmReset(), true);
    assert.deepEqual(await adapter.captureDisk(), before);
    await frame();
    assert.ok(adapter.status.frames > previousFrames);
  } finally {
    await adapter.stop();
    await worker.terminate();
  }
});
