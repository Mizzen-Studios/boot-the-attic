// UI/state doubles ONLY. Fake proof payloads below are NOT native evidence.
// Actual independently observed NES tests live in test_world_repair_native.mjs.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { createWorldRepairView } from '../src/world-repair-view.mjs';
import { createWorldRepairChallenge } from '../src/world-repair-challenge.mjs';
import { createWorld } from '../src/world-foundry-core.mjs';
import { copyWorld, enumerateRepairs, independentCheckpoints } from './test_world_repair_helpers.mjs';
import { createRepairTestDocument, allNodes, visible, byText } from './test_world_repair_dom.mjs';

const hash = value => createHash('sha256').update(value).digest('hex');
const clone = value => structuredClone(value);
const complete = text => /(?:challenge|repair) (?:is )?(?:complete|verified)|native repair complete/i.test(text);
function fixture(options = {}) {
  const document = createRepairTestDocument(), mount = document.createElement('div');
  const state = { revision: 0, available: true, busy: false, seed: 0, input: { world: createWorld(), pixels: Array(64).fill(1), route: [] } };
  const replacements = []; let focusCalls = 0;
  const view = createWorldRepairView({
    document, mount, getInput: () => state.input, getRevision: () => state.revision,
    isAvailable: () => state.available, isBusy: () => state.busy,
    nextSeed: () => state.seed,
    replaceMap: world => {
      replacements.push(copyWorld(world));
      if (options.replaceMap) return options.replaceMap(world, state);
      state.input.world = copyWorld(world); state.input.route = []; state.revision++; return true;
    },
    focusMap: () => { focusCalls++; },
    ...options.view,
  });
  const node = label => { const found = byText(mount, label); assert.ok(found, 'Expected repair control: ' + label); return found; };
  const status = allNodes(mount).find(value => value.getAttribute('role') === 'status');
  assert.ok(status);
  const f = { document, mount, state, view, replacements, node, status, nodes: () => allNodes(mount), get focusCalls() { return focusCalls; } };
  f.stage = () => node('New repair challenge').fire('click');
  f.use = () => node('Use this challenge map').fire('click');
  f.cancel = () => node('Cancel').fire('click');
  return f;
}
async function load(f) { await f.stage(); await f.use(); assert.deepEqual(f.state.input.world, createWorldRepairChallenge(f.state.seed).world); }
async function solve(f) {
  await load(f);
  const repair = enumerateRepairs(createWorldRepairChallenge(f.state.seed)).find(value => value.route !== null);
  assert.ok(repair); f.state.input.world = copyWorld(repair.world); f.state.input.route = [...repair.route]; f.state.revision++; f.view.refresh();
  return repair;
}
// Faithful shape for lifecycle tests, intentionally fabricated and never exported
// as proof. Each expected checkpoint comes from the independent transition oracle.
function fakeProof(input) {
  const observations = independentCheckpoints(input.world, input.route).map((state, step) => {
    const value = { position: state.position, remaining: state.remaining, won: state.won, mapSha256: hash(Uint8Array.from(state.tiles)) };
    return { step, direction: step ? input.route[step - 1] : null, expected: { ...value }, observed: { ...value }, matched: true };
  });
  return {
    format: 'second-life-world-native-proof', version: 1, target: 'nes', status: 'matched',
    world: clone(input.world), pixels: [...input.pixels], route: [...input.route],
    totalMoves: input.route.length, comparedMoves: input.route.length, observations, mismatch: null,
    inputSha256: hash(JSON.stringify(input)), binarySha256: 'a'.repeat(64), sourceSha256: 'b'.repeat(64), frameSha256: 'c'.repeat(64),
    source: 'FAKE UI TEST ONLY', program: new Uint8Array(40976), frame: new Uint8Array(245760), width: 256, height: 240,
    compilerVersion: 'FAKE UI TEST ONLY', runtimeVersion: 'FAKE UI TEST ONLY', scope: 'Fabricated UI lifecycle payload, never native evidence.',
  };
}
function notification(f) { const input = clone(f.state.input); return { input, revision: f.state.revision, proof: fakeProof(input) }; }

// Stable controls, read-only staging and explicit map replacement.
test('[FAKE UI] repair starts collapsed; staging previews all cells without side effects', async () => {
  const f = fixture(), before = clone(f.state.input);
  const summary = f.node('Try a repair challenge'); assert.equal(summary.parentNode.tagName, 'DETAILS'); assert.ok(!summary.parentNode.open);
  await f.stage(); assert.equal(f.replacements.length, 0); assert.deepEqual(f.state.input, before); assert.equal(f.focusCalls, 0);
  const cells = f.nodes().filter(node => node.dataset.tile !== undefined);
  assert.equal(cells.length, 192, 'The review must show the full staged map');
  assert.ok(cells.every(cell => cell.tagName !== 'BUTTON' && cell.tagName !== 'INPUT'), 'Staged preview is not an editor');
  assert.ok(f.nodes().some(node => node.tagName === 'PRE' && node.textContent.length >= 192), 'Text-map fallback exists');
  assert.equal(f.node('Use this challenge map').disabled, false);
  assert.equal(complete(f.status.textContent), false);
});

test('[FAKE UI] Cancel never replaces map and leaves focus outside hidden preview', async () => {
  const f = fixture(), before = clone(f.state.input); await f.stage(); f.node('Cancel').focus(); await f.cancel();
  assert.deepEqual(f.state.input, before); assert.equal(f.replacements.length, 0);
  assert.ok(visible(f.document.activeElement)); assert.equal(f.node('Use this challenge map').disabled, true);
});

test('[FAKE UI] Use consumes staged challenge once, preserving player drawing', async () => {
  const f = fixture(), pixels = [...f.state.input.pixels]; await load(f); await f.use();
  assert.equal(f.replacements.length, 1); assert.deepEqual(f.state.input.pixels, pixels); assert.equal(f.focusCalls, 1);
  assert.deepEqual(f.state.input.route, []); assert.equal(complete(f.status.textContent), false);
});

for (const flag of ['busy', 'available']) test('[FAKE UI] guarded actions cannot stage or replace while ' + flag + ' blocks the editor', async () => {
  const f = fixture(); f.state[flag] = flag === 'busy'; f.view.refresh(); await f.stage(); await f.use(); assert.equal(f.replacements.length, 0);
  f.state[flag] = flag !== 'busy'; f.view.refresh(); await f.stage();
  f.state[flag] = flag === 'busy'; await f.use(); assert.equal(f.replacements.length, 0, 'Use rechecks current guard before the next host refresh');
});

test('[FAKE UI] a newer revision invalidates review before replacement even without refresh', async () => {
  const f = fixture(); await f.stage(); f.state.revision++; await f.use(); assert.equal(f.replacements.length, 0);
  assert.equal(f.node('Use this challenge map').disabled, true);
});

for (const mode of ['false', 'throw', 'no-op']) test('[FAKE UI] replaceMap ' + mode + ' cannot claim a challenge loaded or consume repeatedly', async () => {
  const f = fixture({ replaceMap: () => { if (mode === 'throw') throw new Error('Injected replacement failure'); return mode === 'no-op'; } });
  const before = clone(f.state.input); await f.stage(); await f.use(); await f.use();
  assert.equal(f.replacements.length, 1); assert.deepEqual(f.state.input, before); assert.equal(f.focusCalls, 0);
  assert.match(f.status.textContent, /not|fail|did not|unable/i); assert.equal(complete(f.status.textContent), false);
});

test('[FAKE UI] invalidation discards review without stealing newer focus', async () => {
  const f = fixture(); await f.stage(); const outside = f.document.createElement('button'); outside.focus();
  f.view.invalidate('A newer panel is open.'); await f.use();
  assert.equal(f.replacements.length, 0); assert.equal(f.document.activeElement, outside);
});

test('[FAKE UI] replacing a staged seed uses only newest preview', async () => {
  const f = fixture(); await f.stage(); f.state.seed = 0xffffffff; await f.stage(); await f.use();
  assert.equal(f.replacements.length, 1); assert.deepEqual(f.state.input.world, createWorldRepairChallenge(0xffffffff).world);
});

test('[FAKE UI] generator failure is rendered as text and leaves no stale stage to use', async () => {
  let fail = false; const f = fixture({ view: { nextSeed: () => { if (fail) throw new Error('<img src=x onerror=alert(1)>'); return 0; } } });
  await f.stage(); fail = true; await f.stage(); await f.use();
  assert.equal(f.replacements.length, 0); assert.equal(f.node('Use this challenge map').disabled, true);
  assert.ok(f.status.textContent.includes('<img src=x onerror=alert(1)>'));
});

// Completion is a fresh native event, not merely successful map analysis.
test('[FAKE UI] legal map repair stays incomplete until current successful native notification', async () => {
  const f = fixture(); await solve(f);
  assert.equal(complete(f.status.textContent), false); assert.match(f.status.textContent, /route|NES|verif/i);
  f.view.acceptNativeProof(notification(f)); assert.equal(complete(f.status.textContent), true, f.status.textContent);
  f.view.acceptNativeProof(null); assert.equal(complete(f.status.textContent), false);
});

for (const mutate of [
  message => { message.revision--; }, message => { message.input.route = message.input.route.slice(1); },
  message => { message.input.pixels[0] = 2; }, message => { message.input.world.tiles[0] = 0; },
  message => { message.proof.status = 'mismatch'; }, message => { message.proof.target = 'gameboy'; },
  message => { message.proof.comparedMoves--; }, message => { message.proof.totalMoves++; },
  message => { message.proof.observations.pop(); }, message => { message.proof.observations[1].matched = false; },
  message => { message.proof.observations.at(-1).observed.remaining = 1; },
  message => { message.proof.observations.at(-1).observed.won = 0; },
]) test('[FAKE UI] altered or incomplete native notification cannot complete repair: ' + mutate.toString(), async () => {
  const f = fixture(); await solve(f); const message = notification(f); mutate(message); f.view.acceptNativeProof(message);
  assert.equal(complete(f.status.textContent), false, f.status.textContent);
});

for (const change of ['world', 'pixels', 'route', 'revision', 'busy', 'available']) test('[FAKE UI] completion disappears after current ' + change + ' changes', async () => {
  const f = fixture(); await solve(f); f.view.acceptNativeProof(notification(f)); assert.equal(complete(f.status.textContent), true);
  if (change === 'world') f.state.input.world.tiles[0] = 0;
  else if (change === 'pixels') f.state.input.pixels[0] = 2;
  else if (change === 'route') f.state.input.route = f.state.input.route.slice(1);
  else if (change === 'revision') f.state.revision++;
  else f.state[change] = change === 'busy';
  f.view.refresh(); assert.equal(complete(f.status.textContent), false);
});

test('[FAKE UI] a late notification after close cannot complete, including reopen', async () => {
  const f = fixture(); await solve(f); const old = notification(f);
  f.state.available = false; f.view.invalidate('Panel closed.'); f.view.acceptNativeProof(old); assert.equal(complete(f.status.textContent), false);
  f.state.available = true; f.view.refresh(); assert.equal(complete(f.status.textContent), false);
});

test('[FAKE UI] same-seed reload clears completion and requires fresh repair and native run', async () => {
  const f = fixture(); await solve(f); const old = notification(f); f.view.acceptNativeProof(old); assert.equal(complete(f.status.textContent), true);
  f.state.seed = 1; await f.stage(); await f.cancel();
  f.state.seed = 0; await f.stage(); await f.use(); f.view.acceptNativeProof(old);
  assert.equal(complete(f.status.textContent), false); assert.deepEqual(f.state.input.route, []);
  assert.deepEqual(f.state.input.world, createWorldRepairChallenge(0).world);
});

test('[FAKE UI] active challenge survives map edits and can return from invalid edit to ready', async () => {
  const f = fixture(); const repair = await solve(f);
  const secondWall = f.state.input.world.tiles.indexOf(1); f.state.input.world.tiles[secondWall] = 0; f.state.revision++; f.view.refresh();
  assert.ok(f.nodes().some(node => /Only one wall may change/.test(node.textContent))); assert.equal(complete(f.status.textContent), false);
  f.state.input.world = copyWorld(repair.world); f.state.revision++; f.view.refresh();
  assert.ok(f.nodes().some(node => /One wall removed and every signal/.test(node.textContent))); f.view.acceptNativeProof(notification(f)); assert.equal(complete(f.status.textContent), true);
});

test('[FAKE UI] stale-review refresh moves focus out of hidden review without stealing external focus', async () => {
  const f = fixture(); await f.stage();
  assert.equal(f.document.activeElement.tagName, 'H5');
  f.state.revision++; f.view.refresh();
  assert.equal(visible(f.document.activeElement), true, 'A stale preview must not leave keyboard focus in its hidden heading');
  await f.stage(); const outside = f.document.createElement('button'); outside.focus(); f.state.revision++; f.view.refresh();
  assert.equal(f.document.activeElement, outside, 'A newer external focus target must be preserved');
});

test('[FAKE UI] re-entrant Use from replacement callback still applies the map once', async () => {
  let f;
  f = fixture({ replaceMap: (world, state) => {
    f.use(); state.input.world = copyWorld(world); state.input.route = []; state.revision++; return true;
  } });
  await load(f); assert.equal(f.replacements.length, 1);
});

for (const [label, mutate] of [
  ['wrong proof format', event => { event.proof.format = 'second-life-world-challenge'; }],
  ['wrong proof version', event => { event.proof.version = 2; }],
  ['non-null mismatch', event => { event.proof.mismatch = { step: 0, field: 'position' }; }],
  ['proof map changed', event => { event.proof.world.tiles[0] = 0; }],
  ['proof drawing changed', event => { event.proof.pixels[0] = 2; }],
  ['proof route changed', event => { event.proof.route[0] = 'up'; if (event.proof.route[0] === event.input.route[0]) event.proof.route[0] = 'down'; }],
  ['checkpoint order changed', event => { event.proof.observations[1].step = 2; }],
]) test('[FAKE UI] ' + label + ' cannot complete a repair', async () => {
  const f = fixture(); await solve(f); const event = notification(f); mutate(event); f.view.acceptNativeProof(event);
  assert.equal(complete(f.status.textContent), false);
});
