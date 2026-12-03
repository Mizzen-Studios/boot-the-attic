// Tests for the opt-in VICE instruction-boundary probe wiring added to c64-vice-core.mjs, the
// piece browser-c64-worker.js delegates to for every viceProbe* command. Run with `node --test`.
//
// No network, shell, WASM binary or vendor files are used. createC64ViceCore already accepts
// `moduleFactory` and `readAsset` for exactly this purpose, so a pure-JS fake Emscripten module
// stands in for the native probe build ("the same fake-export style" used by
// c64-vice-debug-boundary.test.mjs). The fake is a small scripted state machine, not a CPU
// emulator: it only has to answer the bridge calls the adapter and the boundary make, in the
// shapes PROBE.md documents.
//
// Not covered here (see SLICE.md and WORKER-R5.md): a live Worker with postMessage and the real vice-probe.mjs/.wasm pair, none of
// which exist in this sandbox. The Worker's real probe routing (`handleViceProbeMessage`) and the real adapter
// (`createBrowserC64Adapter`) are exercised below against this same fake module: a fake Worker object stands in for the thread
// and runs the real core and the real routing, so only the thread, structured clone and the native binary are simulated.
// Run `node --test` and the scoped `tsc --allowJs --checkJs --noEmit` for confirmation.

import test from 'node:test';
import assert from 'node:assert/strict';
import {createC64ViceCore, ViceProbeRejectedError} from '../src/emulators/c64-vice-core.mjs';
import {ViceBoundaryError, VICE_PROBE_CAPABILITIES, VICE_PROBE_R4_CAPABILITIES, VICE_PROBE_CODE_CAPABILITIES, VICE_PROBE_R4_CODE_CAPABILITIES} from '../src/emulators/c64-vice-debug-boundary.mjs';

const WIDTH = 392, HEIGHT = 272;
const BASIC = new Uint8Array(8192), KERNAL = new Uint8Array(8192), CHARGEN = new Uint8Array(4096);
const FIRMWARE = Object.freeze({basic: BASIC, kernal: KERNAL, chargen: CHARGEN});
// Minimal valid native PRG: load address $0801 (so launch 'auto' resolves to 'run'), one payload byte.
const PRG = new Uint8Array([0x01, 0x08, 0x78]);
const readAsset = async () => new Uint8Array([0]); // Never parsed: the fake moduleFactory ignores wasmBinary.

/**
 * A scripted fake Emscripten module. `withProbe` controls whether the five `_sl_probe_*` exports
 * and `_sl_frame` exist at all; omitting them is how a "normal build has no probe" is simulated.
 * `r4` adds `_sl_probe_break_set` and the native pause reason (`sl_probe_reg(10)`); `r5` adds the
 * `_sl_probe_code` / `_sl_probe_code_get` pair. Without them the module is an r3 build.
 * The returned `state` is a plain mutable record the test pokes between calls to script the next
 * native answer; the fake itself does no CPU emulation.
 */
// Spec copy of PROBE.md "Code byte query (r5)": 1 RAM, 2 BASIC ROM, 3 KERNAL ROM, null where native refuses with -5.
const fixtureKind = (address, config) => address <= 1 ? null
  : address >= 0xa000 && address <= 0xbfff ? ((config & 3) === 3 ? 2 : 1)
  : address >= 0xd000 && address <= 0xdfff ? ((config & 3) === 0 ? 1 : null)
  : address >= 0xe000 ? ((config & 2) !== 0 ? 3 : 1) : 1;
function createFakeViceModule({withProbe, r4 = false, r5 = false} = {}) {
  const heap = new ArrayBuffer(1 << 20);
  const HEAPU8 = new Uint8Array(heap), HEAP16 = new Int16Array(heap);
  let top = 4096;
  // 4-byte aligned like a real allocator, so the r4 list pointer is always valid.
  const malloc = n => { const p = top; top += (Math.max(n, 1) + 3) & ~3; if (top > heap.byteLength) throw new Error('fake heap exhausted'); return p; };
  const pixels = malloc(WIDTH * HEIGHT * 4), audio = malloc(8192 * 2), errorPtr = malloc(256);
  const files = new Map();
  const state = {
    armed: null, probeState: 0, probeKind: 2, probePc: 0, frameEndFlag: 0,
    regs: {a: 0, x: 0, y: 0, sp: 0xfd, p: 0x24}, clock: 0n,
    afterFramePc: 0xc100, boundPc: 0xc200, resumeMode: 'finish', stepsToFinish: 1, frames: 0,
    // r4: the native breakpoint list and pause reason (0 none, 1 breakpoint, 2 step, 4 bound). frameStopReason scripts sl_frame's stop.
    armedList: [], pauseReason: 0, frameStopReason: 1,
    // r5: the CPU's memory configuration, a distinct byte per address, forced answers, and a count of native query calls.
    memoryConfig: 7, memory: Uint8Array.from({length: 65536}, (_, i) => (i * 31 + 7) & 255), codeStatus: 0, codeGetOverride: {}, codeCalls: 0, lastCode: null,
  };
  const module = {
    FS: {
      mkdir() {},
      writeFile(path, bytes) { files.set(path, bytes instanceof Uint8Array ? bytes.slice() : bytes); },
      readFile(path) { const bytes = files.get(path); if (!bytes) throw new Error('fake FS: missing ' + path); return bytes; },
    },
    HEAPU8, HEAP16,
    _malloc: malloc, _free() {},
    lengthBytesUTF8(text) { return new TextEncoder().encode(text).length; },
    stringToUTF8(text, p) { HEAPU8.set(new TextEncoder().encode(text + '\0'), p); },
    UTF8ToString(ptr) { let end = ptr; while (HEAPU8[end] !== 0) end++; return new TextDecoder().decode(HEAPU8.subarray(ptr, end)); },
    _sl_error() { return errorPtr; },
    _sl_init() { return 1; },
    _sl_load() { return 1; },
    _sl_protect_disks() { return 1; },
    _sl_prg() { return 1; },
    _sl_port() {},
    _sl_release() {}, _sl_key() {}, _sl_joystick() {},
    _sl_peek() { return 0; },
    _sl_width() { return WIDTH; }, _sl_height() { return HEIGHT; }, _sl_fps() { return 50; },
    _sl_pixels() { return pixels; }, _sl_audio() { return audio; }, _sl_audio_count() { return 0; }, _sl_sample_rate() { return 44100; },
    _sl_frame() {
      if (!withProbe) return 1;
      if (state.armed !== null) {
        state.probeState = 1; state.probeKind = 1; state.probePc = state.armed; state.frameEndFlag = 0; state.clock += 100n; state.pauseReason = state.frameStopReason;
      } else {
        state.probeState = 0; state.probeKind = 2; state.probePc = state.afterFramePc; state.clock += 1000n; state.frames++; state.pauseReason = 0;
      }
      return 1;
    },
  };
  if (withProbe) {
    module._sl_probe_break = (enable, pc) => { state.armed = enable ? pc : null; state.armedList = enable ? [pc] : []; return 0; };
    module._sl_probe_state = () => state.probeState;
    module._sl_probe_step = () => {
      if (state.stepsToFinish <= 1) {
        state.probeState = 0; state.probeKind = 2; state.probePc = state.afterFramePc; state.clock += 3n; state.frames++; state.stepsToFinish = 0; state.pauseReason = 0;
        return 3;
      }
      state.stepsToFinish--; state.probePc += 2; state.clock += 3n; state.probeState = 1; state.probeKind = 1; state.frameEndFlag = 0; state.pauseReason = 2;
      return 2;
    };
    module._sl_probe_resume = () => {
      if (state.resumeMode === 'finish') { state.probeState = 0; state.probeKind = 2; state.probePc = state.afterFramePc; state.clock += 5n; state.frames++; state.pauseReason = 0; return 0; }
      if (state.resumeMode === 'breakpoint') { state.probeState = 1; state.probeKind = 1; state.probePc = state.armed; state.frameEndFlag = 0; state.clock += 5n; state.pauseReason = 1; return 1; }
      if (state.resumeMode === 'bound') { state.probeState = 1; state.probeKind = 1; state.probePc = state.boundPc; state.frameEndFlag = 0; state.clock += 5n; state.pauseReason = 4; return 4; }
      throw new Error('Unscripted fake sl_probe_resume mode: ' + state.resumeMode);
    };
    module._sl_probe_reg = index => {
      switch (index) {
        case 0: return state.probePc;
        case 1: return state.regs.a;
        case 2: return state.regs.x;
        case 3: return state.regs.y;
        case 4: return state.regs.sp;
        case 5: return state.regs.p;
        case 6: return Number(state.clock & 0xffffffffn);
        case 7: return Number((state.clock >> 32n) & 0xffffffffn);
        case 8: return state.frameEndFlag;
        case 9: return state.probeKind;
        case 10: return r4 ? state.pauseReason : -3;
        default: return -3;
      }
    };
    if (r4) {
      module._sl_probe_break_set = (pointer, count) => {
        if (!Number.isInteger(count) || count < 0 || count > 32) return -1;
        const list = [];
        for (let index = 0; index < count; index++) {
          const at = pointer + index * 4;
          list.push((HEAPU8[at] | (HEAPU8[at + 1] << 8) | (HEAPU8[at + 2] << 16) | (HEAPU8[at + 3] << 24)) >>> 0);
        }
        state.armedList = list; state.armed = list.length ? list[0] : null;
        return 0;
      };
    }
    if (r5) {
      module._sl_probe_code = (pc, count) => {
        state.codeCalls++;
        if (state.probeState !== 1 || state.probeKind !== 1 || pc !== state.probePc || !(count >= 1 && count <= 3)) return -1;
        if (state.codeStatus !== 0) return state.codeStatus;
        for (let slot = 0; slot < count; slot++) if (fixtureKind(pc + slot, state.memoryConfig) === null) return -5;
        state.lastCode = {pc, count};
        return 0;
      };
      module._sl_probe_code_get = index => {
        if (Object.hasOwn(state.codeGetOverride, index)) return state.codeGetOverride[index];
        const query = state.lastCode;
        if (!query) return -1;
        if (index === 0) return query.count;
        if (index === 1) return state.memoryConfig;
        if (index >= 2 && index <= 4) return index - 2 < query.count ? state.memory[query.pc + index - 2] : 0;
        if (index >= 5 && index <= 7) return index - 5 < query.count ? fixtureKind(query.pc + index - 5, state.memoryConfig) : 0;
        return -1;
      };
    }
  }
  return {module, state};
}

const startNormal = () => createC64ViceCore(PRG, {firmware: FIRMWARE, filename: 'GAME.PRG', readAsset, moduleFactory: async () => createFakeViceModule({withProbe: false}).module});

async function startProbe(configure, options = {}) {
  const {module, state} = createFakeViceModule({withProbe: true, ...options});
  if (configure) configure(state);
  const core = await createC64ViceCore(PRG, {firmware: FIRMWARE, filename: 'GAME.PRG', readAsset, moduleFactory: async () => module, probe: true});
  return {core, state};
}

test('normal VICE PRG load is unaffected when the probe is not requested', async () => {
  const core = await startNormal();
  assert.equal(core.status.viceProbeSupported, undefined);
  assert.equal(core.probe, undefined);
  assert.equal(core.status.stateSupported, true);
  const result = core.frame(1);
  assert.equal(result.frames, 1);
  assert.equal(result.rgba.length, WIDTH * HEIGHT * 4);
  assert.equal(core.key('KeyA', true), true);
  core.dispose();
});

test('an unsupported module is honestly rejected when the probe is requested, never silently downgraded', async () => {
  await assert.rejects(
    createC64ViceCore(PRG, {firmware: FIRMWARE, filename: 'GAME.PRG', readAsset, moduleFactory: async () => createFakeViceModule({withProbe: false}).module, probe: true}),
    /probe-absent|not available/,
  );
});

test('a probe session negotiates the exact fixed capabilities and disables snapshots', async () => {
  const {core} = await startProbe();
  assert.equal(core.status.viceProbeSupported, true);
  assert.deepEqual(core.status.viceProbeCapabilities, VICE_PROBE_CAPABILITIES);
  assert.deepEqual(core.probe.capabilities, VICE_PROBE_CAPABILITIES);
  assert.equal(core.status.stateSupported, false);
  assert.equal(core.probe.frame, 'complete');
  assert.equal(core.probe.breakpoint, null);
  core.dispose();
});

test('a breakpoint stop carries no picture or audio; only the frame that finishes it is published', async () => {
  const {core} = await startProbe(s => { s.stepsToFinish = 2; });
  core.probe.setBreakpoint(0xc006);
  assert.equal(core.probe.breakpoint, 0xc006);
  const stop = core.probe.run();
  assert.equal(stop.kind, 'stop');
  assert.equal(stop.frames, 0);
  assert.equal(stop.observation.observation, 'pre-opcode-stop');
  assert.equal(stop.observation.nextOpcodePc, 0xc006);
  assert.equal(core.probe.frame, 'partial');
  const midStep = core.probe.step();
  assert.equal(midStep.kind, 'stop');
  assert.equal(midStep.frames, 0, 'a mid-frame step must not advance the published frame count');
  const finished = core.probe.step();
  assert.equal(finished.kind, 'frame');
  assert.equal(finished.frames, 1);
  assert.equal(finished.observation.observation, 'after-frame');
  assert.equal(finished.rgba.length, WIDTH * HEIGHT * 4);
  assert.ok(finished.audio instanceof Float32Array);
  assert.equal(core.probe.frame, 'complete');
  core.dispose();
});

test('resume to a breakpoint, then resume to completion, publishes exactly one frame', async () => {
  const {core, state} = await startProbe();
  core.probe.setBreakpoint(0xc006);
  core.probe.run();
  state.resumeMode = 'breakpoint';
  const atBreak = core.probe.resume();
  assert.equal(atBreak.kind, 'stop');
  assert.equal(atBreak.observation.reason, 'breakpoint');
  assert.equal(core.probe.frame, 'partial');
  state.resumeMode = 'finish';
  const done = core.probe.resume();
  assert.equal(done.kind, 'frame');
  assert.equal(done.frames, 1);
  assert.equal(core.probe.frame, 'complete');
  core.dispose();
});

test('key is refused while a probe frame is partial, and the session stays usable afterward', async () => {
  const {core, state} = await startProbe();
  core.probe.setBreakpoint(0xc006);
  core.probe.run();
  assert.equal(core.probe.frame, 'partial');
  assert.throws(() => core.key('KeyA', true), error => {
    assert.ok(error instanceof ViceProbeRejectedError);
    assert.equal(error.rejection.code, 'partial-frame');
    return true;
  });
  // The rejected key press must not have reached the native session.
  assert.equal(core.probe.frame, 'partial');
  state.resumeMode = 'finish';
  const done = core.probe.resume();
  assert.equal(done.kind, 'frame');
  assert.equal(core.key('KeyA', true), true, 'the session is still usable once the frame completes');
  core.dispose();
});

test('reset is never offered on a probe session, even between frames', async () => {
  const {core} = await startProbe();
  assert.equal(core.probe.frame, 'complete');
  assert.throws(() => core.reset(), error => {
    assert.ok(error instanceof ViceProbeRejectedError);
    assert.equal(error.rejection.code, 'reset-unsupported');
    return true;
  });
  core.dispose();
});

test('the batch frame() command is refused for a probe session; chips is never substituted', async () => {
  const {core} = await startProbe();
  assert.throws(() => core.frame(1), error => {
    assert.ok(error instanceof ViceProbeRejectedError);
    assert.equal(error.rejection.code, 'wrong-command');
    return true;
  });
  core.dispose();
});

test('raw peek stays available while a probe frame is partial', async () => {
  const {core} = await startProbe();
  core.probe.setBreakpoint(0xc006);
  core.probe.run();
  assert.equal(core.peek(0x1000), 0);
  core.dispose();
});

test('a real native contract violation throws ViceBoundaryError and is never reported as a nonfatal rejection', async () => {
  const {core, state} = await startProbe();
  core.probe.setBreakpoint(0xc006);
  core.probe.run();
  state.resumeMode = 'breakpoint';
  state.regs.a = 999; // Out of byte range: the native contract is violated.
  assert.throws(() => core.probe.resume(), error => {
    assert.ok(error instanceof ViceBoundaryError);
    assert.ok(!(error instanceof ViceProbeRejectedError));
    assert.equal(error.code, 'bad-register');
    return true;
  });
  core.dispose();
});

// ---------------------------------------------------------------------------------------------------------------------------
// Optional r4 breakpoint list and r5 code query. Core first, then the Worker's routing, then the adapter, all on the same fake.
// ---------------------------------------------------------------------------------------------------------------------------

// What the adapter sends and the Worker compares: the fields of a stop as plain data, never the object itself.
const fingerprint = observation => ({...observation, registers: {...observation.registers}});
function refusalOf(fn) {
  try { fn(); } catch (error) { assert.ok(error instanceof ViceProbeRejectedError, String(error?.stack || error)); return error.rejection.code; }
  assert.fail('expected a ViceProbeRejectedError');
}
const expectedBytes = (state, pc, count) => Array.from({length: count}, (_, index) => state.memory[pc + index]);

test('without r4 and r5 the list and the code query are refused and native code is not called', async () => {
  const {core, state} = await startProbe(s => { s.stepsToFinish = 3; });
  core.probe.setBreakpoint(0xc006);
  const stop = core.probe.run();
  assert.equal(refusalOf(() => core.probe.setBreakpoints([0xc006, 0xc010])), 'batch-unsupported');
  assert.deepEqual([...core.probe.breakpoints], [0xc006]);
  assert.equal(refusalOf(() => core.probe.queryCode(fingerprint(stop.observation), 1)), 'code-query-unsupported');
  assert.equal(state.codeCalls, 0);
  assert.equal(core.probe.step().kind, 'stop', 'the refusals leave the session usable');
  core.dispose();
});

test('r4 arms a list atomically, and an invalid list leaves the previous plan armed', async () => {
  const {core, state} = await startProbe(null, {r4: true});
  assert.deepEqual(core.status.viceProbeCapabilities, VICE_PROBE_R4_CAPABILITIES);
  core.probe.setBreakpoints([0xc006, 0xc100, 0xc200]);
  assert.deepEqual([...core.probe.breakpoints], [0xc006, 0xc100, 0xc200]);
  assert.equal(core.probe.breakpoint, null, 'the single-address view is null while several are armed');
  assert.deepEqual(state.armedList, [0xc006, 0xc100, 0xc200]);
  for (const bad of [[1, 1], [-1], [65536], [1.5], 'text', Array.from({length: 33}, (_, index) => index)])
    assert.equal(refusalOf(() => core.probe.setBreakpoints(bad)), 'invalid-argument');
  assert.deepEqual(state.armedList, [0xc006, 0xc100, 0xc200], 'a refused list changes nothing native');
  const stop = core.probe.run();
  assert.equal(stop.observation.reason, 'breakpoint', 'with r4 the native pause reason names the stop');
  assert.equal(stop.observation.nextOpcodePc, 0xc006);
  core.dispose();
});

test('r5 reads the CPU view at the current stop as a frozen copy with per-byte backing and no source', async () => {
  const {core, state} = await startProbe(s => { s.stepsToFinish = 3; }, {r5: true});
  assert.deepEqual(core.status.viceProbeCapabilities, VICE_PROBE_CODE_CAPABILITIES);
  core.probe.setBreakpoint(0xc006);
  const stop = core.probe.run();
  const clock = state.clock;
  const code = core.probe.queryCode(fingerprint(stop.observation), 3);
  assert.equal(code.kind, 'cpu-view-code');
  assert.equal(code.pc, 0xc006);
  assert.equal(code.count, 3);
  assert.equal(code.memoryConfig, 7);
  assert.deepEqual([...code.bytes], expectedBytes(state, 0xc006, 3));
  assert.deepEqual([...code.backing], ['ram', 'ram', 'ram']);
  assert.equal(code.source, null);
  assert.equal(code.stop, stop.observation, 'the boundary was handed the Worker-held observation');
  assert.ok(Object.isFrozen(code) && Object.isFrozen(code.bytes) && Object.isFrozen(code.backing));
  assert.equal(state.clock, clock, 'a query runs no code');
  assert.equal(state.probePc, 0xc006);
  assert.equal(core.probe.frame, 'partial');
  core.dispose();
});

for (const {pc, config, count, backing} of [
  {pc: 0xbffe, config: 7, count: 3, backing: ['basic-rom', 'basic-rom', 'ram']},
  {pc: 0xbffe, config: 6, count: 2, backing: ['ram', 'ram']},
  {pc: 0xe000, config: 7, count: 2, backing: ['kernal-rom', 'kernal-rom']},
  {pc: 0xe000, config: 5, count: 1, backing: ['ram']},
  {pc: 0xd000, config: 4, count: 1, backing: ['ram']},
]) {
  test(`r5 reports what backs each byte at $${pc.toString(16)} under memory configuration ${config}`, async () => {
    const {core, state} = await startProbe(s => { s.memoryConfig = config; }, {r5: true});
    core.probe.setBreakpoint(pc);
    const stop = core.probe.run();
    const code = core.probe.queryCode(fingerprint(stop.observation), count);
    assert.deepEqual([...code.backing], backing);
    assert.deepEqual([...code.bytes], expectedBytes(state, pc, count));
    core.dispose();
  });
}

test('r5 refuses a stale or malformed stop before any native call, and a finished frame has no stop to query', async () => {
  const {core, state} = await startProbe(s => { s.stepsToFinish = 3; }, {r5: true});
  core.probe.setBreakpoint(0xc006);
  const first = fingerprint(core.probe.run().observation);
  const second = core.probe.step();
  assert.equal(refusalOf(() => core.probe.queryCode(first, 1)), 'stale-observation');
  assert.equal(refusalOf(() => core.probe.queryCode({...first, registers: {...first.registers, a: 1}}, 1)), 'stale-observation');
  for (const bad of [null, {}, {...first, extra: 1}, {...first, registers: {a: 0}}, 'stop'])
    assert.equal(refusalOf(() => core.probe.queryCode(bad, 1)), 'invalid-argument');
  const current = fingerprint(second.observation);
  for (const count of [0, 4, '1', 1.5, undefined, null]) assert.equal(refusalOf(() => core.probe.queryCode(current, count)), 'invalid-argument');
  assert.equal(state.codeCalls, 0, 'no refusal reached native code');
  assert.equal(core.probe.step().kind, 'stop');
  assert.equal(core.probe.step().kind, 'frame');
  assert.equal(refusalOf(() => core.probe.queryCode(current, 1)), 'not-partial');
  assert.equal(state.codeCalls, 0);
  core.dispose();
});

test('r5 unproven mapping is a nonfatal refusal, and a range past $FFFF never reaches native code', async () => {
  const unproven = await startProbe(s => { s.stepsToFinish = 3; }, {r5: true});
  unproven.core.probe.setBreakpoint(0xd000);
  const stop = unproven.core.probe.run();
  assert.equal(refusalOf(() => unproven.core.probe.queryCode(fingerprint(stop.observation), 1)), 'unproven-mapping');
  assert.equal(unproven.state.codeCalls, 1);
  const next = unproven.core.probe.step();
  assert.equal(next.kind, 'stop', 'the refusal left the run untouched');
  unproven.state.memoryConfig = 4; // $D000-$DFFF is plain RAM under this configuration.
  assert.deepEqual([...unproven.core.probe.queryCode(fingerprint(next.observation), 1).backing], ['ram']);
  unproven.core.dispose();

  const top = await startProbe(null, {r5: true});
  top.core.probe.setBreakpoint(0xfffe);
  const atTop = fingerprint(top.core.probe.run().observation);
  assert.equal(refusalOf(() => top.core.probe.queryCode(atTop, 3)), 'code-range-overflow');
  assert.equal(top.state.codeCalls, 0);
  assert.deepEqual([...top.core.probe.queryCode(atTop, 2).backing], ['kernal-rom', 'kernal-rom']);
  top.core.dispose();
});

test('r5 native data that contradicts the stop is a fatal boundary violation', async () => {
  const {core} = await startProbe(s => { s.stepsToFinish = 3; s.codeGetOverride = {5: 2}; }, {r5: true});
  core.probe.setBreakpoint(0xc006);
  const stop = core.probe.run();
  assert.throws(() => core.probe.queryCode(fingerprint(stop.observation), 1), error => {
    assert.ok(error instanceof ViceBoundaryError);
    assert.ok(!(error instanceof ViceProbeRejectedError));
    assert.equal(error.code, 'bad-code-result');
    return true;
  });
  assert.equal(refusalOf(() => core.probe.step()), 'adapter-failed');
  core.dispose();
});

test('r5 keeps no cache: every query asks native code again and an earlier result never changes', async () => {
  const {core, state} = await startProbe(null, {r5: true});
  core.probe.setBreakpoint(0xc006);
  const stop = fingerprint(core.probe.run().observation);
  const original = state.memory[0xc006];
  const first = core.probe.queryCode(stop, 1);
  state.memory[0xc006] = original ^ 0xff;
  const second = core.probe.queryCode(stop, 1);
  assert.equal(state.codeCalls, 2);
  assert.equal(first.bytes[0], original);
  assert.equal(second.bytes[0], original ^ 0xff);
  assert.notEqual(first, second);
  core.dispose();
});

// --- The real Worker routing, driven message by message against a real core on the fake module. -----------------------------

let workerModule = null;
async function loadWorker() {
  if (!workerModule) {
    if (typeof globalThis.self === 'undefined') globalThis.self = {postMessage() {}}; // The module assigns self.onmessage on import.
    workerModule = await import('../src/emulators/browser-c64-worker.js');
  }
  return workerModule;
}
async function routed(core) {
  const {handleViceProbeMessage} = await loadWorker();
  const out = [];
  return {out, send: message => handleViceProbeMessage(message, core, value => out.push(value))};
}

test('the Worker routes the r4 list and the r5 query by request ID, with typed refusals', async () => {
  const {core} = await startProbe(s => { s.stepsToFinish = 3; }, {r4: true, r5: true});
  const {out, send} = await routed(core);
  send({type: 'viceProbeBreakpoints', id: 1, addresses: [0xc006, 0xc100]});
  assert.deepEqual(out.pop(), {type: 'viceProbeBreakpointsSet', id: 1, breakpoints: [0xc006, 0xc100]});
  send({type: 'viceProbeRun', id: 2});
  const run = out.pop();
  assert.equal(run.command, 'run');
  assert.equal(run.observation.reason, 'breakpoint');
  send({type: 'viceProbeCode', id: 3, count: 2, stop: fingerprint(run.observation)});
  const reply = out.pop();
  assert.equal(reply.type, 'viceProbeCodeResult');
  assert.equal(reply.id, 3);
  assert.deepEqual(reply.code.stop, run.observation);
  assert.equal(reply.code.pc, 0xc006);
  assert.equal(reply.code.count, 2);
  assert.equal(reply.code.source, null);
  assert.ok(Array.isArray(reply.code.bytes) && Array.isArray(reply.code.backing), 'plain data, ready for structured clone');
  send({type: 'viceProbeStep', id: 4});
  out.pop();
  send({type: 'viceProbeCode', id: 5, count: 1, stop: fingerprint(run.observation)});
  const refusal = out.pop();
  assert.deepEqual({...refusal, error: undefined}, {type: 'viceProbeError', id: 5, command: 'code', code: 'stale-observation', error: undefined});
  assert.match(refusal.error, /current stop/);
  send({type: 'viceProbeCode', count: 1, stop: fingerprint(run.observation)});
  assert.deepEqual({...out.pop(), error: undefined}, {type: 'viceProbeError', id: null, command: 'code', code: 'invalid-argument', error: undefined});
});

test('the Worker answers r3 sessions and normal sessions with typed refusals, never a fake result', async () => {
  const r3 = await startProbe();
  const probe = await routed(r3.core);
  probe.send({type: 'viceProbeBreakpoints', id: 1, addresses: [0xc006]});
  assert.deepEqual({...probe.out.pop(), error: undefined}, {type: 'viceProbeError', id: 1, command: 'breakpoints', code: 'batch-unsupported', error: undefined});
  probe.send({type: 'viceProbeCode', id: 2, count: 1, stop: {}});
  assert.deepEqual({...probe.out.pop(), error: undefined}, {type: 'viceProbeError', id: 2, command: 'code', code: 'code-query-unsupported', error: undefined});
  assert.equal(probe.out.length, 0);
  const normal = await routed(await startNormal());
  normal.send({type: 'viceProbeCode', id: 3, count: 1, stop: {}});
  assert.deepEqual({...normal.out.pop(), error: undefined}, {type: 'viceProbeError', id: 3, command: 'code', code: 'not-probe-session', error: undefined});
});

test('the Worker lets a native contract violation propagate to its fatal handler and posts no result', async () => {
  const {core} = await startProbe(s => { s.codeGetOverride = {5: 2}; }, {r5: true});
  core.probe.setBreakpoint(0xc006);
  const {out, send} = await routed(core);
  send({type: 'viceProbeRun', id: 1});
  const stop = out.pop().observation;
  assert.throws(() => send({type: 'viceProbeCode', id: 2, count: 1, stop: fingerprint(stop)}), ViceBoundaryError);
  assert.equal(out.length, 0);
});

// --- The real adapter against a fake Worker that runs the real routing and core on the fake module. ------------------------

let adapterModule = null;
const loadAdapter = async () => adapterModule ??= await import('../src/emulators/browser-c64.js');

/**
 * `worker` stands in for the thread only: it records every message the adapter posts, runs 'load' on the fake module, and routes
 * viceProbe* messages through the Worker's real handler. Replies are delivered asynchronously. `hold` queues replies until
 * `release()`, and `tamper` rewrites a reply, to script timeouts, cancellation and hostile data.
 */
async function makeHarness(configure, options = {}) {
  const {handleViceProbeMessage} = await loadWorker();
  const {createBrowserC64Adapter} = await loadAdapter();
  const {module, state} = createFakeViceModule({withProbe: true, ...options});
  if (configure) configure(state);
  const sent = [], held = [], timers = new Map(), outputs = [];
  let rafCallback = null, nextTimer = 1, core = null, queue = Promise.resolve();
  const harness = {sent, held, timers, outputs, state, hold: false, tamper: null, adapter: null, worker: null};
  const deliver = message => {
    const out = harness.tamper ? harness.tamper(message) : message;
    if (harness.hold) held.push(out); else Promise.resolve().then(() => worker.onmessage?.({data: out}));
  };
  const worker = harness.worker = {
    onmessage: null, onerror: null, onmessageerror: null, terminated: false,
    terminate() { worker.terminated = true; },
    postMessage(message) {
      sent.push(message);
      queue = queue.then(async () => {
        try {
          if (message.type === 'load') {
            core = await createC64ViceCore(message.program, {firmware: message.firmware, filename: message.filename, region: message.region,
              inputMode: message.inputMode, joystickPort: message.joystickPort, launch: message.launch, readAsset, moduleFactory: async () => module, probe: message.viceProbe === true});
            deliver({type: 'ready', ...core.status, playStateSupported: false, ramInspectSupported: true, rgba: core.screen()});
          } else if (message.type === 'release') core.releaseKeys();
          else if (message.type.startsWith('viceProbe')) handleViceProbeMessage(message, core, deliver);
          else throw new Error('Unscripted worker message ' + message.type);
        } catch (error) { deliver({type: 'error', error: String(error.message || error)}); }
      });
    },
  };
  harness.adapter = createBrowserC64Adapter({
    onOutput: text => outputs.push(text),
    workerFactory: () => worker,
    createCanvas: () => ({width: 0, height: 0, getContext: () => ({createImageData: (w, h) => ({data: new Uint8ClampedArray(w * h * 4), width: w, height: h}), putImageData() {}})}),
    requestFrame: callback => { rafCallback = callback; return 1; }, cancelFrame: () => { rafCallback = null; },
    setTimer: (callback, ms) => { const id = nextTimer++; timers.set(id, {callback, ms}); return id; }, clearTimer: id => { timers.delete(id); },
  });
  Object.assign(harness, {
    begin: () => harness.adapter.start({program: PRG.slice(), filename: 'GAME.PRG', engine: 'vice', viceProbe: true,
      firmware: {basic: BASIC.slice(), kernal: KERNAL.slice(), chargen: CHARGEN.slice()}}),
    settle: () => new Promise(resolve => setImmediate(resolve)),
    release() { harness.hold = false; for (const message of held.splice(0)) Promise.resolve().then(() => worker.onmessage?.({data: message})); },
    fire(ms) { for (const timer of [...timers.values()].filter(item => item.ms === ms)) timer.callback(); },
    messages: type => sent.filter(message => message.type === type),
    async runFrame() {
      harness.adapter.pause(false);
      assert.ok(rafCallback, 'the running loop asked for a frame');
      const callback = rafCallback; rafCallback = null; callback(1000);
      await harness.settle();
    },
    async stopAt(pc) {
      await harness.adapter.viceProbeSetBreakpoint(pc);
      await harness.runFrame();
      const stop = harness.adapter.status.viceProbe.observation;
      assert.equal(stop?.nextOpcodePc, pc);
      assert.equal(harness.adapter.status.state, 'paused');
      return stop;
    },
  });
  return harness;
}
async function startAdapter(configure, options) { const harness = await makeHarness(configure, options); await harness.begin(); return harness; }

test('adapter keeps the r3 single-address API and refuses the optional calls without sending a message', async () => {
  const h = await startAdapter(s => { s.stepsToFinish = 3; });
  const {adapter} = h;
  assert.deepEqual(adapter.status.viceProbeCapabilities, VICE_PROBE_CAPABILITIES);
  assert.equal(Object.hasOwn(adapter.status.viceProbe, 'breakpoints'), false, 'the r3 status shape is unchanged');
  assert.match(h.outputs.join('\n'), /one breakpoint, instruction step and resume only\./);
  const count = h.sent.length;
  await assert.rejects(adapter.viceProbeSetBreakpoints([0xc006]), {code: 'batch-unsupported'});
  await assert.rejects(adapter.viceProbeQueryCode({}, 1), {code: 'code-query-unsupported'});
  assert.equal(h.sent.length, count);
  const stop = await h.stopAt(0xc006);
  assert.equal(stop.reason, 'unspecified-stop');
  assert.equal((await adapter.viceProbeStep()).observation.reason, 'step');
  await adapter.stop();
});

test('adapter carries the r4 list and the r5 query with the exact stop, never an address', async () => {
  const h = await startAdapter(s => { s.stepsToFinish = 3; }, {r4: true, r5: true});
  const {adapter} = h;
  assert.deepEqual(adapter.status.viceProbeCapabilities, VICE_PROBE_R4_CODE_CAPABILITIES);
  assert.deepEqual([...adapter.status.viceProbe.breakpoints], []);
  await assert.rejects(adapter.viceProbeSetBreakpoints([1, 1]), {code: 'invalid-argument'});
  await assert.rejects(adapter.viceProbeSetBreakpoints(Array.from({length: 33}, (_, index) => index)), {code: 'invalid-argument'});
  assert.equal(h.messages('viceProbeBreakpoints').length, 0, 'a bad list is refused before any message');
  const list = await adapter.viceProbeSetBreakpoints([0xc006, 0xc100]);
  assert.deepEqual([...list], [0xc006, 0xc100]);
  assert.ok(Object.isFrozen(list));
  assert.equal(adapter.status.viceProbe.breakpoint, null);
  await h.runFrame();
  const stop = adapter.status.viceProbe.observation;
  assert.equal(stop.reason, 'breakpoint');
  assert.equal(stop.nextOpcodePc, 0xc006);

  await assert.rejects(adapter.viceProbeQueryCode(stop, 0), {code: 'invalid-argument'});
  await assert.rejects(adapter.viceProbeQueryCode(stop, 4), {code: 'invalid-argument'});
  await assert.rejects(adapter.viceProbeQueryCode({pc: 0x1000}, 1), {code: 'invalid-argument'});
  assert.equal(h.messages('viceProbeCode').length, 0);

  const code = await adapter.viceProbeQueryCode(fingerprint(stop), 3); // A clone is accepted: stops are compared by value.
  assert.deepEqual([...code.bytes], expectedBytes(h.state, 0xc006, 3));
  assert.deepEqual([...code.backing], ['ram', 'ram', 'ram']);
  assert.equal(code.pc, 0xc006);
  assert.equal(code.memoryConfig, 7);
  assert.equal(code.source, null);
  assert.equal(code.stop, stop);
  assert.ok(Object.isFrozen(code) && Object.isFrozen(code.bytes) && Object.isFrozen(code.backing));
  const request = h.messages('viceProbeCode').at(-1);
  assert.deepEqual(Object.keys(request).sort(), ['count', 'id', 'stop', 'type']);
  assert.deepEqual(request.stop, fingerprint(stop));
  assert.notEqual(request.stop, stop, 'the adapter sends a copy of its own observation');
  assert.equal(adapter.status.viceProbe.observation, stop, 'a query does not touch the adapter view');
  assert.equal(adapter.status.viceProbeBusy, false);

  const next = await adapter.viceProbeStep();
  const sentBefore = h.messages('viceProbeCode').length;
  await assert.rejects(adapter.viceProbeQueryCode(stop, 1), {code: 'stale-observation'});
  assert.equal(h.messages('viceProbeCode').length, sentBefore, 'a stale stop is refused before anything is sent');
  const fresh = await adapter.viceProbeQueryCode(next.observation, 1);
  assert.equal(fresh.pc, next.observation.nextOpcodePc);
  assert.deepEqual([...fresh.bytes], expectedBytes(h.state, fresh.pc, 1));

  assert.equal(await adapter.viceProbeSetBreakpoint(0xc300), 0xc300);
  assert.deepEqual([...adapter.status.viceProbe.breakpoints], [0xc300]);
  assert.equal(adapter.status.viceProbe.breakpoint, 0xc300);
  assert.equal(await adapter.viceProbeClearBreakpoint(), null);
  assert.deepEqual([...adapter.status.viceProbe.breakpoints], []);
  await adapter.stop();
});

test('adapter with r4 only has no code query, and with r5 only has no list', async () => {
  const r4 = await startAdapter(null, {r4: true});
  assert.deepEqual(r4.adapter.status.viceProbeCapabilities, VICE_PROBE_R4_CAPABILITIES);
  await assert.rejects(r4.adapter.viceProbeQueryCode({}, 1), {code: 'code-query-unsupported'});
  assert.deepEqual([...(await r4.adapter.viceProbeSetBreakpoints([0xc006, 0xc010]))], [0xc006, 0xc010]);
  await r4.adapter.stop();
  const r5 = await startAdapter(null, {r5: true});
  assert.deepEqual(r5.adapter.status.viceProbeCapabilities, VICE_PROBE_CODE_CAPABILITIES);
  await assert.rejects(r5.adapter.viceProbeSetBreakpoints([0xc006]), {code: 'batch-unsupported'});
  assert.equal(Object.hasOwn(r5.adapter.status.viceProbe, 'breakpoints'), false);
  await r5.adapter.stop();
});

test('adapter refuses a capability record it does not know, and never downgrades silently', async () => {
  const h = await makeHarness();
  h.tamper = message => message.type === 'ready' ? {...message, viceProbeCapabilities: {...message.viceProbeCapabilities, cpuViewCodeQuery: true}} : message;
  await assert.rejects(h.begin(), /did not start/);
  assert.equal(h.adapter.status.state, 'error');
});

test('adapter reads a ROM-backed stop and refuses a range past $FFFF locally', async () => {
  const h = await startAdapter(null, {r5: true});
  const stop = await h.stopAt(0xfffe);
  const before = h.messages('viceProbeCode').length;
  await assert.rejects(h.adapter.viceProbeQueryCode(stop, 3), {code: 'code-range-overflow'});
  assert.equal(h.messages('viceProbeCode').length, before);
  assert.deepEqual([...(await h.adapter.viceProbeQueryCode(stop, 2)).backing], ['kernal-rom', 'kernal-rom']);
  await h.adapter.stop();
});

test('adapter keeps the session when native cannot prove the mapping', async () => {
  const h = await startAdapter(s => { s.stepsToFinish = 3; }, {r5: true});
  const stop = await h.stopAt(0xd000);
  await assert.rejects(h.adapter.viceProbeQueryCode(stop, 1), {code: 'unproven-mapping'});
  assert.equal(h.adapter.status.state, 'paused');
  assert.equal(h.adapter.status.error, undefined);
  assert.equal((await h.adapter.viceProbeStep()).observation.reason, 'step');
  await h.adapter.stop();
});

const tampers = {
  'a different count': m => ({...m, code: {...m.code, count: 1}}),
  'a stop from another clock': m => ({...m, code: {...m.code, stop: {...m.code.stop, clock: m.code.stop.clock + 1n}}}),
  'a byte beyond 255': m => ({...m, code: {...m.code, bytes: [256, ...m.code.bytes.slice(1)]}}),
  'a backing that contradicts the memory configuration': m => ({...m, code: {...m.code, backing: ['basic-rom', ...m.code.backing.slice(1)]}}),
  'an inferred source': m => ({...m, code: {...m.code, source: 'main.c:1'}}),
  'an extra address field': m => ({...m, code: {...m.code, address: 0x1000}}),
  'another address': m => ({...m, code: {...m.code, pc: m.code.pc + 1}}),
};
for (const [name, change] of Object.entries(tampers)) {
  test(`adapter rejects a code reply with ${name} and fails closed`, async () => {
    const h = await startAdapter(s => { s.stepsToFinish = 3; }, {r5: true});
    const stop = await h.stopAt(0xc006);
    h.tamper = message => message.type === 'viceProbeCodeResult' ? change(message) : message;
    await assert.rejects(h.adapter.viceProbeQueryCode(stop, 2), /Invalid C64 VICE code query response/);
    assert.equal(h.adapter.status.state, 'error');
  });
}

test('adapter fails closed when the worker dies on a native contract violation during a query', async () => {
  const h = await startAdapter(s => { s.stepsToFinish = 3; s.codeGetOverride = {5: 2}; }, {r5: true});
  const stop = await h.stopAt(0xc006);
  await assert.rejects(h.adapter.viceProbeQueryCode(stop, 1), /sl_probe_code_get|Backing/);
  assert.equal(h.adapter.status.state, 'error');
  assert.equal(h.worker.terminated, true);
});

test('a timed-out query is retired by request ID: its late reply is dropped and never reaches a later stop', async () => {
  const h = await startAdapter(s => { s.stepsToFinish = 3; }, {r5: true});
  const stop = await h.stopAt(0xc006);
  h.hold = true;
  const timedOut = assert.rejects(h.adapter.viceProbeQueryCode(stop, 1), {code: 'timeout'});
  await h.settle();
  assert.equal(h.held.filter(message => message.type === 'viceProbeCodeResult').length, 1, 'the worker answered, but the reply is still in flight');
  h.fire(5000);
  await timedOut;
  assert.equal(h.adapter.status.state, 'paused', 'a lost read-only query keeps the session');
  h.release();
  await h.settle();
  assert.equal(h.adapter.status.state, 'paused');
  assert.equal(h.adapter.status.error, undefined, 'the late reply was ignored, not treated as a protocol error');
  const next = await h.adapter.viceProbeStep();
  const fresh = await h.adapter.viceProbeQueryCode(next.observation, 1);
  assert.equal(fresh.pc, next.observation.nextOpcodePc);
  assert.notEqual(fresh.pc, stop.nextOpcodePc);
  assert.equal(fresh.stop, next.observation);
  await h.adapter.stop();
});

test('a query cancelled by Stop rejects, and nothing can answer it afterwards', async () => {
  const h = await startAdapter(s => { s.stepsToFinish = 3; }, {r5: true});
  const stop = await h.stopAt(0xc006);
  h.hold = true;
  const cancelled = assert.rejects(h.adapter.viceProbeQueryCode(stop, 1), /cancelled/);
  await assert.rejects(h.adapter.viceProbeQueryCode(stop, 1), {code: 'busy'});
  await assert.rejects(h.adapter.viceProbeStep(), {code: 'busy'});
  await h.settle();
  await h.adapter.stop();
  await cancelled;
  assert.equal(h.worker.terminated, true);
  h.release(); // The detached worker can no longer reach the adapter.
  await h.settle();
  assert.equal(h.adapter.status.state, 'idle');
  await assert.rejects(h.adapter.viceProbeQueryCode(stop, 1), {code: 'not-probe-session'});
});
