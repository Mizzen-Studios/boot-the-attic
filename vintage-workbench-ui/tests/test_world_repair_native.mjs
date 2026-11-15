// Actual bundled ca65/ld65 WASM + production JSNES. No imported receipts,
// canned answer, stub compiler or substituted emulator. Node-native scope only:
// this is not browser/CSP/download/mobile/physical-console acceptance.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { createWorldRepairChallenge, assessWorldRepair } from '../src/world-repair-challenge.mjs';
import { generateWorldSource } from '../src/world-foundry-core.mjs';
import { compileInWorker } from '../src/compilers/cc65-core.mjs';
import { createNesCore } from '../src/emulators/nes-core.mjs';
import { enumerateRepairs, independentCheckpoints, neighbours } from './test_world_repair_helpers.mjs';

const sha256 = bytes => createHash('sha256').update(bytes).digest('hex');
const keys = { up: 'ArrowUp', down: 'ArrowDown', left: 'ArrowLeft', right: 'ArrowRight' };
let assets;
async function loadAssets() {
  return assets ??= Promise.all(['ca65', 'ld65'].map(async name => {
    const url = new URL('../src/vendor/cc65/' + name + '.wasm', import.meta.url);
    try { return [name, new Uint8Array(await readFile(url))]; }
    catch (error) { throw new Error('Required real native test dependency unavailable: ' + url.pathname, { cause: error }); }
  })).then(Object.fromEntries);
}
function stepFrames(core, count) {
  let frame;
  for (let index = 0; index < count; index++) {
    frame = core.frame(1).rgba;
    assert.equal(frame.length, 256 * 240 * 4);
  }
  return frame;
}
function press(core, direction) {
  core.key(keys[direction], true); stepFrames(core, 4);
  core.releaseKeys(); return stepFrames(core, 4);
}
function assertCheckpoint(core, checkpoint, label) {
  const state = core.inspect(0, 5).ram;
  assert.equal(state[0], checkpoint.position, label + ': native position');
  assert.equal(state[3], checkpoint.remaining, label + ': native signals remaining');
  assert.equal(state[4], checkpoint.won, label + ': native victory');
  assert.deepEqual(Array.from(core.inspect(0x300, 192).ram), checkpoint.tiles, label + ': every native map byte');
}

// Values chosen in advance, not cherry-picked using the generated answer.
const seeds = [0, 1, 0x12345678, 0xffffffff];
const completed = [];
for (const [caseIndex, seed] of seeds.entries()) {
  test('independently solve and replay repair seed ' + seed + ' in real NES cartridge', { timeout: 120000 }, async () => {
    const challenge = createWorldRepairChallenge(seed);
    const candidates = enumerateRepairs(challenge).filter(candidate => candidate.route !== null);
    assert.ok(candidates.length, 'Independent exhaustive wall search must find a legal repair');
    // Vary the legal candidate as well as the maze and sprite, where available.
    const repaired = candidates[caseIndex % candidates.length];
    assert.equal(assessWorldRepair(challenge, repaired.world).status, 'ready');
    const blocked = neighbours(repaired.world.start).find(([, index]) => repaired.world.tiles[index] === 1)?.[0];
    const route = [...(blocked ? [blocked] : []), ...repaired.route];
    assert.ok(route.length <= 256, 'Discovered route must fit the production recording cap');
    const checkpoints = independentCheckpoints(repaired.world, route);
    assert.equal(checkpoints.at(-1).remaining, 0); assert.equal(checkpoints.at(-1).won, 1);
    assert.equal(repaired.world.tiles[checkpoints.at(-1).position], 3);
    if (blocked) assert.deepEqual(checkpoints[1], checkpoints[0], 'Added wall press is a genuine blocked attempt');
    assert.deepEqual([...new Set(checkpoints.map(value => value.remaining))], [3, 2, 1, 0], 'All three collection checkpoints occur');

    const pixels = Array.from({ length: 64 }, (_, index) => (index + caseIndex) % 4);
    const { source } = generateWorldSource('nes', pixels, repaired.world);
    const program = await compileInWorker(source, { wasmBinary: await loadAssets() });
    assert.equal(program.program.length, 40976);
    assert.equal(program.sourceSha256, sha256(source));
    assert.equal(program.binarySha256, sha256(program.program));
    const core = createNesCore(program.program);
    let frame;
    try {
      frame = stepFrames(core, 60); assertCheckpoint(core, checkpoints[0], 'boot');
      for (const [index, direction] of route.entries()) {
        frame = press(core, direction); assertCheckpoint(core, checkpoints[index + 1], 'move ' + (index + 1));
      }
      for (const direction of ['left', 'right']) {
        press(core, direction); assertCheckpoint(core, checkpoints.at(-1), 'post-victory ' + direction);
      }
      assert.ok(new Set(Array.from(frame)).size > 2, 'The runtime emitted a real nonblank frame');
      const result = {
        seed, repairIndex: repaired.index, independentlyFoundRepairs: candidates.length,
        attempts: route.length, comparedCheckpoints: checkpoints.length,
        signalsRemaining: 0, nativeWon: 1,
        inputSha256: sha256(JSON.stringify({ world: repaired.world, pixels, route })),
        sourceSha256: program.sourceSha256, binarySha256: program.binarySha256,
        frameSha256: sha256(frame), compilerVersion: program.compilerVersion,
        scope: 'Node real bundled ca65/ld65 WASM and JSNES; not browser acceptance',
      };
      completed.push(result);
      console.log('WORLD_REPAIR_REAL_NATIVE ' + JSON.stringify(result));
    } finally { core.dispose(); }
  });
}

test('all selected repairs use distinct freshly compiled native worlds', () => {
  assert.equal(completed.length, seeds.length, 'A failed or missing native run cannot be counted as a pass');
  assert.equal(new Set(completed.map(value => value.sourceSha256)).size, seeds.length);
  assert.equal(new Set(completed.map(value => value.binarySha256)).size, seeds.length);
});
