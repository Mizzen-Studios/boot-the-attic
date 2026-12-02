// Spectrum boundary lesson sample: WALL_X EQU 24 -> WALL_X EQU 18.
// Evidence kinds: "real assembler" runs src/compilers/spectrum-compiler-core.mjs; "real core" runs the Z80 core;
// "real worker" runs the production runtime worker fixture with injected Left/Right keys (Kempston port $1F).
// Positions are read from live 320x240 RGBA pixels. All of this runs in Node, not in a browser.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {Worker} from 'node:worker_threads';
import {compileSpectrumInWorker} from '../src/compilers/spectrum-compiler-core.mjs';
import {createSpectrumCore} from '../src/emulators/spectrum-core.mjs';

const WORKER_URL = new URL('./fixtures/spectrum-node-worker.mjs', import.meta.url);
const source = await readFile(new URL('../src/examples/spectrum-boundary.asm', import.meta.url), 'utf8');
const EDIT = /^WALL_X EQU 24(?=\r?$)/m;
const edited = source.replace(EDIT, 'WALL_X EQU 18');
const ROWS = 24, COLS = 32, PLAYER_ROW = 12, START_COL = 12;
const BG_ATTR = 1, PLAYER_ATTR = 70, WALL_ATTR = 66;

// ---------------------------------------------------------------- pixels
const WIDTH = 320, HEIGHT = 240;
const pixel = (rgba, x, y) => { const i = (y * WIDTH + x) * 4; return ((rgba[i] << 24) | (rgba[i + 1] << 16) | (rgba[i + 2] << 8) | rgba[i + 3]) >>> 0; };
// Bounding box of everything that is not the border colour (the corner pixel).
function geometry(rgba) {
  const border = pixel(rgba, 0, 0); let x0 = WIDTH, y0 = HEIGHT, x1 = -1, y1 = -1;
  for (let y = 0; y < HEIGHT; y++) for (let x = 0; x < WIDTH; x++) if (pixel(rgba, x, y) !== border) { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); }
  return {ox: x0, oy: y0, width: x1 - x0 + 1, height: y1 - y0 + 1};
}
// One colour per 8x8 cell, or -1 when the cell's pixels disagree.
function grid(rgba, geo) {
  return Array.from({length: ROWS}, (_, row) => Array.from({length: COLS}, (_, col) => {
    const first = pixel(rgba, geo.ox + col * 8, geo.oy + row * 8);
    for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) if (pixel(rgba, geo.ox + col * 8 + x, geo.oy + row * 8 + y) !== first) return -1;
    return first;
  }));
}
// Background is the most common colour, the wall is the 24-cell colour, the player is the single odd cell.
function classify(cells, wallX) {
  const counts = new Map(); for (const colour of cells.flat()) counts.set(colour, (counts.get(colour) ?? 0) + 1);
  assert.equal(counts.has(-1), false, 'every cell is one flat colour');
  assert.equal(counts.size, 3, 'background, wall and player colours only');
  const byCount = [...counts].sort((a, b) => b[1] - a[1]);
  const [[bg, bgCount], [wall, wallCount], [player, playerCount]] = byCount;
  assert.deepEqual([bgCount, wallCount, playerCount], [ROWS * COLS - ROWS - 1, ROWS, 1]);
  for (let row = 0; row < ROWS; row++) assert.equal(cells[row][wallX + 1], wall, `wall cell row ${row}`);
  let start = null;
  cells.forEach((line, row) => line.forEach((colour, col) => { if (colour === player) start = {row, col}; }));
  return {bg, wall, player, start};
}

// ---------------------------------------------------------------- real worker session
function session() {
  const worker = new Worker(WORKER_URL), queue = [], waiters = []; let id = 0;
  worker.on('message', message => { const waiter = waiters.shift(); if (waiter) { clearTimeout(waiter.timer); waiter.resolve(message); } else queue.push(message); });
  worker.on('error', error => { while (waiters.length) { const waiter = waiters.shift(); clearTimeout(waiter.timer); waiter.reject(error); } });
  const next = () => queue.length ? Promise.resolve(queue.shift()) : new Promise((resolve, reject) => {
    const waiter = {resolve, reject, timer: setTimeout(() => { waiters.splice(waiters.indexOf(waiter), 1); reject(new Error('Worker timed out')); }, 10000)};
    waiters.push(waiter);
  });
  return {
    async load(program) { worker.postMessage({type: 'load', program}); const reply = await next(); assert.equal(reply.type, 'ready', reply.error); },
    async frame(count) { worker.postMessage({type: 'frame', id: ++id, count}); const reply = await next(); assert.equal(reply.type, 'frame', reply.error); assert.equal(reply.rgba.length, WIDTH * HEIGHT * 4); return reply; },
    key: (code, down = true) => worker.postMessage({type: 'key', code, down}),
    release: () => worker.postMessage({type: 'release'}),
    close: () => worker.terminate(),
  };
}

// Runs one build: start, hold Right, extra Right frames, release, hold Left, extra Left frames.
async function measure(text) {
  const wallX = Number(/^WALL_X EQU (\d+)\r?$/m.exec(text)[1]);
  const {program} = compileSpectrumInWorker(text);
  const w = session();
  try {
    await w.load(program);
    await w.frame(3);
    const first = await w.frame(1);
    const geo = geometry(first.rgba);
    assert.deepEqual([geo.width, geo.height], [256, 192], 'paper area measured from live pixels');
    const layout = classify(grid(first.rgba, geo), wallX);
    // Every live frame: wall column intact, nothing but background/wall/player, player only on row 12, at most two adjacent player cells mid-move.
    const look = rgba => {
      const cells = grid(rgba, geo), walls = [], players = [];
      cells.forEach((line, row) => line.forEach((colour, col) => {
        if (colour === layout.wall) walls.push({row, col}); else if (colour === layout.player) players.push({row, col}); else assert.equal(colour, layout.bg, `cell ${row},${col}`);
      }));
      assert.deepEqual(walls, Array.from({length: ROWS}, (_, row) => ({row, col: wallX + 1})));
      assert.ok(players.length >= 1 && players.length <= 2, `player cells ${JSON.stringify(players)}`);
      assert.ok(players.every(p => p.row === PLAYER_ROW), `player left row ${PLAYER_ROW}: ${JSON.stringify(players)}`);
      if (players.length === 2) assert.equal(Math.abs(players[0].col - players[1].col), 1);
      return players.map(p => p.col);
    };
    const run = async (chunks, size = 3) => { let high = -1, low = COLS; for (let i = 0; i < chunks; i++) { const cols = look((await w.frame(size)).rgba); high = Math.max(high, ...cols); low = Math.min(low, ...cols); } return {high, low}; };
    const settle = async () => { for (let i = 0; i < 6; i++) { const cols = look((await w.frame(1)).rgba); if (cols.length === 1) return cols[0]; } throw new Error('Player never settled on one cell'); };

    const result = {wallX, wallCol: wallX + 1, start: layout.start, geo};
    w.key('ArrowRight', true);
    result.rightRun = await run(20);                 // 60 frames held Right
    result.reached = await settle();
    result.extraRight = await run(5);                // 15 more Right frames
    result.capped = await settle();
    w.release();
    await run(2);
    result.afterRelease = await settle();
    w.key('ArrowLeft', true);
    await run(2);
    result.movedLeft = await settle();               // moving left again after the cap
    result.leftRun = await run(30);                  // 90 frames held Left
    result.leftEdge = await settle();
    result.extraLeft = await run(5);
    result.leftEdgeAfter = await settle();
    w.release();
    return result;
  } finally { await w.close(); }
}

// ---------------------------------------------------------------- tests
test('real assembler: the sample has the exact WALL_X edit and assembles before and after', () => {
  assert.equal(source.match(/^WALL_X EQU 24\r?$/gm)?.length, 1);
  assert.match(source, /^START_COL EQU 12\r?$/m);
  assert.match(source, /^ROW_BASE EQU \$5980\r?$/m);   // $5800 + 12 * 32
  assert.match(source, /^LD HL,\$5800\+WALL_X\+1\r?$/m);
  assert.notEqual(edited, source);
  const a = source.split(/\r?\n/), b = edited.split(/\r?\n/);
  assert.equal(a.length, b.length);
  assert.deepEqual(a.flatMap((line, i) => line === b[i] ? [] : [[line, b[i]]]), [['WALL_X EQU 24', 'WALL_X EQU 18']]);
  const before = compileSpectrumInWorker(source), after = compileSpectrumInWorker(edited);
  assert.equal(before.origin, 0x8000);
  assert.equal(before.codeBytes, after.codeBytes);
  assert.notEqual(Buffer.compare(Buffer.from(before.program), Buffer.from(after.program)), 0);
});

test('real core: attribute RAM holds the wall at WALL_X+1 and the player at column 12 of row 12', () => {
  for (const [text, wallX] of [[source, 24], [edited, 18]]) {
    const core = createSpectrumCore(compileSpectrumInWorker(text).program, {format: 'sna'});
    try {
      for (const batch of [3, 1]) core.frame(batch);   // 4 frames total; core.frame accepts 1 to 3 per call
      const memory = core.inspect().memory;
      for (let row = 0; row < ROWS; row++) {
        assert.equal(memory[0x5800 + row * 32 + wallX + 1], WALL_ATTR, `wall row ${row}`);
        if (row !== PLAYER_ROW) assert.equal(memory[0x5800 + row * 32 + START_COL], BG_ATTR);
      }
      assert.equal(memory[0x5800 + PLAYER_ROW * 32 + START_COL], PLAYER_ATTR);
      assert.equal(memory[0x5800 + PLAYER_ROW * 32 + START_COL + 1], BG_ATTR);
      assert.equal(memory[0x5800 + PLAYER_ROW * 32 + wallX], BG_ATTR, 'cell beside the wall is background');
      assert.equal(memory[0x5800 + PLAYER_ROW * 32 + wallX + 2], BG_ATTR);
    } finally { core.dispose(); }
  }
});

test('real worker pixels: before (24) and after (18) caps, extra right frames, then left again with no wrap', {timeout: 180000}, async () => {
  const before = await measure(source), after = await measure(edited);
  for (const [run, wallX] of [[before, 24], [after, 18]]) {
    assert.deepEqual(run.start, {row: PLAYER_ROW, col: START_COL}, `start in WALL_X ${wallX} build`);
    assert.equal(run.wallCol, wallX + 1);
    assert.equal(run.rightRun.high, wallX, 'never drawn beyond the cap');
    assert.equal(run.reached, wallX);
    assert.equal(run.capped, wallX, 'extra right frames leave the player at the cap');
    assert.equal(run.extraRight.low, wallX);
    assert.equal(run.afterRelease, wallX);
    assert.ok(run.movedLeft < wallX, `moved left again from ${wallX} to ${run.movedLeft}`);
    assert.equal(run.leftEdge, 0, 'left stops at column 0');
    assert.deepEqual([run.extraLeft.high, run.leftEdgeAfter], [0, 0], 'no left wrap');
  }
  assert.deepEqual([before.capped, after.capped], [24, 18]);
  assert.notEqual(before.capped, after.capped);
  assert.deepEqual([before.wallCol, after.wallCol], [25, 19]);
});
