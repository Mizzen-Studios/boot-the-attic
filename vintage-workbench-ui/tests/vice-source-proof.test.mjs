import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  BACKING,
  PAUSE_REASON,
  VICE_SOURCE_PROOF_VERSION,
  captureViceSourceBuild,
  officialOpcodeSize,
  proveViceSourceLink,
} from '../src/vice-source-proof.mjs';

// The 18-byte PROBE.md program, loaded at $C000.
const PRG = Uint8Array.from([
  0x00, 0xc0,
  0x78, // C000 SEI
  0xa9, 0x0b, // C001 LDA #$0B
  0x8d, 0x11, 0xd0, // C003 STA $D011
  0xa9, 0x11, // C006 LDA #$11
  0xa2, 0x22, // C008 LDX #$22
  0xa0, 0x33, // C00A LDY #$33
  0x18, // C00C CLC
  0x4c, 0x0d, 0xc0, // C00D JMP $C00D
]);
const MAP = [
  { address: 0xc000, size: 1, path: 'main.s', line: 1 },
  { address: 0xc001, size: 2, path: 'main.s', line: 2 },
  { address: 0xc003, size: 3, path: 'main.s', line: 3 },
  { address: 0xc006, size: 2, path: 'main.s', line: 4 },
  { address: 0xc008, size: 2, path: 'main.s', line: 5 },
  { address: 0xc00a, size: 2, path: 'main.s', line: 6 },
  { address: 0xc00c, size: 1, path: 'main.s', line: 7 },
  { address: 0xc00d, size: 3, path: 'main.s', line: 8 },
];
const CURRENT = { runId: 'run-1', projectVersion: 'v7' };

function capture(overrides = {}) {
  return captureViceSourceBuild({ program: PRG, lineMap: MAP, runId: 'run-1', projectVersion: 'v7', ...overrides });
}

function good(overrides = {}) {
  const result = capture(overrides);
  assert.equal(result.ok, true, result.message);
  return result.build;
}

function stopAt(pc, overrides = {}) {
  return { runId: 'run-1', projectVersion: 'v7', state: 1, kind: 1, reason: 1, pc, ...overrides };
}

function native(address, bytes, backing = bytes.map(() => 1), overrides = {}) {
  return {
    status: 0,
    address,
    count: bytes.length,
    config: 7,
    bytes: [...bytes, 0, 0, 0].slice(0, 3),
    backing: [...backing, 0, 0, 0].slice(0, 3),
    ...overrides,
  };
}

/** Prove a stop at the JMP at $C00D unless told otherwise. */
function attempt({ build = good(), pc = 0xc00d, bytes = [0x4c, 0x0d, 0xc0], backing, current = CURRENT, stop = {}, code = {} } = {}) {
  return proveViceSourceLink({ build, current: { ...current }, stop: stopAt(pc, stop), code: native(pc, bytes, backing, code) });
}

function rejected(result, code) {
  assert.equal(result.ok, false, `expected ${code}, got success`);
  assert.equal(result.code, code, result.message);
  assert.equal(typeof result.message, 'string');
  assert.ok(Object.isFrozen(result));
}

test('official opcode length table has 151 entries', () => {
  const counts = [0, 0, 0, 0];
  for (let opcode = 0; opcode < 256; opcode++) counts[officialOpcodeSize(opcode)]++;
  assert.deepEqual(counts, [105, 29, 74, 48]);
  for (const [opcode, size] of [[0x00, 1], [0xea, 1], [0xa9, 2], [0xd0, 2], [0xa2, 2], [0x96, 2], [0x4c, 3], [0x6c, 3], [0x20, 3], [0xbe, 3], [0x8d, 3]]) {
    assert.equal(officialOpcodeSize(opcode), size, `opcode ${opcode.toString(16)}`);
  }
  for (const opcode of [0x02, 0x80, 0x89, 0xeb, 0xff, 0x1a]) assert.equal(officialOpcodeSize(opcode), 0);
  for (const opcode of [-1, 256, 1.5, NaN, '4c', null]) assert.equal(officialOpcodeSize(opcode), 0);
});

test('capture returns a frozen handle with the header facts', () => {
  const build = good();
  assert.ok(Object.isFrozen(build));
  assert.equal(build.version, VICE_SOURCE_PROOF_VERSION);
  assert.equal(build.runId, 'run-1');
  assert.equal(build.projectVersion, 'v7');
  assert.equal(build.loadAddress, 0xc000);
  assert.equal(build.lastAddress, 0xc00f);
  assert.equal(build.mappingCount, 8);
  assert.throws(() => { build.runId = 'run-2'; }, TypeError);
});

test('capture accepts a Node Buffer and a payload ending at $FFFF', () => {
  assert.equal(capture({ program: Buffer.from(PRG) }).ok, true);
  const top = capture({ program: Uint8Array.from([0xff, 0xff, 0xea]), lineMap: [{ address: 0xffff, size: 1, path: 'a.s', line: 1 }] });
  assert.equal(top.ok, true);
});

test('every mapped instruction proves with its own bytes, size and line', () => {
  const build = good();
  const cases = [
    [0xc000, [0x78], 1], [0xc001, [0xa9, 0x0b], 2], [0xc003, [0x8d, 0x11, 0xd0], 3], [0xc006, [0xa9, 0x11], 4],
    [0xc008, [0xa2, 0x22], 5], [0xc00a, [0xa0, 0x33], 6], [0xc00c, [0x18], 7], [0xc00d, [0x4c, 0x0d, 0xc0], 8],
  ];
  for (const [pc, bytes, line] of cases) {
    for (const reason of [PAUSE_REASON.BREAKPOINT, PAUSE_REASON.STEP, PAUSE_REASON.BOUND]) {
      const result = attempt({ build, pc, bytes, stop: { reason } });
      assert.equal(result.ok, true, result.message);
      assert.equal(result.proof.pc, pc);
      assert.equal(result.proof.size, bytes.length);
      assert.equal(result.proof.path, 'main.s');
      assert.equal(result.proof.line, line);
      assert.equal(result.proof.runId, 'run-1');
      assert.equal(result.proof.projectVersion, 'v7');
      assert.equal(result.proof.loadAddress, 0xc000);
      assert.equal(result.proof.config, 7);
      assert.equal(result.proof.pauseReason, reason);
      assert.deepEqual(result.proof.bytes, bytes);
      assert.deepEqual(result.proof.backing, bytes.map(() => BACKING.RAM));
    }
  }
});

test('the proof is frozen', () => {
  const { proof } = attempt();
  assert.ok(Object.isFrozen(proof));
  assert.ok(Object.isFrozen(proof.bytes));
  assert.ok(Object.isFrozen(proof.backing));
  assert.throws(() => { proof.line = 99; }, TypeError);
});

test('later changes to the caller program and line map are ignored', () => {
  const program = Uint8Array.from(PRG);
  const lineMap = MAP.map((entry) => ({ ...entry }));
  const build = good({ program, lineMap });
  program[2 + 0x0d] = 0x00;
  lineMap[7].line = 99;
  lineMap[7].path = 'other.s';
  lineMap.length = 0;
  const result = attempt({ build });
  assert.equal(result.ok, true, result.message);
  assert.equal(result.proof.line, 8);
  assert.equal(result.proof.path, 'main.s');
});

test('a forged or copied build handle is refused', () => {
  const build = good();
  rejected(attempt({ build: { ...build } }), 'invalid-input');
  rejected(attempt({ build: null }), 'invalid-input');
  rejected(attempt({ build: PRG }), 'invalid-input');
  rejected(proveViceSourceLink(null), 'invalid-input');
  rejected(proveViceSourceLink({ build }), 'invalid-input');
});

test('capture rejects an invalid program', () => {
  for (const program of [Array.from(PRG), 'abc', null, undefined, new Uint16Array(4), Uint8Array.from([0x00, 0xc0]), new Uint8Array(0x10003)]) {
    rejected(capture({ program }), 'invalid-program');
  }
  rejected(capture({ program: Uint8Array.from([0xff, 0xff, 0xea, 0xea]), lineMap: [] }), 'invalid-program');
});

test('capture rejects bad run id or project version', () => {
  for (const value of ['', 'a\u0000b', 'a\nb', 5, null, undefined, 'x'.repeat(201)]) {
    rejected(capture({ runId: value }), 'invalid-run');
    rejected(capture({ projectVersion: value }), 'invalid-run');
  }
});

test('capture rejects an unreadable input', () => {
  rejected(captureViceSourceBuild(null), 'invalid-input');
  rejected(captureViceSourceBuild({ get program() { throw new Error('boom'); } }), 'invalid-input');
});

test('capture rejects an unknown instruction size', () => {
  for (const size of [undefined, null, 0, -1, NaN, Infinity, 1.5, '1']) {
    rejected(capture({ lineMap: [{ address: 0xc000, size, path: 'main.s', line: 1 }] }), 'unknown-size');
  }
  rejected(capture({ lineMap: [{ address: 0xc000, path: 'main.s', line: 1 }] }), 'unknown-size');
});

test('capture rejects a size that disagrees with the opcode', () => {
  rejected(capture({ lineMap: [{ address: 0xc000, size: 2, path: 'main.s', line: 1 }] }), 'size-mismatch');
  rejected(capture({ lineMap: [{ address: 0xc00d, size: 1, path: 'main.s', line: 1 }] }), 'size-mismatch');
  rejected(capture({ lineMap: [{ address: 0xc00a, size: 4, path: 'main.s', line: 1 }] }), 'size-mismatch');
  // $02 is not an official 6502 opcode.
  rejected(capture({ program: Uint8Array.from([0x00, 0xc0, 0x02]), lineMap: [{ address: 0xc000, size: 1, path: 'main.s', line: 1 }] }), 'size-mismatch');
});

test('capture rejects out-of-bounds mappings', () => {
  for (const [address, size] of [[0xbfff, 1], [0xc010, 1], [0xc00f, 2], [0xc00d, 4], [0xffff, 2]]) {
    rejected(capture({ lineMap: [{ address, size, path: 'main.s', line: 1 }] }), 'out-of-bounds');
  }
  for (const address of [-1, 0x10000, 1.5, '49152', NaN, undefined]) {
    rejected(capture({ lineMap: [{ address, size: 1, path: 'main.s', line: 1 }] }), 'invalid-mapping');
  }
});

test('capture rejects duplicate and ambiguous mappings', () => {
  const entry = { address: 0xc000, size: 1, path: 'main.s', line: 1 };
  rejected(capture({ lineMap: [entry, { ...entry }] }), 'duplicate-mapping');
  rejected(capture({ lineMap: [entry, { ...entry, line: 2 }] }), 'ambiguous-mapping');
  rejected(capture({ lineMap: [entry, { ...entry, path: 'other.s' }] }), 'ambiguous-mapping');
  // $C004 holds $11 (ORA (zp),Y, 2 bytes) inside the STA at $C003.
  rejected(capture({ lineMap: [
    { address: 0xc003, size: 3, path: 'main.s', line: 3 },
    { address: 0xc004, size: 2, path: 'main.s', line: 3 },
  ] }), 'ambiguous-mapping');
});

test('capture rejects malformed entries and maps', () => {
  for (const row of [null, 5, 'x']) rejected(capture({ lineMap: [row] }), 'invalid-mapping');
  for (const path of ['', 'a\nb', 5, null, undefined, 'p'.repeat(1025)]) {
    rejected(capture({ lineMap: [{ address: 0xc000, size: 1, path, line: 1 }] }), 'invalid-mapping');
  }
  for (const line of [0, -1, 1.5, '1', null, undefined, 0x1000000]) {
    rejected(capture({ lineMap: [{ address: 0xc000, size: 1, path: 'main.s', line }] }), 'invalid-mapping');
  }
  for (const lineMap of [null, undefined, {}, 'x', { length: 1, 0: MAP[0] }]) {
    rejected(capture({ lineMap }), 'invalid-mapping');
  }
});

test('stale run or project version is refused for the live run and the pause report', () => {
  rejected(attempt({ current: { ...CURRENT, runId: 'run-2' } }), 'stale-run');
  rejected(attempt({ current: { ...CURRENT, projectVersion: 'v8' } }), 'stale-project');
  rejected(attempt({ stop: { runId: 'run-2' } }), 'stale-run');
  rejected(attempt({ stop: { projectVersion: 'v8' } }), 'stale-project');
  rejected(attempt({ current: { ...CURRENT, runId: 'RUN-1' } }), 'stale-run');
  rejected(attempt({ current: { ...CURRENT, projectVersion: 'v7 ' } }), 'stale-project');
  rejected(attempt({ current: { runId: 'run-1' } }), 'invalid-run');
  rejected(attempt({ stop: { runId: undefined } }), 'invalid-run');
});

test('a running or non-boundary CPU is refused', () => {
  rejected(attempt({ stop: { state: 0 } }), 'not-paused');
  rejected(attempt({ stop: { kind: 2 } }), 'not-paused');
  for (const reason of [0, 3, 5, '1', undefined, null]) rejected(attempt({ stop: { reason } }), 'not-paused');
});

test('the PC must be the first byte of exactly one mapping', () => {
  rejected(attempt({ pc: 0xc004, bytes: [0x11] }), 'no-mapping');
  assert.match(attempt({ pc: 0xc004, bytes: [0x11] }).message, /inside/);
  rejected(attempt({ pc: 0xc010, bytes: [0xea] }), 'no-mapping');
  rejected(attempt({ pc: 0x1234, bytes: [0xea] }), 'no-mapping');
  for (const pc of [-1, 0x10000, 1.5, '49165', NaN, undefined]) {
    rejected(attempt({ stop: { pc } }), 'invalid-native');
  }
});

test('native refusal or a mismatched query is refused', () => {
  for (const status of [-1, -2, -3, -4, -5, 1, undefined, '0']) rejected(attempt({ code: { status } }), 'native-refused');
  rejected(attempt({ code: { address: 0xc00c } }), 'invalid-native');
  rejected(attempt({ code: { address: undefined } }), 'invalid-native');
  rejected(attempt({ code: { count: 2 } }), 'invalid-native');
  rejected(attempt({ code: { count: undefined } }), 'invalid-native');
  rejected(attempt({ pc: 0xc001, bytes: [0xa9, 0x0b], code: { count: 3 } }), 'invalid-native');
  for (const config of [-1, 8, 1.5, '7', undefined]) rejected(attempt({ code: { config } }), 'invalid-native');
});

test('native arrays must be exact', () => {
  rejected(attempt({ code: { bytes: [0x4c, 0x0d] } }), 'invalid-native');
  rejected(attempt({ code: { bytes: [0x4c, 0x0d, 0xc0, 0] } }), 'invalid-native');
  rejected(attempt({ code: { backing: [1, 1] } }), 'invalid-native');
  rejected(attempt({ code: { bytes: undefined } }), 'invalid-native');
  rejected(attempt({ code: { backing: 'rrr' } }), 'invalid-native');
  rejected(attempt({ code: { bytes: [0x4c, 0x0d, 256] } }), 'invalid-native');
  rejected(attempt({ code: { bytes: [0x4c, 0x0d, '192'] } }), 'invalid-native');
  rejected(attempt({ code: { bytes: [0x4c, 0x0d, 192.5] } }), 'invalid-native');
  rejected(attempt({ code: { backing: [1, 1, 4] } }), 'invalid-native');
  rejected(attempt({ code: { backing: [1, 1, -1] } }), 'invalid-native');
  // Entries beyond the instruction size must be zero.
  rejected(attempt({ pc: 0xc001, bytes: [0xa9, 0x0b], code: { bytes: [0xa9, 0x0b, 0x01] } }), 'invalid-native');
  rejected(attempt({ pc: 0xc001, bytes: [0xa9, 0x0b], code: { backing: [1, 1, 1] } }), 'invalid-native');
});

test('changed bytes are refused', () => {
  rejected(attempt({ bytes: [0x4c, 0x0d, 0xc1] }), 'bytes-changed');
  rejected(attempt({ bytes: [0x4d, 0x0d, 0xc0] }), 'bytes-changed');
  rejected(attempt({ bytes: [0x4c, 0x0e, 0xc0] }), 'bytes-changed');
  rejected(attempt({ pc: 0xc000, bytes: [0xea] }), 'bytes-changed');
  rejected(attempt({ pc: 0xc001, bytes: [0xa9, 0x0c] }), 'bytes-changed');
});

test('backing that is not proven RAM is refused', () => {
  rejected(attempt({ backing: [BACKING.NONE, BACKING.NONE, BACKING.NONE] }), 'unproven-backing');
  rejected(attempt({ backing: [1, 0, 1] }), 'unproven-backing');
  rejected(attempt({ backing: [1, 1, 0] }), 'unproven-backing');
});

test('ROM is refused even when its bytes equal the PRG', () => {
  const jmp = [0x4c, 0x00, 0xa0];
  const basic = Uint8Array.from([0x00, 0xa0, ...jmp]);
  const kernal = Uint8Array.from([0x00, 0xe0, 0x4c, 0x00, 0xe0]);
  const map = (address) => [{ address, size: 3, path: 'rom.s', line: 1 }];

  const inBasic = good({ program: basic, lineMap: map(0xa000) });
  rejected(attempt({ build: inBasic, pc: 0xa000, bytes: jmp, backing: [2, 2, 2] }), 'rom-backing');
  rejected(attempt({ build: inBasic, pc: 0xa000, bytes: jmp, backing: [1, 1, 2] }), 'rom-backing');
  rejected(attempt({ build: inBasic, pc: 0xa000, bytes: jmp, backing: [3, 3, 3] }), 'rom-backing');
  // ROM wins over a changed value: the reason is the backing, not the bytes.
  rejected(attempt({ build: inBasic, pc: 0xa000, bytes: [0x60, 0x00, 0xa0], backing: [2, 2, 2] }), 'rom-backing');

  const inKernal = good({ program: kernal, lineMap: map(0xe000) });
  rejected(attempt({ build: inKernal, pc: 0xe000, bytes: [0x4c, 0x00, 0xe0], backing: [3, 3, 3] }), 'rom-backing');
});

test('RAM under ROM proves only with a configuration that exposes RAM', () => {
  const jmp = [0x4c, 0x00, 0xa0];
  const basic = good({ program: Uint8Array.from([0x00, 0xa0, ...jmp]), lineMap: [{ address: 0xa000, size: 3, path: 'ram.s', line: 1 }] });
  // $01 = $35: config 5, BASIC ROM is off, RAM is executed (PROBE.md acceptance 17).
  const ok = attempt({ build: basic, pc: 0xa000, bytes: jmp, code: { config: 5 } });
  assert.equal(ok.ok, true, ok.message);
  assert.deepEqual(ok.proof.backing, [1, 1, 1]);
  assert.equal(ok.proof.config, 5);
  // Config 7 maps BASIC ROM at $A000, so a RAM claim contradicts it.
  rejected(attempt({ build: basic, pc: 0xa000, bytes: jmp, code: { config: 7 } }), 'invalid-native');
  rejected(attempt({ build: basic, pc: 0xa000, bytes: jmp, code: { config: 3 } }), 'invalid-native');

  const kernal = good({ program: Uint8Array.from([0x00, 0xe0, 0x4c, 0x00, 0xe0]), lineMap: [{ address: 0xe000, size: 3, path: 'ram.s', line: 1 }] });
  assert.equal(attempt({ build: kernal, pc: 0xe000, bytes: [0x4c, 0x00, 0xe0], code: { config: 5 } }).ok, true);
  rejected(attempt({ build: kernal, pc: 0xe000, bytes: [0x4c, 0x00, 0xe0], code: { config: 7 } }), 'invalid-native');
  rejected(attempt({ build: kernal, pc: 0xe000, bytes: [0x4c, 0x00, 0xe0], code: { config: 2 } }), 'invalid-native');

  const io = good({ program: Uint8Array.from([0x00, 0xd0, 0x4c, 0x00, 0xd0]), lineMap: [{ address: 0xd000, size: 3, path: 'ram.s', line: 1 }] });
  // $01 = $34: config 4, RAM at $D000 (PROBE.md acceptance 22).
  assert.equal(attempt({ build: io, pc: 0xd000, bytes: [0x4c, 0x00, 0xd0], code: { config: 4 } }).ok, true);
  for (const config of [1, 5, 7]) rejected(attempt({ build: io, pc: 0xd000, bytes: [0x4c, 0x00, 0xd0], code: { config } }), 'invalid-native');
});

test('the CPU port bytes are never RAM-proven', () => {
  const low = good({ program: Uint8Array.from([0x00, 0x00, 0xea, 0xea]), lineMap: [{ address: 0x0000, size: 1, path: 'z.s', line: 1 }] });
  rejected(attempt({ build: low, pc: 0x0000, bytes: [0xea] }), 'invalid-native');
  const zero = good({ program: Uint8Array.from([0x02, 0x00, 0xea]), lineMap: [{ address: 0x0002, size: 1, path: 'z.s', line: 1 }] });
  assert.equal(attempt({ build: zero, pc: 0x0002, bytes: [0xea] }).ok, true);
});

test('a throwing getter in the proof input is reported, not thrown', () => {
  const build = good();
  const stop = stopAt(0xc00d);
  Object.defineProperty(stop, 'pc', { get() { throw new Error('boom'); } });
  rejected(proveViceSourceLink({ build, current: { ...CURRENT }, stop, code: native(0xc00d, [0x4c, 0x0d, 0xc0]) }), 'invalid-input');
});

test('a second capture is independent of the first', () => {
  const other = capture({ runId: 'run-2', projectVersion: 'v9' });
  assert.equal(other.ok, true);
  rejected(attempt({ build: other.build }), 'stale-run');
  const result = attempt({ build: other.build, current: { runId: 'run-2', projectVersion: 'v9' }, stop: { runId: 'run-2', projectVersion: 'v9' } });
  assert.equal(result.ok, true, result.message);
  assert.equal(result.proof.runId, 'run-2');
});
