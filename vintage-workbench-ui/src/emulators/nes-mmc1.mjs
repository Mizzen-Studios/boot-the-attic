// Original MMC1B integration for standard iNES mapper 1 boards. This is not a
// copy of the pinned incomplete Mapper1. Shared CPU/PPU/I/O remains Apache-2.0
// JSNES. No firmware or cartridge payload is supplied by this module.
// Hardware register reference: https://www.nesdev.org/wiki/MMC1
import Mapper0 from '../vendor/jsnes/src/mappers/mapper0.js';
import Tile from '../vendor/jsnes/src/tile.js';
import {installNesCiram} from './nes-nametable.mjs';

export class Mmc1 extends Mapper0 {
  static mapperName = 'MMC1B';
  constructor(nes) {
    super(nes);
    this.control = 0x0c;
    this.chr0 = 0;
    this.chr1 = 0;
    this.prg = 0;
    this.serialValue = 0;
    this.serialCount = 0;
    this.lastWriteCycle = -2;
    this.chrSlots = [-1, -1];
    this.prgSlots = [-1, -1];
    this.chrRam = nes.rom.vromCount ? null : new Uint8Array(8192);
    this.chrTiles = this.chrRam ? Array.from({length: 512}, () => new Tile()) : null;
  }
  loadROM() {
    this.sync();
    this.nes.cpu.requestIrq(this.nes.cpu.IRQ_RESET);
  }
  // Standard 8 KiB CHR-RAM mapper-1 boards use the SNROM enable wiring.
  ramEnabled() {
    // PRG bit 4 disables RAM independently of the CHR-dependent SNROM input.
    if (this.prg & 0x10) return false;
    // In SNROM's 4 KiB mode, mismatched E bits make RAM CE depend on PPU A12.
    // JSNES does not expose the full PPU bus stream. Do not silently choose the
    // wrong enable state. Transient register setup is allowed; actual RAM access
    // fails explicitly until both E bits agree (ordinary software configuration).
    if (this.chrRam && (this.control & 0x10) && ((this.chr0 ^ this.chr1) & 0x10)) {
      throw new Error('MMC1 SNROM mixed 4 KiB CHR RAM-enable wiring is not yet supported; PPU address timing is required.');
    }
    return !(this.chrRam && (this.chr0 & 0x10));
  }
  load(address) {
    if (address >= 0x6000 && address < 0x8000 && !this.ramEnabled()) return this.nes.cpu.dataBus;
    return super.load(address);
  }
  writelow(address, value) { this.write(address, value); }
  write(address, value) {
    value &= 255;
    if (address < 0x8000) {
      if (address >= 0x6000 && !this.ramEnabled()) return;
      super.write(address, value);
      return;
    }
    const cpu = this.nes.cpu, cycle = cpu._cpuCycleBase + cpu.instrBusCycles;
    const consecutive = cycle === this.lastWriteCycle + 1;
    this.lastWriteCycle = cycle;
    // Reset writes always take effect, including the final write of a CPU RMW.
    if (value & 0x80) {
      this.serialValue = this.serialCount = 0;
      this.control |= 0x0c;
      this.sync();
      return;
    }
    // MMC1 ignores the second consecutive data write of a 6502 RMW instruction.
    if (consecutive) return;
    this.serialValue |= (value & 1) << this.serialCount++;
    if (this.serialCount !== 5) return;
    const target = (address >>> 13) & 3, data = this.serialValue;
    this.serialCount = this.serialValue = 0;
    if (target === 0) this.control = data;
    else if (target === 1) this.chr0 = data;
    else if (target === 2) this.chr1 = data;
    else this.prg = data;
    // Control writes, not just later bank writes, immediately change mappings.
    this.sync();
  }
  toJSON() { throw new Error('MMC1 integration save states are unsupported.'); }
  fromJSON() { throw new Error('MMC1 integration save states are unsupported.'); }
  sync() {
    const nes = this.nes, ppu = nes.ppu, rom = nes.rom;
    const mirrors = [rom.SINGLESCREEN_MIRRORING, rom.SINGLESCREEN_MIRRORING2,
      rom.VERTICAL_MIRRORING, rom.HORIZONTAL_MIRRORING];
    ppu.setMirroring(mirrors[this.control & 3]);
    const mode = (this.control >>> 2) & 3, selected = (this.prg & 15) % rom.romCount;
    const banks = mode < 2 ? [selected & ~1, (selected & ~1) + 1]
      : mode === 2 ? [0, selected] : [selected, rom.romCount - 1];
    for (let slot = 0; slot < 2; slot++) {
      const bank = banks[slot] % rom.romCount;
      if (bank !== this.prgSlots[slot]) this.loadRomBank(bank, 0x8000 + slot * 16384);
      this.prgSlots[slot] = bank;
    }
    const count = this.chrRam ? 2 : rom.vromCount;
    const chr = this.control & 0x10 ? [this.chr0 % count, this.chr1 % count]
      : [(this.chr0 & 0x1e) % count, ((this.chr0 & 0x1e) + 1) % count];
    if (chr.every((bank, slot) => bank === this.chrSlots[slot])) return;
    ppu.triggerRendering();
    for (let slot = 0; slot < 2; slot++) {
      const bank = chr[slot];
      if (bank === this.chrSlots[slot]) continue;
      if (this.chrRam) {
        ppu.vramMem.set(this.chrRam.subarray(bank * 4096, (bank + 1) * 4096), slot * 4096);
        for (let i = 0; i < 256; i++) ppu.ptTile[slot * 256 + i] = this.chrTiles[bank * 256 + i];
      } else this.loadVromBank(bank, slot * 4096);
    }
    this.chrSlots = chr;
  }
}

// loadROM constructs fresh CPU/PPU objects. Install after loadROM, before the
// first instruction. The product uses a new emulator instance for each start.
export function installMmc1(nes) {
  if (nes.rom.mapperType !== 1) throw new Error('MMC1 installation requires mapper 1.');
  installNesCiram(nes);
  const mapper = new Mmc1(nes);
  nes.mmap = mapper;
  if (mapper.chrRam) {
    const ppu = nes.ppu, writeMem = ppu.writeMem.bind(ppu);
    ppu.writeMem = (address, value) => {
      if (address >= 0x2000) { writeMem(address, value); return; }
      const bank = mapper.chrSlots[address >>> 12], offset = address & 0xfff;
      mapper.chrRam[bank * 4096 + offset] = value;
      // Both windows can select the same physical CHR-RAM page. Keep their
      // byte views and shared decoded tiles coherent on every real PPU write.
      for (let slot = 0; slot < 2; slot++) if (mapper.chrSlots[slot] === bank) writeMem(slot * 4096 + offset, value);
    };
  }
  mapper.loadROM();
  return mapper;
}
