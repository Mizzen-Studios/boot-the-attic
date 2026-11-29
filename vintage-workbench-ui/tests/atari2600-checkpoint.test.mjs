import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {Board, Config} from '../src/vendor/6502ts/hardware.mjs';
import {Atari2600Cartridge} from '../src/emulators/atari2600-cartridge.mjs';
import {createAtari2600Core} from '../src/emulators/atari2600-core.mjs';

const FETCH = 1; // The pinned bundle does not export its execution-state enum.
const BOARDS = [
  {board: 'f8', banks: 2, hotspot: 0xff8, hh: 0xf8, back: 0xff9},
  {board: 'f6', banks: 4, hotspot: 0xff6, hh: 0xf6, back: 0xff9},
  {board: 'f4', banks: 8, hotspot: 0xff4, hh: 0xf4, back: 0xffb},
];

// Original synthetic cart. The last bank starts at $F000, selects bank 0 through the
// hotspot and loops; bank 0 offset 5 holds a different continuation.
function banked({banks, hh}) {
  const rom = new Uint8Array(banks * 4096).fill(0xea);
  const last = (banks - 1) * 4096;
  rom.set([0xa9, 0x00, 0x8d, hh, 0xff, 0xa9, 0xbd, 0x85, 0x80, 0x4c, 0x09, 0xf0], last);
  rom.set([0x00, 0xf0, 0x00, 0xf0, 0x00, 0xf0], last + 0xffa);
  rom.set([0xa9, 0x42, 0x85, 0x80, 0x4c, 0x09, 0xf0], 5);
  return rom;
}
const sha = bytes => createHash('sha256').update(bytes).digest('hex');

function newBoard(spec) {
  const cart = new Atari2600Cartridge(banked(spec), {board: spec.board});
  const board = new Board(Config.create({enableAudio: false, randomSeed: 2600, frameStart: 36}), cart);
  return {cart, board, cpu: board.getCpu(), bus: board.getBus()};
}
function tickUntil(board, done, what) {
  for (let n = 0; n < 5000; n++) { if (done()) return; board.tick(1); }
  assert.fail(`Timed out waiting for ${what}.`);
}
// Runs exactly n CPU instructions from a fetch boundary.
function retire({board, cpu}, n) {
  for (let i = 0; i < n; i++) {
    let executed = false;
    for (let t = 0; t < 100; t++) {
      board.tick(1);
      if (cpu.executionState !== FETCH) executed = true;
      else if (executed) break;
    }
    assert.ok(executed && cpu.executionState === FETCH, 'instruction did not retire');
  }
}

for (const spec of BOARDS) {
  test(`${spec.board}: Board checkpoint plus cartridge bank state resumes the captured bank`, () => {
    const rig = newBoard(spec), {cart, board, cpu, bus} = rig;
    try {
      assert.equal(cart.peek(0xf000), 0xa9);
      assert.equal(cart.peek(0xf006), 0xbd);
      tickUntil(board, () => cpu.executionState === FETCH && cpu.state.p === 0xf005, 'the fetch at $F005');
      assert.equal(cart.peek(0xf006), 0x42, 'STA to the hotspot selected bank 0');
      assert.ok(board.canCaptureCheckpoint());
      const handle = board.captureCheckpoint(), bank = cart.saveBankState();
      const ram = bus.peek(0x80);
      for (let repeat = 0; repeat < 2; repeat++) {
        cart.read(spec.back); // Last-bank hotspot returns to the original startup bank.
        assert.equal(cart.peek(0xf006), 0xbd);
        retire(rig, 2);
        assert.equal(bus.peek(0x80), 0xbd);
        board.restoreCheckpoint(handle);
        cart.restoreBankState(bank);
        assert.equal(cpu.executionState, FETCH);
        assert.equal(cpu.state.p, 0xf005);
        assert.equal(bus.peek(0x80), ram);
        assert.equal(cart.peek(0xf006), 0x42);
        retire(rig, 2);
        assert.equal(bus.peek(0x80), 0x42, `repeat ${repeat} resumed in the wrong bank`);
        board.restoreCheckpoint(handle);
        cart.restoreBankState(bank);
      }
    } finally { board.getTimer().stop(); }
  });

  test(`${spec.board}: wrapper rewinds CPU and bank together, repeatedly`, () => {
    const core = createAtari2600Core(banked(spec), {board: spec.board});
    try {
      assert.equal(core.playStateSupported, true);
      const saved = core.capturePlayState();
      assert.equal(core.read(0xf006), 0xbd);
      const first = core.frame();
      assert.equal(core.read(0x80), 0x42);
      assert.equal(core.read(0xf006), 0x42);
      const firstHash = sha(first.rgba);
      for (let repeat = 0; repeat < 2; repeat++) {
        const restored = core.restorePlayState(saved.handle);
        assert.equal(restored.frames, saved.frames);
        assert.equal(core.read(0xf006), 0xbd, 'startup bank restored');
        const again = core.frame();
        assert.equal(core.read(0x80), 0x42);
        assert.equal(core.read(0xf006), 0x42);
        assert.equal(again.frames, first.frames);
        assert.equal(sha(again.rgba), firstHash);
      }
    } finally { core.dispose(); }
  });

  test(`${spec.board}: foreign cartridge bank tokens are rejected without changing the bank`, () => {
    const {cart, board} = newBoard(spec), other = newBoard(spec);
    try {
      const foreign = other.cart.saveBankState();
      assert.equal(cart.canRestoreBankState(foreign), false);
      assert.equal(cart.canRestoreBankState({}), false);
      assert.throws(() => cart.restoreBankState(foreign), /does not belong/);
      assert.equal(cart.peek(0xf006), 0xbd);
    } finally { board.getTimer().stop(); other.board.getTimer().stop(); }
  });
}

// 2K: RAM-changing loop that also writes the background color, so frames differ.
function twoK() {
  const rom = new Uint8Array(2048).fill(0xea);
  rom.set([0xe6, 0x80, 0xa5, 0x80, 0x85, 0x09, 0x4c, 0x00, 0xf0]);
  rom.set([0x00, 0xf0, 0x00, 0xf0, 0x00, 0xf0], 0x7fa);
  return rom;
}

test('2k: restore rewinds exact frames, pixels and RIOT RAM', () => {
  const core = createAtari2600Core(twoK(), {board: '2k'});
  try {
    core.frame();
    const saved = core.capturePlayState(), ram = core.read(0x80);
    assert.equal(core.frames, 1);
    const next = core.frame(), nextHash = sha(next.rgba), nextRam = core.read(0x80);
    assert.notEqual(nextRam, ram, 'RIOT RAM changed after the capture');
    const restored = core.restorePlayState(saved.handle);
    assert.equal(restored.frames, saved.frames);
    assert.equal(restored.scanlines, saved.scanlines);
    assert.equal(sha(restored.rgba), sha(saved.rgba));
    assert.equal(core.frames, 1);
    assert.equal(core.read(0x80), ram);
    const replay = core.frame();
    assert.equal(replay.frames, next.frames);
    assert.equal(replay.scanlines, next.scanlines);
    assert.equal(sha(replay.rgba), nextHash);
    assert.equal(core.read(0x80), nextRam);
  } finally { core.dispose(); }
});

test('2k: invalid, foreign and superseded handles are rejected without changing state', () => {
  const core = createAtari2600Core(twoK(), {board: '2k'});
  const other = createAtari2600Core(twoK(), {board: '2k'});
  try {
    core.frame();
    const older = core.capturePlayState();
    core.frame();
    const latest = core.capturePlayState();
    const foreign = other.capturePlayState();
    const frames = core.frames, ram = core.read(0x80);
    for (const bad of [undefined, null, {}, 1, older.handle, foreign.handle])
      assert.throws(() => core.restorePlayState(bad), /latest checkpoint/);
    assert.equal(core.frames, frames);
    assert.equal(core.read(0x80), ram);
    assert.equal(core.restorePlayState(latest.handle).frames, latest.frames);
  } finally { core.dispose(); other.dispose(); }
});
