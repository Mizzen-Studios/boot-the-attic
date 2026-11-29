// Native Spectrum debug step parity, driven only through the real core API.
// Program at 0x8000 (cold PC $8000, SP $0000):
//   8000 3E 02     LD A,2
//   8002 CD 08 80  CALL 8008
//   8005 76        HALT
//   8006 00 00     NOP NOP
//   8008 3D        DEC A
//   8009 C4 08 80  CALL NZ,8008
//   800C C9        RET
import test from 'node:test';
import assert from 'node:assert/strict';
import { makeSpectrumSNA } from '../src/emulators/spectrum-format.mjs';
import { createSpectrumCore } from '../src/emulators/spectrum-core.mjs';

const LIMIT = 0x4000;
const PROGRAM = [0x3e, 0x02, 0xcd, 0x08, 0x80, 0x76, 0x00, 0x00, 0x3d, 0xc4, 0x08, 0x80, 0xc9];

const makeCore = (bytes = PROGRAM) => createSpectrumCore(makeSpectrumSNA(Uint8Array.from(bytes)));
const dbg = (core, mode, breakpoints) => (breakpoints
  ? core.debug(mode, LIMIT, breakpoints)
  : core.debug(mode, LIMIT)).debug;
const at = (d, pc, sp) => {
  assert.equal(d.pc, pc, `pc ${d.pc.toString(16)} != ${pc.toString(16)}`);
  assert.equal(d.sp, sp, `sp ${d.sp.toString(16)} != ${sp.toString(16)}`);
};

test('native step trace from cold PC $8000', () => {
  const core = makeCore();
  const start = dbg(core, 'inspect');
  at(start, 0x8000, 0x0000);
  const expected = [
    [0x8002, 0x0000], [0x8008, 0xfffe], [0x8009, 0xfffe], [0x8008, 0xfffc],
    [0x8009, 0xfffc], [0x800c, 0xfffc], [0x800c, 0xfffe], [0x8005, 0x0000],
  ];
  for (const [pc, sp] of expected) at(dbg(core, 'step'), pc, sp);
});

function reachInner(core) {
  at(dbg(core, 'step'), 0x8002, 0x0000);
  at(dbg(core, 'step'), 0x8008, 0xfffe);
  at(dbg(core, 'step'), 0x8009, 0xfffe);
}

test('Step Over at 8009/FFFE then Step Out returns to 8005/0000', () => {
  const core = makeCore();
  reachInner(core);
  at(dbg(core, 'over'), 0x800c, 0xfffe);
  at(dbg(core, 'out'), 0x8005, 0x0000);
});

test('Step Into at 8009/FFFE then Out twice returns to 8005/0000', () => {
  const core = makeCore();
  reachInner(core);
  at(dbg(core, 'step'), 0x8008, 0xfffc);
  at(dbg(core, 'out'), 0x800c, 0xfffe);
  at(dbg(core, 'out'), 0x8005, 0x0000);
});

test('Step Over from 8002 stops at breakpoint 8009', () => {
  const core = makeCore();
  at(dbg(core, 'step'), 0x8002, 0x0000);
  const d = dbg(core, 'over', [0x8009]);
  assert.equal(d.reason, 'breakpoint');
  at(d, 0x8009, 0xfffe);
  // Normal frame resumes past this hit (same PC, same SP) and stops at the
  // recursive hit: same PC 8009 but deeper SP FFFC.
  const resumed = core.frame(1, [0x8009]).debug;
  assert.equal(resumed.reason, 'breakpoint');
  at(resumed, 0x8009, 0xfffc);
});

test('Step Over reports untracked when the callee overwrites its return address', () => {
  // 8000 CALL 8004; 8003 HALT; 8004 LD HL,FFFE; 8007 LD (HL),0; 8009 RET
  // The write zeroes the low byte of the pushed return 8003 held at FFFE.
  const core = makeCore([0xcd, 0x04, 0x80, 0x76, 0x21, 0xfe, 0xff, 0x36, 0x00, 0xc9]);
  const d = dbg(core, 'over');
  assert.equal(d.reason, 'untracked');
  assert.notEqual(d.reason, 'step');
  at(d, 0x8009, 0xfffe);
  assert.equal(d.canStepOut, false);
  assert.equal(d.callDepth, 0);
});

test('Step Over reports limit for a callee that never returns', () => {
  const core = makeCore([0xcd, 0x04, 0x80, 0x76, 0x18, 0xfe]);
  const d = dbg(core, 'over');
  assert.equal(d.reason, 'limit');
});

test('Step Over reports halted when the callee executes HALT', () => {
  const core = makeCore([0xcd, 0x04, 0x80, 0x76, 0x76]);
  const d = dbg(core, 'over');
  assert.equal(d.reason, 'halted');
});

test('after captureState/restoreState, Step Out is untracked and does not advance', () => {
  const core = makeCore();
  reachInner(core);
  const handle = core.captureState();
  core.restoreState(handle);
  const before = dbg(core, 'inspect');
  assert.equal(before.canStepOut, false);
  const d = dbg(core, 'out');
  assert.equal(d.reason, 'untracked');
  at(d, before.pc, before.sp);
  at(dbg(core, 'inspect'), 0x8009, 0xfffe);
});
