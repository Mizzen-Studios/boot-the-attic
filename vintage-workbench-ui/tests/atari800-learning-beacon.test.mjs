// Opt-in real rendered beacon measurement for the Atari 800 "atari-position" lesson.
//
// Evidence classes, kept separate by test-name prefix:
//   real:     real WASM ca65/ld65 compilation in the production compiler Worker, execution in the production runtime
//             Worker (hosted by Node, so NOT browser/visual/device evidence), driven through the production adapter.
//   mutated:  the pure locator applied to a copy of a genuine rendered frame with one deliberate defect.
//   fake:     deterministic scripted-Worker replies. They prove adapter gating, bounds and cancellation only, never
//             emulation behaviour.
// No live-account, Kiro or browser evidence is claimed here.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {Worker} from 'node:worker_threads';
import {compileAtari800} from '../src/compilers/browser-atari800-compiler.js';
import {createBrowserAtari800Adapter, locateAtari800Beacon, ATARI800_BEACON_SAMPLE_LIMIT as LIMIT,
  ATARI800_BEACON_EARLY_FRAMES as EARLY} from '../src/emulators/browser-atari800.js';
import {ATARI800_WIDTH as WIDTH, ATARI800_HEIGHT as HEIGHT, ATARI800_FRAMERATE} from '../src/emulators/atari800-format.mjs';
import {lessonById, lessonVariant} from '../src/learning-catalog.mjs';

const hash = bytes => createHash('sha256').update(bytes).digest('hex');
const once = make => { let promise; return () => promise ||= make(); };
async function within(promise, label, ms = 60000) {
  let timer;
  try { return await Promise.race([promise, new Promise((_, reject) => { timer = setTimeout(() => reject(new Error(`${label} timed out`)), ms); })]); }
  finally { clearTimeout(timer); }
}

// ---- Canonical source and the one lesson edit -----------------------------------------------------------------
const source = (await readFile(new URL('../src/examples/beacon-pond.asm', import.meta.url), 'utf8')).replace(/\r\n/g, '\n');
const EDIT_FROM = 'lda #20\n  sta xpos\n  lda #48\n  sta ypos\n  jsr locate';
const EDIT_TO = 'lda #24\n  sta xpos\n  lda #48\n  sta ypos\n  jsr locate';
const editedSource = source.replace(EDIT_FROM, () => EDIT_TO);
const WARM = 24; // Frames run before arming. The existing Worker test shows the beacon is painted by frame 12.
// Frames stepped after arming: the request examines at most LIMIT painted frames, so this settles it either way.
const STEPS = LIMIT;
// Native frames 1 and 2 of a fresh run are transitional; scanning starts at frame 3 (measured in a real Chrome run).
const FIRST_SCAN_FRAME = 3, COLD_STEPS = FIRST_SCAN_FRAME - 1 + LIMIT;

class CompilerWorker {
  constructor() {
    this.worker = new Worker(new URL('./fixtures/atari800-compiler-worker.mjs', import.meta.url));
    this.worker.on('message', data => this.onmessage?.({data}));
    this.worker.on('error', error => this.onerror?.({message: error.message, preventDefault() {}}));
  }
  postMessage(message) { this.worker.postMessage(message); }
  terminate() { return this.worker.terminate(); }
}
const compiled = once(async () => {
  const prior = globalThis.Worker; globalThis.Worker = CompilerWorker;
  try { return {original: await compileAtari800(source), edited: await compileAtari800(editedSource)}; }
  finally { globalThis.Worker = prior; }
});

// ---- Adapter harness: manual animation frames, no real timers, no canvas readback ----------------------------------
class RuntimeWorker {
  constructor(log) {
    this.sent = []; this.closed = null; this.onmessage = this.onerror = this.onmessageerror = null;
    this.worker = new Worker(new URL('./fixtures/atari800-node-worker.mjs', import.meta.url));
    this.worker.on('message', data => {
      if (data?.type === 'frame') { log.hashes.push(hash(data.rgba)); log.last = {frames: data.frames, rgba: new Uint8ClampedArray(data.rgba)}; }
      this.onmessage?.({data});
    });
    this.worker.on('error', error => this.onerror?.({message: error.message, preventDefault() {}}));
    this.worker.on('messageerror', () => this.onmessageerror?.());
  }
  postMessage(message, transfer) { this.sent.push(message?.type); this.worker.postMessage(message, transfer); }
  terminate() { this.closed ||= this.worker.terminate(); return this.closed; }
}
class FakeRuntimeWorker {
  constructor(frameFor) { this.frameFor = frameFor; this.sent = []; this.count = 0; this.dead = false; this.closed = Promise.resolve(); this.onmessage = null; }
  postMessage(message) {
    this.sent.push(message?.type);
    setImmediate(() => { const reply = this.dead ? null : this.reply(message); if (reply) this.onmessage?.({data: reply}); });
  }
  reply(message) {
    if (message.type === 'load') return {type: 'ready', disk: null, playStateSupported: false};
    if (message.type === 'warmReset') return {type: 'warmResetDone', id: message.id, playStateSupported: false};
    if (message.type !== 'frame') return null;
    this.count += message.count;
    return {type: 'frame', id: message.id, frames: this.count, rgba: this.frameFor(this.count), audio: new Float32Array(0), sampleRate: 44100, playStateSupported: false};
  }
  terminate() { this.dead = true; }
}
function harness(createWorker, {createCanvas} = {}) {
  const h = {raf: null, rafCalls: 0, timers: 0, now: 0, painted: null, paints: 0, frames: 0, readbacks: 0, waiter: null, workers: []};
  const context = {
    createImageData: (width, height) => ({width, height, data: new Uint8ClampedArray(width * height * 4)}),
    putImageData(image) { h.painted = new Uint8ClampedArray(image.data); h.paints++; },
    getImageData() { h.readbacks++; throw new Error('canvas readback is not allowed'); },
  };
  h.adapter = createBrowserAtari800Adapter({
    workerFactory: () => { const worker = createWorker(); h.workers.push(worker); return worker; },
    createCanvas: createCanvas ? () => createCanvas(context) : () => ({width: 0, height: 0, getContext: () => context}),
    requestFrame: callback => { h.raf = callback; return ++h.rafCalls; },
    cancelFrame: () => { h.raf = null; },
    setTimer: () => ++h.timers, clearTimer: () => {},
    onFrame: () => { h.frames++; const waiter = h.waiter; h.waiter = null; waiter?.(); },
  });
  h.step = async () => {
    const callback = h.raf;
    assert.ok(callback, 'the adapter must already have a scheduled animation frame');
    h.raf = null; h.now += 1000 / ATARI800_FRAMERATE;
    const painted = new Promise(resolve => { h.waiter = resolve; });
    callback(h.now);
    await within(painted, 'adapter frame');
  };
  h.counters = () => ({raf: h.rafCalls, timers: h.timers, workers: h.workers.length, sent: h.workers.map(worker => worker.sent.length)});
  h.close = async () => { await h.adapter.stop(); await Promise.all(h.workers.map(worker => worker.closed)); };
  return h;
}
const watch = (h, promise) => {
  const state = {done: false, ok: null, value: null, at: null};
  state.promise = promise.then(value => Object.assign(state, {done: true, ok: true, value, at: h.frames}),
    error => Object.assign(state, {done: true, ok: false, value: error, at: h.frames}));
  return state;
};

// One real run: start the production Worker, step `total` frames, optionally arm the request before step `armAt`.
async function runReal(program, {armAt = null, total}) {
  const log = {hashes: [], last: null}, h = harness(() => new RuntimeWorker(log));
  let armed = null, snapshot = null, quiet = null;
  try {
    await within(h.adapter.start({program: program.slice(), filename: 'BEACON.XEX'}), 'adapter start');
    for (let i = 0; i < total; i++) {
      if (i === armAt) {
        const before = h.counters();
        armed = h.adapter.observeBeaconPosition().then(value => {
          snapshot = {paint: new Uint8ClampedArray(h.painted), workerFrame: log.last};
          return {ok: true, value, at: h.frames};
        }, error => ({ok: false, value: error, at: h.frames}));
        quiet = JSON.stringify(before) === JSON.stringify(h.counters());
      }
      await h.step();
    }
    const outcome = armed ? await within(armed, 'beacon observation') : null;
    return {outcome, snapshot, quiet, hashes: log.hashes, sent: h.workers[0].sent, rafCalls: h.rafCalls, timers: h.timers, paints: h.paints,
      readbacks: h.readbacks, workers: h.workers.length, status: h.adapter.status, finalPaint: h.painted};
  } finally { await h.close(); }
}
const originalRun = once(async () => runReal((await compiled()).original.program, {armAt: WARM, total: WARM + STEPS}));
const editedRun = once(async () => runReal((await compiled()).edited.program, {armAt: WARM, total: WARM + STEPS}));
const controlRun = once(async () => runReal((await compiled()).original.program, {total: WARM + STEPS}));
const coldOriginalRun = once(async () => runReal((await compiled()).original.program, {armAt: 0, total: COLD_STEPS}));
const coldEditedRun = once(async () => runReal((await compiled()).edited.program, {armAt: 0, total: COLD_STEPS}));

// ---- Pixel helpers --------------------------------------------------------------------------------------------
const getPixel = (rgba, x, y) => { const i = (y * WIDTH + x) * 4; return rgba[i] << 16 | rgba[i + 1] << 8 | rgba[i + 2]; };
const setPixel = (rgba, x, y, color) => { const i = (y * WIDTH + x) * 4; rgba[i] = color >> 16 & 255; rgba[i + 1] = color >> 8 & 255; rgba[i + 2] = color & 255; rgba[i + 3] = 255; };
const fill = (rgba, x0, x1, y, color) => { for (let x = x0; x <= x1; x++) setPixel(rgba, x, y, color); };
const solid = color => { const rgba = new Uint8ClampedArray(WIDTH * HEIGHT * 4); for (let y = 0; y < HEIGHT; y++) fill(rgba, 0, WIDTH - 1, y, color); return rgba; };
const UNRELATED = 0x123456;
// The invariant side border the core paints: one uniform non-background colour over every row of both edge columns.
// Returns the first and last column outside it, or null when the edges do not show such a border.
const sideBorder = (rgba, background) => {
  const uniform = x => { const color = getPixel(rgba, x, 0); for (let y = 1; y < HEIGHT; y++) if (getPixel(rgba, x, y) !== color) return null; return color; };
  const color = uniform(0);
  if (color === null || color === background || uniform(WIDTH - 1) !== color) return null;
  let lo = 0, hi = WIDTH - 1;
  while (uniform(lo) === color) lo++;
  while (uniform(hi) === color) hi--;
  return {color, lo, hi};
};
const sceneOf = once(async () => {
  const {outcome, snapshot} = await originalRun();
  return {base: snapshot.paint, found: outcome.value, blank: solid(outcome.value.colors.background)};
});

function verifyBeacon(run, column, armedAt = WARM) {
  assert.equal(run.outcome?.ok, true, `observation must resolve, got ${run.outcome?.value?.code}: ${run.outcome?.value?.message}`);
  const r = run.outcome.value, s = run.snapshot, {left, right} = r.playfield, {beacon, band, background} = r.colors, wide = 4 * r.scale;
  assert.ok(Object.isFrozen(r));
  // Geometry is measured from the pixels: an integer scale, a 160-pixel playfield, and a border on both sides.
  assert.ok(Number.isInteger(r.scale) && r.scale >= 1);
  assert.equal(r.playfield.width, 160 * r.scale);
  assert.ok(left >= 1 && right <= WIDTH - 2, 'border is visible on both sides of the playfield');
  assert.equal(getPixel(s.paint, left - 1, r.frameY), background);
  assert.equal(getPixel(s.paint, right + 1, r.frameY), background);
  assert.equal(r.column, column);
  assert.equal(r.x, column * 4);
  assert.equal(r.frameX, left + r.x * r.scale);
  assert.equal(r.width, WIDTH); assert.equal(r.height, HEIGHT); assert.equal(r.generation, 1);
  // The first recognisable painted frame after arming, within the sample limit; the count is measured, not assumed.
  // Native frames below FIRST_SCAN_FRAME are never scanned or counted, so a cold start begins counting at frame 3.
  assert.ok(Number.isInteger(r.attempts) && r.attempts >= 1 && r.attempts <= LIMIT, `attempts ${r.attempts} outside 1..${LIMIT}`);
  assert.equal(r.frame, Math.max(armedAt, FIRST_SCAN_FRAME - 1) + r.attempts);
  assert.ok(r.frame >= FIRST_SCAN_FRAME);
  assert.equal(run.outcome.at, r.frame);
  // The sample is the very frame the production Worker returned and the adapter painted.
  assert.equal(s.workerFrame.frames, r.frame);
  assert.equal(hash(s.paint), hash(s.workerFrame.rgba));
  // Independent oracle: the beacon colour exists only in one row, exactly one packed byte wide.
  let lit = 0;
  for (let y = 0; y < HEIGHT; y++) for (let x = 0; x < WIDTH; x++) if (getPixel(s.paint, x, y) === beacon) {
    lit++; assert.equal(y, r.frameY); assert.ok(x >= r.frameX && x < r.frameX + wide);
  }
  assert.equal(lit, wide);
  assert.notEqual(beacon, band); assert.notEqual(beacon, background); assert.notEqual(band, background);
  for (let x = r.frameX - 1; x <= r.frameX + wide; x++) if (x < r.frameX || x >= r.frameX + wide) {
    assert.equal(getPixel(s.paint, x, r.frameY), band);
  }
  assert.equal(run.quiet, true, 'arming must not post messages, schedule frames or arm timers');
  assert.equal(run.readbacks, 0);
}

// ---- real: canonical sources and production Workers -----------------------------------------------------------
test('real: the lesson edit changes only the startup LDA #20 operand, in source and in the compiled XEX', {timeout: 120000}, async () => {
  const lesson = lessonById('atari-position');
  assert.ok(lesson);
  assert.equal(lesson.from, EDIT_FROM);
  assert.equal(lesson.to, EDIT_TO);
  assert.equal(source.split(EDIT_FROM).length, 2, 'the startup block is unique');
  assert.equal(lessonVariant(lesson, source), editedSource);
  const before = source.split('\n'), after = editedSource.split('\n');
  assert.equal(before.length, after.length);
  const lines = before.flatMap((line, index) => line === after[index] ? [] : [index]);
  assert.equal(lines.length, 1);
  assert.deepEqual([before[lines[0]].trim(), after[lines[0]].trim()], ['lda #20', 'lda #24']);
  const {original, edited} = await compiled();
  assert.equal(original.program.length, edited.program.length);
  const bytes = [...original.program].flatMap((value, index) => value === edited.program[index] ? [] : [index]);
  assert.equal(bytes.length, 1);
  assert.deepEqual([original.program[bytes[0]], edited.program[bytes[0]]], [20, 24]);
});

test('real: original XEX shows one measured beacon at byte column 20', {timeout: 180000}, async () => {
  verifyBeacon(await originalRun(), 20);
});

test('real: edited XEX moves the beacon exactly +16 native pixels and nothing else', {timeout: 180000}, async () => {
  const original = await originalRun(), edited = await editedRun();
  verifyBeacon(edited, 24);
  const a = original.outcome.value, b = edited.outcome.value, wide = 4 * a.scale;
  assert.equal(b.x - a.x, 16);
  assert.equal(b.column - a.column, 4);
  assert.equal(b.frameX - a.frameX, 16 * a.scale);
  assert.equal(b.scale, a.scale);
  assert.deepEqual(b.playfield, a.playfield);
  assert.deepEqual(b.colors, a.colors);
  assert.equal(b.frameY, a.frameY);
  assert.equal(b.frame, a.frame);
  // Pixel-level proof of the geometry: the two frames differ only in the old and the new beacon spans.
  const first = original.snapshot.paint, second = edited.snapshot.paint, differing = [];
  for (let y = 0; y < HEIGHT; y++) for (let x = 0; x < WIDTH; x++) if (getPixel(first, x, y) !== getPixel(second, x, y)) differing.push([x, y]);
  const expected = [];
  for (const start of [a.frameX, b.frameX]) for (let x = start; x < start + wide; x++) expected.push([x, a.frameY]);
  assert.deepEqual(differing, expected.sort((p, q) => p[0] - q[0]));
});

test('real: arming leaves the ordinary running path unchanged', {timeout: 180000}, async () => {
  const armed = await originalRun(), control = await controlRun();
  assert.deepEqual(armed.hashes, control.hashes);
  assert.deepEqual(armed.sent, control.sent);
  assert.ok(armed.sent.every(type => type === 'load' || type === 'frame'), `unexpected worker messages: ${armed.sent}`);
  assert.equal(armed.workers, 1);
  assert.equal(armed.rafCalls, control.rafCalls);
  assert.equal(armed.timers, control.timers);
  assert.equal(armed.paints, control.paints);
  assert.equal(hash(armed.finalPaint), hash(control.finalPaint));
  assert.equal(armed.status.state, 'running');
  assert.deepEqual(Object.keys(armed.status).sort(), Object.keys(control.status).sort());
  assert.equal(armed.readbacks, 0);
});

test('real: cold start armed right after adapter.start observes original and edited, skipping transitional frames 1 and 2', {timeout: 180000}, async () => {
  const original = await coldOriginalRun(), edited = await coldEditedRun();
  // Both runs must observe successfully: a fail-closed outcome is a failure here, not an accepted alternative.
  verifyBeacon(original, 20, 0);
  verifyBeacon(edited, 24, 0);
  for (const run of [original, edited]) {
    assert.equal(run.status.state, 'running');
    assert.ok(run.sent.every(type => type === 'load' || type === 'frame'), `unexpected worker messages: ${run.sent}`);
    assert.equal(run.workers, 1);
    assert.equal(run.paints, COLD_STEPS);
    assert.ok(run.outcome.value.frame >= FIRST_SCAN_FRAME, 'frames 1 and 2 are never scanned');
  }
  const a = original.outcome.value, b = edited.outcome.value;
  assert.deepEqual([a.x, b.x], [80, 96]);
  assert.deepEqual([a.column, b.column], [20, 24]);
  assert.equal(b.frameX - a.frameX, 16 * a.scale);
  assert.equal(b.scale, a.scale);
  assert.deepEqual(b.playfield, a.playfield);
  assert.equal(b.frameY, a.frameY);
});

// ---- mutated: the pure locator on a genuine frame with one defect ----------------------------------------------
test('mutated: the genuine frame measures identically and is not tied to a palette', {timeout: 180000}, async () => {
  const {base, found} = await sceneOf();
  const again = locateAtari800Beacon(base);
  for (const key of ['x', 'column', 'frameX', 'frameY', 'scale', 'playfield', 'colors']) assert.deepEqual(again[key], found[key], key);
  assert.equal(again.column, 20);
  const recolored = new Uint8ClampedArray(base);
  fill(recolored, found.frameX, found.frameX + 4 * found.scale - 1, found.frameY, UNRELATED);
  const moved = locateAtari800Beacon(recolored);
  assert.equal(moved.colors.beacon, UNRELATED);
  assert.equal(moved.frameX, found.frameX);
});

test('mutated: missing, partial, mis-sized, unaligned or badly framed beacons are not found', {timeout: 180000}, async () => {
  const {base, found: r} = await sceneOf();
  const {frameX: bx, frameY: by, scale} = r, {band, background} = r.colors, wide = 4 * scale, end = bx + wide - 1;
  const mutate = change => { const copy = new Uint8ClampedArray(base); change(copy); return copy; };
  const expectNone = (label, change) => assert.throws(() => locateAtari800Beacon(mutate(change)), {code: 'beacon-not-found'}, label);
  expectNone('beacon erased into the band', f => fill(f, bx, end, by, band));
  expectNone('beacon painted as a background hole', f => fill(f, bx, end, by, background));
  expectNone('one mode-E pixel too narrow', f => fill(f, end - scale + 1, end, by, band));
  expectNone('one mode-E pixel too wide', f => fill(f, end + 1, end + scale, by, r.colors.beacon));
  expectNone('shifted off the byte grid by one mode-E pixel', f => { fill(f, bx, bx + scale - 1, by, band); fill(f, end + 1, end + scale, by, r.colors.beacon); });
  expectNone('row above is not band colour', f => setPixel(f, bx + scale, by - 1, UNRELATED));
  expectNone('row below is not band colour', f => setPixel(f, bx + scale, by + 1, UNRELATED));
  expectNone('left flank is not band colour', f => setPixel(f, bx - 1, by, UNRELATED));
  expectNone('right flank is not band colour', f => setPixel(f, end + 1, by, UNRELATED));
  expectNone('stray pixel breaks the single-band row', f => setPixel(f, bx - 3 * wide, by, UNRELATED));
});

test('mutated: duplicate beacons are ambiguous, never guessed', {timeout: 180000}, async () => {
  const {base, found: r} = await sceneOf(), {frameX: bx, frameY: by} = r, end = bx + 4 * r.scale - 1;
  for (const y of [by - 3, by - 2, by - 1]) assert.equal(getPixel(base, bx, y), r.colors.band, 'the neighbouring rows belong to the same ripple band');
  const twice = new Uint8ClampedArray(base);
  fill(twice, bx, end, by - 2, r.colors.beacon);
  assert.throws(() => locateAtari800Beacon(twice), {code: 'beacon-ambiguous'});
});

test('mutated: viewport and geometry defects are rejected', {timeout: 180000}, async () => {
  const {base, found: r} = await sceneOf(), {left, right} = r.playfield, {background} = r.colors;
  // Playfield pushed against the left frame edge: the border is clipped. Only the active picture moves; the
  // constant side border of the genuine frame is not carried into the middle of the shifted picture.
  const side = sideBorder(base, background);
  assert.ok(side);
  const clipped = solid(background);
  for (let y = 0; y < HEIGHT; y++) for (let x = 0; x + left <= side.hi; x++) setPixel(clipped, x, y, getPixel(base, x + left, y));
  assert.throws(() => locateAtari800Beacon(clipped), {code: 'viewport'});
  // One extra column on every full-width row: no whole number of 160 mode-E pixels.
  const widened = new Uint8ClampedArray(base);
  for (let y = 0; y < HEIGHT; y++) if (getPixel(base, left, y) !== background && getPixel(base, right, y) !== background) setPixel(widened, right + 1, y, getPixel(base, right, y));
  assert.throws(() => locateAtari800Beacon(widened), {code: 'viewport'});
  // A second, different solid extent shows up: the playfield definition is ambiguous. Only the active picture is
  // rewritten; the constant side border of the genuine frame stays exactly as the core painted it.
  const second = new Uint8ClampedArray(base);
  for (let y = 0; y < 6; y++) { fill(second, left, right, y, background); fill(second, left + 8, right - 8, y, UNRELATED); }
  assert.throws(() => locateAtari800Beacon(second), {code: 'viewport'});
});

test('real: the genuine frame has a constant side border that is ignored, and a background-coloured border measures the same', {timeout: 180000}, async () => {
  const {base, found: r} = await sceneOf(), {background} = r.colors;
  const border = sideBorder(base, background);
  assert.ok(border, 'the genuine frame has the same uniform non-background colour in its leftmost and rightmost columns');
  assert.ok(border.lo >= 1 && border.hi <= WIDTH - 2);
  assert.ok(border.lo < r.playfield.left && r.playfield.right < border.hi, 'the border lies outside the measured playfield');
  // The same picture with an honest background-coloured border must not be trimmed and must measure identically.
  const plain = new Uint8ClampedArray(base);
  for (let y = 0; y < HEIGHT; y++) { fill(plain, 0, border.lo - 1, y, background); fill(plain, border.hi + 1, WIDTH - 1, y, background); }
  assert.equal(sideBorder(plain, background), null);
  const same = locateAtari800Beacon(plain);
  for (const key of ['x', 'column', 'frameX', 'frameY', 'scale', 'playfield', 'colors']) assert.deepEqual(same[key], r[key], key);
});

test('mutated: unverifiable or clipped side borders fail closed', {timeout: 180000}, async () => {
  const {base, found: r} = await sceneOf(), {background} = r.colors, {left, right} = r.playfield;
  const border = sideBorder(base, background);
  assert.ok(border);
  const mutate = change => { const copy = new Uint8ClampedArray(base); change(copy); return copy; };
  // Different colours at the two edges: no shared invariant border, so nothing is stripped and nothing is guessed.
  const uneven = mutate(f => { for (let y = 0; y < HEIGHT; y++) fill(f, border.hi + 1, WIDTH - 1, y, UNRELATED); });
  assert.throws(() => locateAtari800Beacon(uneven), {code: 'playfield-not-found'});
  // One stray pixel makes the edge column non-uniform, so it is not an invariant border.
  assert.throws(() => locateAtari800Beacon(mutate(f => setPixel(f, 0, r.frameY + 10, UNRELATED))), {code: 'playfield-not-found'});
  // A playfield pushed against the constant border on either side is clipped, exactly like one against the frame edge.
  const shift = from => mutate(f => {
    for (let y = 0; y < HEIGHT; y++) for (let x = border.lo; x <= border.hi; x++) {
      const source = x + from;
      setPixel(f, x, y, source >= border.lo && source <= border.hi ? getPixel(base, source, y) : background);
    }
  });
  assert.throws(() => locateAtari800Beacon(shift(left - border.lo)), {code: 'viewport'});
  assert.throws(() => locateAtari800Beacon(shift(right - border.hi)), {code: 'viewport'});
});

test('mutated: blank, lone-strip, noisy and malformed frames fail closed', {timeout: 180000}, async () => {
  const {base, found: r, blank} = await sceneOf();
  assert.throws(() => locateAtari800Beacon(blank), {code: 'playfield-not-found'});
  const lone = new Uint8ClampedArray(blank);
  fill(lone, r.frameX, r.frameX + 4 * r.scale - 1, r.frameY, r.colors.beacon);
  assert.throws(() => locateAtari800Beacon(lone), {code: 'playfield-not-found'}, 'a beacon-sized strip without ripple bands is not enough');
  const noise = new Uint8ClampedArray(WIDTH * HEIGHT * 4);
  let seed = 12345;
  for (let y = 0; y < HEIGHT; y++) for (let x = 0; x < WIDTH; x++) { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; setPixel(noise, x, y, seed >>> 8); }
  assert.throws(() => locateAtari800Beacon(noise), {code: 'playfield-not-found'});
  const translucent = new Uint8ClampedArray(base); translucent[3] = 254;
  assert.throws(() => locateAtari800Beacon(translucent), {code: 'invalid-frame'});
  for (const bad of [new Uint8Array(base), base.slice(4), new Uint8ClampedArray(10), null, undefined, 'frame'])
    assert.throws(() => locateAtari800Beacon(bad), {code: 'invalid-frame'});
});

// ---- fake: scripted Worker replies; adapter gating, bounds, cancellation ---------------------------------------
const fakeHarness = (frameFor, options) => harness(() => new FakeRuntimeWorker(frameFor), options);
// The cold-start picture Chrome showed on its first frame: a non-mode-E band 336 pixels wide at x24..359. On a scanned
// frame it is rejected as 'viewport'; on frames 1 and 2 it must be skipped without being scanned or counted.
const transitionalOf = ({colors}) => {
  const rgba = solid(colors.background);
  for (let y = 60; y < 100; y++) fill(rgba, 24, 359, y, colors.band);
  return rgba;
};
const startFake = async (h, options = {}) => {
  const {original} = await compiled();
  await within(h.adapter.start({program: original.program.slice(), filename: 'BEACON.XEX', ...options}), 'fake start');
};

test('fake: transitional frames 1 and 2 are ignored, then a frame without a sample waits for the next existing frames', {timeout: 120000}, async () => {
  const {base, blank, found} = await sceneOf();
  const transitional = transitionalOf(found);
  assert.throws(() => locateAtari800Beacon(transitional), {code: 'viewport'}, 'the transitional frame would be rejected if it were scanned');
  const skipped = FIRST_SCAN_FRAME - 1;
  for (const blanks of [0, LIMIT - 1]) {
    const h = fakeHarness(count => count < FIRST_SCAN_FRAME ? transitional : count < FIRST_SCAN_FRAME + blanks ? blank : base);
    try {
      await startFake(h);
      const before = JSON.stringify(h.counters());
      const pending = watch(h, h.adapter.observeBeaconPosition());
      assert.equal(JSON.stringify(h.counters()), before, 'arming posts nothing, schedules nothing and arms no timer');
      for (let i = 0; i < skipped + blanks; i++) {
        await h.step();
        assert.equal(pending.done, false, `frame ${h.frames} must leave the request waiting`);
      }
      await h.step();
      await pending.promise;
      assert.equal(pending.ok, true, pending.value?.message);
      assert.equal(pending.value.attempts, blanks + 1, 'transitional frames are not counted as attempts');
      assert.equal(pending.value.frame, skipped + blanks + 1);
      assert.equal(pending.at, skipped + blanks + 1);
      await h.step();
      assert.equal(h.adapter.status.state, 'running');
      assert.equal(h.readbacks, 0);
      assert.equal(h.workers.length, 1);
      assert.ok(h.workers[0].sent.every(type => type === 'load' || type === 'frame'));
    } finally { await h.close(); }
  }
});

test('fake: wrong geometry on the first eligible frame is rejected at once, not skipped', {timeout: 120000}, async () => {
  const {found} = await sceneOf();
  const transitional = transitionalOf(found);
  const h = fakeHarness(() => transitional);
  try {
    await startFake(h);
    const pending = watch(h, h.adapter.observeBeaconPosition());
    for (let i = 0; i < FIRST_SCAN_FRAME - 1; i++) { await h.step(); assert.equal(pending.done, false); }
    await h.step(); await pending.promise;
    assert.equal(pending.ok, false);
    assert.equal(pending.value.code, 'viewport');
    assert.equal(pending.at, FIRST_SCAN_FRAME);
    assert.equal(h.adapter.status.state, 'running');
  } finally { await h.close(); }
});

test('fake: the request is spent after the sample limit counted from the first eligible frame', {timeout: 120000}, async () => {
  const {base, blank, found} = await sceneOf();
  const transitional = transitionalOf(found);
  const lastScan = FIRST_SCAN_FRAME - 1 + LIMIT;
  const h = fakeHarness(count => count < FIRST_SCAN_FRAME ? transitional : count <= lastScan ? blank : base);
  try {
    await startFake(h);
    const pending = watch(h, h.adapter.observeBeaconPosition());
    for (let i = 0; i < lastScan; i++) await h.step();
    await pending.promise;
    assert.equal(pending.ok, false);
    assert.equal(pending.value.code, 'playfield-not-found');
    assert.equal(pending.value.attempts, LIMIT);
    assert.equal(pending.at, lastScan, 'no frame beyond the limit is examined');
    await h.step(); // The next frame holds a beacon but the spent request must not resolve.
    assert.equal(pending.ok, false);
    assert.equal(h.adapter.status.state, 'running');
    const fresh = watch(h, h.adapter.observeBeaconPosition());
    await h.step(); await fresh.promise;
    assert.equal(fresh.ok, true);
    assert.equal(fresh.value.frame, lastScan + 2);
    assert.equal(fresh.value.attempts, 1);
  } finally { await h.close(); }
});

test('fake: ambiguous and malformed frames reject at once on the first eligible frame instead of waiting', {timeout: 120000}, async () => {
  const {base, found: r} = await sceneOf();
  const transitional = transitionalOf(r);
  const twice = new Uint8ClampedArray(base);
  fill(twice, r.frameX, r.frameX + 4 * r.scale - 1, r.frameY - 2, r.colors.beacon);
  const translucent = new Uint8ClampedArray(base); translucent[3] = 0;
  for (const [frame, code] of [[twice, 'beacon-ambiguous'], [translucent, 'invalid-frame']]) {
    const h = fakeHarness(count => count < FIRST_SCAN_FRAME ? transitional : frame);
    try {
      await startFake(h);
      const pending = watch(h, h.adapter.observeBeaconPosition());
      for (let i = 0; i < FIRST_SCAN_FRAME - 1; i++) { await h.step(); assert.equal(pending.done, false); }
      await h.step(); await pending.promise;
      assert.equal(pending.ok, false);
      assert.equal(pending.value.code, code);
      assert.equal(pending.at, FIRST_SCAN_FRAME);
      assert.equal(h.adapter.status.state, 'running');
    } finally { await h.close(); }
  }
});

test('fake: key input, warm reset and pause make a pending or later request fail closed', {timeout: 120000}, async () => {
  const {base, blank} = await sceneOf();
  // Key press while pending.
  let h = fakeHarness(() => blank);
  try {
    await startFake(h);
    const pending = watch(h, h.adapter.observeBeaconPosition());
    assert.equal(h.adapter.key('ArrowRight', true), true);
    await pending.promise;
    assert.equal(pending.value.code, 'stale');
    await assert.rejects(h.adapter.observeBeaconPosition(), {code: 'stale'});
    assert.equal(h.adapter.key('ArrowRight', false), true);
    await assert.rejects(h.adapter.observeBeaconPosition(), {code: 'stale'}, 'the run stays stale after the key is released');
  } finally { await h.close(); }
  // Warm reset while pending, with a beacon frame already available afterwards.
  h = fakeHarness(() => base);
  try {
    await startFake(h);
    const pending = watch(h, h.adapter.observeBeaconPosition());
    assert.equal(await within(h.adapter.warmReset(), 'warm reset'), true);
    await pending.promise;
    assert.equal(pending.value.code, 'stale');
    await assert.rejects(h.adapter.observeBeaconPosition(), {code: 'stale'});
  } finally { await h.close(); }
  // Pause while pending.
  h = fakeHarness(() => blank);
  try {
    await startFake(h);
    const pending = watch(h, h.adapter.observeBeaconPosition());
    h.adapter.pause(true);
    await pending.promise;
    assert.equal(pending.value.code, 'not-running');
    await assert.rejects(h.adapter.observeBeaconPosition(), {code: 'not-running'});
  } finally { await h.close(); }
});

test('fake: stop and restart cancel a pending request and never reuse a stale run', {timeout: 120000}, async () => {
  const {base, blank} = await sceneOf();
  const h = fakeHarness(count => count > FIRST_SCAN_FRAME ? base : blank);
  try {
    await startFake(h);
    const first = watch(h, h.adapter.observeBeaconPosition());
    await startFake(h); // New run: generation 2, old Worker terminated.
    await first.promise;
    assert.equal(first.value.code, 'cancelled');
    assert.equal(h.workers.length, 2);
    const second = watch(h, h.adapter.observeBeaconPosition());
    for (let i = 0; i <= FIRST_SCAN_FRAME; i++) await h.step(); // Frame 3 is blank and waits; frame 4 shows the beacon.
    await second.promise;
    assert.equal(second.ok, true, second.value?.message);
    assert.equal(second.value.generation, 2);
    assert.equal(second.value.frame, FIRST_SCAN_FRAME + 1);
    assert.equal(second.value.attempts, 2);
    const third = watch(h, h.adapter.observeBeaconPosition());
    await h.adapter.stop();
    await third.promise;
    assert.equal(third.value.code, 'cancelled');
    await assert.rejects(h.adapter.observeBeaconPosition(), {code: 'not-running'});
  } finally { await h.close(); }
});

test('fake: only plain native XEX runs are supported and the request is single and early', {timeout: 120000}, async () => {
  const {base} = await sceneOf();
  // No program (replacement BASIC) and XEX with BASIC enabled.
  for (const options of [{program: undefined, filename: undefined}, {basicEnabled: true}]) {
    const h = fakeHarness(() => base);
    try {
      await startFake(h, options);
      await assert.rejects(h.adapter.observeBeaconPosition(), {code: 'unsupported'});
    } finally { await h.close(); }
  }
  // Busy, then late. Arming at the last early frame is allowed; the next painted frame is too late even with a beacon.
  const dark = solid(0);
  const h = fakeHarness(count => count > EARLY ? base : dark);
  try {
    await startFake(h);
    for (let i = 0; i < EARLY; i++) await h.step();
    const pending = watch(h, h.adapter.observeBeaconPosition());
    await assert.rejects(h.adapter.observeBeaconPosition(), {code: 'busy'});
    await h.step(); await pending.promise;
    assert.equal(pending.value.code, 'late');
    await assert.rejects(h.adapter.observeBeaconPosition(), {code: 'late'});
    assert.equal(h.adapter.status.state, 'running');
  } finally { await h.close(); }
});

test('fake: a viewport that is not the native frame size is rejected', {timeout: 120000}, async () => {
  const {base} = await sceneOf();
  const h = fakeHarness(() => base, {createCanvas: context => {
    const canvas = {height: 0, getContext: () => context};
    Object.defineProperty(canvas, 'width', {get: () => WIDTH - 64, set() {}});
    return canvas;
  }});
  try {
    await startFake(h);
    const pending = watch(h, h.adapter.observeBeaconPosition());
    await h.step(); await pending.promise;
    assert.equal(pending.value.code, 'viewport');
  } finally { await h.close(); }
});
