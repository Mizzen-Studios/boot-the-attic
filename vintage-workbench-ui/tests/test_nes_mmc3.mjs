import test from 'node:test';
import assert from 'node:assert/strict';
import NES from '../src/vendor/jsnes/src/nes.js';
import {installMmc3} from '../src/emulators/nes-mmc3.mjs';
import {mmc3Diagnostic, mmc3HeldIrqDiagnostic} from './fixtures/nes-mmc3-diagnostics.mjs';

function boot(options) {
  const nes = new NES({onFrame() {}, onAudioSample: null});
  nes.loadROM(mmc3Diagnostic(options));
  assert.equal(installMmc3(nes), true);
  nes.frame(); nes.frame();
  return nes;
}
test('MMC3 real 6502 writes immediately remap PRG and CHR, protect ROM/RAM, and select mirroring', () => {
  const nes = boot(), ram = Array.from(nes.cpu.mem);
  assert.equal(ram[0x7f], 0xa5);
  assert.deepEqual(ram.slice(0, 8), [0x23, 0x24, 0x26, 0x27, 0x26, 0x24, 0x23, 0x27]);
  assert.deepEqual(ram.slice(16, 24), [0x44, 0x45, 0x48, 0x49, 0x4c, 0x4d, 0x4e, 0x4f]);
  assert.deepEqual(ram.slice(24, 32), [0x4c, 0x4d, 0x4e, 0x4f, 0x44, 0x45, 0x48, 0x49]);
  assert.equal(ram[32], 0x4c);
  assert.deepEqual(ram.slice(40, 43), [0x52, 0x52, 0x52]);
  assert.equal(ram[43], 0x60, "disabled RAM reads CPU open bus (last operand high byte)");
  assert.deepEqual(ram.slice(48, 51), [0x11, 0x22, 0x33]);
});
test('MMC3 banked CHR RAM retains physical bank data and aliases on PPU writes', () => {
  const nes = boot({chrRam: true});
  assert.equal(nes.cpu.mem[0x7f], 0xa5);
  assert.deepEqual(Array.from(nes.cpu.mem.slice(16, 21)), [0x19, 0x35, 0x2a, 0x35, 0x2a]);
});
test('MMC3 four-screen CIRAM ignores mirroring register writes', () => {
  const nes = boot({fourScreen: true});
  assert.deepEqual(Array.from(nes.cpu.mem.slice(52, 56)), [0x33, 0x22, 0x44, 0x55]);
});
test('MMC3 CPU-programmed latch/reload counts while disabled and has MMC3B/C zero semantics', () => {
  const nes = boot(), mapper = nes.mmap;
  assert.equal(mapper.irqLatch, 3); assert.equal(mapper.irqReload, true);
  assert.equal(mapper.irqCounter, 0, 'rendering off does not receive scanline clocks');
  mapper.clockIrqCounter(); assert.equal(mapper.irqCounter, 3);
  mapper.clockIrqCounter(); mapper.clockIrqCounter();
  assert.equal(mapper.irqPending, false);
  mapper.clockIrqCounter(); assert.equal(mapper.irqPending, true);
  mapper.write(0xe000, 0); assert.equal(mapper.irqPending, false);
  assert.equal(nes.cpu.irqRequested, false);
  mapper.clockIrqCounter(); assert.equal(mapper.irqCounter, 3);
  mapper.clockIrqCounter(); assert.equal(mapper.irqCounter, 2, 'disabled IRQ still counts');
  mapper.write(0xc000, 0); mapper.write(0xc001, 255); mapper.write(0xe001, 0);
  mapper.clockIrqCounter(); assert.equal(mapper.irqPending, true);
});
test('MMC3 real rendered PPU frames deliver a CPU IRQ handler and acknowledgment stops it', () => {
  const nes = boot({irq: true});
  assert.equal(nes.cpu.mem[0x70], 1);
  assert.equal(nes.mmap.irqEnabled, false);
  nes.frame(); assert.equal(nes.cpu.mem[0x70], 1);
});

for (const source of [null, 'frame', 'dmc']) test(`MMC3 held IRQ survives SEI/RTI; acknowledgment preserves ${source ?? 'mapper until third entry'}`, () => {
  const nes = new NES({onFrame() {}, onAudioSample: null});
  nes.loadROM(mmc3HeldIrqDiagnostic(source)); installMmc3(nes);
  let steps = 0;
  const step = () => {
    if (nes.cpu.cyclesToHalt) {
      const cycles = nes.cpu.cyclesToHalt;
      nes.cpu.cyclesToHalt = 0;
      nes.ppu.advanceDots(cycles * 3); nes.papu.clockFrameCounter(cycles);
      nes.cpu._cpuCycleBase += cycles;
    } else {
      const cycles = nes.cpu.emulate();
      nes.papu.clockFrameCounter(cycles, nes.cpu.apuCatchupCycles);
      nes.cpu.apuCatchupCycles = 0;
    }
    assert.ok(++steps < 100000, 'CPU reaches diagnostic marker');
  };
  while (nes.cpu.mem[0x71] !== 0xa5) step();
  assert.equal(nes.cpu.mem[0x70], 0, 'masked IRQ has not entered handler');
  assert.equal(nes.mmap.irqPending, true, 'mapper source remains asserted through masked instructions');
  if (source === 'frame') assert.equal(nes.papu.frameIrqActive, true);
  if (source === 'dmc') assert.equal(nes.papu.dmc.irqGenerated, true);
  while (nes.cpu.mem[0x70] < 3) step();
  for (let i = 0; i < 100; i++) step();
  assert.equal(nes.cpu.mem[0x70], 3, 'RTI re-enters until source acknowledgment, then stops');
  assert.equal(nes.mmap.irqPending, false);
  assert.equal(nes.papu.frameIrqActive, false);
  assert.equal(nes.papu.dmc.irqGenerated, false);
});

test('MMC3 instruction-boundary polling preserves reset and pending NMI priority', () => {
  const rom = mmc3HeldIrqDiagnostic();
  const end = 16 + 65536;
  rom[end - 6] = 0x40; rom[end - 5] = 0xff; // NMI vector = $FF40
  rom.set([0xe6, 0x72, 0x40], end - 0xc0); // INC $72; RTI
  const nes = new NES({onFrame() {}, onAudioSample: null});
  nes.loadROM(rom); installMmc3(nes);
  nes.mmap.irqPending = true;
  assert.equal(nes.cpu.irqType, nes.cpu.IRQ_RESET);
  nes.cpu.emulate();
  assert.equal(nes.cpu.REG_PC, 0xe100, 'reset vector then SEI executed, not IRQ vector');
  // Isolate priority at one instruction boundary. RAM contains an actual CLI;
  // NMI handler and IRQ handler are the cartridge's real 6502 instructions.
  nes.cpu.mem[0x200] = 0x58;
  nes.cpu.mem[0x70] = 0; nes.cpu.mem[0x72] = 0;
  nes.cpu.REG_PC = 0x1ff;
  nes.cpu.nmiRaised = true;
  nes.cpu.emulate();
  nes.cpu.emulate();
  assert.equal(nes.cpu.mem[0x72], 1, 'pending NMI handler entered first');
  assert.equal(nes.cpu.mem[0x70], 0, 'normal IRQ did not preempt pending NMI');
  assert.equal(nes.mmap.irqPending, true, 'normal source retained for after NMI');
});
