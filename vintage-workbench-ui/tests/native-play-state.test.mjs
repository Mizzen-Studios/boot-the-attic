// Real vendored JSNES NROM play-state tests using the tracked original fixture.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createNesCore, NES_KEYS} from '../src/emulators/nes-core.mjs';

const fixture = new URL('../artifacts/browser-nes/lantern-patrol.nes', import.meta.url);
const loadRom = () => new Uint8Array(readFileSync(fixture));
const ram = core => core.inspect(0, 0x800).ram;
const zeroPage = core => core.inspect(0, 256).ram;
const same = (a, b) => assert.deepEqual([...a], [...b]);
const differs = (a, b) => assert.notDeepEqual([...a], [...b]);

function press(core, frames = 4) {
  for (const code of Object.keys(NES_KEYS)) core.key(code, true);
  core.frame(frames > 3 ? 3 : frames);
  for (const code of Object.keys(NES_KEYS)) core.key(code, false);
}

// Runs the same warm-up, then optionally applies input and more frames.
function advance(core, withInput) {
  for (let i = 0; i < 10; i++) {
    if (withInput) press(core, 3);
    else core.frame(3);
    core.frame(3);
  }
}

function boot() {
  const core = createNesCore(loadRom());
  for (let i = 0; i < 20; i++) core.frame(3);
  return core;
}

test('fixture is a real NROM cartridge supporting play state', () => {
  const rom = loadRom();
  assert.equal(String.fromCharCode(...rom.slice(0, 3)), 'NES');
  const core = createNesCore(rom);
  try {
    assert.equal(core.inspect().mapper, 0);
    assert.equal(core.playStateSupported, true);
  } finally { core.dispose(); }
});

test('input changes native RAM; restore returns exact RAM and frame counter, repeatedly', () => {
  const core = boot(), idle = boot();
  try {
    const state = core.captureState();
    const savedRam = ram(core), savedPage = zeroPage(core), savedFrames = core.inspect().frames;
    assert.equal(state.frames, savedFrames);
    same(ram(idle), savedRam); // deterministic boot

    advance(core, true);
    advance(idle, false);
    assert.ok(core.inspect().frames > savedFrames);
    differs(ram(core), savedRam);
    differs(ram(core), ram(idle)); // input actually altered OAM-shadow/zero-page state

    for (let round = 0; round < 3; round++) {
      assert.deepEqual(core.restoreState(state), {frames: savedFrames});
      assert.equal(core.inspect().frames, savedFrames);
      same(ram(core), savedRam);
      same(zeroPage(core), savedPage);
      advance(core, round % 2 === 0); // diverge again before the next restore
      differs(ram(core), savedRam);
    }

    // A restored core continues exactly like an uninterrupted one.
    core.restoreState(state);
    advance(core, false);
    same(ram(core), ram(idle));
    assert.equal(core.inspect().frames, idle.inspect().frames);
  } finally { core.dispose(); idle.dispose(); }
});

test('wrong ROM identity is rejected without mutating the live core', () => {
  const core = boot();
  const other = loadRom();
  other[16] ^= 0xff; // change first PRG byte; header and mapper stay valid NROM
  const foreign = createNesCore(other);
  try {
    for (let i = 0; i < 5; i++) foreign.frame(3);
    const foreignState = foreign.captureState();
    const good = core.captureState();
    core.frame(2);
    const beforeRam = ram(core), beforeFrames = core.inspect().frames;

    const bad = [
      foreignState,
      {...good, romSum: (good.romSum ^ 1) >>> 0},
      {...good, romLength: good.romLength + 1},
      {...good, mapper: 4},
      {...good, version: 2},
      null,
    ];
    for (const state of bad) {
      assert.throws(() => core.restoreState(state), /does not match the loaded cartridge/);
      assert.equal(core.inspect().frames, beforeFrames);
      same(ram(core), beforeRam);
    }
    // The live core still runs and still accepts its own snapshot afterwards.
    core.frame(1);
    assert.equal(core.inspect().frames, beforeFrames + 1);
    core.restoreState(good);
    assert.equal(core.inspect().frames, good.frames);
  } finally { core.dispose(); foreign.dispose(); }
});

test('snapshot is rejected after a real instruction step mid-frame, allowed again at a frame boundary', () => {
  const core = boot();
  try {
    assert.ok(core.debugSupported);
    const framesBefore = core.inspect().frames;
    const stop = core.debug('step', 0);
    assert.ok(stop.debug && Number.isInteger(stop.debug.pc));
    assert.throws(() => core.captureState(), /frame boundary/);
    assert.equal(core.inspect().frames, framesBefore); // stepped inside a frame, no boundary reached

    core.frame(1);
    const state = core.captureState();
    assert.equal(state.frames, core.inspect().frames);
  } finally { core.dispose(); }
});
