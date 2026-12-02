// Native movement regressions for the "spectrum-cell" and "c64-position" Guided Learning lessons.
//
// Evidence kinds (no fake responses, no browser/WebGL claim anywhere in this file):
//  - Spectrum: the real Z80 core and the production Spectrum Worker, run in Node. The program is the
//    shipped src/examples/spectrum-lights.asm hand-assembled below (this file does not call a Spectrum
//    assembler). A guard test compares the normalised source listing with the listing that was assembled, so
//    any source change fails loudly instead of silently testing different code. The only per-variant input
//    taken from the source is the INK value and the initial LD HL operand.
//  - C64: the production ca65/ld65 WASM compiler, the production C64 Worker, chips WASM and Open ROMs
//    (Node file-fetch and Canvas bridges only), driven through the production adapter.
// No expected RGB value of an emulator is hard-coded. Pixels that belong to the moving object are found by
// comparing against a background or a sprite-disabled control run of the same emulator.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {Worker} from 'node:worker_threads';
import {compileC64InWorker} from '../src/compilers/c64-compiler-core.mjs';
import {createBrowserC64Adapter} from '../src/emulators/browser-c64.js';
import {C64_FRAMERATE} from '../src/emulators/c64-format.mjs';
import {createSpectrumCore} from '../src/emulators/spectrum-core.mjs';
import {makeSpectrumSNA} from '../src/emulators/spectrum-format.mjs';
import {lessonById, lessonVariant} from '../src/learning-catalog.mjs';

// ============================================================================================================
// ZX Spectrum: spectrum-cell (LD HL,$598F -> LD HL,$59AF)
// ============================================================================================================
const SPECTRUM_WIDTH = 320, SPECTRUM_HEIGHT = 240;
const SPECTRUM_WORKER_URL = new URL('./fixtures/spectrum-node-worker.mjs', import.meta.url);
const spectrumSource = await readFile(new URL('../src/examples/spectrum-lights.asm', import.meta.url), 'utf8');

const normalisedListing = text => text.split(/\r?\n/).map(line => line.replace(/;.*$/, '').trim()).filter(Boolean);
// The instruction listing that SPECTRUM_BYTES below was assembled from. {INIT} is the operand of the LD HL that
// directly precedes "loop:"; "INK EQU n" is normalised to n = {INK}.
const ASSEMBLED_LISTING = [
  'INK EQU {INK}', 'ORG $8000', 'DI', 'LD SP,$FF00', 'XOR A', 'OUT ($FE),A',
  'LD HL,$4000', 'LD DE,$4001', 'LD BC,6143', 'LD (HL),255', 'LDIR',
  'LD HL,$5800', 'LD DE,$5801', 'LD BC,767', 'LD (HL),0', 'LDIR',
  'LD HL,{INIT}', 'loop:', 'LD (HL),INK+64', 'LD BC,4000', 'delay:', 'DEC BC', 'LD A,B', 'OR C', 'JR NZ,delay',
  'LD (HL),0', 'IN A,($1F)',
  'BIT 0,A', 'JR Z,left', 'INC L', 'left:',
  'BIT 1,A', 'JR Z,up', 'DEC L', 'up:',
  'BIT 3,A', 'JR Z,down', 'LD DE,32', 'OR A', 'LD DE,$FFE0', 'ADD HL,DE', 'down:',
  'BIT 2,A', 'JR Z,fire', 'LD DE,32', 'ADD HL,DE', 'fire:',
  'AND 16', 'JR Z,black', 'LD A,1', 'black:', 'OUT ($FE),A',
  'LD A,H', 'CP $58', 'JR NC,checkbottom', 'LD H,$5A', 'checkbottom:', 'CP $5B', 'JR C,loop',
  'LD H,$58', 'JP loop',
];
function describeSpectrumSource(text) {
  const lines = normalisedListing(text);
  const loopIndex = lines.indexOf('loop:');
  assert.ok(loopIndex > 0, 'loop: label exists');
  const init = /^LD HL,\$([0-9A-Fa-f]{4})$/.exec(lines[loopIndex - 1]);
  assert.ok(init, `loop: is preceded by LD HL,$xxxx, found ${lines[loopIndex - 1]}`);
  const ink = /^INK EQU (\d)$/.exec(lines[0]);
  assert.ok(ink, `first line is INK EQU n, found ${lines[0]}`);
  const shape = lines.map((line, i) => i === 0 ? 'INK EQU {INK}' : i === loopIndex - 1 ? 'LD HL,{INIT}' : line);
  return {ink: Number(ink[1]), init: parseInt(init[1], 16), shape};
}
// Z80 machine code for ASSEMBLED_LISTING at ORG $8000 (loop = $8024, delay = $8029). Relative offsets are
// checked by hand: JR NZ,delay = $FB; JR Z,left/up = 1; JR Z,down = 8; JR Z,fire = 4; JR Z,black = 2;
// JR NC,checkbottom = 2; JR C,loop = $C1.
function assembleSpectrum(ink, init) {
  return Uint8Array.of(
    0xf3, 0x31, 0x00, 0xff, 0xaf, 0xd3, 0xfe,
    0x21, 0x00, 0x40, 0x11, 0x01, 0x40, 0x01, 0xff, 0x17, 0x36, 0xff, 0xed, 0xb0,
    0x21, 0x00, 0x58, 0x11, 0x01, 0x58, 0x01, 0xff, 0x02, 0x36, 0x00, 0xed, 0xb0,
    0x21, init & 255, init >> 8,
    0x36, ink + 64, 0x01, 0xa0, 0x0f,
    0x0b, 0x78, 0xb1, 0x20, 0xfb,
    0x36, 0x00, 0xdb, 0x1f,
    0xcb, 0x47, 0x28, 0x01, 0x2c,
    0xcb, 0x4f, 0x28, 0x01, 0x2d,
    0xcb, 0x5f, 0x28, 0x08, 0x11, 0x20, 0x00, 0xb7, 0x11, 0xe0, 0xff, 0x19,
    0xcb, 0x57, 0x28, 0x04, 0x11, 0x20, 0x00, 0x19,
    0xe6, 0x10, 0x28, 0x02, 0x3e, 0x01, 0xd3, 0xfe,
    0x7c, 0xfe, 0x58, 0x30, 0x02, 0x26, 0x5a,
    0xfe, 0x5b, 0x38, 0xc1,
    0x26, 0x58, 0xc3, 0x24, 0x80);
}
function spectrumVariants() {
  const lesson = lessonById('spectrum-cell');
  assert.ok(lesson, 'lesson exists');
  assert.equal(lesson.sample, 'spectrum-lights.asm');
  assert.equal(lesson.from, 'LD HL,$598F'); assert.equal(lesson.to, 'LD HL,$59AF');
  const editedSource = lessonVariant(lesson, spectrumSource);
  assert.ok(editedSource, 'the catalog edit applies exactly once to the shipped source');
  assert.equal(editedSource, spectrumSource.replace(lesson.from, lesson.to));
  const build = (label, text) => {
    const {ink, init, shape} = describeSpectrumSource(text);
    assert.deepEqual(shape, ASSEMBLED_LISTING, `${label}: source listing no longer matches the hand-assembled code`);
    return {label, ink, init, sna: makeSpectrumSNA(assembleSpectrum(ink, init))};
  };
  return {original: build('original', spectrumSource), edited: build('edited', editedSource)};
}
const cellOf = address => ({row: (address - 0x5800) >> 5, column: (address - 0x5800) & 31});
// Spectrum bitmap address of pixel line `line` (0-7) of character cell (row, column).
const bitmapAddress = (row, column, line) => {
  const y = row * 8 + line;
  return 0x4000 | ((y & 0xc0) << 5) | ((y & 7) << 8) | ((y & 0x38) << 2) | column;
};
// Frame 3 is the sample point: the fills finish at about 145k T-states (frame 3 spans 139.8k-209.7k) and the first
// cell is only cleared after the 4000 count delay, at about 249k T-states.
const SPECTRUM_SAMPLE_FRAME = 3;

test('spectrum-cell: the catalog edit changes only the initial attribute address, 32 bytes = one row', () => {
  const {original, edited} = spectrumVariants();
  assert.deepEqual([original.init, edited.init], [0x598f, 0x59af]);
  assert.equal(edited.init - original.init, 32);
  assert.equal(original.ink, edited.ink);
  assert.deepEqual(cellOf(original.init), {row: 12, column: 15});
  assert.deepEqual(cellOf(edited.init), {row: 13, column: 15});
  const a = assembleSpectrum(original.ink, original.init), b = assembleSpectrum(edited.ink, edited.init);
  const differing = [...a.keys()].filter(i => a[i] !== b[i]);
  assert.deepEqual(differing, [34], 'only the low byte of the final LD HL operand differs');
  assert.equal(b[34] - a[34], 0x20);
});

test('real core: original and edited programs light different attribute cells over the same solid bitmap', {timeout: 120000}, () => {
  const {original, edited} = spectrumVariants();
  const results = [original, edited].map(variant => {
    const core = createSpectrumCore(variant.sna, {format: 'sna'});
    try {
      for (let i = 0; i < SPECTRUM_SAMPLE_FRAME; i++) core.frame(1);
      const inspected = core.inspect();
      assert.equal(inspected.frames, SPECTRUM_SAMPLE_FRAME);
      return Uint8Array.from(inspected.memory.slice(0x4000, 0x5b00));
    } finally { core.dispose(); }
  });
  const [before, after] = results;
  const at = (memory, address) => memory[address - 0x4000];
  for (const [variant, memory] of [[original, before], [edited, after]]) {
    for (let address = 0x4000; address < 0x5800; address++) assert.equal(at(memory, address), 255, `${variant.label} bitmap ${address.toString(16)}`);
    const lit = [];
    for (let address = 0x5800; address < 0x5b00; address++) if (at(memory, address) !== 0) lit.push(address);
    assert.deepEqual(lit, [variant.init], `${variant.label}: exactly one attribute cell is lit`);
    assert.equal(at(memory, variant.init), variant.ink + 64);
  }
  assert.equal(at(before, 0x59af), 0, 'original leaves the lower cell dark'); assert.equal(at(after, 0x598f), 0, 'edit leaves the upper cell dark');
  // The bitmap bytes under the lit cell are the 8 solid lines of that cell in both builds.
  for (const variant of [original, edited]) {
    const {row, column} = cellOf(variant.init);
    for (let line = 0; line < 8; line++) assert.equal(at(variant === original ? before : after, bitmapAddress(row, column, line)), 255);
  }
});

function spectrumWorker() {
  const worker = new Worker(SPECTRUM_WORKER_URL), queue = [], waiters = [];
  worker.on('message', message => { const waiter = waiters.shift(); if (waiter) waiter.resolve(message); else queue.push(message); });
  worker.on('error', error => { while (waiters.length) waiters.shift().reject(error); });
  const next = () => queue.length ? Promise.resolve(queue.shift()) : new Promise((resolve, reject) => waiters.push({resolve, reject}));
  let id = 0;
  return {
    async load(program) { worker.postMessage({type: 'load', program, format: 'sna'}); const reply = await next(); assert.equal(reply.type, 'ready', reply.error); },
    async frame() {
      worker.postMessage({type: 'frame', id: ++id, count: 1, breakpoints: [], address: 0x4000});
      const reply = await next(); assert.equal(reply.type, 'frame', reply.error); return reply;
    },
    close: () => worker.terminate(),
  };
}
async function spectrumFrame(variant) {
  const w = spectrumWorker();
  try {
    await w.load(variant.sna);
    let reply;
    for (let i = 0; i < SPECTRUM_SAMPLE_FRAME; i++) reply = await w.frame();
    assert.equal(reply.frames, SPECTRUM_SAMPLE_FRAME);
    assert.equal(reply.rgba.length, SPECTRUM_WIDTH * SPECTRUM_HEIGHT * 4);
    return Uint8ClampedArray.from(reply.rgba);
  } finally { await w.close(); }
}
const rgbAt = (data, i) => [data[i * 4], data[i * 4 + 1], data[i * 4 + 2]];
const sameRgb = (a, b) => a[0] === b[0] && a[1] === b[1] && a[2] === b[2];
function boundingBox(indices, width) {
  const box = {x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity, count: indices.length};
  for (const i of indices) {
    const x = i % width, y = Math.floor(i / width);
    box.x0 = Math.min(box.x0, x); box.x1 = Math.max(box.x1, x); box.y0 = Math.min(box.y0, y); box.y1 = Math.max(box.y1, y);
  }
  return {...box, width: box.x1 - box.x0 + 1, height: box.y1 - box.y0 + 1};
}
// The border and every unlit cell are black, so every pixel unlike pixel 0 belongs to the lit square.
function spectrumSquare(data) {
  const background = rgbAt(data, 0), indices = [];
  for (let i = 0; i < SPECTRUM_WIDTH * SPECTRUM_HEIGHT; i++) if (!sameRgb(rgbAt(data, i), background)) indices.push(i);
  assert.ok(indices.length > 0, 'a coloured square is visible in the sampled frame');
  const colours = new Set(indices.map(i => rgbAt(data, i).join(',')));
  assert.equal(colours.size, 1, 'the square is one solid colour (solid bitmap, one attribute)');
  assert.ok(!colours.has(background.join(',')));
  return {...boundingBox(indices, SPECTRUM_WIDTH), indices, colour: [...colours][0], background: background.join(',')};
}

test('real worker: the visible coloured square is 8 pixels lower after the spectrum-cell edit, same column and colour', {timeout: 120000}, async () => {
  const {original, edited} = spectrumVariants();
  const [framesA, framesB] = [await spectrumFrame(original), await spectrumFrame(edited)];
  const a = spectrumSquare(framesA), b = spectrumSquare(framesB);
  assert.deepEqual([a.width, a.height, a.count], [8, 8, 64], 'original square is one solid 8x8 cell');
  assert.deepEqual([b.width, b.height, b.count], [8, 8, 64], 'edited square is one solid 8x8 cell');
  assert.equal(a.colour, b.colour); assert.equal(a.background, b.background);
  assert.equal(b.x0, a.x0, 'same column'); assert.equal(b.y0 - a.y0, 8, 'one attribute row (8 pixels) lower');
  // The screen origin is the same for both (derived from the known cells) and lies inside a plausible border.
  const originX = a.x0 - 15 * 8, originY = a.y0 - 12 * 8;
  assert.ok(originX >= 0 && originX <= 64, `screen origin x ${originX}`); assert.ok(originY >= 0 && originY <= 48, `screen origin y ${originY}`);
  assert.equal(b.x0 - 15 * 8, originX); assert.equal(b.y0 - 13 * 8, originY);
  // Physical swap: each frame has background where the other frame has the square, and the frames differ nowhere else.
  const inA = new Set(a.indices), inB = new Set(b.indices);
  for (const i of inA) assert.ok(!inB.has(i), 'squares do not overlap');
  for (let i = 0; i < SPECTRUM_WIDTH * SPECTRUM_HEIGHT; i++) {
    const differs = !sameRgb(rgbAt(framesA, i), rgbAt(framesB, i));
    assert.equal(differs, inA.has(i) || inB.has(i), `pixel ${i}`);
  }
  console.log(JSON.stringify({
    evidence: 'Real Z80 core + production Spectrum Worker in Node; hand-assembled spectrum-lights.asm guarded by a listing check. Frame 3 pixels. No browser/WebGL claim.',
    lesson: {id: 'spectrum-cell', from: 'LD HL,$598F', to: 'LD HL,$59AF'}, sampleFrame: SPECTRUM_SAMPLE_FRAME,
    original: {x: a.x0, y: a.y0, width: a.width, height: a.height}, edited: {x: b.x0, y: b.y0, width: b.width, height: b.height},
    deltaY: b.y0 - a.y0, deltaX: b.x0 - a.x0,
  }, null, 2));
});

// ============================================================================================================
// Commodore 64: c64-position (START_X = 160 -> START_X = 192)
// ============================================================================================================
const C64_WIDTH = 392, C64_HEIGHT = 272, C64_SAMPLE_FRAMES = 150;
const c64Source = await readFile(new URL('../src/examples/firefly-field.asm', import.meta.url), 'utf8');
const wasmBinary = {};
for (const name of ['ca65', 'ld65']) wasmBinary[name] = await readFile(new URL(`../src/vendor/cc65/${name}.wasm`, import.meta.url));
const buildC64 = text => compileC64InWorker(text, {wasmBinary});

function nodeC64Worker(exits) {
  const worker = new Worker(new URL('./fixtures/c64-node-worker.mjs', import.meta.url));
  const bridge = {postMessage: (message, transfer) => worker.postMessage(message, transfer), terminate: () => worker.terminate()};
  worker.on('message', data => bridge.onmessage?.({data}));
  worker.on('error', error => bridge.onerror?.({message: error.message, preventDefault() {}}));
  exits.push(new Promise(resolve => worker.once('exit', resolve)));
  return bridge;
}
// Runs one production adapter session for exactly `frames` painted frames and returns the last painted frame.
async function renderC64(program, label, frames) {
  const exits = [];
  let callback = null, pixels = null, time = 0, frameDone = null, frameError = null;
  const adapter = createBrowserC64Adapter({
    workerFactory: () => nodeC64Worker(exits),
    requestFrame: cb => { assert.equal(callback, null, 'at most one RAF'); callback = cb; return 1; },
    cancelFrame: () => { callback = null; },
    setTimer: (cb, ms) => setTimeout(cb, ms), clearTimer: id => clearTimeout(id),
    createCanvas: () => ({getContext: () => ({
      createImageData: () => ({data: new Uint8ClampedArray(C64_WIDTH * C64_HEIGHT * 4)}),
      putImageData(image) { pixels = image.data.slice(); },
    })}),
    onFrame() { frameDone?.(); },
    onStatus(status) { if (status.state === 'error') frameError?.(new Error(status.error)); },
  });
  try {
    await adapter.start({program, filename: label, firmware: null});
    for (let i = 0; i < frames; i++) {
      assert.ok(callback, `RAF exists in ${adapter.status.state}`);
      const cb = callback; callback = null;
      await new Promise((resolve, reject) => {
        const timeout = setTimeout(() => reject(new Error(`${label}: no actual C64 frame arrived.`)), 6000);
        frameDone = () => { clearTimeout(timeout); frameDone = frameError = null; resolve(); };
        frameError = error => { clearTimeout(timeout); frameDone = frameError = null; reject(error); };
        cb(time); time += 1000 / C64_FRAMERATE;
      });
    }
    assert.ok(pixels, `${label}: a frame was painted`);
    return {pixels, frames: adapter.status.frames};
  } finally { await adapter.stop(); await Promise.all(exits); }
}
// Sprite 0 bitmap (63 bytes) parsed from the .byte lines between the Firefly: label and ProgramEnd:.
function fireflyShape(text) {
  const start = /^Firefly:\s*$/m.exec(text), end = /^ProgramEnd:/m.exec(text);
  assert.ok(start && end && end.index > start.index, 'Firefly data block exists');
  const bytes = [];
  for (const line of text.slice(start.index + start[0].length, end.index).split(/\r?\n/)) {
    const code = line.replace(/;.*$/, '').trim();
    if (!code.startsWith('.byte')) continue;
    for (const token of code.slice(5).split(/[,\s]+/).filter(Boolean)) bytes.push(token.startsWith('$') ? parseInt(token.slice(1), 16) : Number(token));
  }
  assert.equal(bytes.length, 64, '21 rows x 3 bytes plus one padding byte');
  const points = [];
  for (let row = 0; row < 21; row++) for (let column = 0; column < 24; column++)
    if (bytes[row * 3 + (column >> 3)] >> (7 - (column & 7)) & 1) points.push([column, row]);
  const minColumn = Math.min(...points.map(p => p[0])), minRow = Math.min(...points.map(p => p[1]));
  return points.map(([column, row]) => `${column - minColumn},${row - minRow}`).sort();
}
const diffIndices = (a, b) => {
  const out = [];
  for (let i = 0; i < C64_WIDTH * C64_HEIGHT; i++) if (!sameRgb(rgbAt(a, i), rgbAt(b, i))) out.push(i);
  return out;
};
function sprite(label, framePixels, controlPixels, expectedShape) {
  const indices = diffIndices(framePixels, controlPixels);
  assert.ok(indices.length > 0, `${label}: the sprite is rendered (no difference from the sprite-disabled control)`);
  const box = boundingBox(indices, C64_WIDTH);
  const colours = new Set(indices.map(i => rgbAt(framePixels, i).join(',')));
  assert.equal(colours.size, 1, `${label}: the sprite is single colour`);
  const offsets = indices.map(i => `${i % C64_WIDTH - box.x0},${Math.floor(i / C64_WIDTH) - box.y0}`).sort();
  assert.deepEqual(offsets, expectedShape, `${label}: the rendered pixels are exactly the sprite bitmap`);
  return {...box, indices, colour: [...colours][0]};
}

test('c64-position: START_X 160 -> 192 moves the rendered VIC-II sprite exactly 32 pixels right and nowhere else', {timeout: 300000}, async () => {
  const lesson = lessonById('c64-position');
  assert.ok(lesson, 'lesson exists');
  assert.equal(lesson.sample, 'firefly-field.asm');
  assert.equal(lesson.from, 'START_X = 160'); assert.equal(lesson.to, 'START_X = 192');
  const editedSource = lessonVariant(lesson, c64Source);
  assert.ok(editedSource, 'the catalog edit applies exactly once to the shipped source');
  assert.equal(editedSource, c64Source.replace(lesson.from, lesson.to));
  // Control: identical program with sprite 0 left disabled. Same timing, so the pixel difference is the sprite alone.
  const enable = /lda #1(\r?\n\s+)sta \$d015(\r?\n)Main:/g;
  assert.equal(c64Source.match(enable)?.length, 1, 'sprite enable block is unique');
  const controlSource = c64Source.replace(enable, 'lda #0$1sta $$d015$2Main:');

  const [original, edited, control] = [await buildC64(c64Source), await buildC64(editedSource), await buildC64(controlSource)];
  assert.notEqual(original.binarySha256, edited.binarySha256);
  const shape = fireflyShape(c64Source);
  assert.deepEqual(fireflyShape(editedSource), shape, 'the edit leaves the sprite bitmap unchanged');
  assert.equal(shape.length, 143);

  const a = await renderC64(original.program, 'FIREFLY.PRG', C64_SAMPLE_FRAMES);
  const b = await renderC64(edited.program, 'FIREFLY-EDIT.PRG', C64_SAMPLE_FRAMES);
  const c = await renderC64(control.program, 'FIREFLY-NOSPRITE.PRG', C64_SAMPLE_FRAMES);
  assert.equal(a.frames, b.frames); assert.equal(a.frames, c.frames, 'all runs sampled the same emulated frame');
  assert.equal(a.pixels.length, C64_WIDTH * C64_HEIGHT * 4);

  const before = sprite('original', a.pixels, c.pixels, shape), after = sprite('edited', b.pixels, c.pixels, shape);
  assert.equal(before.colour, after.colour, 'same sprite colour');
  assert.equal(after.x0 - before.x0, 32, 'edited sprite is 32 pixels right');
  assert.equal(after.y0, before.y0, 'same vertical position');
  assert.equal(after.width, before.width); assert.equal(after.height, before.height);
  // Everything outside the two sprite footprints is pixel-identical between the original and edited frames.
  const footprint = new Set([...before.indices, ...after.indices]);
  for (const i of diffIndices(a.pixels, b.pixels)) assert.ok(footprint.has(i), `unexpected pixel change at ${i}`);
  assert.notDeepEqual(before.indices, after.indices);
  console.log(JSON.stringify({
    evidence: 'Real ca65/ld65 WASM, production C64 Worker, chips WASM, Open ROMs, Node file-fetch/Canvas bridges. Rendered pixels vs sprite-disabled control; no VIC-II register read. No browser/WebGL claim.',
    lesson: {id: lesson.id, from: lesson.from, to: lesson.to}, sampleFrame: a.frames,
    original: {x: before.x0, y: before.y0, width: before.width, height: before.height, pixels: before.count, programSha256: original.binarySha256},
    edited: {x: after.x0, y: after.y0, width: after.width, height: after.height, pixels: after.count, programSha256: edited.binarySha256},
    deltaX: after.x0 - before.x0, deltaY: after.y0 - before.y0,
  }, null, 2));
});
