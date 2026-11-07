import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import vm from 'node:vm';
import { compileInWorker } from '../src/compilers/rgbds-core.mjs';
import { parseRGBDSSymbols } from '../src/compilers/rgbds-symbols.mjs';
import { prepareWorkspaceBuild } from '../src/workspace-source.mjs';
import * as proofModule from '../src/ghost-byte-proof.mjs';
import { CANONICAL, sha256, captureByteBuild, validateByteBuild, replayByteBuild, proveGhostByte, compareByteFrames, RUNTIME_SHA256 } from '../src/ghost-byte-proof.mjs';
import { runGhostByteProof } from '../src/ghost-byte-client.mjs';
const vendor = new URL('../src/vendor/', import.meta.url), wasmBinary = {};
for (const [name, file] of Object.entries({ rgbasm: 'rgbasm-DJFpVymF.wasm', rgblink: 'rgblink-w5-xozLA.wasm', rgbfix: 'rgbfix-CIGuq3nM.wasm' })) wasmBinary[name] = await readFile(new URL('rgbds/' + file, vendor));
const wrapper = await readFile(new URL('binjgb/binjgb.js', vendor), 'utf8'), emulatorWasm = await readFile(new URL('binjgb/binjgb.wasm', vendor));
const source = await readFile(new URL('../src/examples/ghost-garden.asm', import.meta.url), 'utf8');
async function build(source) {
  const prepared = prepareWorkspaceBuild({ version: 1, machineId: 'gameboy', source }, 'ghost-garden.asm');
  return { ...await compileInWorker(source, { wasmBinary }), source, kind: 'compiled', workspaceIdentity: prepared.identity, workspaceSha256: await sha256(prepared.identity) };
}
const pair = { original: await build(source), edited: await build(source.replace('DEF START_X           EQU 80', 'DEF START_X           EQU 96')) };
function runtimeFactory(audit = [], modify = x => x) {
  return async () => {
    const context = vm.createContext({ console, WebAssembly, Uint8Array, Int8Array, Uint16Array, Int16Array, Uint32Array, Int32Array, Float32Array, Float64Array, ArrayBuffer, TextDecoder, TextEncoder, setTimeout, clearTimeout, performance, URL });
    vm.runInContext(wrapper, context);
    const core = await context.Binjgb({ wasmBinary: emulatorWasm, print() {}, printErr() {} });
    const target = modify(core);
    return new Proxy(target, { get(object, key) {
      if (['_emulator_set_PC', '_emulator_write_mem', '_emulator_set_breakpoint', '_emulator_clear_breakpoints'].includes(key) || String(key).startsWith('_set_joyp_')) throw Error('Forbidden mutation/input/breakpoint API');
      if (['_emulator_delete', '_joypad_delete', '_free'].includes(key)) return (...args) => { audit.push(key); return object[key](...args); };
      return object[key];
    } });
  };
}
let measured;
test('genuine RGBDS symbols preserve exact ROM bytes and map definition/use accurately', async () => {
  for (const role of ['original', 'edited']) {
    assert.equal(pair[role].binarySha256, CANONICAL[role].rom);
    assert.equal(pair[role].sourceSha256, CANONICAL[role].source);
    const recipe = await validateByteBuild(pair[role], role);
    assert.equal(recipe.definitionLine, 24); assert.equal(recipe.load.line, 118); assert.equal(recipe.load.address, 0x1a3);
    assert.equal(recipe.wram, 0xc004); assert.equal(recipe.shadowX, 0xc001);
  }
  const parsed = parseRGBDSSymbols(pair.original.debugInfo.symbols);
  assert.equal(parsed.symbols.wGhostX.address, 0xc004); assert.equal(parsed.lines[118].address, 0x1a3);
});
test('genuine no-input WASM replay proves the complete byte chain, checksum and every RGBA pixel', async () => {
  assert.equal(await sha256(emulatorWasm), RUNTIME_SHA256);
  const audit = [];
  measured = await proveGhostByte(pair, { runtimeFactory: runtimeFactory(audit) });
  assert.deepEqual(audit, ['_emulator_delete', '_joypad_delete', '_free', '_emulator_delete', '_joypad_delete', '_free']);
  assert.deepEqual(measured.differences, [{ address: 0x14f, before: 0xe1, after: 0xf1 }, { address: 0x1a4, before: 0x50, after: 0x60 }]);
  for (const [role, value] of [['original', 80], ['edited', 96]]) {
    const trace = measured[role];
    assert.deepEqual(trace.checkpoints.map(p => p.ticks), [170532, 170548, 170656, 236648]);
    assert.deepEqual(trace.checkpoints.map(p => p.pc), [0x1a5, 0x1a8, 0x1ee, 0x1b9]);
    for (const [i, field] of ['A', 'wram', 'shadowX', 'oamX'].entries()) assert.equal(trace.checkpoints[i][field], value);
    assert.equal(trace.final.ticks, 4194304); assert.equal(trace.checkpoints[3].ly, 144);
  }
  assert.deepEqual(measured.picture, { changedPixels: 108, oldX: 72, newX: 88, y: 56, shift: 16, bounds: { minX: 72, maxX: 95, minY: 56, maxY: 63 } });
  assert.equal(measured.original.frameSha256, '2a18202f3e261383bb36b2d9f1b5cc25c071a8ed8e7ddd9cf9729f97d6474bfa');
  assert.equal(measured.edited.frameSha256, '2c67c2b79d1028b17622f0ab72a89a0eabd6c2513e758987ad13ace1d529debe');
  const repeat = await proveGhostByte(pair, { runtimeFactory: runtimeFactory() });
  assert.deepEqual(repeat, measured);
  if (process.env.GHOST_BYTE_WRITE_EVIDENCE === '1') {
    const dir = new URL('../artifacts/ghost-byte/', import.meta.url); await mkdir(dir, { recursive: true });
    const clean = structuredClone(measured); delete clean.original.frame; delete clean.edited.frame;
    await writeFile(new URL('wasm-evidence.json', dir), JSON.stringify({ scope: 'Actual RGBDS + binjgb in Node; not browser/device or physical hardware acceptance.', ...clean }, null, 2) + '\n');
  }
});
test('capture is independent of caller mutations', () => {
  const build = captureByteBuild(pair.original), captured = captureByteBuild(build);
  build.program[0] ^= 1; build.debugInfo.symbols = '';
  assert.equal(captured.program[0], pair.original.program[0]); assert.equal(captured.debugInfo.symbols, pair.original.debugInfo.symbols);
});
test('malformed, oversized, duplicate symbols and ambiguous lines fail closed', () => {
  for (const text of ['not symbols', 'x'.repeat(131073), '00:1234 Label\n00:5678 Label', '00:1234 __SEC_a_76_main.asm\n00:5678 __SEC_b_76_main.asm']) assert.throws(() => parseRGBDSSymbols(text));
});
test('unsupported edits, imports, forged hashes, workspace, symbols and opcodes cannot yield a proof', async () => {
  for (const mutate of [
    b => { b.source += '\n; other edit'; },
    b => { b.source += '\nDEF START_X EQU 80'; },
    b => { b.source = b.source.replace('EQU 80', 'EQU 40+40'); },
    b => { b.kind = 'imported'; b.source = null; },
    b => { b.binarySha256 = '0'.repeat(64); },
    b => { b.program[0x1a3] = 0; },
    b => { b.workspaceIdentity += ' '; },
    b => { b.debugInfo.symbols = b.debugInfo.symbols.replace('00:01a3 ', '00:01a2 '); },
    b => { b.debugInfo.symbols = b.debugInfo.symbols.replace('00:c004 wGhostX', '01:c004 wGhostX'); },
    b => { b.debugInfo.format = 'another-format'; },
    b => { b.compilerVersion = 'unknown'; },
  ]) {
    const original = captureByteBuild(pair.original); mutate(original);
    let called = false;
    await assert.rejects(proveGhostByte({ original, edited: pair.edited }, { runtimeFactory: () => { called = true; throw Error('must not initialize'); } }));
    assert.equal(called, false);
  }
});
test('real runtime releases all allocations on step, time, opcode, PC and propagation failures', async () => {
  const recipe = await validateByteBuild(pair.original, 'original');
  const cases = [
    { maxSteps: 1 }, { maxWallMs: -1 },
    { modify: m => { m._emulator_get_PC = () => 0; return m; } },
    { modify: m => { m._emulator_run_until_f64 = () => 0x10; return m; } },
    { modify: m => { m._emulator_get_A = () => 0; return m; } },
    { modify: m => { m._get_frame_buffer_size = () => 0; return m; } },
  ];
  for (const { modify, ...options } of cases) {
    const audit = [];
    await assert.rejects(replayByteBuild(pair.original, recipe, { runtimeFactory: runtimeFactory(audit, modify), ...options }));
    assert.deepEqual(audit, ['_emulator_delete', '_joypad_delete', '_free']);
  }
  const audit = [];
  await assert.rejects(replayByteBuild(pair.original, recipe, { runtimeFactory: runtimeFactory(audit, m => { m._joypad_new = () => 0; return m; }) }));
  assert.deepEqual(audit, ['_emulator_delete', '_free']);
});
test('cancellation before replay and during startup never produces evidence', async () => {
  const abort = new AbortController(); abort.abort();
  await assert.rejects(proveGhostByte(pair, { signal: abort.signal, runtimeFactory: () => { throw Error('should not run'); } }), { name: 'AbortError' });
  const recipe = await validateByteBuild(pair.original, 'original'), during = new AbortController(), audit = [];
  await assert.rejects(replayByteBuild(pair.original, recipe, { signal: during.signal, runtimeFactory: async () => { const m = await runtimeFactory(audit)(); during.abort(); return m; } }), { name: 'AbortError' });
  assert.deepEqual(audit, []);
});
test('frame comparison rejects outside changes and fabricated identical frames', () => {
  assert.ok(measured);
  const changed = { ...measured.edited, frame: measured.edited.frame.slice() }; changed.frame[0] ^= 1;
  assert.throws(() => compareByteFrames(measured.original, changed), /outside/);
  assert.throws(() => compareByteFrames(measured.original, { ...measured.edited, frame: measured.original.frame }), /translate|visible/);
});
function fakeWorker() { return { sent: [], terminations: 0, postMessage(...args) { this.sent.push(args); }, terminate() { this.terminations++; } }; }
test('disposable client terminates on success, error, unreadable message, abort and late response', async () => {
  for (const mode of ['success', 'error', 'unreadable', 'abort', 'runtime-error']) {
    const worker = fakeWorker(), abort = new AbortController();
    const promise = runGhostByteProof(pair, { createWorker: () => worker, signal: abort.signal });
    assert.equal(worker.sent.length, 1); assert.notEqual(worker.sent[0][0].original.program, pair.original.program);
    if (mode === 'success') { worker.onmessage({ data: { ok: true, result: { measured: true } } }); assert.deepEqual(await promise, { measured: true }); }
    else {
      if (mode === 'error') worker.onmessage({ data: { ok: false, error: 'failed' } });
      if (mode === 'unreadable') worker.onmessageerror();
      if (mode === 'runtime-error') worker.onerror({ message: 'cannot load' });
      if (mode === 'abort') abort.abort();
      await assert.rejects(promise);
    }
    worker.onmessage({ data: { ok: true, result: 'stale' } }); assert.equal(worker.terminations, 1);
  }
});
test('disposable client stops a hung worker and refuses pre-aborted work', async () => {
  const worker = fakeWorker(); await assert.rejects(runGhostByteProof(pair, { createWorker: () => worker, timeoutMs: 100 }), /timed out/); assert.equal(worker.terminations, 1);
  const abort = new AbortController(); abort.abort();
  await assert.rejects(runGhostByteProof(pair, { signal: abort.signal, createWorker: () => { throw Error('must not create'); } }), { name: 'AbortError' });
});

test('actual disposable worker entrypoint loads only local static assets and runs genuine WASM', async () => {
  const workerSource = await readFile(new URL('../src/ghost-byte-worker.js', import.meta.url), 'utf8'), requests = [], replies = [];
  const context = vm.createContext({ __proof: proofModule, console, WebAssembly, Uint8Array, Int8Array, Uint16Array, Int16Array, Uint32Array, Int32Array, Float32Array, Float64Array, ArrayBuffer, TextDecoder, TextEncoder, setTimeout, clearTimeout, performance, URL, self: { postMessage: (...args) => replies.push(args) },
    fetch: async (url, options) => { requests.push(['fetch', url, options]); return { ok: true, arrayBuffer: async () => emulatorWasm.buffer.slice(emulatorWasm.byteOffset, emulatorWasm.byteOffset + emulatorWasm.byteLength) }; },
    importScripts: url => { requests.push(['importScripts', url]); vm.runInContext(wrapper, context); },
  });
  // Node-hosted importScripts/fetch/module transport shims; production worker logic and both WASM binaries are real.
  assert.ok(workerSource.includes("await import('./ghost-byte-proof.mjs')"));
  vm.runInContext(workerSource.replace("await import('./ghost-byte-proof.mjs')", '__proof'), context);
  await context.self.onmessage({ data: pair });
  assert.equal(replies.length, 1); assert.equal(replies[0][0].ok, true, replies[0][0].error);
  assert.equal(replies[0][0].result.picture.changedPixels, 108); assert.equal(replies[0][1].length, 2);
  assert.deepEqual(JSON.parse(JSON.stringify(requests)), [['importScripts', './vendor/binjgb/binjgb.js'], ['fetch', './vendor/binjgb/binjgb.wasm', { credentials: 'same-origin' }]]);
  await context.self.onmessage({ data: pair }); assert.equal(replies.length, 1);
});
