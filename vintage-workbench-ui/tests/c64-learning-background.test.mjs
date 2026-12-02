// Opt-in native background observation for the C64 "c64-background" Guided Learning lesson.
// Two kinds of tests live here and are labelled separately:
//  - "real": production ca65/ld65 WASM compiler -> production C64 Worker + chips WASM + Open ROMs (Node file-fetch and
//    Canvas bridges only). These produce the original/edited Firefly Field evidence. No browser/WebGL claim.
//  - "fake worker": deterministic synthetic RGBA frames through a scripted Worker stand-in. NOT emulator evidence;
//    they only exercise the adapter's rejection, lifecycle and no-ordinary-scan rules.
// No expected RGB value of the emulator is hard-coded: the real tests learn it from the first stable painted frame.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {Worker} from 'node:worker_threads';
import {compileC64InWorker} from '../src/compilers/c64-compiler-core.mjs';
import {createBrowserC64Adapter} from '../src/emulators/browser-c64.js';
import {C64_FRAMERATE} from '../src/emulators/c64-format.mjs';
import {lessonById, lessonVariant} from '../src/learning-catalog.mjs';

const WIDTH = 392, HEIGHT = 272;
const hash = bytes => createHash('sha256').update(bytes).digest('hex');
const source = await readFile(new URL('../src/examples/firefly-field.asm', import.meta.url), 'utf8');
const wasmBinary = {};
for (const name of ['ca65', 'ld65']) wasmBinary[name] = await readFile(new URL(`../src/vendor/cc65/${name}.wasm`, import.meta.url));
const build = text => compileC64InWorker(text, {wasmBinary});

// ---------------------------------------------------------------------------------------------------------------
// Harness shared by real and fake workers. The adapter under test is the production module.
function nodeWorker(exits) {
  const worker = new Worker(new URL('./fixtures/c64-node-worker.mjs', import.meta.url));
  const bridge = {postMessage: (message, transfer) => worker.postMessage(message, transfer), terminate: () => worker.terminate()};
  worker.on('message', data => bridge.onmessage?.({data}));
  worker.on('error', error => bridge.onerror?.({message: error.message, preventDefault() {}}));
  exits.push(new Promise(resolve => worker.once('exit', resolve)));
  return bridge;
}
// Counts numeric (pixel) reads of an ImageData buffer; methods such as set() and slice() are forwarded unchanged.
function counted(target, counter) {
  return new Proxy(target, {
    get(t, property) {
      if (typeof property === 'string' && property.length && property.charCodeAt(0) >= 48 && property.charCodeAt(0) <= 57) { counter.reads++; return t[property]; }
      const value = Reflect.get(t, property, t);
      return typeof value === 'function' ? value.bind(t) : value;
    },
  });
}
function harness(makeWorker, {countReads = false} = {}) {
  let callback = null, pixels = null, time = 0, frameDone = null, frameError = null;
  const counter = {reads: 0}, timers = {created: 0}, posted = [], exits = [];
  const adapter = createBrowserC64Adapter({
    workerFactory() {
      const bridge = makeWorker(exits), send = bridge.postMessage;
      bridge.postMessage = (message, transfer) => { posted.push(message.type); return send(message, transfer); };
      return bridge;
    },
    requestFrame: cb => { assert.equal(callback, null, 'at most one RAF'); callback = cb; return 1; },
    cancelFrame: () => { callback = null; },
    setTimer: (cb, ms) => { timers.created++; return setTimeout(cb, ms); }, clearTimer: id => clearTimeout(id),
    createCanvas: () => ({getContext: () => ({
      createImageData: () => ({data: countReads ? counted(new Uint8ClampedArray(WIDTH * HEIGHT * 4), counter) : new Uint8ClampedArray(WIDTH * HEIGHT * 4)}),
      putImageData(image) { pixels = image.data.slice(); },
    })}),
    onFrame() { frameDone?.(); },
    onStatus(status) { if (status.state === 'error') frameError?.(new Error(status.error)); },
  });
  return {adapter, counter, timers, posted, get pixels() { return pixels; },
    observe() { return adapter.observeBackgroundColor().then(value => ({value}), error => ({error})); },
    async step(n = 1) {
      for (let i = 0; i < n; i++) {
        assert.ok(callback, `RAF exists in ${adapter.status.state}`); const cb = callback; callback = null;
        await new Promise((resolve, reject) => {
          const timeout = setTimeout(() => reject(new Error('No actual C64 frame arrived.')), 6000);
          frameDone = () => { clearTimeout(timeout); frameDone = frameError = null; resolve(); };
          frameError = error => { clearTimeout(timeout); frameDone = frameError = null; reject(error); };
          cb(time); time += 1000 / C64_FRAMERATE;
        });
      }
    },
    async stop() { await adapter.stop(); await Promise.all(exits); assert.equal(callback, null); },
  };
}
// Scripted Worker stand-in: answers load with ready and every frame request with frame(counter). Not emulator output.
function fakeWorker({frame, readyFrames = 0}) {
  return () => {
    let done = readyFrames;
    const bridge = {
      postMessage(message) {
        queueMicrotask(() => {
          if (message.type === 'load') bridge.onmessage?.({data: {type: 'ready', frames: readyFrames, inputMode: 'joystick', joystickPort: 2}});
          else if (message.type === 'frame') { done += message.count; bridge.onmessage?.({data: {type: 'frame', id: message.id, frames: done, rgba: frame(done), sampleRate: 44100}}); }
        });
      },
      terminate() {},
    };
    return bridge;
  };
}
// Synthetic 392x272 frame: solid border, a 40x25 cell text window whose cells hold two ink pixels, plus optional edits.
function lattice({border = 0xaa0000, paper = 0x101010, ink = 0x808080, x0 = 36, y0 = 36, cells = () => true, edit} = {}) {
  const data = new Uint8ClampedArray(WIDTH * HEIGHT * 4);
  const put = (x, y, color) => { const i = (y * WIDTH + x) * 4; data[i] = color >> 16 & 255; data[i + 1] = color >> 8 & 255; data[i + 2] = color & 255; data[i + 3] = 255; };
  for (let y = 0; y < HEIGHT; y++) for (let x = 0; x < WIDTH; x++) put(x, y, border);
  for (let row = 0; row < 25; row++) for (let column = 0; column < 40; column++) {
    const stars = cells(row, column), color = typeof paper === 'function' ? paper(row, column) : paper;
    for (let dy = 0; dy < 8; dy++) for (let dx = 0; dx < 8; dx++)
      put(x0 + column * 8 + dx, y0 + row * 8 + dy, stars && ((dx === 3 && dy === 1) || (dx === 6 && dy === 6)) ? ink : color);
  }
  edit?.(put);
  return data;
}
const rgbOf = (data, x, y) => { const i = (y * WIDTH + x) * 4; return {r: data[i], g: data[i + 1], b: data[i + 2]}; };
const fakeProgram = (await build(source)).program;
async function withFake(frame, body, {readyFrames = 0, countReads = false, start = {}} = {}) {
  const h = harness(fakeWorker({frame: typeof frame === 'function' ? frame : () => frame, readyFrames}), {countReads});
  try { await h.adapter.start({program: fakeProgram, filename: 'FAKE.PRG', ...start}); await body(h); }
  finally { await h.stop(); }
}
async function observeOnce(h) { const result = h.observe(); await h.step(); return result; }

// ---------------------------------------------------------------------------------------------------------------
// Real compiler -> production Worker evidence.
test('real: lesson catalog edit is the exact BACKGROUND_NORMAL 0 -> 6 source change', () => {
  const lesson = lessonById('c64-background');
  assert.equal(lesson.sample, 'firefly-field.asm');
  assert.equal(lesson.from, 'BACKGROUND_NORMAL = 0'); assert.equal(lesson.to, 'BACKGROUND_NORMAL = 6');
  const variant = lessonVariant(lesson, source);
  assert.equal(variant, source.replace(lesson.from, lesson.to));
  assert.notEqual(variant, source);
});

// The room passes firmware: null (no user firmware) explicitly; it must stay eligible like an omitted value.
async function learn(program, label) {
  const h = harness(nodeWorker);
  try {
    await h.adapter.start({program, filename: label, firmware: null});
    const rejections = []; let first = null, firstPixels = null;
    for (let attempt = 0; attempt < 50 && !first; attempt++) {
      const result = h.observe(); await h.step(); const outcome = await result;
      if (outcome.error) {
        assert.equal(outcome.error.code, 'background-not-found', `${label} early frame ${h.adapter.status.frames}: ${outcome.error.message}`);
        rejections.push(h.adapter.status.frames);
      } else { first = outcome.value; firstPixels = h.pixels; }
    }
    assert.ok(first, `${label}: no stable background frame within 50 frames`);
    assert.equal(first.frame, h.adapter.status.frames);
    assert.equal(first.width, WIDTH); assert.equal(first.height, HEIGHT);
    assert.deepEqual({...first.window}, {x: first.window.x, y: first.window.y, width: 320, height: 200});
    assert.ok(first.window.x > 0 && first.window.y > 0 && first.window.x + 320 <= WIDTH && first.window.y + 200 <= HEIGHT);
    assert.ok(first.cells >= 960 && first.cells <= 1000);
    // Independent check against the pixels the Canvas bridge received: interior paper pixel and the border just left of it.
    assert.deepEqual({...first.rgb}, rgbOf(firstPixels, first.window.x, first.window.y));
    const border = rgbOf(firstPixels, first.window.x - 1, first.window.y + 100);
    // Stability: the next frames measure the same colour and window.
    for (let i = 0; i < 10; i++) {
      const outcome = await observeOnce(h);
      assert.ok(outcome.value, `${label}: stability frame ${i}: ${outcome.error?.message}`);
      assert.deepEqual({...outcome.value.rgb}, {...first.rgb}); assert.deepEqual({...outcome.value.window}, {...first.window});
    }
    return {first, border, rejections, programSha256: hash(program), firstFrameSha256: hash(firstPixels)};
  } finally { await h.stop(); }
}

test('real: original BACKGROUND_NORMAL=0 and lesson edit =6 measure different native background RGB', {timeout: 180000}, async () => {
  const lesson = lessonById('c64-background');
  const original = await build(source), edited = await build(lessonVariant(lesson, source));
  assert.notEqual(original.binarySha256, edited.binarySha256);
  const before = await learn(original.program, 'FIREFLY.PRG'), after = await learn(edited.program, 'FIREFLY-EDIT.PRG');
  assert.notDeepEqual({...before.first.rgb}, {...after.first.rgb}, 'the edit changes the measured background');
  assert.deepEqual({...before.first.window}, {...after.first.window}, 'same text window in both builds');
  assert.notEqual(before.firstFrameSha256, after.firstFrameSha256);
  // The original program sets border 6 and background 0, so its measured interior differs from the border beside it.
  assert.notDeepEqual({...before.first.rgb}, before.border);
  // The edit sets background 6 equal to the border colour: geometry, not colour, kept the border out of the sample.
  assert.deepEqual({...after.first.rgb}, after.border);
  const report = ({first, border, rejections, programSha256, firstFrameSha256}) => ({measuredRgb: first.rgb, frame: first.frame, window: first.window, cells: first.cells, borderBesideWindow: border, rejectedEarlyFrames: rejections, programSha256, firstFrameSha256});
  console.log(JSON.stringify({
    evidence: 'Real ca65/ld65 WASM, exact production C64 Worker, chips WASM, Open ROMs, Node file-fetch/Canvas bridges. Measured RGB only; no VIC-II register or colour index read. No browser/WebGL claim.',
    lesson: {id: lesson.id, from: lesson.from, to: lesson.to},
    original: report(before), edited: report(after),
  }, null, 2));
});

test('real: a program without the Firefly Field text lattice is rejected, never guessed', {timeout: 60000}, async () => {
  const probe = await build('.segment "CODE"\nsei\nlda #2\nsta $d021\nloop:\njmp loop\n');
  const h = harness(nodeWorker);
  try {
    await h.adapter.start({program: probe.program, filename: 'PROBE.PRG'});
    await h.step(3);
    for (let i = 0; i < 2; i++) { const outcome = await observeOnce(h); assert.equal(outcome.error?.code, 'background-not-found', outcome.value ? 'unexpected measurement' : outcome.error?.message); }
    assert.equal(h.adapter.status.state, 'running');
  } finally { await h.stop(); }
});

test('real: ordinary frames do not scan; one armed request reads one frame with no new message, timer or status', {timeout: 60000}, async () => {
  const program = (await build(source)).program, h = harness(nodeWorker, {countReads: true});
  try {
    await h.adapter.start({program, filename: 'FIREFLY.PRG'});
    await h.step(6);
    assert.equal(h.counter.reads, 0, 'normal frames never read pixels');
    const keys = Object.keys(h.adapter.status).sort(), messages = h.posted.length, timers = h.timers.created;
    const outcome = await observeOnce(h);
    assert.ok(h.counter.reads > 0, 'the armed request read its frame');
    assert.deepEqual(h.posted.slice(messages), ['frame'], 'only the ordinary frame request was posted');
    assert.equal(h.timers.created - timers, 1, 'only the ordinary per-frame watchdog');
    assert.deepEqual(Object.keys(h.adapter.status).sort(), keys, 'status gains no field');
    assert.ok(outcome.value || outcome.error.code === 'background-not-found');
    const reads = h.counter.reads; await h.step(3);
    assert.equal(h.counter.reads, reads, 'no scan after the one-shot request settles');
  } finally { await h.stop(); }
});

// ---------------------------------------------------------------------------------------------------------------
// Fake worker: deterministic synthetic frames, not emulator evidence.
test('fake worker: samples the interior lattice colour even when it equals the border colour', async () => {
  await withFake(lattice({paper: 0x3a5fcd, border: 0x3a5fcd}), async h => {
    const {value} = await observeOnce(h);
    assert.deepEqual({...value.rgb}, {r: 0x3a, g: 0x5f, b: 0xcd});
    assert.deepEqual({...value.window}, {x: 36, y: 36, width: 320, height: 200});
    assert.equal(value.cells, 1000); assert.equal(value.frame, 1); assert.equal(value.width, WIDTH); assert.equal(value.height, HEIGHT);
    assert.ok(Object.isFrozen(value) && Object.isFrozen(value.rgb) && Object.isFrozen(value.window));
  });
});
test('fake worker: finds the window at another origin and ignores a differently coloured border', async () => {
  await withFake(lattice({paper: 0x204060, border: 0xaa0000, x0: 40, y0: 30}), async h => {
    const {value} = await observeOnce(h);
    assert.deepEqual({...value.rgb}, {r: 0x20, g: 0x40, b: 0x60}); assert.deepEqual({...value.window}, {x: 40, y: 30, width: 320, height: 200});
  });
});
test('fake worker: title and sprite foreground cells are excluded, not averaged in', async () => {
  const frame = lattice({paper: 0x101010, edit(put) {
    for (let column = 13; column < 26; column++) for (let dy = 0; dy < 8; dy++) for (let dx = 0; dx < 8; dx++) if ((dx + dy) % 2 === 0) put(36 + column * 8 + dx, 36 + 2 * 8 + dy, 0xffffff);
    for (let y = 90; y < 111; y++) for (let x = 136; x < 160; x++) put(36 + x, 36 + y, 0xffff00);
  }});
  await withFake(frame, async h => {
    const {value} = await observeOnce(h);
    assert.deepEqual({...value.rgb}, {r: 0x10, g: 0x10, b: 0x10}); assert.equal(value.cells, 1000 - 13 - 9);
  });
});
test('fake worker: rejects mixed backgrounds, partial drawing, border-only, non-opaque and unmatched frames', async () => {
  const cases = [
    ['background-ambiguous', lattice({paper: (row) => row < 12 ? 0x101010 : 0x303030})],
    ['background-not-found', lattice({cells: row => row < 13})],
    ['background-not-found', lattice({cells: () => false})],
    ['background-not-found', lattice({edit(put) { for (let y = 0; y < HEIGHT; y += 3) for (let x = 0; x < WIDTH; x++) put(x, y, 0x55aa55); }})],
    ['invalid-frame', (() => { const data = lattice(); data[3] = 254; return data; })()],
  ];
  for (const [code, frame] of cases) await withFake(frame, async h => {
    const {value, error} = await observeOnce(h);
    assert.equal(value, undefined); assert.equal(error.code, code, error.message); assert.equal(error.name, 'BackgroundObservationError');
    assert.equal(h.adapter.status.state, 'running', 'a rejected observation never stops the session');
  });
});
test('fake worker: the early-frame window is enforced at arm time and at sample time', async () => {
  await withFake(lattice(), async h => { await assert.rejects(h.adapter.observeBackgroundColor(), {code: 'late'}); }, {readyFrames: 301});
  await withFake(lattice(), async h => { const {error} = await observeOnce(h); assert.equal(error.code, 'late'); }, {readyFrames: 300});
  await withFake(lattice(), async h => { const {value} = await observeOnce(h); assert.equal(value.frame, 300); }, {readyFrames: 299});
});
test('fake worker: only one request, one scanned frame, no ordinary scan, message, timer or status change', async () => {
  await withFake(lattice(), async h => {
    await h.step(3); assert.equal(h.counter.reads, 0);
    const keys = Object.keys(h.adapter.status).sort(), messages = h.posted.length, timers = h.timers.created;
    const first = h.observe(); await assert.rejects(h.adapter.observeBackgroundColor(), {code: 'busy'});
    await h.step(); assert.ok((await first).value); assert.ok(h.counter.reads > 0);
    assert.deepEqual(h.posted.slice(messages), ['frame']); assert.equal(h.timers.created - timers, 1);
    assert.deepEqual(Object.keys(h.adapter.status).sort(), keys);
    const reads = h.counter.reads; await h.step(3); assert.equal(h.counter.reads, reads);
    const second = await observeOnce(h); assert.ok(second.value); assert.ok(h.counter.reads > reads, 'a new request scans exactly its own frame');
  }, {countReads: true});
});
test('fake worker: Pause, Stop and restart settle a pending request without scanning', async () => {
  await assert.rejects(createBrowserC64Adapter().observeBackgroundColor(), {code: 'not-running'});
  await withFake(lattice(), async h => {
    const pending = h.observe(); h.adapter.pause(true);
    assert.equal((await pending).error.code, 'not-running'); assert.equal(h.counter.reads, 0);
    await assert.rejects(h.adapter.observeBackgroundColor(), {code: 'not-running'});
  }, {countReads: true});
  await withFake(lattice(), async h => {
    const pending = h.observe(); await h.adapter.stop();
    assert.equal((await pending).error.code, 'cancelled'); assert.equal(h.counter.reads, 0);
  }, {countReads: true});
  await withFake(lattice(), async h => {
    const pending = h.observe(); await h.adapter.start({program: fakeProgram, filename: 'AGAIN.PRG'});
    assert.equal((await pending).error.code, 'cancelled'); assert.equal(h.counter.reads, 0);
    const fresh = await observeOnce(h); assert.ok(fresh.value, 'a new generation can be observed');
  }, {countReads: true});
});
test('fake worker: sessions other than a replacement-firmware chips PRG run are unsupported', async () => {
  await withFake(lattice(), async h => {
    await assert.rejects(h.adapter.observeBackgroundColor(), {code: 'unsupported-session'});
    await h.step(); assert.equal(h.counter.reads, 0);
  }, {countReads: true, start: {launch: 'load'}});
});
test('fake worker: explicit firmware:null (as the room passes it) and an omitted value are supported, with and without launch run', async () => {
  for (const start of [{firmware: null}, {firmware: null, launch: 'run'}, {firmware: undefined}, {launch: 'auto', firmware: null}])
    await withFake(lattice(), async h => { const {value, error} = await observeOnce(h); assert.ok(value, `${JSON.stringify(start)}: ${error?.message}`); }, {start});
});
