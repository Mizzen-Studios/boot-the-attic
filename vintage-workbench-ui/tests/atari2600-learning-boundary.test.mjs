// Regression test for the Atari 2600 "invisible right edge" learning lesson.
//
// The bundled signal-garden.asm already clamps the lantern in Inputs: while Right is held, `cmp #142 / bcs Left`
// stops `inc xpos`. The lesson edits that one literal (`cmp #142` -> `cmp #110`), so the lantern must stop earlier.
//
// What is real here: genuine ca65/ld65 WASM compiles of the exact bundled source and of the one-literal edit, run
// on the production browser-atari2600-worker.js / 6502.ts core in a Node Worker, with real controller input.
// What is not: the canvas is a pixel-capturing test double, so this is NOT browser, WebGL or device evidence.
// No fake worker responses are used. Nothing here reads the product's lesson catalog or UI text.
//
// The lantern column is measured from painted pixels only (an 8 x 8 shape of one colour). The TIA may draw the
// player at a constant offset from the logical xpos, so every claim is about displacement from the same build's
// own idle frame, never about an absolute column.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {Worker} from 'node:worker_threads';
import {compileAtari2600InWorker} from '../src/compilers/atari2600-compiler-core.mjs';
import {createBrowserAtari2600Adapter} from '../src/emulators/browser-atari2600.js';
import {ATARI2600_FRAMERATE} from '../src/emulators/atari2600-format.mjs';

const W = 160, H = 192;
const LANTERN_ROWS = [0b00111100, 0b01100110, 0b11111111, 0b11011011, 0b11011011, 0b11111111, 0b01100110, 0b00111100];
const LIT_PIXELS = LANTERN_ROWS.reduce((sum, row) => sum + row.toString(2).replaceAll('0', '').length, 0);
const ORIGINAL_CLAMP = 142, EDITED_CLAMP = 110;
const START_X = 64;
const hash = bytes => createHash('sha256').update(bytes).digest('hex');

const source = await readFile(new URL('../src/examples/signal-garden.asm', import.meta.url), 'utf8');
const wasmBinary = {};
for (const name of ['ca65', 'ld65']) wasmBinary[name] = await readFile(new URL(`../src/vendor/cc65/${name}.wasm`, import.meta.url));

const count = (text, fragment) => text.split(fragment).length - 1;
const editedSource = source.replace(`cmp #${ORIGINAL_CLAMP}`, `cmp #${EDITED_CLAMP}`);
let builds = null;
const compiled = () => builds ??= (async () => ({
  original: await compileAtari2600InWorker(source, {wasmBinary}),
  edited: await compileAtari2600InWorker(editedSource, {wasmBinary}),
}))();

// Same real-Worker harness as the other Atari 2600 tests: one animation tick is one emulated frame.
function player() {
  let callback = null, pixels = null, time = 0, frameDone = null, frameError = null;
  const exits = [];
  const adapter = createBrowserAtari2600Adapter({
    workerFactory() {
      const worker = new Worker(new URL('./fixtures/atari2600-node-worker.mjs', import.meta.url));
      const bridge = {postMessage: (message, transfer) => worker.postMessage(message, transfer), terminate: () => worker.terminate()};
      worker.on('message', data => bridge.onmessage?.({data}));
      worker.on('error', error => bridge.onerror?.({message: error.message, preventDefault() {}}));
      exits.push(new Promise(resolve => worker.once('exit', resolve))); return bridge;
    },
    requestFrame: cb => { assert.equal(callback, null, 'at most one RAF'); callback = cb; return 1; },
    cancelFrame: () => { callback = null; },
    createCanvas: () => ({getContext: () => ({
      createImageData: () => ({data: new Uint8ClampedArray(W * H * 4)}),
      putImageData(image) { pixels = image.data.slice(); },
    })}),
    onFrame() { frameDone?.(); },
    onStatus(status) { if (status.state === 'error') frameError?.(new Error(status.error)); },
  });
  return {adapter, get pixels() { return pixels; },
    async step(n = 1) {
      for (let i = 0; i < n; i++) {
        assert.ok(callback, `RAF exists in ${adapter.status.state}`); const cb = callback; callback = null;
        await new Promise((resolve, reject) => {
          const timeout = setTimeout(() => reject(new Error('No actual Atari 2600 frame arrived.')), 6000);
          frameDone = () => { clearTimeout(timeout); frameDone = frameError = null; resolve(); };
          frameError = error => { clearTimeout(timeout); frameDone = frameError = null; reject(error); };
          cb(time); time += 1000 / ATARI2600_FRAMERATE;
        });
      }
    },
    async stop() { await adapter.stop(); await Promise.all(exits); assert.equal(callback, null); },
  };
}

// Finds the lantern purely from painted pixels: the one colour with exactly the lantern's lit-pixel count whose
// pixels form the 8 x 8 lantern bitmap. Background, playfield and any blanking cannot satisfy all of that.
function lantern(rgba) {
  assert.equal(rgba.length, W * H * 4);
  const groups = new Map();
  for (let i = 0; i < W * H; i++) {
    const key = rgba[i * 4] << 16 | rgba[i * 4 + 1] << 8 | rgba[i * 4 + 2], x = i % W, y = Math.floor(i / W);
    let group = groups.get(key);
    if (!group) groups.set(key, group = {count: 0, left: W, right: -1, top: H, bottom: -1});
    group.count++; group.left = Math.min(group.left, x); group.right = Math.max(group.right, x);
    group.top = Math.min(group.top, y); group.bottom = Math.max(group.bottom, y);
  }
  const at = (x, y) => rgba[(y * W + x) * 4] << 16 | rgba[(y * W + x) * 4 + 1] << 8 | rgba[(y * W + x) * 4 + 2];
  const found = [];
  for (const [key, group] of groups) {
    if (group.count !== LIT_PIXELS || group.right - group.left !== 7 || group.bottom - group.top !== 7) continue;
    let shape = true;
    for (let row = 0; row < 8; row++) for (let column = 0; column < 8; column++)
      if ((at(group.left + column, group.top + row) === key) !== Boolean(LANTERN_ROWS[row] >> (7 - column) & 1)) shape = false;
    if (shape) found.push({x: group.left, y: group.top});
  }
  assert.equal(found.length, 1, `exactly one lantern in the painted frame, found ${found.length}`);
  return found[0];
}
// Pixels that differ outside both lantern boxes. A drawn wall or any other new object would show up here.
function changedOutside(a, boxA, b, boxB) {
  const inside = (box, x, y) => x >= box.x && x < box.x + 8 && y >= box.y && y < box.y + 8;
  let changed = 0;
  for (let i = 0; i < W * H; i++) {
    const x = i % W, y = Math.floor(i / W);
    if (inside(boxA, x, y) || inside(boxB, x, y)) continue;
    if (a[i * 4] !== b[i * 4] || a[i * 4 + 1] !== b[i * 4 + 1] || a[i * 4 + 2] !== b[i * 4 + 2]) changed++;
  }
  return changed;
}

const HOLD_FRAMES = 110, EXTRA_FRAMES = 30, RETREAT_FRAMES = 16, RETURN_FRAMES = 40;
// Plays one build: idle, hold Right (saturating), keep holding, then Left, then Right again.
async function drive(program, filename) {
  const p = player();
  try {
    await p.adapter.start({program, filename});
    await p.step(30);
    const idle = p.pixels.slice(), start = lantern(idle);
    await p.step(6);
    assert.equal(hash(p.pixels), hash(idle), 'idle frames stay still without input');

    assert.equal(p.adapter.key('ArrowRight', true), true);
    const xs = [];
    for (let i = 0; i < HOLD_FRAMES; i++) { await p.step(1); xs.push(lantern(p.pixels).x); }
    const plateau = p.pixels.slice(), plateauBox = lantern(plateau);
    await p.step(EXTRA_FRAMES);
    const afterExtra = p.pixels.slice();
    assert.equal(hash(afterExtra), hash(plateau), 'Right still held: the frame no longer changes');

    p.adapter.releaseKeys(); await p.step(2);
    assert.equal(lantern(p.pixels).x, plateauBox.x, 'releasing Right at the edge leaves the lantern there');

    assert.equal(p.adapter.key('ArrowLeft', true), true);
    const retreat = [];
    for (let i = 0; i < RETREAT_FRAMES; i++) { await p.step(1); retreat.push(lantern(p.pixels).x); }
    p.adapter.releaseKeys(); await p.step(2);

    assert.equal(p.adapter.key('ArrowRight', true), true);
    await p.step(RETURN_FRAMES);
    const returned = p.pixels.slice(), returnedBox = lantern(returned);
    p.adapter.releaseKeys();
    return {idle, start, xs, plateau, plateauBox, retreat, returnedBox, returned};
  } finally { await p.stop(); }
}
// First 1-based frame index at which the rendered column reached its final value and never moved again.
const settledAt = xs => { const last = xs.at(-1); let i = xs.length; while (i > 0 && xs[i - 1] === last) i--; return i + 1; };
const within = (actual, expected, tolerance, label) =>
  assert.ok(Math.abs(actual - expected) <= tolerance, `${label}: ${actual}, expected ${expected} +/- ${tolerance}`);

test('real ca65: the right clamp literal is unique and the edit changes exactly one ROM operand byte', {timeout: 120000}, async () => {
  assert.equal(count(source, `cmp #${ORIGINAL_CLAMP}`), 1, 'cmp #142 matches uniquely');
  assert.equal(count(source, `cmp #${EDITED_CLAMP}`), 0, 'cmp #110 is not already present');
  assert.match(source, /^Inputs:\r?\n\s*lda SWCHA\r?\n\s*and #\$80\r?\n\s*bne Left\r?\n\s*lda xpos\r?\n\s*cmp #142\r?\n\s*bcs Left\r?\n\s*inc xpos\r?\n/m,
    'the unedited source already clamps Right inside Inputs');
  assert.equal(count(editedSource, `cmp #${EDITED_CLAMP}`), 1);
  assert.equal(count(editedSource, `cmp #${ORIGINAL_CLAMP}`), 0);
  assert.equal(editedSource.replace(`cmp #${EDITED_CLAMP}`, `cmp #${ORIGINAL_CLAMP}`), source, 'the edit touches nothing else');

  const {original, edited} = await compiled();
  assert.notEqual(original.sourceSha256, edited.sourceSha256);
  assert.notEqual(original.binarySha256, edited.binarySha256);
  assert.equal(edited.program.length, original.program.length);
  const differences = [];
  for (let i = 0; i < original.program.length; i++) if (original.program[i] !== edited.program[i]) differences.push([original.program[i], edited.program[i]]);
  assert.deepEqual(differences, [[ORIGINAL_CLAMP, EDITED_CLAMP]], 'only the compare operand differs in the cartridge');
});

test('real WASM + Worker: the lantern saturates at X 142, the edit makes it stop 32 px earlier, and nothing is drawn there', {timeout: 180000}, async () => {
  const {original, edited} = await compiled();
  const before = await drive(original.program, 'SIGNAL.A26');
  const after = await drive(edited.program, 'SIGNAL-EDITED.A26');

  // The edit is invisible until the lantern reaches the new limit: same idle frame, same movement for 40 frames.
  assert.equal(hash(before.idle), hash(after.idle), 'idle frames are identical before the clamp matters');
  assert.deepEqual(before.start, after.start);
  assert.deepEqual(before.xs.slice(0, 40), after.xs.slice(0, 40), 'both builds move identically before logical X 110');

  for (const [name, run, clamp] of [['original', before, ORIGINAL_CLAMP], ['edited', after, EDITED_CLAMP]]) {
    const travel = clamp - START_X;
    // Movement under right input: the rendered column never goes left and does advance.
    assert.ok(run.xs[0] >= run.start.x, `${name}: first held frame does not move left`);
    for (let i = 1; i < run.xs.length; i++) assert.ok(run.xs[i] >= run.xs[i - 1], `${name}: frame ${i + 1} did not move left`);
    assert.ok(run.xs[9] - run.start.x >= 6, `${name}: ten held frames advance the lantern`);
    // Saturation: the rendered displacement matches the clamp, and it stays there for the rest of the hold.
    within(run.plateauBox.x - run.start.x, travel, 3, `${name} rendered travel to the clamp`);
    assert.equal(run.plateauBox.y, run.start.y, `${name}: moving right does not change the row`);
    within(settledAt(run.xs), travel, 4, `${name} frame at which it settles`);
    assert.ok(run.xs.slice(settledAt(run.xs) - 1).every(x => x === run.plateauBox.x), `${name}: stays saturated`);
    assert.ok(settledAt(run.xs) < HOLD_FRAMES - 10, `${name}: saturated well before the hold ends (${EXTRA_FRAMES} more frames confirm it)`);
    // No wall: apart from the lantern itself, the frame at the stop equals the idle frame.
    assert.equal(changedOutside(run.idle, run.start, run.plateau, run.plateauBox), 0, `${name}: no visible edge object`);
    // Retreat left is allowed from the stop, one step per frame.
    for (let i = 1; i < run.retreat.length; i++) assert.ok(run.retreat[i] <= run.retreat[i - 1], `${name}: retreat frame ${i + 1} did not move right`);
    within(run.plateauBox.x - run.retreat.at(-1), RETREAT_FRAMES, 3, `${name} retreat distance`);
    assert.ok(run.retreat.at(-1) < run.plateauBox.x - 10, `${name}: left input leaves the stop`);
    // Right again returns to exactly the same stop, not beyond it: a clamp, not a wall or a wrap.
    assert.equal(run.returnedBox.x, run.plateauBox.x, `${name}: returns to the same stop`);
    assert.equal(changedOutside(run.plateau, run.plateauBox, run.returned, run.returnedBox), 0);
  }

  // Rendered earlier stop: the edited lantern halts 142 - 110 = 32 logical pixels left of the original stop.
  const gap = before.plateauBox.x - after.plateauBox.x;
  within(gap, ORIGINAL_CLAMP - EDITED_CLAMP, 3, 'edited stop sits left of the original stop');
  assert.ok(after.plateauBox.x < before.plateauBox.x);
  // When the edited lantern has already stopped, the original one is still travelling right.
  const edgeFrame = settledAt(after.xs), later = edgeFrame + 12;
  assert.equal(after.xs[later - 1], after.plateauBox.x, 'edited build is already stopped');
  assert.ok(before.xs[later - 1] > after.xs[later - 1], 'original build has passed the edited stop');
  assert.ok(before.xs[later - 1] > before.xs[edgeFrame - 1], 'original build is still moving');
  assert.ok(settledAt(before.xs) - edgeFrame >= 24, 'the original saturates about 32 frames later');

  console.log(JSON.stringify({
    evidence: 'Real ca65/ld65 WASM compiles and the production 6502.ts Worker; canvas is a pixel-capturing test double. Browser, WebGL, device and audio are UNVERIFIED.',
    originalRomSha256: original.binarySha256, editedRomSha256: edited.binarySha256,
    idleLanternX: before.start.x, originalStopX: before.plateauBox.x, editedStopX: after.plateauBox.x,
    originalSettledFrame: settledAt(before.xs), editedSettledFrame: settledAt(after.xs),
  }, null, 2));
});
