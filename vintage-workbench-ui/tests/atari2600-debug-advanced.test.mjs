import test from "node:test";
import assert from "node:assert/strict";
import { createAtari2600Core } from "../src/emulators/atari2600-core.mjs";

function buildRom(targetHigh = 0xf0) {
  const rom = new Uint8Array(4096).fill(0xea);
  rom.set([0xa2, 0xff, 0x9a, 0xa9, 0x00, 0x85, 0x80, 0x85, 0xfe, 0x85, 0xff, 0x20, 0x20, 0xf0, 0xe6, 0x81, 0x4c, 0x10, 0xf0], 0x000);
  rom.set([0x85, 0x02, 0xe6, 0x80, 0x60], 0x020);
  rom.set([0x00, 0xf0, 0x00, 0xf0], 0xffc);
  rom[0x0d] = targetHigh;
  return rom;
}

function makeCore(targetHigh) {
  return createAtari2600Core(buildRom(targetHigh), { board: "4k" });
}

for (const [label, high, target] of [
  ["F020", 0xf0, 0xf020],
  ["mirror 3020", 0x30, 0x3020],
]) {
  test(`step and step out of subroutine at ${label}`, () => {
    const core = makeCore(high);
    try {
      core.setDebugBreakpoints([target]);
      const hit = core.frame().debug;
      assert.equal(hit.pc, target);
      assert.equal(hit.atInstruction, true);

      const stepped = core.stepDebug();
      assert.equal(stepped.pc, target + 2);
      assert.equal(stepped.halted, true);

      const out = core.stepOutDebug();
      assert.equal(out.reason, "step");
      assert.equal(out.pc, 0xf00e);
      assert.equal(out.sp, 0xff);
      assert.equal(core.read(0x80), 1);
    } finally {
      core.dispose();
    }
  });
}

test("watch on 0xFE stops at subroutine target after JSR push", () => {
  const core = makeCore(0xf0);
  try {
    core.setDebugBreakpoints([0xf00b]);
    const hit = core.frame().debug;
    assert.equal(hit.pc, 0xf00b);

    core.setDebugBreakpoints([]);
    core.setDebugWatches([0xfe]);
    core.resumeDebug();
    const stop = core.frame().debug;
    assert.equal(stop.reason, "watch");
    assert.equal(stop.pc, 0xf020);
    assert.deepEqual(stop.watches, [{ address: 0xfe, before: 0, after: 0x0d }]);
    assert.equal(core.read(0xfe), core.read(0x01fe));
    assert.equal(core.read(0x01fe), 0x0d);
  } finally {
    core.dispose();
  }
});

test("step over JSR at F00B lands at F00E with SP FF", () => {
  const core = makeCore(0xf0);
  try {
    core.setDebugBreakpoints([0xf00b]);
    assert.equal(core.frame().debug.pc, 0xf00b);
    const over = core.stepOverDebug();
    assert.equal(over.pc, 0xf00e);
    assert.equal(over.sp, 0xff);
  } finally {
    core.dispose();
  }
});

// Real 2 KiB images. Every address below is the CPU address, and F020 and F820 share ROM offset 0x020.
function build2kWrapRom() {
  const rom = new Uint8Array(2048).fill(0xea);
  rom.set([0x20, 0xf8], 0x000); // F800: operand bytes of the JMP that starts at F7FF.
  rom.set([0xe6, 0x80, 0x4c, 0x22, 0xf8], 0x020); // F820: INC $80, then JMP F822 (self loop).
  rom.set([0xff, 0xf7], 0x7fc); // Reset vector F7FF.
  rom[0x7ff] = 0x4c; // F7FF: JMP $F820 across the 2K wrap.
  return rom;
}

function build2kCallRom() {
  const rom = new Uint8Array(2048).fill(0xea);
  rom.set([0xa2, 0xff, 0x9a, 0x20, 0x20, 0xf8, 0x4c, 0x06, 0xf8], 0x000); // F800: LDX #$FF, TXS, JSR $F820, JMP self.
  rom.set([0xe6, 0x80, 0x60], 0x020); // F820: INC $80, RTS.
  rom.set([0x00, 0xf8], 0x7fc); // Reset vector F800.
  return rom;
}

function make2k(rom) {
  return createAtari2600Core(rom, { board: "2k" });
}

test("2k wrap: breakpoint F7FF, fetch bytes, step to F820, INC $80 watch", () => {
  const core = make2k(build2kWrapRom());
  try {
    assert.equal(core.debugSupported, true);
    core.setDebugBreakpoints([0xf7ff]);
    const hit = core.frame().debug;
    assert.equal(hit.reason, "breakpoint");
    assert.equal(hit.pc, 0xf7ff);
    assert.equal(hit.atInstruction, true);

    const view = core.inspectDebug(0x80);
    assert.deepEqual(Array.from(view.fetchBytes.subarray(0, 3)), [0x4c, 0x20, 0xf8]);

    const { watches } = core.setDebugWatches([0x80]);
    const base = watches[0].value;
    const jump = core.stepDebug();
    assert.equal(jump.reason, "step");
    assert.equal(jump.pc, 0xf820);
    assert.equal(jump.watches, undefined);

    const inc = core.stepDebug();
    assert.equal(inc.pc, 0xf822);
    assert.deepEqual(inc.watches, [{ address: 0x80, before: base, after: (base + 1) & 0xff }]);
    assert.equal(core.read(0x80), (base + 1) & 0xff);
  } finally {
    core.dispose();
  }
});

test("2k alias: breakpoint F820 stops, F020 with the same ROM offset does not", () => {
  const exact = make2k(build2kWrapRom());
  try {
    exact.setDebugBreakpoints([0xf820]);
    const stop = exact.frame().debug;
    assert.equal(stop.reason, "breakpoint");
    assert.equal(stop.pc, 0xf820);
  } finally {
    exact.dispose();
  }

  const other = make2k(build2kWrapRom());
  try {
    other.setDebugBreakpoints([0xf020]);
    for (let n = 0; n < 3; n++) assert.equal(other.frame().debug, undefined);
    assert.equal(other.read(0xf820), 0xe6);
    assert.equal(other.read(0xf020), 0xe6);
  } finally {
    other.dispose();
  }
});

test("2k call: Step Over and Step Out return to the F806 alias", () => {
  for (const mode of ["over", "out"]) {
    const core = make2k(build2kCallRom());
    try {
      core.setDebugBreakpoints([0xf803]);
      const hit = core.frame().debug;
      assert.equal(hit.pc, 0xf803);
      assert.equal(hit.sp, 0xff);
      const before = core.read(0x80);

      let landed;
      if (mode === "over") {
        landed = core.stepOverDebug();
      } else {
        const entered = core.stepDebug();
        assert.equal(entered.pc, 0xf820);
        assert.equal(core.inspectDebug(0x80).canStepOut, true);
        landed = core.stepOutDebug();
      }
      assert.equal(landed.reason, "step");
      assert.equal(landed.pc, 0xf806);
      assert.notEqual(landed.pc, 0xf006);
      assert.equal(landed.sp, 0xff);
      assert.equal(core.read(0x80), (before + 1) & 0xff);
    } finally {
      core.dispose();
    }
  }
});

test("2k checkpoint captured while paused rewinds to the exact boundary", () => {
  const core = make2k(build2kCallRom());
  try {
    assert.equal(core.playStateSupported, true);
    core.setDebugBreakpoints([0xf803]);
    assert.equal(core.frame().debug.pc, 0xf803);
    const before = core.read(0x80);
    const { handle } = core.capturePlayState();

    assert.equal(core.stepOverDebug().pc, 0xf806);
    assert.equal(core.read(0x80), (before + 1) & 0xff);

    core.restorePlayState(handle);
    const view = core.inspectDebug(0x80);
    assert.equal(view.pc, 0xf803);
    assert.equal(view.sp, 0xff);
    assert.equal(view.atInstruction, true);
    assert.equal(core.read(0x80), before);

    // Still paused: the same step repeats with the same result.
    const again = core.stepOverDebug();
    assert.equal(again.pc, 0xf806);
    assert.equal(core.read(0x80), (before + 1) & 0xff);
  } finally {
    core.dispose();
  }
});

test("step out refuses without a tracked frame at F000", () => {
  const core = makeCore(0xf0);
  try {
    core.setDebugBreakpoints([0xf000]);
    const hit = core.frame().debug;
    assert.equal(hit.pc, 0xf000);
    const out = core.stepOutDebug();
    assert.equal(out.reason, "unavailable");
    assert.equal(out.pc, 0xf000);
  } finally {
    core.dispose();
  }
});

// Native paired F8 originals for the opt-in banked-call prototype. Both images are 8192 bytes of EA.
// Bank 1 (reset bank) F000: JSR $F020. F020: LDA $FFF8 (selects bank 0). F003: INC $80, JMP $F005.
// Bank 0 F003: INC $81, JMP $F005. Bank 0 F023 either reads $FFF9 (back to bank 1) or $F100 (stays in bank 0).
// RTS sits at F026 in both banks. Reset vector (last bank $FFC) is F000.
function buildF8CallRom(returnsToBank1) {
  const rom = new Uint8Array(8192).fill(0xea);
  const bank0 = 0;
  const bank1 = 4096;
  rom.set([0x20, 0x20, 0xf0], bank1 + 0x000);
  rom.set([0xe6, 0x80, 0x4c, 0x05, 0xf0], bank1 + 0x003);
  rom.set([0xad, 0xf8, 0xff], bank1 + 0x020);
  rom[bank1 + 0x026] = 0x60;
  rom.set([0xe6, 0x81, 0x4c, 0x05, 0xf0], bank0 + 0x003);
  rom.set(returnsToBank1 ? [0xad, 0xf9, 0xff] : [0xad, 0x00, 0xf1], bank0 + 0x023);
  rom[bank0 + 0x026] = 0x60;
  rom.set([0x00, 0xf0], bank1 + 0xffc);
  return rom;
}

function makeF8Call(returnsToBank1, options = { bankedCalls: true }) {
  const core = createAtari2600Core(buildF8CallRom(returnsToBank1), { board: "f8" }, options);
  core.setDebugBreakpoints([0xf000]);
  const hit = core.frame().debug;
  assert.equal(hit.reason, "breakpoint");
  assert.equal(hit.pc, 0xf000);
  assert.equal(hit.atInstruction, true);
  return core;
}

// Proves the real return happened at F003 with the pre-call stack pointer, then steps the
// marker instruction on its own. Markers are compared to the baseline read at the pause.
function assertReturnedAndMarker(core, bank, markerAddr, otherAddr, base) {
  const view = core.inspectDebug(0x80);
  assert.equal(view.pc, 0xf003);
  assert.equal(view.sp, 0xfd);
  assert.equal(view.bank, bank);
  assert.equal(core.read(markerAddr), base[markerAddr]);
  assert.equal(core.read(otherAddr), base[otherAddr]);

  const marker = core.stepDebug();
  assert.equal(marker.reason, "step");
  assert.equal(marker.pc, 0xf005);
  assert.equal(core.read(markerAddr), (base[markerAddr] + 1) & 0xff);
  assert.equal(core.read(otherAddr), base[otherAddr]);
}

for (const mode of ["over", "into-out"]) {
  const run = (core) => {
    if (mode === "over") return core.stepOverDebug();
    assert.equal(core.stepDebug().pc, 0xf020);
    assert.equal(core.inspectDebug(0x80).canStepOut, true);
    return core.stepOutDebug();
  };

  test(`f8 banked call (${mode}): same-bank return is a legitimate step`, () => {
    const core = makeF8Call(true);
    try {
      const base = { 0x80: core.read(0x80), 0x81: core.read(0x81) };
      const landed = run(core);
      assert.equal(landed.reason, "step");
      assert.equal(landed.pc, 0xf003);
      assert.equal(landed.sp, 0xfd);
      assertReturnedAndMarker(core, 1, 0x80, 0x81, base);
    } finally {
      core.dispose();
    }
  });

  test(`f8 banked call (${mode}): wrong-bank return is unavailable with bank-mismatch`, () => {
    const core = makeF8Call(false);
    try {
      const base = { 0x80: core.read(0x80), 0x81: core.read(0x81) };
      const landed = run(core);
      assert.equal(landed.reason, "unavailable");
      assert.equal(landed.detail, "bank-mismatch");
      assertReturnedAndMarker(core, 0, 0x81, 0x80, base);
    } finally {
      core.dispose();
    }
  });
}

test("f8 banked call: proof is opt-in and a checkpoint restore drops it", () => {
  // No banked-call option: the helper default is bypassed with {}, so the core has no call proof
  // and Step Out inside the call is rejected as unbanked.
  const off = makeF8Call(true, {});
  try {
    assert.equal(off.debugCallsSupported, false);
    assert.equal(off.stepDebug().pc, 0xf020);
    assert.throws(() => off.stepOutDebug(), /unbanked/);
  } finally {
    off.dispose();
  }

  const on = makeF8Call(true);
  try {
    assert.equal(on.debugCallsSupported, true);
    assert.equal(on.stepDebug().pc, 0xf020);
    assert.equal(on.inspectDebug(0x80).canStepOut, true);
    const { handle } = on.capturePlayState();
    on.restorePlayState(handle);
    const view = on.inspectDebug(0x80);
    assert.equal(view.pc, 0xf020);
    assert.notEqual(view.canStepOut, true);
    const out = on.stepOutDebug();
    assert.equal(out.reason, "unavailable");
    assert.equal(out.detail, "no-tracked-frame");
  } finally {
    on.dispose();
  }
});

// Genuine original 4 KiB image: LDA #$A5, STA $4D (TIA mirror of $0D), NOP, LDA #$57, STA $0D,
// INC $80 (RIOT RAM, not a TIA write), JMP $F000. Reset vector F000, everything else NOP.
function buildTiaActivityRom() {
  const rom = new Uint8Array(4096).fill(0xea);
  rom.set([0xa9, 0xa5, 0x85, 0x4d, 0xea, 0xa9, 0x57, 0x85, 0x0d, 0xe6, 0x80, 0x4c, 0x00, 0xf0], 0x000);
  rom.set([0x00, 0xf0], 0xffc);
  return rom;
}

test("tiaActivity: opt-in TIA write timeline, checkpoint restore and detached copies", () => {
  const core = createAtari2600Core(buildTiaActivityRom(), { board: "4k" }, { tiaActivity: true });
  const plain = createAtari2600Core(buildTiaActivityRom(), { board: "4k" });
  try {
    plain.pauseDebug();
    plain.stepDebug();
    plain.stepDebug();
    assert.equal(plain.inspectDebug(0x80).tiaWrites, undefined);

    core.pauseDebug();
    core.stepDebug();
    core.stepDebug();
    const first = core.inspectDebug(0x80).tiaWrites;
    assert.equal(first.length, 1);
    assert.equal(first[0].address, 0x4d);
    assert.equal(first[0].register, 0x0d);
    assert.equal(first[0].value, 0xa5);
    const firstCopy = structuredClone(first);

    const { handle } = core.capturePlayState();
    assert.ok(handle);
    for (let n = 0; n < 5; n++) core.stepDebug();
    const second = core.inspectDebug(0x80).tiaWrites;
    assert.equal(second.length, 2);
    assert.equal(second[1].address, 0x0d);
    assert.equal(second[1].register, 0x0d);
    assert.equal(second[1].value, 0x57);
    assert.ok(second[1].clock > second[0].clock);
    assert.ok(second.every((write) => write.address !== 0x80));

    // Earlier snapshot is detached: the second write and mutation of a later copy do not reach it.
    assert.deepEqual(first, firstCopy);
    assert.notEqual(first, second);
    assert.notEqual(first[0], second[0]);
    second[0].value = 0;
    assert.equal(core.inspectDebug(0x80).tiaWrites[0].value, 0xa5);

    // An invalid restore rejects and leaves the timeline untouched.
    const before = structuredClone(core.inspectDebug(0x80).tiaWrites);
    assert.throws(() => core.restorePlayState({}));
    assert.deepEqual(core.inspectDebug(0x80).tiaWrites, before);

    core.restorePlayState(handle);
    assert.deepEqual(core.inspectDebug(0x80).tiaWrites, []);

    // Repeated steps keep only the last 32 TIA writes, in monotonic clock order.
    // From F004 the 7-instruction loop's third step is STA $0D, so 7 * 40 - 4 steps end on it.
    for (let n = 0; n < 7 * 40 - 4; n++) core.stepDebug();
    const capped = core.inspectDebug(0x80).tiaWrites;
    assert.equal(capped.length, 32);
    for (let n = 1; n < capped.length; n++) assert.ok(capped[n].clock > capped[n - 1].clock);
    assert.ok(capped.every((write) => (write.address === 0x4d && write.value === 0xa5) || (write.address === 0x0d && write.value === 0x57)));
    assert.ok(capped.every((write) => write.address !== 0x80));
    assert.equal(capped[31].value, 0x57);
  } finally {
    core.dispose();
    plain.dispose();
  }
});

// Real banked images. The reset vector enters the last bank, which jumps to the hotspot
// address. The first hotspot access selects bank 0, whose opcode 4C then reads the operand
// bytes through the following hotspots, ending in JMP $F020 in bank 1 (F8) or bank 2 (F6, F4).
function buildBankedRom(hotspot, count) {
  const rom = new Uint8Array(count * 4096).fill(0xea);
  const bank = (n) => n * 4096;
  const last = bank(count - 1);
  rom.set([0x4c, hotspot & 0xff, 0xff], last);
  rom.set([0x00, 0xf0], last + 0xffc);
  rom[bank(0) + hotspot] = 0x4c;
  rom[bank(1) + hotspot + 1] = 0x20;
  const endBank = count === 2 ? 1 : 2;
  rom[bank(endBank) + hotspot + 2] = 0xf0;
  for (let n = 0; n < count; n++) rom[bank(n) + 0x020] = 0xa0 + n;
  return rom;
}

for (const [board, hotspot, count] of [
  ["f8", 0xff8, 2],
  ["f6", 0xff6, 4],
  ["f4", 0xff4, 8],
]) {
  const lastBank = count - 1;
  const endBank = count === 2 ? 1 : 2;
  const raw = 0xff00 + (hotspot & 0xff);

  test(`${board} banked: Step Over the hotspot JMP lands at F020 in the end bank`, () => {
    const core = createAtari2600Core(buildBankedRom(hotspot, count), { board }, { bankedCalls: true });
    try {
      core.setDebugBreakpoints([raw]);
      const hit = core.frame().debug;
      assert.equal(hit.reason, "breakpoint");
      assert.equal(hit.pc, raw);

      const over = core.stepOverDebug();
      assert.equal(over.reason, "step");
      assert.equal(over.pc, 0xf020);
      assert.equal(over.bank, endBank);
      assert.equal(core.inspectDebug(0x80).bank, endBank);
      assert.equal(core.read(0xf020), 0xa0 + endBank);
    } finally {
      core.dispose();
    }
  });

  test(`${board} banked: hotspot breakpoint, inspect, step to F020 and checkpoint replay`, () => {
    const core = createAtari2600Core(buildBankedRom(hotspot, count), { board });
    try {
      assert.equal(core.debugSupported, true);
      core.setDebugBreakpoints([raw]);
      const hit = core.frame().debug;
      assert.equal(hit.reason, "breakpoint");
      assert.equal(hit.pc, raw);
      assert.equal(hit.atInstruction, true);

      for (let n = 0; n < 3; n++) {
        const view = core.inspectDebug(0x80);
        assert.equal(view.pc, raw);
        assert.equal(view.bank, lastBank);
        assert.equal(view.fetchBytes, null);
      }

      assert.equal(core.playStateSupported, true);
      const { handle } = core.capturePlayState();

      const stepped = core.stepDebug();
      assert.equal(stepped.reason, "step");
      assert.equal(stepped.pc, 0xf020);
      assert.equal(stepped.bank, endBank);
      assert.equal(core.inspectDebug(0x80).bank, endBank);
      assert.equal(core.read(0xf020), 0xa0 + endBank);

      core.restorePlayState(handle);
      const view = core.inspectDebug(0x80);
      assert.equal(view.pc, raw);
      assert.equal(view.atInstruction, true);
      assert.equal(view.bank, lastBank);
      assert.equal(view.fetchBytes, null);

      const again = core.stepDebug();
      assert.equal(again.reason, "step");
      assert.equal(again.pc, 0xf020);
      assert.equal(again.bank, endBank);
      assert.equal(core.read(0xf020), 0xa0 + endBank);
    } finally {
      core.dispose();
    }
  });
}
