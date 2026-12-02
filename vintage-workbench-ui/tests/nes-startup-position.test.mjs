// Opt-in, non-pausing startup sprite sampling. Uses the real browser-nes-worker.js and the real JSNES core
// through an in-process Worker stand-in; no browser, timers or host services are involved.
import test from 'node:test';
import assert from 'node:assert/strict';
import {createBrowserNesAdapter} from '../src/emulators/browser-nes.js';

let current = null;
globalThis.self = {postMessage(message) { const target = current; queueMicrotask(() => target?.onmessage?.({data: message})); }};
await import('../src/emulators/browser-nes-worker.js');

// NROM: wait `delay` * ~11 frames, then (unless `enable` is false) write sprite 0 at OAM Y=0x3F, X=0x50 and enable sprites.
function rom({delay = 0, enable = true} = {}) {
  const code = [0x78, 0xd8, 0xa2, 0xff, 0x9a];
  if (delay) code.push(0xa9, delay, 0xa0, 0xff, 0xa2, 0xff, 0xca, 0xd0, 0xfd, 0x88, 0xd0, 0xf8, 0x38, 0xe9, 0x01, 0xd0, 0xf1);
  if (enable) code.push(0xa9, 0, 0x8d, 3, 0x20, 0xa9, 0x3f, 0x8d, 4, 0x20, 0xa9, 1, 0x8d, 4, 0x20,
    0xa9, 0, 0x8d, 4, 0x20, 0xa9, 0x50, 0x8d, 4, 0x20, 0xa9, 0x16, 0x8d, 1, 0x20);
  const at = 0x8000 + code.length;
  code.push(0x4c, at & 255, at >> 8);
  const bytes = new Uint8Array(16 + 16384 + 8192);
  bytes.set([0x4e, 0x45, 0x53, 0x1a, 1, 1], 0);
  bytes.set(code, 16);
  bytes.set([0, 0x80, 0, 0x80, 0, 0x80], 16 + 0x3ffa);
  return bytes;
}

function harness(extra = {}) {
  const events = [], posted = [];
  let raf = null, time = 0, id = 0;
  const adapter = createBrowserNesAdapter({
    onFrame: () => events.push('frame'),
    workerFactory: () => {
      const worker = {
        postMessage(message) { posted.push(message); queueMicrotask(() => { if (!worker.dead) { current = worker; self.onmessage({data: message}); } }); },
        terminate() { worker.dead = true; }, onmessage: null, onerror: null, onmessageerror: null,
      };
      return worker;
    },
    createCanvas: () => ({getContext: () => ({createImageData: (w, h) => ({data: new Uint8ClampedArray(w * h * 4)}), putImageData() {}})}),
    requestFrame: callback => { raf = callback; return ++id; }, cancelFrame: () => { raf = null; },
    setTimer: () => 1, clearTimer: () => {}, ...extra,
  });
  const flush = () => new Promise(resolve => setImmediate(resolve));
  // Runs one animation tick (one core frame) and lets the worker reply.
  const step = async (settle = true) => {
    assert.ok(raf, 'a frame must be scheduled');
    const callback = raf; raf = null; time += 17; callback(time);
    if (settle) await flush();
  };
  const frameMessages = () => posted.filter(m => m.type === 'frame');
  return {adapter, events, posted, step, flush, frameMessages};
}

test('real core: one sample for the requested sprite, after paint, with no extra frames', async () => {
  const h = harness(), samples = [];
  await h.adapter.start({program: rom(), startupSprite: {index: 0, owner: 'edit-7', onSample: s => { samples.push(s); h.events.push('sample'); }}});
  for (let i = 0; i < 6; i++) await h.step();
  assert.equal(samples.length, 1);
  const [s] = samples;
  assert.equal(Object.isFrozen(s), true);
  assert.deepEqual({owner: s.owner, index: s.index, coordinateSpace: s.coordinateSpace, x: s.x, y: s.y, width: s.width, height: s.height, tile: s.tile, palette: s.palette},
    {owner: 'edit-7', index: 0, coordinateSpace: 'screen', x: 0x50, y: 0x40, width: 8, height: 8, tile: 1, palette: 0});
  assert.equal(s.frames, 1);
  assert.equal(h.events.indexOf('sample'), h.events.indexOf('frame') + 1, 'sample follows the paint of its frame');
  assert.equal(h.adapter.status.state, 'running');
  assert.equal(h.adapter.status.frames, 6, 'exactly one core frame per tick');
  assert.equal(h.frameMessages().filter(m => m.sprite !== undefined).length, 1, 'later frames stop asking');
  assert.ok(h.frameMessages().every(m => m.count === 1));
  await h.adapter.stop();
});

test('ordinary runs add no option, message field or sample', async () => {
  const h = harness();
  await h.adapter.start({program: rom()});
  for (let i = 0; i < 3; i++) await h.step();
  assert.ok(h.frameMessages().length === 3 && h.frameMessages().every(m => !('sprite' in m)));
  await h.adapter.stop();
});

test('rejects an unusable option and never invents values when the sprite stays disabled or the window passes', async () => {
  let h = harness();
  await assert.rejects(h.adapter.start({program: rom(), startupSprite: {index: 64, onSample() {}}}));
  assert.equal(h.adapter.status.state, 'error');
  h = harness();
  await assert.rejects(h.adapter.start({program: rom(), startupSprite: {index: 0}}));

  const samples = [];
  h = harness();
  await h.adapter.start({program: rom({enable: false}), startupSprite: {index: 0, onSample: s => samples.push(s)}});
  for (let i = 0; i < 34; i++) await h.step();
  assert.equal(samples.length, 0, 'sprites disabled: no sample');
  const asked = h.frameMessages().filter(m => m.sprite !== undefined).length;
  assert.equal(asked, 30, 'asks only for the first 30 frames');
  await h.adapter.stop();

  // Sprites enabled only after the window (~44 frames).
  h = harness();
  await h.adapter.start({program: rom({delay: 4}), startupSprite: {index: 0, onSample: s => samples.push(s)}});
  for (let i = 0; i < 40; i++) await h.step();
  assert.equal(samples.length, 0);
  await h.adapter.stop();
});

test('a waiting-then-enabled sprite is sampled once inside the window', async () => {
  const h = harness(), samples = [];
  await h.adapter.start({program: rom({delay: 1}), startupSprite: {index: 0, onSample: s => samples.push(s)}});
  for (let i = 0; i < 25; i++) await h.step();
  assert.equal(samples.length, 1);
  assert.ok(samples[0].frames > 3 && samples[0].frames <= 30);
  assert.equal(samples[0].owner, undefined);
  await h.adapter.stop();
});

test('stale: stop or restart before the reply, and pause before the reply, deliver nothing', async () => {
  let h = harness(); const samples = [];
  const option = {index: 0, onSample: s => samples.push(s)};
  await h.adapter.start({program: rom(), startupSprite: option});
  await h.step(false);
  await h.adapter.stop();
  await h.flush();
  assert.equal(samples.length, 0, 'normal stop');

  h = harness();
  await h.adapter.start({program: rom(), startupSprite: option});
  await h.step(false);
  await h.adapter.start({program: rom()}); // new generation, no option
  await h.flush();
  for (let i = 0; i < 3; i++) await h.step();
  assert.equal(samples.length, 0, 'restart');
  await h.adapter.stop();

  h = harness();
  await h.adapter.start({program: rom(), startupSprite: option});
  await h.step(false);
  h.adapter.pause(true);
  await h.flush();
  assert.equal(samples.length, 0, 'paused frame is not delivered');
  await h.adapter.stop();
});

test('restore and debugger commands end sampling', async () => {
  // Control: this ROM yields a sample around frame 11 without interference.
  const control = [];
  let h = harness();
  await h.adapter.start({program: rom({delay: 1}), startupSprite: {index: 0, onSample: s => control.push(s)}});
  for (let i = 0; i < 25; i++) await h.step();
  assert.equal(control.length, 1);
  await h.adapter.stop();

  const samples = [];
  h = harness();
  await h.adapter.start({program: rom({delay: 1}), startupSprite: {index: 0, onSample: s => samples.push(s)}});
  for (let i = 0; i < 3; i++) await h.step();
  h.adapter.pause(true);
  const handle = await h.adapter.capturePlayState();
  await h.adapter.restorePlayState(handle);
  h.adapter.pause(false);
  for (let i = 0; i < 25; i++) await h.step();
  assert.equal(samples.length, 0, 'restore');
  await h.adapter.stop();

  h = harness();
  await h.adapter.start({program: rom({delay: 1}), startupSprite: {index: 0, onSample: s => samples.push(s)}});
  for (let i = 0; i < 3; i++) await h.step();
  h.adapter.pause(true);
  assert.equal(h.adapter.debugCommand('inspect', 0), true);
  await h.flush();
  h.adapter.pause(false);
  for (let i = 0; i < 25; i++) await h.step();
  assert.equal(samples.length, 0, 'debugger');
  await h.adapter.stop();
});
