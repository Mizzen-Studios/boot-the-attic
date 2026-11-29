// Native Spectrum watchpoint tests.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createSpectrumCore } from '../src/emulators/spectrum-core.mjs';

const CODE = 0x8000;
const STACK = 0xf800;

// Complete 48K SNA image: 27-byte header, then RAM from 0x4000 at offset 27+(address-0x4000).
// SNA restores PC by popping it from SP, so CODE is stored at STACK.
// The image is passed straight to createSpectrumCore and is not wrapped again.
function buildBytes(code, extra = {}, interruptMode = 0) {
  const bytes = new Uint8Array(27 + 0xc000);
  bytes[23] = STACK & 0xff;
  bytes[24] = STACK >> 8;
  bytes[25] = interruptMode;
  const put = (address, value) => { bytes[27 + (address - 0x4000)] = value; };
  put(STACK, CODE & 0xff);
  put(STACK + 1, CODE >> 8);
  code.forEach((value, index) => put(CODE + index, value));
  for (const [address, value] of Object.entries(extra)) put(Number(address), value);
  return bytes;
}

// Scratch 16 KiB ROM: at 0x38, LD A,99h ; LD (FC00h),A ; RET
function makeInterruptRom() {
  const rom = new Uint8Array(0x4000);
  rom.set([0x3e, 0x99, 0x32, 0x00, 0xfc, 0xc9], 0x38);
  return rom;
}

const watchValue = (result, address) =>
  result.debug.watches.find((watch) => watch.address === address)?.value;

test('native interrupt stack write is reported before the handler marker changes', () => {
  // LD SP,F000h ; EI ; NOP ; HALT  (IM 1 via SNA byte 25)
  const core = createSpectrumCore(
    buildBytes([0x31, 0x00, 0xf0, 0xfb, 0x00, 0x76], {}, 1),
    { rom: makeInterruptRom() },
  );

  for (let i = 0; i < 3; i += 1) core.debug('step', undefined, [], [], false);

  const watches = [0xeffe, 0xfc00];
  const first = core.frame(1, [0x38], undefined, watches, true);
  assert.equal(first.debug.reason, 'watchpoint');
  assert.equal(first.debug.pc, 0x38);
  assert.equal(first.debug.watchHit.address, 0xeffe);
  assert.equal(first.debug.watchHit.before, 0);
  assert.equal(first.debug.watchHit.value, 5);
  assert.equal(first.debug.watchHit.writer, 'interrupt');
  assert.equal(first.debug.watchHit.pc, 0x8005);
  assert.equal(watchValue(first, 0xeffe), 5);
  assert.equal(watchValue(first, 0xfc00), 0, 'marker must not change before the stack watch');

  const prepared = core.captureState();

  const second = core.frame(1, [0x38], undefined, watches, true);
  assert.equal(second.debug.reason, 'breakpoint');
  assert.equal(second.debug.pc, 0x38);
  assert.ok(!second.debug.watchHit, 'handler breakpoint must not duplicate the stack watch');
  assert.equal(watchValue(second, 0xeffe), 5, 'stack write is preserved');
  assert.equal(watchValue(second, 0xfc00), 0);

  core.restoreState(prepared);
  const replay = core.frame(1, [0x38], undefined, watches, true);
  assert.equal(replay.debug.reason, 'breakpoint');
  assert.equal(replay.debug.pc, 0x38);
  assert.ok(!replay.debug.watchHit, 'restored phase must not duplicate the stack watch');
  assert.equal(watchValue(replay, 0xeffe), 5);
  assert.equal(watchValue(replay, 0xfc00), 0);
});

test('LDIR reports only the first changed watch and ignores equal writes', () => {
  // LD HL,8100h ; LD DE,8200h ; LD BC,2 ; LDIR (at 8009h) ; HALT
  const core = createSpectrumCore(buildBytes(
    [0x21, 0x00, 0x81, 0x11, 0x00, 0x82, 0x01, 0x02, 0x00, 0xed, 0xb0, 0x76],
    { 0x8100: 0x42, 0x8101: 0x43, 0x8200: 0x42, 0x8201: 0x00 },
  ));

  const result = core.frame(1, [], undefined, [0x8200, 0x8201], true);
  assert.equal(result.debug.reason, 'watchpoint');
  assert.equal(result.debug.pc, 0x800b);
  assert.equal(result.debug.watchHit.address, 0x8201);
  assert.equal(result.debug.watchHit.before, 0x00);
  assert.equal(result.debug.watchHit.value, 0x43);
  assert.equal(result.debug.watchHit.pc, 0x8009);
  assert.equal(watchValue(result, 0x8200), 0x42);
  assert.equal(watchValue(result, 0x8201), 0x43);
});

test('ordinary write is reported with before and written values', () => {
  // LD HL,8300h ; LD (HL),5 ; LD (HL),0 ; HALT
  const core = createSpectrumCore(
    buildBytes([0x21, 0x00, 0x83, 0x36, 0x05, 0x36, 0x00, 0x76], { 0x8300: 0x00 }),
  );

  const result = core.frame(1, [], undefined, [0x8300], true);
  assert.equal(result.debug.reason, 'watchpoint');
  assert.equal(result.debug.watchHit.address, 0x8300);
  assert.equal(result.debug.watchHit.before, 0);
  assert.equal(result.debug.watchHit.value, 5);
  assert.equal(result.debug.watchHit.pc, 0x8003);
  assert.equal(watchValue(result, 0x8300), 5);

  // Continue with the same watch: the 5 -> 0 write is an independent hit.
  const next = core.frame(1, [], undefined, [0x8300], true);
  assert.equal(next.debug.reason, 'watchpoint');
  assert.equal(next.debug.watchHit.address, 0x8300);
  assert.equal(next.debug.watchHit.before, 5);
  assert.equal(next.debug.watchHit.value, 0);
  assert.equal(next.debug.watchHit.pc, 0x8005);
  assert.equal(watchValue(next, 0x8300), 0);

  // Ordinary Inspect with pause disabled shows the current value and no stale hit.
  const inspected = core.debug('inspect', undefined, [], [0x8300], false);
  assert.equal(watchValue(inspected, 0x8300), 0);
  assert.ok(!inspected.debug.watchHit, 'inspect must not repeat the earlier hit');
});

test('native debugger Step reports a watch hit on the stepped write', () => {
  // LD HL,8300h ; LD (HL),5 ; HALT
  const core = createSpectrumCore(
    buildBytes([0x21, 0x00, 0x83, 0x36, 0x05, 0x76], { 0x8300: 0x00 }),
  );
  const watches = [0x8300];

  const load = core.debug('step', undefined, [], watches, true);
  assert.ok(!load.debug.watchHit);
  assert.equal(watchValue(load, 0x8300), 0);

  const write = core.debug('step', undefined, [], watches, true);
  assert.equal(write.debug.reason, 'watchpoint');
  assert.equal(write.debug.pc, 0x8005);
  assert.equal(write.debug.watchHit.address, 0x8300);
  assert.equal(write.debug.watchHit.before, 0);
  assert.equal(write.debug.watchHit.value, 5);
  assert.equal(write.debug.watchHit.pc, 0x8003);
  assert.equal(watchValue(write, 0x8300), 5);
});

test('Step Over stops inside the called routine when it writes a watch', () => {
  // 8000: LD A,7 ; 8002: CALL 8100h ; 8005: HALT
  // 8100: LD HL,8300h ; 8103: LD (HL),A ; 8104: RET
  const core = createSpectrumCore(buildBytes(
    [0x3e, 0x07, 0xcd, 0x00, 0x81, 0x76],
    {
      0x8100: 0x21, 0x8101: 0x00, 0x8102: 0x83, 0x8103: 0x77, 0x8104: 0xc9,
      0x8300: 0x00,
    },
  ));
  const watches = [0x8300];

  core.debug('step', undefined, [], watches, true); // LD A,7; PC is now the CALL.

  const over = core.debug('over', undefined, [], watches, true);
  assert.equal(over.debug.reason, 'watchpoint');
  assert.equal(over.debug.pc, 0x8104, 'interrupted inside the routine, not at the return address');
  assert.notEqual(over.debug.pc, 0x8005);
  assert.equal(over.debug.watchHit.address, 0x8300);
  assert.equal(over.debug.watchHit.before, 0);
  assert.equal(over.debug.watchHit.value, 7);
  assert.equal(over.debug.watchHit.pc, 0x8103);
  assert.equal(watchValue(over, 0x8300), 7);
});

test('watch at the top address 0xFFFF reports its write without wrapping to 0', () => {
  // LD HL,FFFFh ; LD (HL),1 ; HALT
  const core = createSpectrumCore(
    buildBytes([0x21, 0xff, 0xff, 0x36, 0x01, 0x76], { 0xffff: 0x00 }),
  );

  const result = core.frame(1, [], undefined, [0xffff], true);
  assert.equal(result.debug.reason, 'watchpoint');
  assert.equal(result.debug.watchHit.address, 0xffff);
  assert.equal(result.debug.watchHit.before, 0);
  assert.equal(result.debug.watchHit.value, 1);
  assert.equal(result.debug.watchHit.pc, 0x8003);
  assert.equal(watchValue(result, 0xffff), 1);
});
