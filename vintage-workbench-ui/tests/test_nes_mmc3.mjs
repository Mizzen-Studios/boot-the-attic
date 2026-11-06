import test from 'node:test';
import assert from 'node:assert/strict';
import NES from '../src/vendor/jsnes/src/nes.js';
import {installMmc3} from '../src/emulators/nes-mmc3.mjs';
import {mmc3Diagnostic} from './fixtures/nes-mmc3-diagnostics.mjs';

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
