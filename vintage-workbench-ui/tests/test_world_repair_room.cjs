'use strict';
// Real Room/Foundry controllers with deterministic DOM and fake proof/runtime
// transports. These lifecycle tests are NOT native or rendered-browser evidence.
const test = require('node:test');
const assert = require('node:assert/strict');
const { createHash, webcrypto } = require('node:crypto');
const { ready, flush, start, edit } = require('./test_room_ui.cjs');
const plain = value => JSON.parse(JSON.stringify(value));
const snapshot = e => plain(e.value('spriteFoundry.snapshot()'));
const hash = bytes => createHash('sha256').update(bytes).digest('hex');
const gate = () => { let resolve, reject; const promise = new Promise((yes, no) => { resolve = yes; reject = no; }); return { promise, resolve, reject }; };
function all(root) { return [root, ...(root.children || []).flatMap(all)]; }
function controls(e) {
  const nodes = () => all(e.e.worldEditor);
  const repair = nodes().find(node => node.className === 'world-repair'); assert.ok(repair, 'Repair view is wired into World Foundry');
  const button = text => { const found = nodes().find(node => node.tagName === 'BUTTON' && node.textContent === text); assert.ok(found, 'Button: ' + text); return found; };
  return { nodes, repair, button, stage: button('New repair challenge'), use: button('Use this challenge map'), cancel: all(repair).find(node => node.textContent === 'Cancel'),
    status: all(repair).find(node => node.id === 'worldRepairStatus'),
    output: nodes().find(node => node.className === 'world-native-proof-output'),
    cells: () => e.e.worldGrid.children.flatMap(row => row.children) };
}
async function open(options = {}) {
  const e = await ready(false, { nesReady: true, ...options });
  e.ctx.crypto = { getRandomValues(array) { array[0] = 0; return array; }, subtle: webcrypto.subtle };
  e.e.foundryToggle.click(); e.e.worldMode.value = 'world'; e.e.worldMode.fire('change');
  return { e, c: controls(e) };
}
async function load(c) { c.stage.click(); c.use.click(); await flush(); assert.match(c.status.textContent, /Challenge loaded/); }
async function solve(e, c, { route = true } = {}) {
  await load(c);
  const { enumerateRepairs } = await import('./test_world_repair_helpers.mjs');
  const candidate = enumerateRepairs({ world: snapshot(e).world }).find(value => value.route !== null); assert.ok(candidate);
  e.e.worldPaint.value = '0'; e.e.worldPaint.fire('change'); c.cells()[candidate.index].click();
  c.button('Test map').click();
  if (route) for (const direction of candidate.route) c.button('Move ' + direction).click();
  await flush(); return candidate;
}
async function fakeProof(input) {
  const { independentCheckpoints } = await import('./test_world_repair_helpers.mjs');
  const data = plain(input);
  const observations = independentCheckpoints(data.world, data.route).map((value, step) => {
    const state = { position: value.position, remaining: value.remaining, won: value.won, mapSha256: hash(Uint8Array.from(value.tiles)) };
    return { step, direction: step ? data.route[step - 1] : null, expected: { ...state }, observed: { ...state }, matched: true };
  });
  return { format: 'second-life-world-native-proof', version: 1, target: 'nes', status: 'matched', mismatch: null,
    world: data.world, pixels: data.pixels, route: data.route, totalMoves: data.route.length, comparedMoves: data.route.length, observations,
    source: 'FAKE UI TEST ONLY', program: new Uint8Array(40976), frame: new Uint8Array(245760), width: 256, height: 240,
    sourceSha256: 'a'.repeat(64), binarySha256: 'b'.repeat(64), frameSha256: 'c'.repeat(64), inputSha256: hash(JSON.stringify(data)),
    compilerVersion: 'FAKE UI TEST ONLY', runtimeVersion: 'FAKE UI TEST ONLY' };
}
const verified = c => /^Repair verified\./.test(c.status.textContent);

test('[FAKE ROOM] preview and Use preserve dirty source, drawing and live runtime; map Undo/Redo works', async () => {
  const { e, c } = await open(); edit(e, '; user source stays here'); const live = await start(e);
  const before = snapshot(e), source = e.e.source.value, build = e.value('lastBuild'), builds = e.builds.length;
  c.stage.click(); assert.deepEqual(snapshot(e), before); assert.equal(live.stops, 0);
  c.use.click(); await flush(); assert.notDeepEqual(snapshot(e).world, before.world); assert.deepEqual(snapshot(e).pixels, before.pixels);
  assert.equal(e.e.source.value, source); assert.equal(e.value('controller.dirty'), true); assert.equal(e.value('lastBuild'), build);
  assert.equal(live.stops, 0); assert.equal(live.status.state, 'running'); assert.equal(e.instances.length, 1); assert.equal(e.builds.length, builds);
  assert.equal(c.button('Verify route on NES').disabled, true); assert.equal(verified(c), false);
  const loaded = snapshot(e).world; e.e.worldUndo.click(); assert.deepEqual(snapshot(e).world, before.world); e.e.worldRedo.click(); assert.deepEqual(snapshot(e).world, loaded);
  assert.deepEqual(snapshot(e).pixels, before.pixels); assert.equal(e.document.downloads.length, 0);
});

test('[FAKE ROOM] editor win does not complete; only fresh matched native callback completes current challenge', async () => {
  const pending = gate(), runs = [];
  const { e, c } = await open({ worldNativeProofRunner: (input, options) => { runs.push({ input, options }); return pending.promise; } });
  const candidate = await solve(e, c); assert.equal(verified(c), false);
  assert.ok(c.nodes().some(node => node.id === 'worldPlaytestStatus' && /Map complete/.test(node.textContent)));
  c.button('Verify route on NES').click(); await flush(); assert.equal(runs.length, 1); assert.deepEqual(Array.from(runs[0].input.route), candidate.route);
  pending.resolve(await fakeProof(runs[0].input)); await flush(); assert.equal(verified(c), true, c.status.textContent);
  assert.equal(e.builds.length, 0); assert.equal(e.instances.length, 0); assert.equal(e.document.downloads.length, 0);
  e.e.foundryClose.click(); e.e.foundryToggle.click(); assert.equal(verified(c), false);
});

for (const [label, mutate] of [
  ['close/reopen', e => { e.e.foundryClose.click(); e.e.foundryToggle.click(); }],
  ['mode switch', e => { e.e.worldMode.value = 'sprite'; e.e.worldMode.fire('change'); e.e.worldMode.value = 'world'; e.e.worldMode.fire('change'); }],
  ['map Undo', e => e.e.worldUndo.click()],
  ['sprite edit', e => { e.e.foundryPaint.value = '2'; e.e.foundryPaint.fire('change'); e.e.foundryGrid.querySelectorAll('button')[0].click(); }],
  ['restart test', (_e, c) => c.button('Restart test').click()],
  ['new challenge Use', (_e, c) => { c.stage.click(); c.use.click(); }],
]) for (const outcome of ['resolve', 'reject']) test('[FAKE ROOM] pending proof ' + outcome + ' stays obsolete after ' + label, async () => {
  const pending = gate(), runs = [];
  const { e, c } = await open({ worldNativeProofRunner: (input, options) => { runs.push({ input, options }); return pending.promise; } });
  await solve(e, c); c.button('Verify route on NES').click(); await flush(); assert.equal(runs.length, 1);
  mutate(e, c); await flush(); assert.equal(runs[0].options.signal.aborted, true, label + ' must cancel pending verification');
  const before = c.status.textContent;
  if (outcome === 'resolve') pending.resolve(await fakeProof(runs[0].input)); else pending.reject(new Error('Old failure after ' + label));
  await flush(); assert.equal(c.output.children.length, 0); assert.equal(verified(c), false); assert.equal(c.status.textContent, before);
  assert.equal(e.builds.length, 0); assert.equal(e.instances.length, 0); assert.equal(e.document.downloads.length, 0);
});

test('[FAKE ROOM] preview cancellation does not abort an otherwise current pending native run', async () => {
  const pending = gate(), runs = [];
  const { e, c } = await open({ worldNativeProofRunner: (input, options) => { runs.push({ input, options }); return pending.promise; } });
  await solve(e, c); c.button('Verify route on NES').click(); await flush(); c.stage.click(); c.cancel.click();
  assert.equal(runs[0].options.signal.aborted, false); pending.resolve(await fakeProof(runs[0].input)); await flush(); assert.equal(verified(c), true);
});

test('[FAKE ROOM] identical baseline reload clears route/proof even if changed() short-circuits', async () => {
  const { e, c } = await open(); await load(c); const before = snapshot(e).world;
  c.stage.click(); c.cancel.click(); // repeated random zero advances lastSeed to 1, without loading it.
  c.stage.click(); c.use.click(); await flush(); assert.deepEqual(snapshot(e).world, before);
  assert.equal(c.button('Verify route on NES').disabled, true); assert.equal(verified(c), false);
  assert.equal(e.instances.length, 0); assert.equal(e.builds.length, 0);
});

test('[FAKE ROOM] new input cancels verification without requiring a map revision change', async () => {
  const pending = gate(), runs = [];
  const { e, c } = await open({ worldNativeProofRunner: (input, options) => { runs.push({ input, options }); return pending.promise; } });
  const candidate = await solve(e, c, { route: false });
  c.button('Move ' + candidate.route[0]).click(); c.button('Verify route on NES').click(); await flush();
  c.button('Move ' + candidate.route[1]).click(); assert.equal(runs[0].options.signal.aborted, true);
  pending.resolve(await fakeProof(runs[0].input)); await flush(); assert.equal(verified(c), false); assert.equal(c.output.children.length, 0);
});

test('[FAKE ROOM] external world import clears completion and never imports native success', async () => {
  const pending = gate(), runs = [];
  const { e, c } = await open({ worldNativeProofRunner: (input, options) => { runs.push({ input, options }); return pending.promise; } });
  await solve(e, c); c.button('Verify route on NES').click(); await flush(); pending.resolve(await fakeProof(runs[0].input)); await flush(); assert.equal(verified(c), true);
  const { serializeWorldDrawing, createWorld } = await import('../src/world-foundry-core.mjs');
  const text = serializeWorldDrawing(createWorld(), snapshot(e).pixels);
  e.e.worldImport.fire('change', { target: { files: [{ size: Buffer.byteLength(text), text: async () => text }], value: 'world.json' } });
  await flush(); assert.equal(verified(c), false); assert.equal(c.output.children.length, 0); assert.equal(c.button('Verify route on NES').disabled, true);
  assert.equal(e.instances.length, 0); assert.equal(e.builds.length, 0);
});

for (const outcome of ['incomplete', 'mismatch', 'failure']) test('[FAKE ROOM] current native ' + outcome + ' cannot award repair completion', async () => {
  const pending = gate(), runs = [];
  const { e, c } = await open({ worldNativeProofRunner: (input, options) => { runs.push({ input, options }); return pending.promise; } });
  const candidate = await solve(e, c, { route: outcome !== 'incomplete' });
  if (outcome === 'incomplete') c.button('Move ' + candidate.route[0]).click();
  c.button('Verify route on NES').click(); await flush();
  if (outcome === 'failure') pending.reject(new Error('Injected unavailable native compiler'));
  else {
    const proof = await fakeProof(runs[0].input);
    if (outcome === 'mismatch') {
      proof.status = 'mismatch'; const last = proof.observations.at(-1);
      last.observed.position = (last.observed.position + 1) % 192; last.matched = false;
      proof.mismatch = { step: last.step, field: 'position', expected: last.expected.position, observed: last.observed.position };
    }
    pending.resolve(proof);
  }
  await flush(); assert.equal(verified(c), false);
  assert.equal(e.instances.length, 0); assert.equal(e.builds.length, 0); assert.equal(e.document.downloads.length, 0);
});
