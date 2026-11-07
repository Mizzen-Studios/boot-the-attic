// Original SECOND LIFE MMC3B/C register integration. Vendor files are unchanged.
// IRQ timing is SCANLINE APPROXIMATE: JSNES does not expose every PPU bus access
// or qualified A12 edges. MMC3A, MMC6, TQROM, TLSROM and save states are unsupported.
import Mapper0 from '../vendor/jsnes/src/mappers/mapper0.js';

export class Mmc3Mapper extends Mapper0 {
  static mapperName = 'MMC3 (scanline IRQ approximation)';
  constructor(nes) {
    super(nes);
    this.bankSelect = 0;
    this.banks = Uint8Array.from([0, 2, 4, 5, 6, 7, 0, 1]);
    this.ramControl = 0x80;
    this.chrRam = new Uint8Array(8192);
    this.chrSlots = [];
    this.irqCounter = 0;
    this.irqLatch = 0;
    this.irqReload = false;
    this.irqEnabled = false;
    this.irqPending = false;
  }
  loadROM() {
    this.syncBanks();
    this.loadBatteryRam();
    this.nes.cpu.requestIrq(this.nes.cpu.IRQ_RESET);
  }
  load(address) {
    if (address >= 0x6000 && address < 0x8000 && !(this.ramControl & 0x80)) return this.nes.cpu.dataBus;
    return super.load(address);
  }
  writelow(address, value) { this.write(address, value); }
  write(address, value) {
    value &= 255;
    if (address < 0x8000) {
      if (address >= 0x6000 && (this.ramControl & 0xc0) !== 0x80) return;
      return super.write(address, value);
    }
    switch (address & 0xe001) {
      case 0x8000: this.bankSelect = value; this.syncBanks(); break;
      case 0x8001: this.banks[this.bankSelect & 7] = value; this.syncBanks(); break;
      case 0xa000:
        if (!this.nes.rom.fourScreen) this.nes.ppu.setMirroring(value & 1 ? this.nes.rom.HORIZONTAL_MIRRORING : this.nes.rom.VERTICAL_MIRRORING);
        break;
      case 0xa001: this.ramControl = value; break;
      case 0xc000: this.irqLatch = value; break;
      case 0xc001: this.irqReload = true; break;
      case 0xe000:
        this.irqEnabled = false;
        this.irqPending = false;
        refreshMmc3Irq(this.nes, this);
        break;
      case 0xe001: this.irqEnabled = true; break;
    }
  }
  syncBanks() {
    const {rom, ppu} = this.nes;
    ppu.triggerRendering();
    const last = rom.romCount * 2 - 1;
    const r6 = this.banks[6] & 63, r7 = this.banks[7] & 63;
    const prg = this.bankSelect & 64 ? [last - 1, r7, r6, last] : [r6, r7, last - 1, last];
    prg.forEach((bank, slot) => this.load8kRomBank(bank, 0x8000 + slot * 8192));
    const b = this.banks;
    let chr = [b[0] & 254, b[0] | 1, b[1] & 254, b[1] | 1, b[2], b[3], b[4], b[5]];
    if (this.bankSelect & 128) chr = [...chr.slice(4), ...chr.slice(0, 4)];
    this.chrSlots = chr.map(bank => bank % (rom.vromCount ? rom.vromCount * 4 : 8));
    this.chrSlots.forEach((bank, slot) => {
      if (rom.vromCount) this.load1kVromBank(bank, slot * 1024);
      else for (let i = 0; i < 1024; i++) this.originalWriteMem(slot * 1024 + i, this.chrRam[bank * 1024 + i]);
    });
  }
  clockIrqCounter() {
    // Counter/reload semantics are MMC3B/C; the source clock is only JSNES's
    // rendering-enabled scanline callback, not a hardware A12 edge detector.
    if (this.irqCounter === 0 || this.irqReload) this.irqCounter = this.irqLatch;
    else this.irqCounter--;
    this.irqReload = false;
    if (this.irqCounter === 0 && this.irqEnabled) {
      this.irqPending = true;
      this.nes.cpu.requestIrq(this.nes.cpu.IRQ_NORMAL);
    }
  }
  toJSON() { throw new Error('MMC3 integration save states are unsupported.'); }
  fromJSON() { throw new Error('MMC3 integration save states are unsupported.'); }
}

// Call immediately AFTER nes.loadROM(program), BEFORE CPU execution. Repeat on
// every cartridge load/reset that replaces mmap. Returns false for other boards.
export function installMmc3(nes) {
  if (nes.rom.mapperType !== 4) return false;
  const mapper = new Mmc3Mapper(nes);
  const ppu = nes.ppu;
  // Keep the underlying method across reinstalls (avoids wrapper chains).
  const original = ppu._secondLifeMmc3WriteMem ?? ppu.writeMem.bind(ppu);
  ppu._secondLifeMmc3WriteMem = original;
  mapper.originalWriteMem = original;
  ppu.writeMem = (address, value) => {
    if (nes.mmap !== mapper || address >= 0x2000 || nes.rom.vromCount) return original(address, value);
    const bank = mapper.chrSlots[address >> 10], offset = address & 1023;
    mapper.chrRam[bank * 1024 + offset] = value;
    mapper.chrSlots.forEach((mapped, slot) => { if (mapped === bank) original(slot * 1024 + offset, value); });
  };
  nes.mmap = mapper;
  installIrqPolling(nes);
  mapper.loadROM();
  return true;
}

// Reconstruct the wired-OR normal IRQ level at instruction boundaries. This
// preserves held sources through masked instructions and RTI. It is NOT the
// 6502's cycle-specific interrupt polling (including CLI/SEI delay behavior).
function refreshMmc3Irq(nes, mapper) {
  const cpu = nes.cpu;
  if (cpu.irqRequested && cpu.irqType !== cpu.IRQ_NORMAL) return;
  const apu = nes.papu;
  const asserted = mapper.irqPending || (apu.frameIrqEnabled && apu.frameIrqActive) || apu.dmc.irqGenerated;
  // JSNES represents NMI separately and services it at instruction completion.
  // Do not enter a normal IRQ first when an NMI is already pending/raised.
  cpu.irqRequested = Boolean(asserted && !cpu.nmiPending && !cpu.nmiRaised);
  if (cpu.irqRequested) cpu.irqType = cpu.IRQ_NORMAL;
}
function installIrqPolling(nes) {
  const cpu = nes.cpu;
  if (cpu._secondLifeMmc3Emulate) return;
  const emulate = cpu.emulate.bind(cpu);
  cpu._secondLifeMmc3Emulate = emulate;
  cpu.emulate = () => {
    if (nes.mmap instanceof Mmc3Mapper) refreshMmc3Irq(nes, nes.mmap);
    return emulate();
  };
}
