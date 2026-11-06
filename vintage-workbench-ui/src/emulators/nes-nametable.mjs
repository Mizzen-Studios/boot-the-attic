// Original CIRAM integration for dynamic-mirroring boards. JSNES's vendor files
// remain unchanged. Normalize physical nametable RAM independently of the
// current logical layout so H/V and single-screen changes preserve both pages.
export function installNesCiram(nes) {
  const ppu = nes.ppu;
  if (ppu.secondLifeCiram) return;
  ppu.secondLifeCiram = true;
  const setMirroring = ppu.setMirroring.bind(ppu);
  const writeMem = ppu.writeMem.bind(ppu);
  let mappedMode = null;
  ppu.setMirroring = mode => {
    setMirroring(mode);
    if (mappedMode === mode) return;
    mappedMode = mode;
    for (let address = 0x2000; address < 0x3f00; address++) {
      const logical = ((address - 0x2000) & 0xfff) >>> 10;
      ppu.vramMirrorTable[address] = 0x2000 + ppu.ntable1[logical] * 1024 + (address & 0x3ff);
    }
  };
  ppu.writeMem = (address, value) => {
    if (address >= 0x2000 && address < 0x3000) {
      // mirroredWrite already resolved the logical address to physical CIRAM.
      // Do not apply ntable1 a second time when updating the rendered tile cache.
      ppu.vramMem[address] = value;
      const physical = (address - 0x2000) >>> 10, offset = address & 0x3ff;
      if (offset < 0x3c0) ppu.nameTableWrite(physical, offset, value);
      else ppu.attribTableWrite(physical, offset - 0x3c0, value);
    } else writeMem(address, value);
  };
  ppu.setMirroring(ppu.currentMirroring);
}
