// Independent pure-data tests. Native execution is a separate, non-skipping suite.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createWorldRepairChallenge, assessWorldRepair } from '../src/world-repair-challenge.mjs';
import { copyWorld, enumerateRepairs, findWinningRoute, independentCheckpoints, connectedComponents } from './test_world_repair_helpers.mjs';

const clone = value => structuredClone(value);
const keys = ['format', 'version', 'id', 'seed', 'world'];
const assessmentKeys = ['status', 'removedWalls', 'otherTileChanges', 'startChanged', 'message'];
const base = () => createWorldRepairChallenge(0x12345678);
let choices;
const repairs = () => choices ??= enumerateRepairs(base());
const solution = () => repairs().find(candidate => candidate.route !== null);

function assertAssessment(value, status) {
  assert.equal(value.status, status);
  assert.deepEqual(Reflect.ownKeys(value).sort(), [...assessmentKeys].sort(), 'No proof, answer or native success may leak into map assessment');
  assert.equal(typeof value.message, 'string'); assert.ok(value.message.length > 0);
  assert.ok(Number.isInteger(value.removedWalls) && value.removedWalls >= 0);
  assert.ok(Number.isInteger(value.otherTileChanges) && value.otherTileChanges >= 0);
  assert.equal(typeof value.startChanged, 'boolean');
  assert.equal(Object.isFrozen(value), true);
}

// Malformed or forged records throw; valid-schema edits use assessment status.
function assertRejected(challenge, world, label) {
  assert.throws(() => assessWorldRepair(challenge, world), undefined, label);
}

test('challenge is an exact, deeply immutable plain data record with no built-in answer', () => {
  const challenge = base();
  assert.deepEqual(Reflect.ownKeys(challenge).sort(), [...keys].sort());
  assert.deepEqual(Reflect.ownKeys(challenge.world).sort(), ['start', 'tiles']);
  assert.equal(Object.getPrototypeOf(challenge), Object.prototype);
  assert.equal(Object.getPrototypeOf(challenge.world), Object.prototype);
  assert.equal(Object.getPrototypeOf(challenge.world.tiles), Array.prototype);
  assert.equal(challenge.format, 'second-life-world-repair'); assert.equal(challenge.version, 1);
  assert.equal(challenge.seed, 0x12345678); assert.equal(challenge.id, 'world-repair-v1-12345678');
  for (const value of [challenge, challenge.world, challenge.world.tiles]) assert.equal(Object.isFrozen(value), true);
  for (const object of [challenge, challenge.world]) for (const key of Reflect.ownKeys(object)) {
    const descriptor = Object.getOwnPropertyDescriptor(object, key);
    assert.equal(descriptor.enumerable, true); assert.equal(Object.hasOwn(descriptor, 'value'), true);
  }
  assert.equal(challenge.world.tiles.length, 192);
  assert.equal(Reflect.ownKeys(challenge.world.tiles).length, 193);
  for (let index = 0; index < 192; index++) {
    const descriptor = Object.getOwnPropertyDescriptor(challenge.world.tiles, String(index));
    assert.equal(descriptor.enumerable, true); assert.ok(Number.isInteger(descriptor.value));
    assert.ok(descriptor.value >= 0 && descriptor.value <= 3);
  }
  assert.equal(challenge.world.tiles[challenge.world.start], 0);
  assert.equal(challenge.world.tiles.filter(tile => tile === 2).length, 3);
  assert.equal(challenge.world.tiles.filter(tile => tile === 3).length, 1);
  const before = JSON.stringify(challenge);
  assert.throws(() => { challenge.world.tiles[0] = 0; });
  assert.throws(() => { challenge.world.start = 0; });
  assert.throws(() => { challenge.seed = 0; });
  assert.equal(JSON.stringify(challenge), before);
});

test('seed boundary values are exact, deterministic and independent captures', () => {
  for (const seed of [0, 1, 2, 0x7fffffff, 0x80000000, 0xfffffffe, 0xffffffff]) {
    const first = createWorldRepairChallenge(seed), second = createWorldRepairChallenge(seed);
    assert.deepEqual(first, second); assert.notEqual(first, second); assert.notEqual(first.world, second.world);
    assert.notEqual(first.world.tiles, second.world.tiles);
    assert.equal(first.id, 'world-repair-v1-' + seed.toString(16).padStart(8, '0'));
    assert.equal(first.seed, seed);
  }
});

test('seed rejects non-uint32 values without coercion', () => {
  let coerced = 0;
  const coercible = { valueOf() { coerced++; return 1; }, toString() { coerced++; return '1'; } };
  for (const seed of [-0, -1, 2 ** 32, 1.1, NaN, Infinity, -Infinity, null, undefined, true, false, '1', 1n, Symbol('1'), {}, [], new Number(1), coercible]) {
    assert.throws(() => createWorldRepairChallenge(seed), 'Invalid seed ' + typeof seed);
  }
  assert.equal(coerced, 0);
});

test('independent state-space oracle enforces locked exits and distinct signal collection', () => {
  const world = { tiles: Array(192).fill(1), start: 17 };
  for (const index of [17, 33, 34, 35]) world.tiles[index] = 0;
  world.tiles[18] = 3; world.tiles[19] = 2;
  assert.deepEqual(findWinningRoute(world), ['down', 'right', 'right', 'up', 'left']);
  const route = ['right', 'down', 'right', 'right', 'up', 'down', 'up', 'left'];
  const states = independentCheckpoints(world, route);
  assert.deepEqual(states[0], states[1]);
  assert.equal(states[5].remaining, 0); assert.equal(states[7].remaining, 0); assert.equal(states.at(-1).won, 1);
  world.tiles[34] = 1; assert.equal(findWinningRoute(world), null, 'Locked exit cannot serve as a corridor to its own key');
});

test('baseline is untouched and unsolvable; one independently discovered legal repair is ready, not native proof', () => {
  const challenge = base(), before = JSON.stringify(challenge);
  assert.equal(findWinningRoute(challenge.world), null);
  assertAssessment(assessWorldRepair(challenge, challenge.world), 'untouched');
  assertAssessment(assessWorldRepair(clone(challenge), copyWorld(challenge.world)), 'untouched');
  const candidate = solution(); assert.ok(candidate);
  assertAssessment(assessWorldRepair(challenge, candidate.world), 'ready');
  const state = independentCheckpoints(candidate.world, candidate.route).at(-1);
  assert.equal(state.remaining, 0); assert.equal(state.won, 1);
  assert.equal(JSON.stringify(challenge), before);
});

test('unhelpful single-wall removals remain blocked; two removals are never ready', () => {
  const challenge = base(), blocked = repairs().find(candidate => candidate.route === null);
  assert.ok(blocked); assertAssessment(assessWorldRepair(challenge, blocked.world), 'still-blocked');
  const world = copyWorld(solution().world), otherWall = world.tiles.indexOf(1); world.tiles[otherWall] = 0;
  assertAssessment(assessWorldRepair(challenge, world), 'invalid-edit');
});

test('signals, exit, original floor and player start are protected even beside a winning removal', () => {
  const challenge = base();
  for (const originalTile of [0, 2, 3]) for (const replacement of [0, 1, 2, 3]) {
    if (originalTile === replacement) continue;
    const world = copyWorld(solution().world);
    const index = challenge.world.tiles.findIndex((tile, at) => tile === originalTile && at !== challenge.world.start);
    assert.notEqual(index, -1); world.tiles[index] = replacement;
    assertAssessment(assessWorldRepair(challenge, world), 'invalid-edit');
  }
  const world = copyWorld(solution().world);
  world.start = world.tiles.findIndex((tile, index) => tile === 0 && index !== world.start);
  assertAssessment(assessWorldRepair(challenge, world), 'invalid-edit');
  const changedStart = copyWorld(solution().world); changedStart.tiles[changedStart.start] = 1;
  assertRejected(challenge, changedStart, 'Starting tile cannot be changed');
  for (const replacement of [2, 3]) {
    const changedWall = copyWorld(challenge.world); changedWall.tiles[changedWall.tiles.indexOf(1)] = replacement;
    assertAssessment(assessWorldRepair(challenge, changedWall), 'invalid-edit');
  }
});

test('assessment reports exact edit counts and does not mutate candidate input', () => {
  const challenge = base(), world = copyWorld(solution().world);
  const index = world.tiles.findIndex((tile, at) => tile === 0 && at !== world.start && challenge.world.tiles[at] === 0);
  world.tiles[index] = 1;
  const second = world.tiles.findIndex((tile, at) => tile === 0 && at !== world.start && challenge.world.tiles[at] === 0);
  world.start = second;
  const before = JSON.stringify(world), assessment = assessWorldRepair(challenge, world);
  assertAssessment(assessment, 'invalid-edit');
  assert.equal(assessment.removedWalls, 1); assert.equal(assessment.otherTileChanges, 1); assert.equal(assessment.startChanged, true);
  assert.equal(JSON.stringify(world), before);
  const untouched = assessWorldRepair(challenge, challenge.world);
  assert.equal(untouched.removedWalls, 0); assert.equal(untouched.otherTileChanges, 0); assert.equal(untouched.startChanged, false);
  const two = copyWorld(solution().world); two.tiles[two.tiles.indexOf(1)] = 0;
  const result = assessWorldRepair(challenge, two);
  assert.equal(result.status, 'invalid-edit'); assert.equal(result.removedWalls, 2); assert.equal(result.otherTileChanges, 0); assert.equal(result.startChanged, false);
});

test('assessment validates seed regeneration, rejecting forged challenge baselines and identifiers', () => {
  for (const mutate of [
    value => { value.seed = 0; }, value => { value.id = 'world-repair-v1-00000000'; },
    value => { value.world = copyWorld(solution().world); },
    value => { value.world = clone(createWorldRepairChallenge(1).world); },
    value => { value.world.start = value.world.tiles.findIndex((tile, index) => tile === 0 && index !== value.world.start); },
    value => { value.format = 'second-life-world'; }, value => { value.version = 2; },
  ]) {
    const forged = clone(base()); mutate(forged); assertRejected(forged, solution().world, 'Forged challenge');
  }
  for (const seed of [-1, 2 ** 32, 0.1, NaN, Infinity, '305419896', null, 1n]) {
    const forged = clone(base()); forged.seed = seed; assertRejected(forged, solution().world, 'Invalid record seed');
  }
});

test('unknown, missing, non-enumerable and proof-bearing challenge/world fields are rejected', () => {
  for (const field of [...keys, 'proof', 'answer', 'route', 'status', 'binarySha256', '__proto__', Symbol('extra')]) {
    const value = clone(base());
    if (keys.includes(field)) delete value[field];
    else Object.defineProperty(value, field, { value: { status: 'matched' }, enumerable: true });
    assertRejected(value, solution().world, 'Challenge field ' + String(field));
  }
  for (const key of keys) {
    const value = clone(base()); Object.defineProperty(value, key, { enumerable: false });
    assertRejected(value, solution().world, 'Nonenumerable challenge ' + key);
  }
  for (const target of ['baseline', 'candidate']) for (const change of [
    world => { delete world.start; }, world => { delete world.tiles; }, world => { world.extra = 1; },
    world => { world[Symbol('extra')] = true; },
    world => { Object.defineProperty(world, 'start', { enumerable: false }); },
    world => { Object.defineProperty(world, 'tiles', { enumerable: false }); },
  ]) {
    const challenge = clone(base()), world = copyWorld(solution().world);
    change(target === 'baseline' ? challenge.world : world); assertRejected(challenge, world, target + ' fields');
  }
});

test('prototype-bearing records and tile arrays are rejected', () => {
  for (const prototype of [null, { inherited: true }]) for (const target of ['challenge', 'baseline', 'candidate', 'baselineTiles', 'candidateTiles']) {
    const challenge = clone(base()), world = copyWorld(solution().world);
    const object = target === 'challenge' ? challenge : target === 'baseline' ? challenge.world : target === 'candidate' ? world : target === 'baselineTiles' ? challenge.world.tiles : world.tiles;
    Object.setPrototypeOf(object, prototype); assertRejected(challenge, world, target + ' prototype');
  }
  for (const value of [null, undefined, [], true, 1, 'world']) {
    assertRejected(value, solution().world, 'Non-record challenge'); assertRejected(base(), value, 'Non-record candidate');
  }
});

test('tiles must be exact dense ordinary arrays of bounded integer data values', () => {
  for (const target of ['baseline', 'candidate']) for (const change of [
    tiles => { delete tiles[0]; }, tiles => { tiles.pop(); }, tiles => { tiles.push(0); },
    tiles => { tiles.length = 193; }, tiles => { tiles.length = 4096; },
    tiles => { tiles.extra = 1; }, tiles => { tiles[Symbol('extra')] = 1; },
    tiles => { Object.defineProperty(tiles, '0', { enumerable: false }); },
    ...[-1, 4, 1.1, NaN, Infinity, '1', null, undefined, 0n].map(value => tiles => { tiles[0] = value; }),
  ]) {
    const challenge = clone(base()), world = copyWorld(solution().world);
    change(target === 'baseline' ? challenge.world.tiles : world.tiles); assertRejected(challenge, world, target + ' tile schema');
  }
  for (const target of ['baseline', 'candidate']) {
    const challenge = clone(base()), world = copyWorld(solution().world), selected = target === 'baseline' ? challenge.world : world;
    selected.tiles = new Uint8Array(selected.tiles); assertRejected(challenge, world, 'Typed array ' + target);
  }
  for (const start of [-1, 192, 0.1, NaN, Infinity, '17', null, undefined]) {
    const world = copyWorld(solution().world); world.start = start; assertRejected(base(), world, 'Invalid start');
  }
});

test('all nested accessor inputs are rejected without invoking getter or setter code', () => {
  const targets = [...keys.map(key => ['challenge', key]), ['baseline', 'tiles'], ['baseline', 'start'], ['candidate', 'tiles'], ['candidate', 'start'], ['baselineTiles', '0'], ['candidateTiles', '0']];
  for (const [target, key] of targets) {
    const challenge = clone(base()), world = copyWorld(solution().world);
    const object = target === 'challenge' ? challenge : target === 'baseline' ? challenge.world : target === 'candidate' ? world : target === 'baselineTiles' ? challenge.world.tiles : world.tiles;
    let reads = 0, writes = 0;
    Object.defineProperty(object, key, { enumerable: true, get() { reads++; throw new Error('Getter invoked'); }, set() { writes++; } });
    assertRejected(challenge, world, target + '.' + key);
    assert.equal(reads, 0, target + '.' + key + ' getter'); assert.equal(writes, 0, target + '.' + key + ' setter');
  }
});

test('128 deterministic seeds have a broken DFS maze and every wall assessment matches independent search', { timeout: 120000 }, () => {
  // This sequence selects test inputs only; it is unrelated to production RNG.
  const seeds = new Set([0, 1, 0x12345678, 0x7fffffff, 0x80000000, 0xffffffff]);
  for (let index = 0; seeds.size < 128; index++) seeds.add((Math.imul(index + 1, 2654435761) ^ 0x9e3779b9) >>> 0);
  const mazes = new Set(); let candidateCount = 0, readyCount = 0;
  for (const seed of seeds) {
    const challenge = createWorldRepairChallenge(seed), before = JSON.stringify(challenge);
    assert.deepEqual(challenge, createWorldRepairChallenge(seed)); mazes.add(JSON.stringify(challenge.world));
    assert.equal(challenge.world.tiles.filter(tile => tile !== 1).length, 68, '35 cells + 33 unblocked corridors');
    assert.equal(connectedComponents(challenge.world).length, 2, 'Blocking one perfect-maze corridor creates exactly two components');
    for (let y = 0; y < 12; y++) for (let x = 0; x < 16; x++) {
      const tile = challenge.world.tiles[y * 16 + x];
      if (x === 0 || x >= 14 || y === 0 || y >= 10 || (x % 2 === 0 && y % 2 === 0)) assert.equal(tile, 1, 'Grid geometry ' + seed + ':' + x + ',' + y);
      if (x >= 1 && x <= 13 && y >= 1 && y <= 9 && x % 2 === 1 && y % 2 === 1) assert.notEqual(tile, 1, 'All 35 maze cells exist');
    }
    assert.equal(challenge.world.tiles.filter(tile => tile === 2).length, 3);
    assert.equal(challenge.world.tiles.filter(tile => tile === 3).length, 1);
    assert.equal(findWinningRoute(challenge.world), null, 'Unrepaired seed ' + seed);
    assertAssessment(assessWorldRepair(challenge, challenge.world), 'untouched');
    let legal = 0;
    for (const candidate of enumerateRepairs(challenge)) {
      candidateCount++;
      const expected = candidate.route === null ? 'still-blocked' : 'ready';
      const assessment = assessWorldRepair(challenge, candidate.world);
      assertAssessment(assessment, expected);
      assert.equal(assessment.removedWalls, 1); assert.equal(assessment.otherTileChanges, 0); assert.equal(assessment.startChanged, false);
      if (candidate.route !== null) {
        legal++; readyCount++;
        assert.ok(candidate.route.length > 0 && candidate.route.length <= 256);
        const result = independentCheckpoints(candidate.world, candidate.route).at(-1);
        assert.equal(result.won, 1); assert.equal(result.remaining, 0);
      }
    }
    assert.ok(legal >= 1, 'At least one independently discovered repair for seed ' + seed);
    assert.equal(JSON.stringify(challenge), before, 'Assessing candidates cannot mutate the challenge');
  }
  assert.ok(mazes.size >= 120, 'Seeds produce varied challenges, not one recycled map');
  console.log('WORLD_REPAIR_INDEPENDENT_SEARCH ' + JSON.stringify({ seeds: seeds.size, distinctMazes: mazes.size, candidateCount, readyCount, oracle: 'BFS(position, signal-mask)', nativeClaim: false }));
});
