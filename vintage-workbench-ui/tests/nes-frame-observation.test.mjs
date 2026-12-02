// Source-authored tests for the read-only NES sprite observation. They run the
// real browser-nes-worker.js/JSNES core through the Node Worker bridge with tiny
// NROM programs assembled below. They do not exercise a browser Worker, Canvas,
// CSP or WebGL, and no live-account or device evidence is implied.
import test from 'node:test';
import assert from 'node:assert/strict';
import {Worker} from 'node:worker_threads';
import {createBrowserNesAdapter} from '../src/emulators/browser-nes.js';

const FIXTURE = new URL('./fixtures/nes-node-worker.mjs', import.meta.url);
const TIMEOUT = {timeout: 60000};

// NROM-128 program: fill OAM with hidden entries ($EF), write the listed sprites,
// reset OAMADDR (non-zero OAMADDR would trigger JSNES OAM corruption), set
// $2000/$2001, then spin.
function buildRom({mask = 0x1e, ctrl = 0, sprites}) {
  const code = [0x78, 0xa9, 0xef, 0xa2, 0x00, 0x8d, 0x04, 0x20, 0xe8, 0xd0, 0xfa, 0xa9, 0x00, 0x8d, 0x03, 0x20];
  for (const s of sprites) for (const b of [s.y, s.tile, s.attr, s.x]) code.push(0xa9, b, 0x8d, 0x04, 0x20);
  code.push(0xa9, 0x00, 0x8d, 0x03, 0x20, 0xa9, ctrl, 0x8d, 0x00, 0x20, 0xa9, mask, 0x8d, 0x01, 0x20);
  const loop = 0x8000 + code.length;
  code.push(0x4c, loop & 255, loop >> 8);
  const rom = new Uint8Array(16 + 16384 + 8192);
  rom.set([0x4e, 0x45, 0x53, 0x1a, 1, 1, 0, 0]);
  rom.set(code, 16);
  rom.set([0x00, 0x80, 0x00, 0x80, 0x00, 0x80], 16 + 0x3ffa); // NMI, RESET, IRQ -> $8000
  return rom;
}
const SPRITES = [
  {y: 19, tile: 5, attr: 0x23, x: 40},     // index 0: palette 3, behind background
  {y: 99, tile: 9, attr: 0xc0, x: 200},    // index 1: flipped both ways
  {y: 0xef, tile: 1, attr: 0, x: 10},      // index 2: screen y 240, hidden
  {y: 48, tile: 2, attr: 0, x: 0},         // index 3: only in the left 8 columns
  {y: 0xee, tile: 3, attr: 0, x: 255},     // index 4: last visible line
];
const sprite = (index, x, y, tile, palette, behindBackground, flipH, flipV, height = 8) =>
  ({index, x, y, width: 8, height, tile, palette, behindBackground, flipH, flipV});
const EXPECTED_ALL = [
  sprite(0, 40, 20, 5, 3, true, false, false), sprite(1, 200, 100, 9, 0, false, true, true),
  sprite(3, 0, 49, 2, 0, false, false, false), sprite(4, 255, 239, 3, 0, false, false, false)];

function rawWorker() {
  const worker = new Worker(FIXTURE), queue = [], waiters = [];
  worker.on('message', data => { const waiter = waiters.shift(); if (waiter) waiter(data); else queue.push(data); });
  return {
    send: (message, transfer) => worker.postMessage(message, transfer),
    next: () => new Promise(resolve => (queue.length ? resolve(queue.shift()) : waiters.push(resolve))),
    close: () => worker.terminate(),
  };
}
async function withWorker(rom, body, {load = true} = {}) {
  const w = rawWorker();
  try {
    if (load) { w.send({type: 'load', program: rom}, [rom.buffer]); assert.equal((await w.next()).type, 'ready'); }
    await body(w);
  } finally { await w.close(); }
}
async function runFrames(w, count, id = 1) {
  w.send({type: 'frame', id, count, breakpoints: [], watches: [], watchChanges: false});
  const reply = await w.next();
  assert.equal(reply.type, 'frame');
  return reply;
}
async function observe(w, id) { w.send({type: 'sprites', id}); return w.next(); }

test('worker reports PPU-grounded sprite screen coordinates after a completed frame', TIMEOUT, async () => {
  await withWorker(buildRom({sprites: SPRITES}), async w => {
    await runFrames(w, 2);
    const reply = await observe(w, 7);
    assert.equal(reply.type, 'sprites');
    assert.equal(reply.id, 7);
    assert.equal(reply.frames, 2);
    assert.equal(reply.spriteSize, 8);
    assert.deepEqual(reply.sprites, EXPECTED_ALL);
    // Observation is read-only: a repeat is identical and emulation continues.
    assert.deepEqual((await observe(w, 8)).sprites, EXPECTED_ALL);
    assert.equal((await runFrames(w, 1, 2)).frames, 3);
  });
});

test('worker uses 16-line height for 8x16 sprites', TIMEOUT, async () => {
  await withWorker(buildRom({ctrl: 0x20, sprites: SPRITES}), async w => {
    await runFrames(w, 2);
    const reply = await observe(w, 1);
    assert.equal(reply.spriteSize, 16);
    assert.ok(reply.sprites.length > 0 && reply.sprites.every(s => s.height === 16));
  });
});

test('worker refuses to sample before any frame has completed', TIMEOUT, async () => {
  await withWorker(buildRom({sprites: SPRITES}), async w => {
    const reply = await observe(w, 3);
    assert.equal(reply.type, 'spritesError');
    assert.equal(reply.id, 3);
    assert.match(reply.error, /completed frame/);
    // The core stays usable and a later frame can be sampled.
    await runFrames(w, 2);
    assert.equal((await observe(w, 4)).type, 'sprites');
  });
});

test('worker refuses sprite-disabled state', TIMEOUT, async () => {
  for (const mask of [0x00, 0x08]) {
    await withWorker(buildRom({mask, sprites: SPRITES}), async w => {
      await runFrames(w, 2);
      const reply = await observe(w, 5);
      assert.equal(reply.type, 'spritesError');
      assert.match(reply.error, /disabled/);
    });
  }
});

test('worker excludes hidden and left-clipped sprites', TIMEOUT, async () => {
  await withWorker(buildRom({mask: 0x18, sprites: SPRITES}), async w => {
    await runFrames(w, 2);
    const indexes = (await observe(w, 6)).sprites.map(s => s.index);
    assert.deepEqual(indexes, [0, 1, 4]); // 2 is off-screen, 3 sits in the clipped column
  });
});

test('worker fails closed for malformed requests and an unloaded core', TIMEOUT, async () => {
  await withWorker(buildRom({sprites: SPRITES}), async w => {
    for (const id of ['x', 1.5, undefined]) {
      const reply = await observe(w, id);
      assert.equal(reply.type, 'spritesError');
      assert.equal(reply.id, -1);
    }
  }, {load: false});
  await withWorker(buildRom({sprites: SPRITES}), async w => {
    await runFrames(w, 2);
    w.send({type: 'sprites', id: 'bad'});
    const reply = await w.next();
    assert.equal(reply.type, 'spritesError');
    assert.equal(reply.id, -1);
    assert.equal((await observe(w, 9)).type, 'sprites'); // Core was not disposed.
  });
});

// Adapter harness: real worker through a Node bridge, manual animation frames,
// and an optional hook that can rewrite or hold worker replies.
function harness(rom, hooks = {}) {
  const queue = [];
  let time = 0, waiter = null;
  const adapter = createBrowserNesAdapter({
    workerFactory: () => {
      const worker = new Worker(FIXTURE);
      const api = {onmessage: null, onerror: null, onmessageerror: null,
        postMessage: (message, transfer) => worker.postMessage(message, transfer),
        terminate: () => worker.terminate()};
      worker.on('message', data => {
        const handler = api.onmessage;
        if (!handler) return;
        if (hooks.hold && data?.type === 'sprites') { hooks.held = {handler, data}; return; }
        handler({data: hooks.tamper ? hooks.tamper(data) : data});
      });
      worker.on('error', error => api.onerror?.({message: error.message}));
      return api;
    },
    audioFactory: () => { throw new Error('Audio is disabled in tests.'); },
    createCanvas: () => ({width: 0, height: 0, getContext: () => ({
      createImageData: (w, h) => ({data: new Uint8ClampedArray(w * h * 4)}), putImageData() {}})}),
    requestFrame: callback => { queue.push(callback); return queue.length; },
    cancelFrame: () => { queue.length = 0; },
    setTimer: () => 1, clearTimer() {},
    onFrame: () => { const w = waiter; waiter = null; w?.(); },
  });
  const frame = async () => {
    const done = new Promise(resolve => { waiter = resolve; });
    time += 17; queue.shift()(time);
    await done;
  };
  return {adapter, frame, program: () => rom.slice()};
}
async function pausedSession(rom, hooks) {
  const h = harness(rom, hooks);
  await h.adapter.start({program: h.program()});
  await h.frame(); await h.frame();
  h.adapter.pause(true);
  assert.equal(h.adapter.status.state, 'paused');
  return h;
}

test('adapter observation resolves a frozen, strictly validated sample while paused', TIMEOUT, async () => {
  const {adapter} = await pausedSession(buildRom({sprites: SPRITES}));
  try {
    const frames = adapter.status.frames;
    const result = await adapter.observeSprites();
    assert.equal(result.frames, frames);
    assert.deepEqual(JSON.parse(JSON.stringify(result.sprites)), EXPECTED_ALL);
    assert.ok(Object.isFrozen(result) && Object.isFrozen(result.sprites) && result.sprites.every(Object.isFrozen));
    assert.equal(adapter.status.state, 'paused');
    assert.equal(adapter.status.frames, frames);
    await adapter.observeSprites(); // Each sample is its own explicit request.
  } finally { await adapter.stop(); }
});

test('adapter refuses observation when running, before a frame, or while a request is pending', TIMEOUT, async () => {
  const h = harness(buildRom({sprites: SPRITES}));
  const {adapter} = h;
  try {
    await adapter.start({program: h.program()});
    await assert.rejects(adapter.observeSprites(), /paused, idle session/); // running
    adapter.pause(true);
    await assert.rejects(adapter.observeSprites(), /completed frame/); // paused, nothing drawn
    adapter.pause(false);
    await h.frame(); await h.frame();
    adapter.pause(true);
    const first = adapter.observeSprites();
    await assert.rejects(adapter.observeSprites(), /paused, idle session/); // pending
    adapter.pause(false); // Resume is ignored while sampling.
    assert.equal(adapter.status.state, 'paused');
    assert.equal((await first).frames, adapter.status.frames);
  } finally { await adapter.stop(); }
  await assert.rejects(adapter.observeSprites(), /paused, idle session/); // stopped
});

test('adapter surfaces worker refusal without ending the session', TIMEOUT, async () => {
  const {adapter} = await pausedSession(buildRom({mask: 0x08, sprites: SPRITES}));
  try {
    await assert.rejects(adapter.observeSprites(), /disabled/);
    assert.equal(adapter.status.state, 'paused');
    assert.equal(adapter.status.error, undefined);
  } finally { await adapter.stop(); }
});

test('adapter fails closed on mismatched or malformed worker replies', TIMEOUT, async () => {
  const bad = {
    'wrong frame count': m => ({...m, frames: m.frames + 1}),
    'wrong request id': m => ({...m, id: m.id + 1}),
    'out-of-range coordinate': m => ({...m, sprites: [{...m.sprites[0], x: 300}]}),
    'wrong sprite height': m => ({...m, spriteSize: 16}),
    'unordered sprites': m => ({...m, sprites: [m.sprites[1], m.sprites[0]]}),
    'non-array sprites': m => ({...m, sprites: {length: 1}}),
  };
  for (const [name, mutate] of Object.entries(bad)) {
    const hooks = {tamper: m => (m?.type === 'sprites' ? mutate(m) : m)};
    const {adapter} = await pausedSession(buildRom({sprites: SPRITES}), hooks);
    try {
      await assert.rejects(adapter.observeSprites(), undefined, name);
      assert.equal(adapter.status.state, 'error', name);
    } finally { await adapter.stop(); }
  }
});

test('adapter ignores a stale reply from a stopped session', TIMEOUT, async () => {
  const hooks = {hold: true};
  const h = await pausedSession(buildRom({sprites: SPRITES}), hooks);
  const {adapter} = h;
  try {
    const pending = adapter.observeSprites();
    const settled = assert.rejects(pending, /cancelled/);
    while (!hooks.held) await new Promise(resolve => setTimeout(resolve, 5)); // Worker reply is held back.
    await adapter.stop();
    await settled;
    // New session on the same adapter; the old handler then receives its stale reply.
    hooks.hold = false;
    await adapter.start({program: h.program()});
    hooks.held.handler({data: hooks.held.data});
    assert.equal(adapter.status.state, 'running');
    assert.equal(adapter.status.error, undefined);
  } finally { await adapter.stop(); }
});
