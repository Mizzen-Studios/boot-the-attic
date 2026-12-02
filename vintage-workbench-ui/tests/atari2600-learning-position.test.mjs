// Opt-in Guided Learning lantern position observation for the Atari 2600 adapter (no UI).
//
// Two kinds of tests live here and are labelled in their names:
//  - "real WASM + worker": genuine ca65/ld65 WASM compile of the supplied signal-garden.asm, then the exact
//    production browser-atari2600-worker.js/6502.ts core in a Node Worker. Canvas is a pixel-capturing
//    test double, so this is NOT browser, WebGL or device evidence.
//  - "fake worker": deterministic scripted frame responses, used only to exercise rejection paths that the real
//    program cannot produce. They are not emulator evidence.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {Worker} from 'node:worker_threads';
import {compileAtari2600InWorker} from '../src/compilers/atari2600-compiler-core.mjs';
import {createBrowserAtari2600Adapter} from '../src/emulators/browser-atari2600.js';
import {ATARI2600_FRAMERATE} from '../src/emulators/atari2600-format.mjs';

const W = 160, H = 192;
const LANTERN_ROWS = [0b00111100, 0b01100110, 0b11111111, 0b11011011, 0b11011011, 0b11111111, 0b01100110, 0b00111100];
const LIT_PIXELS = LANTERN_ROWS.reduce((sum, row) => sum + row.toString(2).replaceAll('0', '').length, 0);
const source = await readFile(new URL('../src/examples/signal-garden.asm', import.meta.url), 'utf8');
const wasmBinary = {};
for (const name of ['ca65', 'ld65']) wasmBinary[name] = await readFile(new URL(`../src/vendor/cc65/${name}.wasm`, import.meta.url));
let builds = null;
const compiled = () => builds ??= (async () => {
  assert.match(source, /^START_X = 64$/m, 'the supplied assembly keeps START_X = 64');
  const edited = source.replace('START_X = 64', 'START_X = 80');
  assert.notEqual(edited, source);
  return {original: await compileAtari2600InWorker(source, {wasmBinary}), shifted: await compileAtari2600InWorker(edited, {wasmBinary})};
})();

// Counts numeric element reads so tests can prove that nothing scans pixels unless a request is armed.
const countingBytes = (target, counter) => new Proxy(target, {
  get(object, key) {
    if (typeof key === 'string' && /^\d+$/.test(key)) counter.reads++;
    const value = Reflect.get(object, key, object);
    return typeof value === 'function' ? value.bind(object) : value;
  },
});
// `fake(sent)` returns a Worker-like bridge; without it the production worker runs in a Node Worker.
function player(fake = null) {
  let callback = null, pixels = null, time = 0, frameDone = null, frameError = null, failure = null;
  const exits = [], sent = [], counts = {reads: 0, timers: 0, rafs: 0};
  const adapter = createBrowserAtari2600Adapter({
    workerFactory() {
      if (fake) return fake(sent);
      const worker = new Worker(new URL('./fixtures/atari2600-node-worker.mjs', import.meta.url));
      const bridge = {postMessage: (message, transfer) => { sent.push(message.type); worker.postMessage(message, transfer); }, terminate: () => worker.terminate()};
      worker.on('message', data => bridge.onmessage?.({data}));
      worker.on('error', error => bridge.onerror?.({message: error.message, preventDefault() {}}));
      exits.push(new Promise(resolve => worker.once('exit', resolve))); return bridge;
    },
    setTimer: (cb, ms) => { counts.timers++; return setTimeout(cb, ms); },
    requestFrame: cb => { assert.equal(callback, null, 'at most one RAF'); counts.rafs++; callback = cb; return 1; },
    cancelFrame: () => { callback = null; },
    createCanvas: () => ({getContext: () => ({
      createImageData: () => ({data: countingBytes(new Uint8ClampedArray(W * H * 4), counts)}),
      putImageData(image) { pixels = image.data.slice(); },
    })}),
    onFrame() { frameDone?.(); },
    onStatus(status) { if (status.state === 'error') { failure = new Error(status.error); frameError?.(failure); } },
  });
  return {adapter, counts, sent, get pixels() { return pixels; },
    async step(n = 1, advance = 1000 / ATARI2600_FRAMERATE) {
      for (let i = 0; i < n; i++) {
        assert.ok(callback, `RAF exists in ${adapter.status.state}`); const cb = callback; callback = null;
        await new Promise((resolve, reject) => {
          const timeout = setTimeout(() => reject(new Error('No Atari 2600 frame arrived.')), 6000);
          frameDone = () => { clearTimeout(timeout); frameDone = frameError = null; resolve(); };
          frameError = error => { clearTimeout(timeout); frameDone = frameError = null; reject(error); };
          cb(time); time += advance;
        });
      }
    },
    async stop() { await adapter.stop(); await Promise.all(exits); assert.equal(callback, null); },
  };
}
function difference(a, b) {
  let pixels = 0, left = Infinity, top = Infinity, right = -1, bottom = -1;
  for (let i = 0; i < a.length; i += 4) if (a[i] !== b[i] || a[i + 1] !== b[i + 1] || a[i + 2] !== b[i + 2]) {
    const x = i / 4 % W, y = Math.floor(i / 4 / W); pixels++;
    left = Math.min(left, x); right = Math.max(right, x); top = Math.min(top, y); bottom = Math.max(bottom, y);
  }
  return {pixels, left, top, right, bottom};
}
const expectCode = (promise, code) => assert.rejects(promise, error => { assert.equal(error.code, code, error.message); return true; });

test('real WASM + worker: observes the painted lantern for the original and START_X 80 without disturbing the runtime', {timeout: 90000}, async () => {
  const {original, shifted} = await compiled();
  assert.notEqual(original.binarySha256, shifted.binarySha256);
  const observed = [];
  for (const build of [original, shifted]) {
    const p = player();
    try {
      await p.adapter.start({program: build.program, filename: 'SIGNAL.A26'});
      await p.step(30);
      assert.equal(p.counts.reads, 0, 'the normal frame path never scans pixels');
      const keys = Object.keys(p.adapter.status).sort(), sentBefore = p.sent.length, timers = p.counts.timers, rafs = p.counts.rafs;
      const pending = p.adapter.observeLanternPosition();
      assert.equal(p.counts.reads, 0, 'arming a request reads nothing');
      assert.equal(p.counts.timers, timers, 'no extra timer');
      assert.equal(p.counts.rafs, rafs, 'no extra animation frame');
      assert.equal(p.sent.length, sentBefore, 'no worker message is posted to observe');
      await p.step(1);
      const sample = await pending;
      assert.equal(Object.isFrozen(sample), true);
      assert.deepEqual(Object.keys(sample).sort(), ['frame', 'generation', 'height', 'width', 'x']);
      assert.equal(sample.width, W); assert.equal(sample.height, H);
      assert.ok(Number.isInteger(sample.x) && sample.x >= 0 && sample.x <= W - 8, `native x ${sample.x}`);
      assert.equal(sample.frame, 31, 'the first frame painted after the request');
      assert.equal(sample.frame, p.adapter.status.frames);
      assert.ok(Number.isSafeInteger(sample.generation) && sample.generation > 0);
      assert.equal(p.adapter.status.state, 'running', 'observation does not pause');
      assert.deepEqual(Object.keys(p.adapter.status).sort(), keys, 'status gains no field');
      const readsAfter = p.counts.reads; assert.ok(readsAfter > 0, 'the one sample scanned the painted bytes');
      await p.step(5);
      assert.equal(p.counts.reads, readsAfter, 'exactly one sample, no later scanning');
      assert.ok(p.sent.every(type => type === 'load' || type === 'frame'), `only load/frame messages: ${[...new Set(p.sent)]}`);
      // The sampled frame is still the visible one (the scene is still), so the independent diff below is valid.
      observed.push({x: sample.x, pixels: p.pixels.slice()});
    } finally { await p.stop(); }
  }
  const [a, b] = observed, displacement = b.x - a.x;
  assert.ok(displacement >= 8 && displacement <= 24, `START_X 64 -> 80 moved the lantern ${displacement} native pixels right`);
  // Independent check straight from the two painted images: only the lit lantern cells differ, so the
  // differing region must span exactly from the first lantern's left column to the second one's right column.
  const delta = difference(a.pixels, b.pixels);
  assert.equal(delta.left, a.x); assert.equal(delta.right, b.x + 7);
  assert.equal(delta.bottom - delta.top, 7, 'both lanterns span the same eight rows');
  assert.ok(delta.pixels > 0 && delta.pixels <= 2 * LIT_PIXELS);
});

// ---- deterministic fake worker responses (not emulator evidence) ----
const BG = [16, 48, 112], PF = [90, 90, 90], C1 = [224, 208, 80], C2 = [40, 200, 60];
function frame(background = BG) {
  const data = new Uint8ClampedArray(W * H * 4);
  for (let i = 0; i < W * H; i++) data.set([...background, 255], i * 4);
  return data;
}
const dot = (data, x, y, color) => { if (x >= 0 && x < W && y >= 0 && y < H) data.set([...color, 255], (y * W + x) * 4); };
const box = (data, x, y, w, h, color) => { for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) dot(data, x + i, y + j, color); };
function lantern(data, x, y, color = C1) {
  for (let row = 0; row < 8; row++) for (let column = 0; column < 8; column++) if (LANTERN_ROWS[row] >> (7 - column) & 1) dot(data, x + column, y + row, color);
}
// A playfield-like stripe that shows through some unlit lantern cells, like the real playfield does.
const scene = (x, y, color = C1) => { const data = frame(); box(data, 0, 0, 4, H, PF); box(data, 43, 40, 4, 120, PF); lantern(data, x, y, color); return data; };
function scripted(frameAt) {
  return sent => {
    let frames = 0;
    const bridge = {
      postMessage(message) {
        sent.push(message.type);
        if (message.type === 'load') queueMicrotask(() => bridge.onmessage?.({data: {type: 'ready', debugSupported: false}}));
        else if (message.type === 'frame') {
          frames += message.count;
          const reply = {type: 'frame', id: message.id, frames, rgba: frameAt(frames)};
          queueMicrotask(() => bridge.onmessage?.({data: reply}));
        }
      },
      terminate() { bridge.onmessage = null; },
    };
    return bridge;
  };
}
async function fakeSession(frameAt) {
  const {original} = await compiled(), p = player(scripted(frameAt));
  await p.adapter.start({program: original.program}); return p;
}

test('fake worker: reports the leftmost native column, ignores playfield, and samples exactly once', {timeout: 90000}, async () => {
  let x = 0;
  const p = await fakeSession(() => scene(x, 50, x % 2 ? C1 : C2));
  try {
    await p.step(3);
    assert.equal(p.counts.reads, 0, 'no scanning without a request');
    for (const column of [0, 37, 100, 152]) {
      x = column;
      const pending = p.adapter.observeLanternPosition();
      await p.step(1);
      const sample = await pending;
      assert.equal(sample.x, column); assert.equal(sample.frame, p.adapter.status.frames);
    }
    const reads = p.counts.reads; await p.step(3);
    assert.equal(p.counts.reads, reads);
  } finally { await p.stop(); }
});

const cases = [
  ['two lanterns of one color', data => { lantern(data, 10, 20); lantern(data, 100, 120); }, 'lantern-ambiguous'],
  ['two lanterns of different colors', data => { lantern(data, 10, 20, C1); lantern(data, 100, 120, C2); }, 'lantern-ambiguous'],
  ['no lantern', () => {}, 'lantern-not-found'],
  ['a lit cell painted in the background color', data => { lantern(data, 40, 60); dot(data, 42, 60, BG); }, 'lantern-not-found'],
  ['a lit cell painted in another color', data => { lantern(data, 40, 60); dot(data, 43, 62, C2); }, 'lantern-not-found'],
  ['an unlit cell painted in the lantern color', data => { lantern(data, 40, 60); dot(data, 40, 60, C1); }, 'lantern-not-found'],
  ['a lantern clipped by the right edge', data => lantern(data, 156, 60), 'lantern-not-found'],
  ['a lantern clipped by the bottom edge', data => lantern(data, 60, 188), 'lantern-not-found'],
  ['a solid block of the lantern color', data => box(data, 40, 60, 8, 8, C1), 'lantern-not-found'],
  ['a lantern-colored background', data => { box(data, 0, 0, W, H, C1); }, 'lantern-not-found'],
  ['a non-opaque pixel elsewhere in the frame', data => { lantern(data, 40, 60); data[3] = 254; }, 'invalid-frame'],
];
for (const [name, build, code] of cases) {
  test(`fake worker: rejects ${name}`, {timeout: 90000}, async () => {
    const p = await fakeSession(() => { const data = frame(); build(data); return data; });
    try {
      const expectation = expectCode(p.adapter.observeLanternPosition(), code);
      await p.step(1); await expectation;
      assert.equal(p.adapter.status.state, 'running', 'a rejected observation leaves the runtime running');
      const reads = p.counts.reads; await p.step(2);
      assert.equal(p.counts.reads, reads, 'a rejected observation does not keep scanning');
    } finally { await p.stop(); }
  });
}

test('fake worker: a malformed worker frame fails the runtime and rejects the request with that error', {timeout: 90000}, async () => {
  const p = await fakeSession(() => new Uint8ClampedArray(16));
  try {
    const expectation = assert.rejects(p.adapter.observeLanternPosition(), /RGBA frame buffer/);
    await assert.rejects(p.step(1), /RGBA frame buffer/); await expectation;
    assert.equal(p.adapter.status.state, 'error');
  } finally { await p.stop(); }
});

test('fake worker: requests are gated on a running session, one at a time, and the early window', {timeout: 90000}, async () => {
  const {original} = await compiled(), p = player(scripted(() => scene(30, 40)));
  try {
    await expectCode(p.adapter.observeLanternPosition(), 'not-running');
    await p.adapter.start({program: original.program});
    // The request never samples a frame that was painted before it was armed.
    await p.step(1);
    const first = p.adapter.observeLanternPosition();
    await expectCode(p.adapter.observeLanternPosition(), 'busy');
    await p.step(1); assert.equal((await first).frame, 2);
    // Pause rejects an outstanding request instead of waiting for a frame that will not be painted.
    const paused = expectCode(p.adapter.observeLanternPosition(), 'not-running');
    p.adapter.pause(true); await paused;
    p.adapter.pause(false);
    // Stop cancels it.
    const cancelled = expectCode(p.adapter.observeLanternPosition(), 'cancelled');
    await p.stop(); await cancelled;
    await expectCode(p.adapter.observeLanternPosition(), 'not-running');
  } finally { await p.stop(); }
});

test('fake worker: requests after the early window are rejected', {timeout: 90000}, async () => {
  const p = await fakeSession(() => scene(30, 40));
  try {
    // Three frames per animation tick: 3n - 2 frames after n ticks.
    await p.step(100, 3000 / ATARI2600_FRAMERATE);
    assert.equal(p.adapter.status.frames, 298);
    const crossing = expectCode(p.adapter.observeLanternPosition(), 'late');
    await p.step(1, 3000 / ATARI2600_FRAMERATE); await crossing;
    assert.ok(p.adapter.status.frames > 300);
    await expectCode(p.adapter.observeLanternPosition(), 'late');
    assert.equal(p.counts.reads, 0, 'a late request is rejected before any pixel is scanned');
  } finally { await p.stop(); }
});
