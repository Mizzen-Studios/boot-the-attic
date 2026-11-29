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
