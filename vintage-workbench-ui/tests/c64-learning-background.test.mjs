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
import {C64_FRAMERATE, C64_KEYS} from '../src/emulators/c64-format.mjs';
import {lessonById, lessonVariant} from '../src/learning-catalog.mjs';
import {C64_POSITION_LESSON, c64PositionStartupOwner, acceptC64PositionSample, measuredC64Positions, c64PositionPanels, moveText} from '../src/learning-workbench.mjs';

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
// ---------------------------------------------------------------------------------------------------------------
// Sprite position observation (observeSpritePosition) for the "c64-position" Guided Learning lesson.
//  - "real": production ca65/ld65 WASM -> production C64 Worker + chips WASM + Open ROMs. The extractor is checked against a
//    sprite-disabled control of the same program at the same emulated frame. The extractor itself never sees the control.
//  - "fake worker": deterministic synthetic frames. NOT emulator evidence; they only exercise rejection and lifecycle rules.
// No sprite position, colour or shift is hard-coded for the real runs: every number is read from painted pixels.
const settle = () => new Promise(resolve => setImmediate(resolve));
async function observeSprite(program, label, {before} = {}) {
  const h = harness(nodeWorker);
  try {
    await h.adapter.start({program, filename: label, firmware: null});
    if (before) await before(h.adapter);
    let outcome = null;
    h.adapter.observeSpritePosition().then(value => { outcome = {value, pixels: h.pixels.slice()}; }, error => { outcome = {error}; });
    for (let i = 0; i < 305 && !outcome; i++) { await h.step(); await settle(); }
    assert.ok(outcome, `${label}: the sprite observation settled inside the early-frame window`);
    return outcome;
  } finally { await h.stop(); }
}
async function controlPixelsAt(program, frames) {
  const h = harness(nodeWorker);
  try {
    await h.adapter.start({program, filename: 'FIREFLY-NOSPRITE.PRG', firmware: null});
    await h.step(frames);
    assert.equal(h.adapter.status.frames, frames, 'the control sampled the same emulated frame');
    return h.pixels.slice();
  } finally { await h.stop(); }
}
function differingBox(framePixels, controlPixels) {
  const indices = [], colours = new Set();
  for (let i = 0; i < WIDTH * HEIGHT; i++) {
    const o = i * 4;
    if (framePixels[o] !== controlPixels[o] || framePixels[o + 1] !== controlPixels[o + 1] || framePixels[o + 2] !== controlPixels[o + 2]) {
      indices.push(i); colours.add(framePixels[o] << 16 | framePixels[o + 1] << 8 | framePixels[o + 2]);
    }
  }
  assert.ok(indices.length > 0, 'the sprite is rendered (the frame differs from the sprite-disabled control)');
  const xs = indices.map(i => i % WIDTH), ys = indices.map(i => Math.floor(i / WIDTH));
  const x0 = Math.min(...xs), y0 = Math.min(...ys);
  return {x: x0, y: y0, width: Math.max(...xs) - x0 + 1, height: Math.max(...ys) - y0 + 1, pixels: indices.length, colours: colours.size};
}
const enableBlock = /lda #1(\r?\n\s+)sta \$d015(\r?\n)Main:/g;
const withoutSprite = text => text.replace(enableBlock, 'lda #0$1sta $$d015$2Main:');

test('real: observeSpritePosition reports the painted sprite of the original and edited builds, matching a sprite-disabled control', {timeout: 900000}, async () => {
  const lesson = lessonById(C64_POSITION_LESSON);
  assert.ok(lesson); assert.equal(lesson.sample, 'firefly-field.asm');
  const editedSource = lessonVariant(lesson, source);
  assert.equal(editedSource, source.replace(lesson.from, lesson.to));
  assert.equal(source.match(enableBlock)?.length, 1, 'sprite enable block is unique');
  const [original, edited, control] = [await build(source), await build(editedSource), await build(withoutSprite(source))];
  assert.notEqual(original.binarySha256, edited.binarySha256);
  const runs = {};
  for (const [name, built] of [['original', original], ['edited', edited]]) {
    const observed = await observeSprite(built.program, `FIREFLY-${name.toUpperCase()}.PRG`);
    assert.ok(observed.value, `${name}: ${observed.error?.code}: ${observed.error?.message}`);
    const measured = observed.value;
    assert.ok(Object.isFrozen(measured) && Object.isFrozen(measured.sprite) && Object.isFrozen(measured.window));
    assert.equal(measured.width, WIDTH); assert.equal(measured.height, HEIGHT);
    assert.ok(measured.firstFrame >= 1 && measured.frame > measured.firstFrame && measured.frame <= 300, `${name}: two painted frames inside the early window`);
    assert.deepEqual({...measured.window}, {x: measured.window.x, y: measured.window.y, width: 320, height: 200});
    const truth = differingBox(observed.pixels, await controlPixelsAt(control.program, measured.frame));
    assert.equal(truth.colours, 1, `${name}: the control-subtracted sprite is one colour`);
    assert.deepEqual({...measured.sprite}, {x: truth.x, y: truth.y, width: truth.width, height: truth.height, pixels: truth.pixels}, `${name}: the extracted sprite is the control-subtracted sprite`);
    runs[name] = {measured, truth, built};
  }
  const [a, b] = [runs.original, runs.edited];
  assert.deepEqual({...a.measured.window}, {...b.measured.window}, 'same text window in both builds');
  const dx = b.measured.sprite.x - a.measured.sprite.x, dy = b.measured.sprite.y - a.measured.sprite.y;
  assert.equal(dx, b.truth.x - a.truth.x, 'the measured shift equals the control-derived shift');
  assert.equal(dy, b.truth.y - a.truth.y);
  assert.notEqual(dx, 0, 'the edit moved the painted sprite');

  // The same real numbers through the Learning panel functions: original, changed and the measured shift.
  const FILE = 'lesson-c64-position--0123456789abcdef0123456789abcdef';
  const originalBuild = {lessonId: lesson.id, fileId: FILE, binarySha256: original.binarySha256, sourceSha256: hash(source)};
  const editedBuild = {lessonId: lesson.id, fileId: FILE, binarySha256: edited.binarySha256, sourceSha256: hash(editedSource)};
  const progress = {lesson, wrongMachine: false, currentEdited: true,
    original: {binarySha256: originalBuild.binarySha256, sourceSha256: originalBuild.sourceSha256},
    edited: {binarySha256: editedBuild.binarySha256, sourceSha256: editedBuild.sourceSha256}};
  const readings = {original: null, edited: null};
  for (const [slot, run, buildInfo, epoch] of [['original', a, originalBuild, 1], ['edited', b, editedBuild, 2]]) {
    // The same field mapping as the room's arming code.
    const m = run.measured;
    const event = {machineId: 'c64', lessonId: lesson.id, fileId: FILE, epoch, build: buildInfo, owner: c64PositionStartupOwner(lesson.id, FILE, epoch),
      x: m.sprite.x, y: m.sprite.y, spriteWidth: m.sprite.width, spriteHeight: m.sprite.height, pixels: m.sprite.pixels,
      window: {x: m.window.x, y: m.window.y, width: m.window.width, height: m.window.height}, cells: m.cells,
      frame: m.frame, firstFrame: m.firstFrame, generation: m.generation, width: m.width, height: m.height};
    const accepted = acceptC64PositionSample({progress, link: {id: FILE}, event, pinnedBuild: buildInfo, latestEpoch: epoch, held: readings});
    assert.equal(accepted?.slot, slot);
    readings[slot] = accepted.reading;
  }
  const seen = measuredC64Positions({lesson, fileId: FILE, originalHash: originalBuild.binarySha256, editedHash: editedBuild.binarySha256,
    originalSourceHash: originalBuild.sourceSha256, editedSourceHash: editedBuild.sourceSha256, currentEdited: true, readings});
  const panels = c64PositionPanels({...seen, originalRan: true, editedRan: true});
  assert.equal(panels.startup.hidden, false);
  assert.ok(panels.run.text.startsWith(`Original run: sprite left edge at painted-frame x ${a.measured.sprite.x}, top edge at y ${a.measured.sprite.y}`));
  assert.doesNotMatch(panels.run.text, /Changed run/);
  assert.ok(panels.rebuild.text.includes(`Changed run: sprite left edge at painted-frame x ${b.measured.sprite.x}, top edge at y ${b.measured.sprite.y}`));
  assert.ok(panels.rebuild.text.split('\n').includes(moveText({x: a.measured.sprite.x, y: a.measured.sprite.y}, {x: b.measured.sprite.x, y: b.measured.sprite.y})));
  console.log(JSON.stringify({
    evidence: 'Real ca65/ld65 WASM, production C64 Worker, chips WASM, Open ROMs, Node file-fetch/Canvas bridges, production adapter.observeSpritePosition. Painted pixels only, checked against a sprite-disabled control at the same frame. Panel text from the pure panel functions, no DOM. No browser/WebGL claim.',
    lesson: {id: lesson.id, from: lesson.from, to: lesson.to},
    original: {...a.measured.sprite, frame: a.measured.frame, firstFrame: a.measured.firstFrame, window: a.measured.window, programSha256: original.binarySha256},
    edited: {...b.measured.sprite, frame: b.measured.frame, firstFrame: b.measured.firstFrame, window: b.measured.window, programSha256: edited.binarySha256},
    deltaX: dx, deltaY: dy, rebuildPanel: panels.rebuild.text,
  }, null, 2));
});

test('real: no sprite, no lattice and any input are unmeasured, never guessed', {timeout: 900000}, async () => {
  // The star lattice and the title are painted, but sprite 0 is disabled: the title is not mistaken for a sprite.
  const control = await build(withoutSprite(source));
  const noSprite = await observeSprite(control.program, 'FIREFLY-NOSPRITE.PRG');
  assert.equal(noSprite.value, undefined); assert.equal(noSprite.error?.code, 'sprite-not-found', noSprite.error?.message);
  // No Firefly Field lattice at all.
  const probe = await build('.segment "CODE"\nsei\nlda #2\nsta $d021\nloop:\njmp loop\n');
  const noLattice = await observeSprite(probe.program, 'PROBE.PRG');
  assert.equal(noLattice.value, undefined); assert.equal(noLattice.error?.code, 'background-not-found', noLattice.error?.message);
  // A key sent to the real run before the observation fails it closed, whatever the frames show.
  const keyed = await observeSprite((await build(source)).program, 'FIREFLY.PRG', {before: adapter => assert.equal(adapter.key(Object.keys(C64_KEYS)[0], true), true)});
  assert.equal(keyed.value, undefined); assert.equal(keyed.error?.code, 'interaction', keyed.error?.message);
});

// ---------------------------------------------------------------------------------------------------------------
// Fake worker: deterministic synthetic frames, not emulator evidence.
const SPRITE_COLOR = 0xffcc00;
const spriteShape = (() => { const points = []; for (let r = 0; r < 17; r++) for (let c = 0; c < 18; c++) if ((r * 7 + c * 3) % 5 < 3) points.push([c, r]); return points; })();
const spriteBox = (x, y, points = spriteShape) => ({x, y, width: Math.max(...points.map(p => p[0])) + 1, height: Math.max(...points.map(p => p[1])) + 1, pixels: points.length});
const spriteEdit = (x, y, color = SPRITE_COLOR, points = spriteShape) => put => { for (const [c, r] of points) put(x + c, y + r, color); };
// Title cells of row 2: glyph pixels where (dx + dy) % mod === 0. mod 2 also covers both star offsets, mod 3 leaves one on the background.
const titleEdit = (color = 0xffffff, mod = 2) => put => { for (let column = 13; column < 26; column++) for (let dy = 0; dy < 8; dy++) for (let dx = 0; dx < 8; dx++) if ((dx + dy) % mod === 0) put(36 + column * 8 + dx, 36 + 2 * 8 + dy, color); };
const frameOf = (...edits) => lattice({edit(put) { for (const edit of edits) edit(put); }});
const watchSprite = h => h.adapter.observeSpritePosition().then(value => ({value}), error => ({error}));
const KEY = Object.keys(C64_KEYS)[0];
const LIMIT = {readyFrames: 299};

test('fake worker: the sprite resolves from two identical painted frames, beside the title and the star lattice', async () => {
  await withFake(frameOf(titleEdit(), spriteEdit(176, 126)), async h => {
    const pending = watchSprite(h); let settled = false; pending.then(() => { settled = true; });
    await h.step(); await settle();
    assert.equal(settled, false, 'one painted frame is never enough');
    await h.step();
    const {value, error} = await pending;
    assert.ok(value, error?.message);
    assert.deepEqual({...value.sprite}, spriteBox(176, 126));
    assert.deepEqual({...value.window}, {x: 36, y: 36, width: 320, height: 200});
    assert.ok(value.cells >= 960 && value.cells <= 1000);
    assert.equal(value.frame, 2); assert.equal(value.firstFrame, 1); assert.ok(Number.isInteger(value.generation) && value.generation >= 1);
    assert.equal(value.width, WIDTH); assert.equal(value.height, HEIGHT);
    assert.ok(Object.isFrozen(value) && Object.isFrozen(value.sprite) && Object.isFrozen(value.window));
    assert.equal(h.adapter.status.state, 'running');
  });
});
test('fake worker: a title is never the sprite, whatever its colour or glyph coverage', async () => {
  for (const title of [titleEdit(0xffffff, 2), titleEdit(SPRITE_COLOR, 2), titleEdit(0xffffff, 3), titleEdit(SPRITE_COLOR, 3), titleEdit(0x808080, 3)])
    await withFake(frameOf(title, spriteEdit(176, 126)), async h => {
      const pending = watchSprite(h); await h.step(2);
      const {value, error} = await pending;
      assert.ok(value, error?.message); assert.deepEqual({...value.sprite}, spriteBox(176, 126));
    });
  // The title alone, whose groups are wider than a sprite, never measures one.
  await withFake(frameOf(titleEdit(0xffffff, 2)), async h => {
    const pending = watchSprite(h); await h.step(2);
    assert.equal((await pending).error.code, 'sprite-not-found');
  }, LIMIT);
});
test('fake worker: another window origin and a sprite straddling the border are measured from the pixels', async () => {
  await withFake(lattice({x0: 40, y0: 30, edit: spriteEdit(200, 150)}), async h => {
    const pending = watchSprite(h); await h.step(2); const {value, error} = await pending;
    assert.ok(value, error?.message); assert.deepEqual({...value.sprite}, spriteBox(200, 150)); assert.deepEqual({...value.window}, {x: 40, y: 30, width: 320, height: 200});
  });
  await withFake(frameOf(spriteEdit(350, 120)), async h => {
    const pending = watchSprite(h); await h.step(2); const {value, error} = await pending;
    assert.ok(value, error?.message); assert.deepEqual({...value.sprite}, spriteBox(350, 120));
  });
});
test('fake worker: frames before the sprite is drawn, or while it still moves, never resolve; two stable frames do', async () => {
  const plain = frameOf(titleEdit()), at = (x, y) => frameOf(titleEdit(), spriteEdit(x, y));
  const drawnLater = at(176, 126);
  await withFake(done => done <= 3 ? plain : drawnLater, async h => {
    const pending = watchSprite(h); await h.step(5); const {value, error} = await pending;
    assert.ok(value, error?.message); assert.equal(value.frame, 5); assert.equal(value.firstFrame, 4); assert.deepEqual({...value.sprite}, spriteBox(176, 126));
  });
  const first = at(176, 126), second = at(208, 126);
  await withFake(done => done <= 2 ? plain : done === 3 ? first : second, async h => {
    const pending = watchSprite(h); await h.step(5); const {value, error} = await pending;
    assert.ok(value, error?.message); assert.equal(value.firstFrame, 4); assert.equal(value.sprite.x, 208, 'the later stable position wins, the moving one is dropped');
  });
  // Never stable: the position, or the pixel count, keeps changing until the early-frame limit.
  const fewer = frameOf(titleEdit(), spriteEdit(176, 126, SPRITE_COLOR, spriteShape.filter((_, i) => i !== 5)));
  for (const [oddFrame, evenFrame] of [[first, second], [first, fewer]])
    await withFake(done => done % 2 ? oddFrame : evenFrame, async h => {
      const pending = watchSprite(h); await h.step(3); const {value, error} = await pending;
      assert.equal(value, undefined); assert.equal(error.code, 'late', error.message); assert.equal(error.name, 'BackgroundObservationError');
      assert.equal(h.adapter.status.state, 'running', 'a rejected observation never stops the session');
    }, {readyFrames: 298});
});
test('fake worker: absent, ambiguous, lattice-coloured, oversized, clipped and unreadable sprites are rejected with the last reason', async () => {
  const border = 0xaa0000, paper = 0x101010, ink = 0x808080;
  const bands = put => { for (let y = 0; y < HEIGHT; y++) for (let x = 0; x < WIDTH; x++) if (x < 36 || x >= 356 || y < 36 || y >= 236) put(x, y, y < 91 ? 0xaa0000 : y < 182 ? 0x00aa00 : 0x0000aa); };
  const block = (x, y, w, h, color = SPRITE_COLOR) => put => { for (let dy = 0; dy < h; dy++) for (let dx = 0; dx < w; dx++) put(x + dx, y + dy, color); };
  const cases = [
    ['sprite-not-found', 'no sprite drawn', frameOf(titleEdit())],
    ['sprite-ambiguous', 'two sprites', frameOf(spriteEdit(176, 126), spriteEdit(250, 60))],
    ['sprite-not-found', 'sprite in the star ink colour', frameOf(spriteEdit(176, 126, ink))],
    ['sprite-not-found', 'sprite in the background colour', frameOf(spriteEdit(176, 126, paper))],
    ['sprite-not-found', 'sprite in the border colour', frameOf(spriteEdit(176, 126, border))],
    ['sprite-not-found', 'a solid shape wider than a sprite', frameOf(block(176, 126, 30, 10))],
    ['sprite-not-found', 'a solid shape taller than a sprite', frameOf(block(176, 126, 10, 22))],
    ['sprite-ambiguous', 'a sprite clipped by the frame edge', frameOf(spriteEdit(0, 100))],
    ['sprite-ambiguous', 'no single border colour', frameOf(bands, spriteEdit(176, 126))],
    ['background-not-found', 'no star lattice', lattice({cells: () => false})],
    ['background-ambiguous', 'two background colours', lattice({paper: row => row < 12 ? 0x101010 : 0x303030, edit: spriteEdit(176, 126)})],
  ];
  for (const [code, label, frame] of cases) await withFake(frame, async h => {
    const pending = watchSprite(h); await h.step(2);
    const {value, error} = await pending;
    assert.equal(value, undefined, label); assert.equal(error.code, code, `${label}: ${error.message}`); assert.equal(error.name, 'BackgroundObservationError');
    assert.equal(h.adapter.status.state, 'running', 'a rejected observation never stops the session');
  }, LIMIT);
  // A frame that is not opaque is invalid at once.
  const translucent = frameOf(spriteEdit(176, 126)); translucent[3] = 254;
  await withFake(translucent, async h => {
    const pending = watchSprite(h); await h.step();
    assert.equal((await pending).error.code, 'invalid-frame');
  });
});
test('fake worker: any input before the sample is an interaction and fails closed', async () => {
  const frame = frameOf(spriteEdit(176, 126));
  await withFake(frame, async h => {
    assert.equal(h.adapter.key(KEY, true), true);
    await assert.rejects(h.adapter.observeSpritePosition(), {code: 'interaction'});
    await h.step(); // the early request never armed, so nothing was scanned
  });
  await withFake(frame, async h => {
    const pending = watchSprite(h); assert.equal(h.adapter.key(KEY, true), true); await h.step();
    assert.equal((await pending).error.code, 'interaction');
  });
  await withFake(frame, async h => {
    const pending = watchSprite(h); await h.step(); assert.equal(h.adapter.key(KEY, true), true); await h.step();
    assert.equal((await pending).error.code, 'interaction', 'input between the two stable frames');
  });
  for (const act of [h => h.adapter.setInputMode('keyboard'), h => h.adapter.setJoystickPort(1), h => h.adapter.reset()])
    await withFake(frame, async h => {
      const pending = watchSprite(h); assert.equal(act(h), true); await h.step();
      assert.equal((await pending).error.code, 'interaction');
    });
  // Releasing a key that was never held posts nothing, so it is not input.
  await withFake(frame, async h => {
    assert.equal(h.adapter.key(KEY, false), true);
    const pending = watchSprite(h); await h.step(2);
    assert.ok((await pending).value);
  });
});
test('fake worker: Pause, Stop, restart, other sessions and a busy slot settle without a measurement', async () => {
  await assert.rejects(createBrowserC64Adapter().observeSpritePosition(), {code: 'not-running'});
  await withFake(frameOf(spriteEdit(176, 126)), async h => {
    const pending = watchSprite(h); h.adapter.pause(true);
    assert.equal((await pending).error.code, 'not-running'); assert.equal(h.counter.reads, 0);
    await assert.rejects(h.adapter.observeSpritePosition(), {code: 'not-running'});
  }, {countReads: true});
  await withFake(frameOf(spriteEdit(176, 126)), async h => {
    const pending = watchSprite(h); await h.adapter.stop();
    assert.equal((await pending).error.code, 'cancelled'); assert.equal(h.counter.reads, 0);
  }, {countReads: true});
  await withFake(frameOf(spriteEdit(176, 126)), async h => {
    const pending = watchSprite(h); await h.adapter.start({program: fakeProgram, filename: 'AGAIN.PRG'});
    assert.equal((await pending).error.code, 'cancelled'); assert.equal(h.counter.reads, 0);
    const fresh = watchSprite(h); await h.step(2); assert.ok((await fresh).value, 'a new generation can be observed');
  }, {countReads: true});
  await withFake(frameOf(spriteEdit(176, 126)), async h => {
    await assert.rejects(h.adapter.observeSpritePosition(), {code: 'unsupported-session'});
    await h.step(); assert.equal(h.counter.reads, 0);
  }, {countReads: true, start: {launch: 'load'}});
  await withFake(frameOf(spriteEdit(176, 126)), async h => { await assert.rejects(h.adapter.observeSpritePosition(), {code: 'late'}); }, {readyFrames: 301});
  await withFake(frameOf(spriteEdit(176, 126)), async h => {
    const background = h.observe(); await assert.rejects(h.adapter.observeSpritePosition(), {code: 'busy'});
    await h.step(); assert.ok((await background).value);
    const sprite = watchSprite(h); await assert.rejects(h.adapter.observeBackgroundColor(), {code: 'busy'}); await assert.rejects(h.adapter.observeSpritePosition(), {code: 'busy'});
    await h.step(2); assert.ok((await sprite).value);
  });
});
test('fake worker: ordinary frames never scan; one armed request scans only its own frames, with no new message, timer or status field', async () => {
  await withFake(frameOf(spriteEdit(176, 126)), async h => {
    await h.step(3); assert.equal(h.counter.reads, 0);
    const keys = Object.keys(h.adapter.status).sort(), messages = h.posted.length, timers = h.timers.created;
    const pending = watchSprite(h); await h.step(2); assert.ok((await pending).value);
    assert.ok(h.counter.reads > 0);
    assert.deepEqual(h.posted.slice(messages), ['frame', 'frame'], 'only the ordinary frame requests were posted');
    assert.equal(h.timers.created - timers, 2, 'only the ordinary per-frame watchdogs');
    assert.deepEqual(Object.keys(h.adapter.status).sort(), keys, 'status gains no field');
    const reads = h.counter.reads; await h.step(3); assert.equal(h.counter.reads, reads, 'no scan after the request settles');
    assert.ok((await observeOnce(h)).value, 'the slot is free for the background observation again');
  }, {countReads: true});
});
test('the sprite code reads no lesson constant, source text, register or fixed colour', async () => {
  const text = await readFile(new URL('../src/emulators/browser-c64.js', import.meta.url), 'utf8');
  const start = text.indexOf('function locateSprite('), end = text.indexOf('export function createBrowserC64Adapter(');
  assert.ok(start > 0 && end > start);
  const code = text.slice(start, end).split('\n').filter(line => !line.trim().startsWith('//')).join('\n');
  assert.doesNotMatch(code, /START_X|START_Y|firefly|\$D0|0xD0|\b(160|192|32)\b|palette|lesson/i);
});

test('fake worker: explicit firmware:null (as the room passes it) and an omitted value are supported, with and without launch run', async () => {
  for (const start of [{firmware: null}, {firmware: null, launch: 'run'}, {firmware: undefined}, {launch: 'auto', firmware: null}])
    await withFake(lattice(), async h => { const {value, error} = await observeOnce(h); assert.ok(value, `${JSON.stringify(start)}: ${error?.message}`); }, {start});
});
