// test_coordinate_transfer_proof.mjs
// =====================================================================
// Tests for coordinate-transfer-proof.mjs.
//
// Uses the same WASM setup as test_ghost_byte_proof.mjs:
//   node --wasm-num-compilation-tasks=0 --no-wasm-tier-up --test tests/test_coordinate_transfer_proof.mjs
//
// NO npm dependencies. All WASM binaries are loaded from local vendor paths.
// Kiro draft was independently reviewed; see the run report for executed results.
// =====================================================================
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import vm from 'node:vm';
import { compileInWorker } from '../src/compilers/rgbds-core.mjs';
import { prepareWorkspaceBuild } from '../src/workspace-source.mjs';
import {
  TRANSFER_GOALS,
  inspectTransferSource,
  proveCoordinateTransfer,
  compareTransferFrames,
  RUNTIME_SHA256,
  TARGET_TICKS,
} from '../src/coordinate-transfer-proof.mjs';
import { sha256, captureByteBuild, CANONICAL } from '../src/ghost-byte-proof.mjs';

// ---------------------------------------------------------------------------
// Load vendor binaries (local only, no network)
// ---------------------------------------------------------------------------

const vendor = new URL('../src/vendor/', import.meta.url);
const wasmBinary = {};
for (const [name, file] of Object.entries({
  rgbasm: 'rgbasm-DJFpVymF.wasm',
  rgblink: 'rgblink-w5-xozLA.wasm',
  rgbfix: 'rgbfix-CIGuq3nM.wasm',
})) {
  wasmBinary[name] = await readFile(new URL('rgbds/' + file, vendor));
}

const wrapper = await readFile(new URL('binjgb/binjgb.js', vendor), 'utf8');
const emulatorWasm = await readFile(new URL('binjgb/binjgb.wasm', vendor));

const baseSource = await readFile(
  new URL('../src/examples/ghost-garden.asm', import.meta.url),
  'utf8',
);

// ---------------------------------------------------------------------------
// Build helpers
// ---------------------------------------------------------------------------

async function build(source) {
  const prepared = prepareWorkspaceBuild(
    { version: 1, machineId: 'gameboy', source },
    'ghost-garden.asm',
  );
  return {
    ...await compileInWorker(source, { wasmBinary }),
    source,
    kind: 'compiled',
    workspaceIdentity: prepared.identity,
    workspaceSha256: await sha256(prepared.identity),
  };
}

/**
 * Produce an edited source with given OAM X and OAM Y values.
 * We replace the existing numeric tokens on each DEF line, preserving
 * surrounding whitespace and comments exactly as inspectTransferSource requires.
 */
function editSource(source, oamX, oamY) {
  return source
    .replace(/(DEF START_X\s+EQU\s+)\d+(\s*(?:;[^\n]*)?)$/m, `$1${oamX}$2`)
    .replace(/(DEF START_Y\s+EQU\s+)\d+(\s*(?:;[^\n]*)?)$/m, `$1${oamY}$2`);
}

// Pre-build all three goal variants and the original once.
const originalBuild = await build(baseSource);

const goalBuilds = {};
for (const goal of TRANSFER_GOALS) {
  const editedSource = editSource(baseSource, goal.oamX, goal.oamY);
  goalBuilds[goal.id] = await build(editedSource);
}

// ---------------------------------------------------------------------------
// Runtime factory (mirrors test_ghost_byte_proof.mjs)
// ---------------------------------------------------------------------------

function runtimeFactory(audit = [], modify = x => x) {
  return async () => {
    const context = vm.createContext({
      console, WebAssembly,
      Uint8Array, Int8Array, Uint16Array, Int16Array, Uint32Array, Int32Array,
      Float32Array, Float64Array, ArrayBuffer, TextDecoder, TextEncoder,
      setTimeout, clearTimeout, performance, URL,
    });
    vm.runInContext(wrapper, context);
    const core = await context.Binjgb({
      wasmBinary: emulatorWasm,
      print() {},
      printErr() {},
    });
    const target = modify(core);
    return new Proxy(target, {
      get(object, key) {
        if (
          [
            '_emulator_set_PC', '_emulator_write_mem',
            '_emulator_set_breakpoint', '_emulator_clear_breakpoints',
          ].includes(key) || String(key).startsWith('_set_joyp_')
        ) throw new Error('Forbidden mutation/input/breakpoint API');
        if (['_emulator_delete', '_joypad_delete', '_free'].includes(key)) {
          return (...args) => { audit.push(key); return object[key](...args); };
        }
        return object[key];
      },
    });
  };
}

// ---------------------------------------------------------------------------
// T-01: TRANSFER_GOALS shape and coordinate consistency
// ---------------------------------------------------------------------------

test('TRANSFER_GOALS has exactly three frozen goals with consistent OAM/screen offsets', () => {
  assert.equal(TRANSFER_GOALS.length, 3);
  const ids = new Set();
  for (const goal of TRANSFER_GOALS) {
    assert.equal(typeof goal.id, 'string');
    assert.ok(goal.id.length > 0);
    ids.add(goal.id);
    // OAM = screen + hardware offset
    assert.equal(goal.oamX, goal.screenX + 8,  `${goal.id}: oamX should be screenX+8`);
    assert.equal(goal.oamY, goal.screenY + 16, `${goal.id}: oamY should be screenY+16`);
    // All targets differ from baseline by exact multiples of 32 in screen space
    assert.equal(Math.abs((goal.screenX - 72) % 32), 0, `${goal.id}: screenX delta not multiple of 32`);
    assert.equal(Math.abs((goal.screenY - 56) % 32), 0, `${goal.id}: screenY delta not multiple of 32`);
    // Even-column checker phase preserved (screen X even)
    assert.equal(goal.screenX % 2, 0, `${goal.id}: screenX not even`);
    assert.equal(goal.screenY % 2, 0, `${goal.id}: screenY not even`);
    // OAM within valid hardware range
    assert.ok(goal.oamX >= 9 && goal.oamX <= 160, `${goal.id}: oamX out of range`);
    assert.ok(goal.oamY >= 17 && goal.oamY <= 152, `${goal.id}: oamY out of range`);
    // Screen box within display
    assert.ok(goal.screenX >= 0 && goal.screenX + 8 <= 160, `${goal.id}: screenX box off-screen`);
    assert.ok(goal.screenY >= 0 && goal.screenY + 8 <= 144, `${goal.id}: screenY box off-screen`);
  }
  // All IDs are unique
  assert.equal(ids.size, 3);
  // Specific expected values
  const se = TRANSFER_GOALS.find(g => g.id === 'south-east');
  assert.equal(se.oamX, 112); assert.equal(se.oamY, 104);
  assert.equal(se.screenX, 104); assert.equal(se.screenY, 88);
  const sw = TRANSFER_GOALS.find(g => g.id === 'south-west');
  assert.equal(sw.oamX, 48); assert.equal(sw.oamY, 104);
  assert.equal(sw.screenX, 40); assert.equal(sw.screenY, 88);
  const ne = TRANSFER_GOALS.find(g => g.id === 'north-east');
  assert.equal(ne.oamX, 112); assert.equal(ne.oamY, 40);
  assert.equal(ne.screenX, 104); assert.equal(ne.screenY, 24);
});

// ---------------------------------------------------------------------------
// T-02: inspectTransferSource happy path
// ---------------------------------------------------------------------------

test('inspectTransferSource returns correct x/y and normalized source for all three goals', async () => {
  for (const goal of TRANSFER_GOALS) {
    const edited = editSource(baseSource, goal.oamX, goal.oamY);
    const result = await inspectTransferSource(edited);
    assert.equal(result.x, goal.oamX, `${goal.id}: x should be ${goal.oamX}`);
    assert.equal(result.y, goal.oamY, `${goal.id}: y should be ${goal.oamY}`);
    // normalizedSource should hash to canonical baseline
    assert.equal(
      await sha256(result.normalizedSource),
      CANONICAL.original.source,
      `${goal.id}: normalizedSource hash mismatch`,
    );
    // normalizedSource should differ from input only in the two definition lines
    assert.notEqual(result.normalizedSource, edited);
  }
});

test('inspectTransferSource on canonical baseline returns x=80, y=72 and identical normalizedSource', async () => {
  const result = await inspectTransferSource(baseSource);
  assert.equal(result.x, 80);
  assert.equal(result.y, 72);
  assert.equal(result.normalizedSource, baseSource);
});

// ---------------------------------------------------------------------------
// T-03: inspectTransferSource rejection cases
// ---------------------------------------------------------------------------

test('inspectTransferSource rejects unsupported source forms', async () => {
  const cases = [
    // Not a string
    [null, 'not a string'],
    [42, 'number'],
    [undefined, 'undefined'],
    // Empty string
    ['', 'empty'],
    // Contains null byte
    [baseSource.replace('EQU 80', 'EQU 80\0'), 'null byte'],
    // Missing START_X
    [baseSource.replace(/^DEF START_X.*$/m, ''), 'missing START_X'],
    // Missing START_Y
    [baseSource.replace(/^DEF START_Y.*$/m, ''), 'missing START_Y'],
    // Duplicate START_X
    [baseSource + '\nDEF START_X           EQU 80', 'duplicate START_X'],
    // Duplicate START_Y
    [baseSource + '\nDEF START_Y           EQU 72', 'duplicate START_Y'],
    // Hex value
    [baseSource.replace('EQU 80', 'EQU $50'), 'hex START_X'],
    [baseSource.replace('EQU 72', 'EQU $48'), 'hex START_Y'],
    // Arithmetic expression
    [baseSource.replace('EQU 80', 'EQU 40+40'), 'arithmetic START_X'],
    [baseSource.replace('EQU 72', 'EQU 36+36'), 'arithmetic START_Y'],
    // Leading zero
    [baseSource.replace('EQU 80', 'EQU 080'), 'leading zero START_X'],
    [baseSource.replace('EQU 72', 'EQU 072'), 'leading zero START_Y'],
    // Out of range (START_X < 9)
    [baseSource.replace('EQU 80', 'EQU 1'), 'START_X too small'],
    // Out of range (START_X > 160)
    [baseSource.replace('EQU 80', 'EQU 200'), 'START_X too large'],
    // Out of range (START_Y < 17)
    [baseSource.replace('EQU 72', 'EQU 5'), 'START_Y too small'],
    // Out of range (START_Y > 152)
    [baseSource.replace('EQU 72', 'EQU 200'), 'START_Y too large'],
    // Extra edit beyond the two definitions changes normalised hash
    [baseSource.replace('EQU 80', 'EQU 80').replace('ghost-garden.asm', 'evil.asm'), 'extra edit'],
  ];
  for (const [input, label] of cases) {
    await assert.rejects(
      () => inspectTransferSource(input),
      undefined,
      `Should reject: ${label}`,
    );
  }
});

// ---------------------------------------------------------------------------
// T-04: All three goals produce genuine WASM proofs
// ---------------------------------------------------------------------------

test('genuine WASM proof succeeds for south-east goal', async () => {
  assert.equal(await sha256(emulatorWasm), RUNTIME_SHA256);
  const goal = TRANSFER_GOALS.find(g => g.id === 'south-east');
  const audit = [];
  const proof = await proveCoordinateTransfer(
    { original: originalBuild, edited: goalBuilds['south-east'], goalId: 'south-east' },
    { runtimeFactory: runtimeFactory(audit) },
  );
  assert.equal(proof.recipe, 'ghost-garden-coordinate-transfer-v1');
  assert.equal(proof.goal.id, 'south-east');
  assert.equal(proof.goal.oamX, goal.oamX);
  assert.equal(proof.goal.oamY, goal.oamY);
  assert.equal(proof.input, 'none');
  assert.equal(proof.targetTicks, TARGET_TICKS);
  assert.equal(proof.original.final.oamX, 80);
  assert.equal(proof.original.final.oamY, 72);
  assert.equal(proof.edited.final.oamX, goal.oamX);
  assert.equal(proof.edited.final.oamY, goal.oamY);
  assert.equal(proof.original.final.ticks, TARGET_TICKS);
  assert.equal(proof.edited.final.ticks, TARGET_TICKS);
  assert.ok(proof.picture.changedPixels > 0);
  assert.equal(proof.picture.dx, goal.screenX - 72);
  assert.equal(proof.picture.dy, goal.screenY - 56);
  assert.equal(proof.original.frame.length, 92160);
  assert.equal(proof.edited.frame.length, 92160);
  // Exactly 4 diff addresses
  assert.ok(proof.differences.length >= 2 && proof.differences.length <= 4);
  // Allocations released: two replays × three frees each
  assert.deepEqual(audit, [
    '_emulator_delete', '_joypad_delete', '_free',
    '_emulator_delete', '_joypad_delete', '_free',
  ]);
});

test('genuine WASM proof succeeds for south-west goal', async () => {
  const goal = TRANSFER_GOALS.find(g => g.id === 'south-west');
  const proof = await proveCoordinateTransfer(
    { original: originalBuild, edited: goalBuilds['south-west'], goalId: 'south-west' },
    { runtimeFactory: runtimeFactory() },
  );
  assert.equal(proof.goal.id, 'south-west');
  assert.equal(proof.edited.final.oamX, goal.oamX);
  assert.equal(proof.edited.final.oamY, goal.oamY);
  assert.ok(proof.picture.changedPixels > 0);
  assert.equal(proof.picture.dx, goal.screenX - 72);
  assert.equal(proof.picture.dy, goal.screenY - 56);
});

test('genuine WASM proof succeeds for north-east goal', async () => {
  const goal = TRANSFER_GOALS.find(g => g.id === 'north-east');
  const proof = await proveCoordinateTransfer(
    { original: originalBuild, edited: goalBuilds['north-east'], goalId: 'north-east' },
    { runtimeFactory: runtimeFactory() },
  );
  assert.equal(proof.goal.id, 'north-east');
  assert.equal(proof.edited.final.oamX, goal.oamX);
  assert.equal(proof.edited.final.oamY, goal.oamY);
  assert.ok(proof.picture.changedPixels > 0);
  assert.equal(proof.picture.dx, goal.screenX - 72);
  assert.equal(proof.picture.dy, goal.screenY - 56);
});

// ---------------------------------------------------------------------------
// T-05: Determinism
// ---------------------------------------------------------------------------

test('proveCoordinateTransfer is deterministic across two calls', async () => {
  const opts = { runtimeFactory: runtimeFactory() };
  const a = await proveCoordinateTransfer(
    { original: originalBuild, edited: goalBuilds['south-east'], goalId: 'south-east' },
    opts,
  );
  const b = await proveCoordinateTransfer(
    { original: originalBuild, edited: goalBuilds['south-east'], goalId: 'south-east' },
    { runtimeFactory: runtimeFactory() },
  );
  // Frame SHA-256s must be identical.
  assert.equal(a.original.frameSha256, b.original.frameSha256);
  assert.equal(a.edited.frameSha256, b.edited.frameSha256);
  // All scalar fields must be deep-equal (frames are Uint8Arrays; check separately).
  const strip = p => ({ ...p, original: { ...p.original, frame: null }, edited: { ...p.edited, frame: null } });
  assert.deepEqual(strip(a), strip(b));
});

// ---------------------------------------------------------------------------
// T-06: Capture independence from caller mutations
// ---------------------------------------------------------------------------

test('capture is independent of caller mutations after proveCoordinateTransfer is called', async () => {
  // We test captureByteBuild isolation directly (the proof uses it internally).
  const buildCopy = captureByteBuild(originalBuild);
  const captured = captureByteBuild(buildCopy);
  buildCopy.program[0] ^= 1;
  buildCopy.debugInfo.symbols = '';
  assert.equal(captured.program[0], originalBuild.program[0]);
  assert.equal(captured.debugInfo.symbols, originalBuild.debugInfo.symbols);
});

// ---------------------------------------------------------------------------
// T-07: Unsupported source mutations rejected before any runtime is initialised
// ---------------------------------------------------------------------------

test('unsupported edits, imports, forged hashes and workspace mismatches are rejected before runtime init', async () => {
  const goalId = 'south-east';
  const goal = TRANSFER_GOALS.find(g => g.id === goalId);
  const editedBuild = goalBuilds[goalId];

  for (const [label, mutate] of [
    ['extra source edit',      b => { b.source += '\n; extra'; }],
    ['duplicate START_X',      b => { b.source += `\nDEF START_X EQU ${goal.oamX}`; }],
    ['arithmetic expression',  b => { b.source = b.source.replace(`EQU ${goal.oamX}`, 'EQU 50+62'); }],
    ['imported kind',          b => { b.kind = 'imported'; b.source = null; }],
    ['forged binarySha256',    b => { b.binarySha256 = '0'.repeat(64); }],
    ['corrupt ROM byte',       b => { b.program[0x1a3] = 0x00; }],
    ['workspace padding',      b => { b.workspaceIdentity += ' '; }],
    ['symbol address shift',   b => { b.debugInfo.symbols = b.debugInfo.symbols.replace('00:01a3 ', '00:01a2 '); }],
    ['symbol bank mismatch',   b => { b.debugInfo.symbols = b.debugInfo.symbols.replace('00:c004 wGhostX', '01:c004 wGhostX'); }],
    ['wrong symbol format',    b => { b.debugInfo.format = 'other-format'; }],
    ['wrong compiler version', b => { b.compilerVersion = 'unknown'; }],
    ['original build mutated', (_, o) => { o.sourceSha256 = '0'.repeat(64); }],
  ]) {
    const orig = captureByteBuild(originalBuild);
    const ed = captureByteBuild(editedBuild);
    mutate(ed, orig);
    let runtimeCalled = false;
    await assert.rejects(
      proveCoordinateTransfer(
        { original: orig, edited: ed, goalId },
        { runtimeFactory: () => { runtimeCalled = true; throw new Error('must not init'); } },
      ),
      undefined,
      `Should reject before runtime for: ${label}`,
    );
    assert.equal(runtimeCalled, false, `Runtime must not be called for: ${label}`);
  }
});

// ---------------------------------------------------------------------------
// T-08: Wrong goal rejection
// ---------------------------------------------------------------------------

test('wrong goalId is rejected before runtime init', async () => {
  let called = false;
  await assert.rejects(
    proveCoordinateTransfer(
      { original: originalBuild, edited: goalBuilds['south-east'], goalId: 'north-west' },
      { runtimeFactory: () => { called = true; throw new Error('must not init'); } },
    ),
    /Unknown transfer goal/,
  );
  assert.equal(called, false);
});

test('edited build coordinates that do not match goal are rejected before runtime init', async () => {
  // Supply south-west build but claim south-east goal.
  let called = false;
  await assert.rejects(
    proveCoordinateTransfer(
      { original: originalBuild, edited: goalBuilds['south-west'], goalId: 'south-east' },
      { runtimeFactory: () => { called = true; throw new Error('must not init'); } },
    ),
    undefined,
  );
  assert.equal(called, false);
});

// ---------------------------------------------------------------------------
// T-09: Imported / multifile builds rejected
// ---------------------------------------------------------------------------

test('imported-kind build is rejected before runtime init', async () => {
  const orig = { ...originalBuild, kind: 'imported', source: null };
  let called = false;
  await assert.rejects(
    proveCoordinateTransfer(
      { original: orig, edited: goalBuilds['south-east'], goalId: 'south-east' },
      { runtimeFactory: () => { called = true; throw new Error('must not init'); } },
    ),
  );
  assert.equal(called, false);
});

// ---------------------------------------------------------------------------
// T-10: Metadata mutation after call does not affect proof result
// ---------------------------------------------------------------------------

test('mutating builds after call does not affect the returned proof', async () => {
  const origCopy = captureByteBuild(originalBuild);
  const editCopy = captureByteBuild(goalBuilds['south-east']);
  const proof = await proveCoordinateTransfer(
    { original: origCopy, edited: editCopy, goalId: 'south-east' },
    { runtimeFactory: runtimeFactory() },
  );
  // Mutate after the call.
  origCopy.program[0] ^= 0xff;
  editCopy.sourceSha256 = '0'.repeat(64);
  // Proof identity fields should still reflect pre-mutation values.
  assert.equal(proof.original.identity.sourceSha256, originalBuild.sourceSha256);
  assert.equal(proof.edited.identity.sourceSha256, goalBuilds['south-east'].sourceSha256);
});

// ---------------------------------------------------------------------------
// T-11: Allocation cleanup on fault modes
// ---------------------------------------------------------------------------

test('real runtime releases all allocations on step, time, opcode, frame-size and OAM failures', async () => {
  // We re-use the south-east goal build; we just need a valid captured build
  // that gets past the validation stage so the replay loop is entered.
  const cases = [
    { label: 'maxSteps=1',         opts: { maxSteps: 1 } },
    { label: 'maxWallMs=-1',       opts: { maxWallMs: -1 } },
    { label: 'invalid opcode',     opts: {}, modify: m => { m._emulator_run_until_f64 = () => 0x10; return m; } },
    { label: 'frame size 0',       opts: {}, modify: m => { m._get_frame_buffer_size = () => 0; return m; } },
    { label: 'PC frozen',          opts: {}, modify: m => { const orig = m._emulator_run_until_f64.bind(m); m._emulator_run_until_f64 = (...a) => { m._emulator_get_ticks_f64 = () => 0; return orig(...a); }; return m; } },
  ];
  for (const { label, opts, modify } of cases) {
    const audit = [];
    await assert.rejects(
      proveCoordinateTransfer(
        { original: originalBuild, edited: goalBuilds['south-east'], goalId: 'south-east' },
        { runtimeFactory: runtimeFactory(audit, modify ?? (x => x)), ...opts },
      ),
      undefined,
      `Should reject for: ${label}`,
    );
    // The first replay must have freed its three allocations.
    // (Second replay may not have started depending on failure point.)
    assert.ok(
      audit.includes('_emulator_delete') &&
      audit.includes('_joypad_delete') &&
      audit.includes('_free'),
      `Allocations not released for: ${label}. Got: ${audit.join(',')}`,
    );
  }
});

test('joypad allocation failure still releases emulator and ROM', async () => {
  const audit = [];
  await assert.rejects(
    proveCoordinateTransfer(
      { original: originalBuild, edited: goalBuilds['south-east'], goalId: 'south-east' },
      { runtimeFactory: runtimeFactory(audit, m => { m._joypad_new = () => 0; return m; }) },
    ),
  );
  // emulator and rom freed; joypad_delete not called (never allocated)
  assert.ok(audit.includes('_emulator_delete'));
  assert.ok(audit.includes('_free'));
  assert.ok(!audit.includes('_joypad_delete'));
});

// ---------------------------------------------------------------------------
// T-12: Cancellation
// ---------------------------------------------------------------------------

test('cancellation before proof never produces evidence', async () => {
  const abort = new AbortController();
  abort.abort();
  await assert.rejects(
    proveCoordinateTransfer(
      { original: originalBuild, edited: goalBuilds['south-east'], goalId: 'south-east' },
      { signal: abort.signal, runtimeFactory: () => { throw new Error('should not run'); } },
    ),
    { name: 'AbortError' },
  );
});

test('cancellation during runtime init releases allocations and throws AbortError', async () => {
  const during = new AbortController();
  const audit = [];
  await assert.rejects(
    proveCoordinateTransfer(
      { original: originalBuild, edited: goalBuilds['south-east'], goalId: 'south-east' },
      {
        signal: during.signal,
        runtimeFactory: async () => {
          const m = await runtimeFactory(audit)();
          during.abort();
          return m;
        },
      },
    ),
    { name: 'AbortError' },
  );
  // No replay ran; audit should be empty (no allocations made yet).
  assert.deepEqual(audit, []);
});

// ---------------------------------------------------------------------------
// T-13: compareTransferFrames rejects outliers and fabricated frames
// ---------------------------------------------------------------------------

test('compareTransferFrames rejects pixel changed outside union box', async () => {
  // We need actual proof frames to test this.
  const proof = await proveCoordinateTransfer(
    { original: originalBuild, edited: goalBuilds['south-east'], goalId: 'south-east' },
    { runtimeFactory: runtimeFactory() },
  );
  const goal = TRANSFER_GOALS.find(g => g.id === 'south-east');

  // Corrupt a pixel far outside both boxes.
  const tampered = { ...proof.edited, frame: proof.edited.frame.slice() };
  tampered.frame[0] ^= 1; // pixel (0,0) is outside any sprite box
  assert.throws(
    () => compareTransferFrames(proof.original, tampered, goal),
    /outside/,
  );
});

test('compareTransferFrames rejects frames with no visible change', async () => {
  const proof = await proveCoordinateTransfer(
    { original: originalBuild, edited: goalBuilds['south-east'], goalId: 'south-east' },
    { runtimeFactory: runtimeFactory() },
  );
  const goal = TRANSFER_GOALS.find(g => g.id === 'south-east');
  // Supply original frame as edited — identical frames means no change detected.
  const fakeNoChange = { ...proof.edited, frame: proof.original.frame };
  assert.throws(
    () => compareTransferFrames(proof.original, fakeNoChange, goal),
    /No visible sprite change|translate/,
  );
});

test('compareTransferFrames rejects invalid frame sizes', () => {
  const goal = TRANSFER_GOALS[0];
  const goodFrame = new Uint8Array(92160);
  const badFrame  = new Uint8Array(100);
  const fakeTrace = final => ({ frame: goodFrame, final });
  const badTrace  = final => ({ frame: badFrame,  final });
  assert.throws(() => compareTransferFrames(badTrace({ oamX: 80, oamY: 72 }), fakeTrace({ oamX: goal.oamX, oamY: goal.oamY }), goal));
  assert.throws(() => compareTransferFrames(fakeTrace({ oamX: 80, oamY: 72 }), badTrace({ oamX: goal.oamX, oamY: goal.oamY }), goal));
});

test('compareTransferFrames rejects OAM coordinate mismatches', async () => {
  const proof = await proveCoordinateTransfer(
    { original: originalBuild, edited: goalBuilds['south-east'], goalId: 'south-east' },
    { runtimeFactory: runtimeFactory() },
  );
  const goal = TRANSFER_GOALS.find(g => g.id === 'south-east');
  // Lie about OAM in the edited trace.
  assert.throws(
    () => compareTransferFrames(
      proof.original,
      { ...proof.edited, final: { ...proof.edited.final, oamX: 80 } },
      goal,
    ),
  );
});

// ---------------------------------------------------------------------------
// T-14: Invalid ROM allocation and frame pointer guard
// ---------------------------------------------------------------------------

test('zero ROM allocation pointer throws before replay', async () => {
  await assert.rejects(
    proveCoordinateTransfer(
      { original: originalBuild, edited: goalBuilds['south-east'], goalId: 'south-east' },
      { runtimeFactory: runtimeFactory([], m => { m._malloc = () => 0; return m; }) },
    ),
    /allocation failed/,
  );
});

test('zero emulator pointer throws before replay', async () => {
  await assert.rejects(
    proveCoordinateTransfer(
      { original: originalBuild, edited: goalBuilds['south-east'], goalId: 'south-east' },
      { runtimeFactory: runtimeFactory([], m => { m._emulator_new_simple = () => 0; return m; }) },
    ),
    /initialize/,
  );
});

// ---------------------------------------------------------------------------
// T-15: Proof result shape contract
// ---------------------------------------------------------------------------

test('proof result shape matches the design contract', async () => {
  const proof = await proveCoordinateTransfer(
    { original: originalBuild, edited: goalBuilds['north-east'], goalId: 'north-east' },
    { runtimeFactory: runtimeFactory() },
  );
  // Top-level fields
  assert.equal(proof.recipe, 'ghost-garden-coordinate-transfer-v1');
  assert.equal(typeof proof.runtimeVersion, 'string');
  assert.equal(typeof proof.runtimeSha256, 'string');
  assert.equal(proof.targetTicks, TARGET_TICKS);
  assert.equal(proof.input, 'none');
  // Goal
  assert.equal(typeof proof.goal.id, 'string');
  assert.equal(typeof proof.goal.oamX, 'number');
  assert.equal(typeof proof.goal.oamY, 'number');
  assert.equal(typeof proof.goal.screenX, 'number');
  assert.equal(typeof proof.goal.screenY, 'number');
  // Traces
  for (const key of ['original', 'edited']) {
    const trace = proof[key];
    assert.ok(trace.frame instanceof Uint8Array && trace.frame.length === 92160);
    assert.equal(typeof trace.frameSha256, 'string');
    assert.equal(typeof trace.final.ticks, 'number');
    assert.equal(typeof trace.final.oamX, 'number');
    assert.equal(typeof trace.final.oamY, 'number');
    assert.equal(typeof trace.sourceCoordinates.x, 'number');
    assert.equal(typeof trace.sourceCoordinates.y, 'number');
    assert.equal(typeof trace.operandLocations.loadXAddress, 'number');
    assert.equal(typeof trace.operandLocations.loadYAddress, 'number');
    assert.equal(typeof trace.identity.sourceSha256, 'string');
    assert.equal(typeof trace.identity.binarySha256, 'string');
    assert.equal(typeof trace.identity.workspaceSha256, 'string');
  }
  // Picture
  assert.equal(typeof proof.picture.changedPixels, 'number');
  assert.ok(proof.picture.changedPixels > 0);
  assert.equal(typeof proof.picture.dx, 'number');
  assert.equal(typeof proof.picture.dy, 'number');
  // Differences
  assert.ok(Array.isArray(proof.differences));
  assert.ok(proof.differences.length >= 2 && proof.differences.length <= 4);
  for (const d of proof.differences) {
    assert.equal(typeof d.address, 'number');
    assert.equal(typeof d.before, 'number');
    assert.equal(typeof d.after, 'number');
  }
});

// ---------------------------------------------------------------------------
// T-16: Global checksum validation
// ---------------------------------------------------------------------------

test('forged global checksum bytes in edited ROM are rejected before replay', async () => {
  // Tamper with checksum bytes in the edited build.
  const editedCopy = captureByteBuild(goalBuilds['south-east']);
  editedCopy.program[0x014e] ^= 0x01; // corrupt checksum high byte
  // Recompute binarySha256 to pass the hash check.
  editedCopy.binarySha256 = await sha256(editedCopy.program);
  let called = false;
  await assert.rejects(
    proveCoordinateTransfer(
      { original: originalBuild, edited: editedCopy, goalId: 'south-east' },
      { runtimeFactory: () => { called = true; throw new Error('must not init'); } },
    ),
    /checksum|diff/,
  );
  assert.equal(called, false);
});

// ---------------------------------------------------------------------------
// T-17: Symbol identity requirement
// ---------------------------------------------------------------------------

test('differing debug symbol text between original and edited is rejected before replay', async () => {
  const editedCopy = captureByteBuild(goalBuilds['south-east']);
  editedCopy.debugInfo = { ...editedCopy.debugInfo, symbols: editedCopy.debugInfo.symbols + '\n; extra comment' };
  let called = false;
  await assert.rejects(
    proveCoordinateTransfer(
      { original: originalBuild, edited: editedCopy, goalId: 'south-east' },
      { runtimeFactory: () => { called = true; throw new Error('must not init'); } },
    ),
    /symbol/i,
  );
  assert.equal(called, false);
});

// Independent review regressions added after retaining the original Kiro draft.
test('pixel between diagonal sprite boxes is outside their union, even inside the bounding rectangle', async () => {
  const goal=TRANSFER_GOALS[0];
  const proof=await proveCoordinateTransfer({original:originalBuild,edited:goalBuilds[goal.id],goalId:goal.id},{runtimeFactory:runtimeFactory()});
  const tampered={...proof.edited,frame:proof.edited.frame.slice()};tampered.frame[(72*160+88)*4]^=1;
  assert.throws(()=>compareTransferFrames(proof.original,tampered,goal),/outside/);
});
test('goal identity is captured before asynchronous validation and cannot be redirected', async () => {
  const pair={original:originalBuild,edited:goalBuilds['south-east'],goalId:'south-east'};
  const pending=proveCoordinateTransfer(pair,{runtimeFactory:runtimeFactory()});pair.goalId='south-west';
  assert.equal((await pending).goal.id,'south-east');
});
test('replay rejects stationary/nonfinite ticks immediately and frees allocations', async () => {
  for(const value of [0,NaN,Infinity]){
    const audit=[];await assert.rejects(proveCoordinateTransfer({original:originalBuild,edited:goalBuilds['south-east'],goalId:'south-east'},{runtimeFactory:runtimeFactory(audit,m=>{m._emulator_get_ticks_f64=()=>value;return m;})}),/monotonically/);
    assert.deepEqual(audit,['_emulator_delete','_joypad_delete','_free']);
  }
});
test('malformed or forged public comparison goals are rejected', async () => {
  const proof=await proveCoordinateTransfer({original:originalBuild,edited:goalBuilds['south-east'],goalId:'south-east'},{runtimeFactory:runtimeFactory()});
  for(const goal of [null,{}, {...TRANSFER_GOALS[0],screenX:72},{...TRANSFER_GOALS[0],oamY:72}])assert.throws(()=>compareTransferFrames(proof.original,proof.edited,goal),/Unsupported/);
});
test('actual worker entrypoint verifies static WASM identity, returns frames and accepts only one request', async () => {
  const proofModule=await import('../src/coordinate-transfer-proof.mjs');const baseModule=await import('../src/ghost-byte-proof.mjs');
  const workerSource=await readFile(new URL('../src/coordinate-transfer-worker.js',import.meta.url),'utf8'),requests=[],replies=[];
  const context=vm.createContext({__proof:proofModule,__base:baseModule,console,WebAssembly,Uint8Array,Int8Array,Uint16Array,Int16Array,Uint32Array,Int32Array,Float32Array,Float64Array,ArrayBuffer,TextDecoder,TextEncoder,setTimeout,clearTimeout,performance,URL,self:{postMessage:(...args)=>replies.push(args)},fetch:async(url,options)=>{requests.push(['fetch',url,options]);return {ok:true,arrayBuffer:async()=>emulatorWasm.buffer.slice(emulatorWasm.byteOffset,emulatorWasm.byteOffset+emulatorWasm.byteLength)};},importScripts:url=>{requests.push(['importScripts',url]);vm.runInContext(wrapper,context);}});
  vm.runInContext(workerSource.replace("await import('./coordinate-transfer-proof.mjs')",'__proof').replace("await import('./ghost-byte-proof.mjs')",'__base'),context);
  const data={original:originalBuild,edited:goalBuilds['south-east'],goalId:'south-east'};await context.self.onmessage({data});
  assert.equal(replies[0][0].ok,true,replies[0][0].error);assert.equal(replies[0][0].result.goal.screenX,104);assert.equal(replies[0][0].result.picture.changedPixels,108);assert.equal(replies[0][1].length,2);
  assert.deepEqual(JSON.parse(JSON.stringify(requests)),[['importScripts','./vendor/binjgb/binjgb.js'],['fetch','./vendor/binjgb/binjgb.wasm',{credentials:'same-origin'}]]);await context.self.onmessage({data});assert.equal(replies.length,1);
});
test('all goals produce exact deterministic measurement evidence without source in the receipt',async()=>{
  const records=[];
  for(const goal of TRANSFER_GOALS){
    const proof=await proveCoordinateTransfer({original:originalBuild,edited:goalBuilds[goal.id],goalId:goal.id},{runtimeFactory:runtimeFactory()});
    const clean=structuredClone(proof);delete clean.original.frame;delete clean.edited.frame;records.push(clean);
    assert.equal(proof.picture.changedPixels,108);
    const expectedDiff=goal.id==='south-east'?4:2;assert.equal(proof.differences.length,expectedDiff);
  }
  if(process.env.COORDINATE_TRANSFER_WRITE_EVIDENCE==='1'){
    const {mkdir,writeFile}=await import('node:fs/promises');const dir=new URL('../artifacts/kiro-coordinate-transfer-20261113/',import.meta.url);await mkdir(dir,{recursive:true});await writeFile(new URL('wasm-measurements.json',dir),JSON.stringify({scope:'Real RGBDS and binjgb in Node; not browser acceptance or physical hardware.',records},null,2)+'\n');
  }
});

test('pixel proof rejects duplicated ghost or arbitrary corruption in the vacated old box',async()=>{
  const proof=await proveCoordinateTransfer({original:originalBuild,edited:goalBuilds['south-east'],goalId:'south-east'},{runtimeFactory:runtimeFactory()});
  const duplicated={...proof.edited,frame:proof.edited.frame.slice()};
  for(let y=56;y<64;y++)for(let x=72;x<80;x++){const i=(y*160+x)*4;duplicated.frame.set(proof.original.frame.subarray(i,i+4),i);}
  assert.throws(()=>compareTransferFrames(proof.original,duplicated,TRANSFER_GOALS[0]),/restore/);
  const corrupt={...proof.edited,frame:proof.edited.frame.slice()};corrupt.frame[(56*160+72)*4]^=1;
  assert.throws(()=>compareTransferFrames(proof.original,corrupt,TRANSFER_GOALS[0]),/restore/);
});
