import test from 'node:test';
import assert from 'node:assert/strict';
import { createEditorProofBridge } from '../src/vice-editor-proof-bridge.mjs';

const FORMAT = 'test-debug-format';
const SOURCE = 'lda #1\nsta $d020\nrts\n';
// PRG: load $0801, 12-byte BASIC stub, then LDA #$01 at $080D, STA $D020 at $080F, RTS at $0812.
const PRG = [0x01, 0x08,
  0x0b, 0x08, 0x0a, 0x00, 0x9e, 0x32, 0x30, 0x36, 0x31, 0x00, 0x00, 0x00,
  0xa9, 0x01, 0x8d, 0x20, 0xd0, 0x60];

/** Compiled lines 1..3 map to different workspace files and lines. */
const compiled = () => ({
  program: Uint8Array.from(PRG),
  debugInfo: { format: FORMAT, locations: [[0x080d, 1, 2], [0x080f, 2, 3], [0x0812, 3, 1]] },
  lineMap: [{ path: 'src/main.asm', line: 10 }, { path: 'src/util.asm', line: 4 }, { path: 'src/util.asm', line: 5 }],
  source: SOURCE,
});

const flush = () => new Promise((resolve) => setImmediate(resolve));

function defer() {
  let resolve;
  let reject;
  const promise = new Promise((res, rej) => { resolve = res; reject = rej; });
  return { promise, resolve, reject };
}

function make({ onChange } = {}) {
  const calls = [];
  const events = [];
  const queries = [];
  let current = { projectVersion: 'p1', source: SOURCE };
  const bridge = createEditorProofBridge({
    debugFormat: FORMAT,
    getCurrentSource: () => current,
    queryCode: (observation, count) => {
      calls.push({ observation, count });
      const d = defer();
      queries.push(d);
      return d.promise;
    },
    onChange: onChange ?? ((state) => events.push(state)),
  });
  return { bridge, calls, events, queries, setCurrent: (value) => { current = value; } };
}

const adopt = (h, runId = 'r1', build = compiled()) => h.bridge.adoptBuild({ compiled: build, runId, projectVersion: 'p1' });

const stopObs = (pc, over = {}) => Object.freeze({
  observation: 'pre-opcode-stop',
  frame: 'partial',
  reachedBy: 'run',
  reason: 'breakpoint',
  nextOpcodePc: pc,
  registers: Object.freeze({ a: 0, x: 1, y: 2, sp: 0xfd, p: 0x24 }),
  clock: 1000n,
  frameEndSignalled: false,
  source: null,
  ...over,
});

const pausedStatus = (observation) => ({
  state: 'paused',
  viceProbeSupported: true,
  viceProbeBusy: false,
  viceProbe: { frame: 'partial', breakpoint: null, observation },
});

const report = (observation, over = {}) => ({ runId: 'r1', projectVersion: 'p1', status: pausedStatus(observation), ...over });

const codeResult = (observation, bytes, backing, over = {}) => ({
  kind: 'cpu-view-code',
  stop: observation,
  pc: observation.nextOpcodePc,
  count: bytes.length,
  memoryConfig: 7,
  bytes,
  backing,
  source: null,
  ...over,
});

const LDA = [0xa9, 0x01];
const STA = [0x8d, 0x20, 0xd0];

async function verifiedAtLda(h) {
  adopt(h);
  const obs = stopObs(0x080d);
  h.bridge.observe(report(obs));
  h.queries[0].resolve(codeResult(obs, LDA, ['ram', 'ram']));
  await flush();
  assert.equal(h.bridge.getState().phase, 'verified');
  return obs;
}

test('options are validated', () => {
  assert.throws(() => createEditorProofBridge({}), TypeError);
  assert.throws(() => createEditorProofBridge({ debugFormat: FORMAT, getCurrentSource() {}, queryCode() {}, onChange: 3 }), TypeError);
});

test('publishes the original workspace path and line for a proven RAM instruction', async () => {
  const h = make();
  const result = adopt(h);
  assert.equal(result.ok, true);
  assert.equal(result.mappingCount, 3);
  const obs = stopObs(0x080d);
  h.bridge.observe(report(obs));
  assert.equal(h.calls.length, 1);
  assert.equal(h.calls[0].observation, obs);
  assert.equal(h.calls[0].count, 2);
  assert.equal(h.bridge.getState().phase, 'pending');
  assert.equal(h.bridge.getState().highlight, null);
  h.queries[0].resolve(codeResult(obs, LDA, ['ram', 'ram']));
  await flush();
  const { highlight, phase } = h.bridge.getState();
  assert.equal(phase, 'verified');
  assert.equal(highlight.path, 'src/main.asm');
  assert.equal(highlight.line, 10);
  assert.equal(highlight.pc, 0x080d);
  assert.equal(highlight.size, 2);
  assert.deepEqual([...highlight.bytes], LDA);
  assert.equal(highlight.runId, 'r1');
  assert.equal(highlight.stopReason, 'breakpoint');
  assert.equal(highlight.clock, '1000');
  assert.ok(Object.isFrozen(highlight));
  assert.equal(h.events.at(-1).highlight, highlight);
});

test('maps a second instruction to its own workspace file and line', async () => {
  const h = make();
  adopt(h);
  const obs = stopObs(0x080f, { reason: 'step', reachedBy: 'step' });
  h.bridge.observe(report(obs));
  assert.equal(h.calls[0].count, 3);
  h.queries[0].resolve(codeResult(obs, STA, ['ram', 'ram', 'ram']));
  await flush();
  const { highlight } = h.bridge.getState();
  assert.equal(highlight.path, 'src/util.asm');
  assert.equal(highlight.line, 4);
  assert.equal(highlight.stopReason, 'step');
});

test('call-bound is accepted, unspecified-stop is refused without a query', async () => {
  const h = make();
  adopt(h);
  const bound = stopObs(0x080d, { reason: 'call-bound' });
  h.bridge.observe(report(bound));
  h.queries[0].resolve(codeResult(bound, LDA, ['ram', 'ram']));
  await flush();
  assert.equal(h.bridge.getState().phase, 'verified');
  const unspecified = stopObs(0x080d, { reason: 'unspecified-stop', clock: 2000n });
  h.bridge.observe(report(unspecified));
  assert.equal(h.calls.length, 1);
  assert.equal(h.bridge.getState().reason, 'unspecified-stop');
  assert.equal(h.bridge.getState().highlight, null);
  h.bridge.observe(report(stopObs(0x080d, { reason: 'mystery', clock: 3000n })));
  assert.equal(h.bridge.getState().reason, 'unsupported-reason');
});

test('an operand byte, a ROM address and an unmapped RAM address are never queried', () => {
  const h = make();
  adopt(h);
  for (const pc of [0x080e, 0x0810, 0xa000, 0xe000, 0x0801, 0x0900]) {
    h.bridge.observe(report(stopObs(pc, { clock: BigInt(pc) })));
    assert.equal(h.bridge.getState().reason, 'no-mapping', `pc ${pc.toString(16)}`);
    assert.equal(h.bridge.getState().highlight, null);
  }
  assert.equal(h.calls.length, 0);
});

test('ROM backing is refused even when the bytes equal the PRG bytes', async () => {
  const h = make();
  adopt(h);
  const obs = stopObs(0x080d);
  h.bridge.observe(report(obs));
  h.queries[0].resolve(codeResult(obs, LDA, ['basic-rom', 'basic-rom']));
  await flush();
  assert.equal(h.bridge.getState().phase, 'refused');
  assert.equal(h.bridge.getState().reason, 'rom-backing');
  assert.equal(h.bridge.getState().highlight, null);
});

test('one ROM byte among RAM bytes is refused, changed bytes are refused', async () => {
  const h = make();
  adopt(h);
  const obs = stopObs(0x080f);
  h.bridge.observe(report(obs));
  h.queries[0].resolve(codeResult(obs, STA, ['ram', 'kernal-rom', 'ram']));
  await flush();
  assert.equal(h.bridge.getState().reason, 'rom-backing');
  const next = stopObs(0x080d, { clock: 5n });
  h.bridge.observe(report(next));
  h.queries[1].resolve(codeResult(next, [0xa9, 0x02], ['ram', 'ram']));
  await flush();
  assert.equal(h.bridge.getState().reason, 'bytes-changed');
  assert.equal(h.bridge.getState().highlight, null);
});

test('malformed or mismatched replies are refused', async () => {
  const cases = [
    ['stale-stop', (obs) => codeResult(obs, LDA, ['ram', 'ram'], { stop: stopObs(0x080d, { clock: 999n }) })],
    ['invalid-native', (obs) => ({ ...codeResult(obs, LDA, ['ram', 'ram']), extra: 1 })],
    ['invalid-native', (obs) => codeResult(obs, LDA, ['ram', 'ram'], { source: { path: 'x', line: 1 } })],
    ['invalid-native', (obs) => codeResult(obs, LDA, ['ram', 'ram'], { count: 3 })],
    ['invalid-native', (obs) => codeResult(obs, LDA, ['ram', 'ram'], { kind: 'other' })],
    ['invalid-native', (obs) => codeResult(obs, LDA, ['ram', 'io'])],
    ['invalid-native', (obs) => codeResult(obs, [0xa9], ['ram'])],
    ['invalid-native', (obs) => codeResult(obs, LDA, ['ram', 'ram'], { memoryConfig: 8 })],
    ['invalid-native', (obs) => codeResult(obs, LDA, ['ram', 'ram'], { pc: 0x080e })],
    ['invalid-native', () => null],
  ];
  for (const [reason, make_reply] of cases) {
    const h = make();
    adopt(h);
    const obs = stopObs(0x080d);
    h.bridge.observe(report(obs));
    h.queries[0].resolve(make_reply(obs));
    await flush();
    assert.equal(h.bridge.getState().reason, reason);
    assert.equal(h.bridge.getState().highlight, null);
  }
});

test('a rejected query refuses with its error code and no highlight', async () => {
  const h = make();
  adopt(h);
  h.bridge.observe(report(stopObs(0x080d)));
  h.queries[0].reject(Object.assign(new Error('boom'), { code: 'stale-observation' }));
  await flush();
  const state = h.bridge.getState();
  assert.equal(state.phase, 'refused');
  assert.equal(state.reason, 'query-failed');
  assert.equal(state.detail, 'stale-observation');
  assert.equal(state.highlight, null);
});

test('the same stop seen again does not query again', async () => {
  const h = make();
  adopt(h);
  const obs = stopObs(0x080d);
  h.bridge.observe(report(obs));
  h.bridge.observe(report(obs));
  h.bridge.observe(report(stopObs(0x080d)));
  assert.equal(h.calls.length, 1);
  h.queries[0].resolve(codeResult(obs, LDA, ['ram', 'ram']));
  await flush();
  h.bridge.observe(report(stopObs(0x080d)));
  assert.equal(h.calls.length, 1);
  assert.equal(h.bridge.getState().phase, 'verified');
});

test('running, error and frame-boundary statuses clear the highlight', async () => {
  const h = make();
  await verifiedAtLda(h);
  h.bridge.observe({ runId: 'r1', projectVersion: 'p1', status: { state: 'running', viceProbe: { frame: 'partial', breakpoint: null, observation: null } } });
  assert.equal(h.bridge.getState().reason, 'resumed');
  assert.equal(h.bridge.getState().highlight, null);

  const g = make();
  await verifiedAtLda(g);
  g.bridge.observe({ runId: 'r1', projectVersion: 'p1', status: { state: 'error', error: 'x' } });
  assert.equal(g.bridge.getState().reason, 'failed');
  assert.equal(g.bridge.getState().highlight, null);

  const f = make();
  await verifiedAtLda(f);
  f.bridge.observe({ runId: 'r1', projectVersion: 'p1', status: { state: 'paused', viceProbe: { frame: 'complete', breakpoint: null, observation: null } } });
  assert.equal(f.bridge.getState().reason, 'frame-boundary');
  assert.equal(f.bridge.getState().highlight, null);

  const e = make();
  await verifiedAtLda(e);
  e.bridge.observe({ runId: 'r1', projectVersion: 'p1', status: 'garbage' });
  assert.equal(e.bridge.getState().highlight, null);
});

test('noteResume clears the highlight and a stale status cannot bring it back', async () => {
  const h = make();
  const obs = await verifiedAtLda(h);
  h.bridge.noteResume();
  assert.equal(h.bridge.getState().reason, 'resumed');
  assert.equal(h.bridge.getState().highlight, null);
  h.bridge.observe(report(obs));
  assert.equal(h.calls.length, 1);
  assert.equal(h.bridge.getState().highlight, null);
  // A different stop is a new stop and is queried.
  const next = stopObs(0x080f, { reason: 'step', clock: 1010n });
  h.bridge.observe(report(next));
  assert.equal(h.calls.length, 2);
});

test('an edit retires the build and ignores the outstanding reply', async () => {
  const h = make();
  adopt(h);
  const obs = stopObs(0x080d);
  h.bridge.observe(report(obs));
  h.bridge.noteEdit();
  h.queries[0].resolve(codeResult(obs, LDA, ['ram', 'ram']));
  await flush();
  assert.equal(h.bridge.getState().phase, 'idle');
  assert.equal(h.bridge.getState().reason, 'edited');
  assert.equal(h.bridge.getState().highlight, null);
  // Even a source that equals the compiled one again is not trusted without a new build.
  h.bridge.observe(report(stopObs(0x080d, { clock: 7n })));
  assert.equal(h.calls.length, 1);
  assert.equal(h.bridge.getState().reason, 'no-build');
});

test('a verified highlight is cleared by an edit or a project switch', async () => {
  const h = make();
  await verifiedAtLda(h);
  h.bridge.noteEdit();
  assert.equal(h.bridge.getState().highlight, null);
  const g = make();
  await verifiedAtLda(g);
  g.bridge.noteSwitch();
  assert.equal(g.bridge.getState().reason, 'switched');
  assert.equal(g.bridge.getState().highlight, null);
});

test('different editor source or project version when the reply arrives is refused and retires the build', async () => {
  for (const changed of [{ projectVersion: 'p1', source: SOURCE + 'nop\n' }, { projectVersion: 'p2', source: SOURCE }, null]) {
    const h = make();
    adopt(h);
    const obs = stopObs(0x080d);
    h.bridge.observe(report(obs));
    h.setCurrent(changed);
    h.queries[0].resolve(codeResult(obs, LDA, ['ram', 'ram']));
    await flush();
    assert.equal(h.bridge.getState().reason, 'stale-source');
    assert.equal(h.bridge.getState().highlight, null);
    h.bridge.observe(report(stopObs(0x080d, { clock: 9n })));
    assert.equal(h.bridge.getState().reason, 'no-build');
  }
});

test('a changed editor is refused before a query is sent', () => {
  const h = make();
  adopt(h);
  h.setCurrent({ projectVersion: 'p1', source: 'changed' });
  h.bridge.observe(report(stopObs(0x080d)));
  assert.equal(h.calls.length, 0);
  assert.equal(h.bridge.getState().reason, 'stale-source');
});

test('adoptBuild refuses a build that no longer matches the editor', () => {
  const h = make();
  h.setCurrent({ projectVersion: 'p2', source: SOURCE });
  const result = adopt(h);
  assert.equal(result.ok, false);
  assert.equal(result.code, 'stale-source');
  assert.equal(h.bridge.getState().reason, 'stale-source');
});

test('adoptBuild rejects bad debug info and proof-level mapping faults', () => {
  const bad = (change) => {
    const build = compiled();
    change(build);
    return adopt(make(), 'r1', build);
  };
  assert.equal(bad((b) => { b.debugInfo.format = 'other'; }).code, 'invalid-debug-info');
  assert.equal(bad((b) => { b.debugInfo.locations = []; }).code, 'invalid-debug-info');
  assert.equal(bad((b) => { b.debugInfo.locations = [[0x080d, 1]]; }).code, 'invalid-debug-info');
  assert.equal(bad((b) => { b.debugInfo.locations = [[0x080d, 1, undefined]]; }).code, 'invalid-debug-info');
  assert.equal(bad((b) => { b.debugInfo.locations = [[0x080d, 4, 2]]; }).code, 'invalid-debug-info');
  assert.equal(bad((b) => { b.debugInfo.locations = [[0x080d, 0, 2]]; }).code, 'invalid-debug-info');
  assert.equal(bad((b) => { b.debugInfo.locations = [[0.5, 1, 2]]; }).code, 'invalid-debug-info');
  assert.equal(bad((b) => { b.lineMap[0] = { path: 7, line: 1 }; }).code, 'invalid-debug-info');
  assert.equal(bad((b) => { b.lineMap = null; }).code, 'invalid-build');
  assert.equal(bad((b) => { b.source = 5; }).code, 'invalid-build');
  assert.equal(bad((b) => { b.debugInfo.locations = [[0x080d, 1, 3]]; }).code, 'size-mismatch');
  assert.equal(bad((b) => { b.debugInfo.locations = [[0x080e, 1, 1]]; }).code, 'size-mismatch');
  assert.equal(bad((b) => { b.debugInfo.locations = [[0x0801, 1, 2]]; }).code, 'size-mismatch');
  assert.equal(bad((b) => { b.debugInfo.locations = [[0x080d, 1, 2], [0x080d, 2, 2]]; }).code, 'ambiguous-mapping');
  assert.equal(bad((b) => { b.program = [...PRG]; }).code, 'invalid-program');
  assert.equal(adopt(make(), '').code, 'invalid-run');
  assert.equal(make().bridge.adoptBuild(null).code, 'invalid-build');
});

test('a new stop retires the outstanding request; its late reply is ignored', async () => {
  const h = make();
  adopt(h);
  const a = stopObs(0x080d, { clock: 1000n });
  const b = stopObs(0x080f, { clock: 2000n, reason: 'step' });
  h.bridge.observe(report(a));
  h.bridge.observe(report(b));
  // The adapter allows one query at a time, so the second waits.
  assert.equal(h.calls.length, 1);
  h.queries[0].resolve(codeResult(a, LDA, ['ram', 'ram']));
  await flush();
  assert.equal(h.bridge.getState().highlight, null);
  assert.equal(h.calls.length, 2);
  assert.equal(h.calls[1].count, 3);
  assert.equal(h.calls[1].observation, b);
  h.queries[1].resolve(codeResult(b, STA, ['ram', 'ram', 'ram']));
  await flush();
  assert.equal(h.bridge.getState().highlight.line, 4);
  assert.equal(h.bridge.getState().highlight.pc, 0x080f);
  assert.ok(h.events.every((state) => !state.highlight || state.highlight.pc === 0x080f));
});

test('a reply that echoes another stop is not accepted for the current stop', async () => {
  const h = make();
  adopt(h);
  const a = stopObs(0x080d, { clock: 1000n });
  h.bridge.observe(report(a));
  h.queries[0].resolve(codeResult(stopObs(0x080d, { clock: 1000n, registers: { a: 9, x: 1, y: 2, sp: 0xfd, p: 0x24 } }), LDA, ['ram', 'ram']));
  await flush();
  assert.equal(h.bridge.getState().reason, 'stale-stop');
});

test('a run switch retires the outstanding request and rejects reports tagged with the old run', async () => {
  const h = make();
  adopt(h, 'r1');
  const obs = stopObs(0x080d);
  h.bridge.observe(report(obs));
  assert.equal(adopt(h, 'r2').ok, true);
  h.queries[0].resolve(codeResult(obs, LDA, ['ram', 'ram']));
  await flush();
  assert.equal(h.bridge.getState().highlight, null);
  assert.notEqual(h.bridge.getState().phase, 'verified');
  h.bridge.observe(report(obs));
  assert.equal(h.bridge.getState().reason, 'stale-run');
  assert.equal(h.calls.length, 1);
  const fresh = stopObs(0x080d, { clock: 5000n });
  h.bridge.observe(report(fresh, { runId: 'r2' }));
  assert.equal(h.calls.length, 2);
  h.queries[1].resolve(codeResult(fresh, LDA, ['ram', 'ram']));
  await flush();
  assert.equal(h.bridge.getState().highlight.runId, 'r2');
});

test('a report tagged with another project version is refused and clears the highlight', async () => {
  const h = make();
  const obs = await verifiedAtLda(h);
  h.bridge.observe(report(obs, { projectVersion: 'p2' }));
  assert.equal(h.bridge.getState().reason, 'stale-project');
  assert.equal(h.bridge.getState().highlight, null);
});

test('endRun retires only the adopted run', async () => {
  const h = make();
  await verifiedAtLda(h);
  h.bridge.endRun('other');
  assert.equal(h.bridge.getState().phase, 'verified');
  h.bridge.endRun('r1');
  assert.equal(h.bridge.getState().reason, 'run-ended');
  assert.equal(h.bridge.getState().highlight, null);
});

test('observations that are not the exact stop shape are refused', () => {
  const bad = [
    stopObs(0x080d, { source: 'x' }),
    stopObs(0x080d, { frame: 'complete' }),
    stopObs(0x080d, { observation: 'after-frame' }),
    stopObs(0x080d, { nextOpcodePc: 0x10000 }),
    stopObs(0x080d, { clock: 5 }),
    stopObs(0x080d, { registers: { a: 0, x: 0, y: 0, sp: 0, p: 256 } }),
    stopObs(0x080d, { extra: true }),
    null,
  ];
  for (const observation of bad) {
    const h = make();
    adopt(h);
    h.bridge.observe(report(observation));
    assert.equal(h.calls.length, 0);
    assert.equal(h.bridge.getState().highlight, null);
  }
});

test('mutating the caller data after adoption changes nothing', async () => {
  const h = make();
  const build = compiled();
  adopt(h, 'r1', build);
  build.program[14] = 0xea;
  build.lineMap[0].path = 'evil.asm';
  build.debugInfo.locations[0][1] = 2;
  const obs = stopObs(0x080d);
  h.bridge.observe(report(obs));
  h.queries[0].resolve(codeResult(obs, LDA, ['ram', 'ram']));
  await flush();
  assert.equal(h.bridge.getState().highlight.path, 'src/main.asm');
});

test('a throwing listener and a throwing queryCode do not break the bridge', async () => {
  const h = make({ onChange: () => { throw new Error('listener'); } });
  adopt(h);
  const obs = stopObs(0x080d);
  h.bridge.observe(report(obs));
  h.queries[0].resolve(codeResult(obs, LDA, ['ram', 'ram']));
  await flush();
  assert.equal(h.bridge.getState().phase, 'verified');

  const bridge = createEditorProofBridge({
    debugFormat: FORMAT,
    getCurrentSource: () => ({ projectVersion: 'p1', source: SOURCE }),
    queryCode: () => { throw Object.assign(new Error('sync'), { code: 'code-query-unsupported' }); },
  });
  assert.equal(bridge.adoptBuild({ compiled: compiled(), runId: 'r1', projectVersion: 'p1' }).ok, true);
  bridge.observe(report(stopObs(0x080d)));
  await flush();
  assert.equal(bridge.getState().reason, 'query-failed');
  assert.equal(bridge.getState().detail, 'code-query-unsupported');
});

test('dispose clears the highlight and silences the bridge', async () => {
  const h = make();
  await verifiedAtLda(h);
  const seen = h.events.length;
  h.bridge.dispose();
  assert.equal(h.bridge.getState().highlight, null);
  h.bridge.observe(report(stopObs(0x080d, { clock: 3n })));
  assert.equal(h.calls.length, 1);
  assert.equal(adopt(h).ok, false);
  assert.ok(h.events.length <= seen + 1);
});
