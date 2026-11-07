// Original, generated 6502 programs. No acquired ROM/game data.
export function mmc3Diagnostic({chrRam = false, fourScreen = false, irq = false} = {}) {
  const prgSize = 8 * 8192, chrSize = chrRam ? 0 : 16 * 1024;
  const rom = new Uint8Array(16 + prgSize + chrSize);
  rom.set([0x4e, 0x45, 0x53, 0x1a, 4, chrRam ? 0 : 2, 0x40 | (fourScreen ? 8 : 0), 0]);
  for (let bank = 0; bank < 8; bank++) rom.fill(0x20 + bank, 16 + bank * 8192, 16 + (bank + 1) * 8192);
  for (let bank = 0; bank < chrSize / 1024; bank++) rom.fill(0x40 + bank, 16 + prgSize + bank * 1024, 16 + prgSize + (bank + 1) * 1024);
  const code = [0x78, 0xd8, 0xa2, 0xff, 0x9a];
  const load = address => code.push(0xad, address & 255, address >> 8);
  const write = (address, value) => code.push(0xa9, value, 0x8d, address & 255, address >> 8);
  const sample = (address, dest) => { load(address); code.push(0x85, dest); };
  const select = (reg, value) => { write(0x8000, reg); write(0x8001, value); };
  const ppuAddress = address => { load(0x2002); write(0x2006, address >> 8); write(0x2006, address & 255); };
  const ppuSample = (address, dest) => { ppuAddress(address); load(0x2007); sample(0x2007, dest); };
  const ppuWrite = (address, value) => { ppuAddress(address); write(0x2007, value); };
  write(0x2000, 0); write(0x2001, 0); write(0x4017, 0x40);
  if (irq) {
    write(0x70, 0);
    write(0xc000, 3); write(0xc001, 0x99); write(0xe001, 0);
    write(0x2000, 0x08); write(0x2001, 0x18); code.push(0x58); // CLI
  } else {
    select(6, 0xc3); select(7, 0xc4);
    [0x8000, 0xa000, 0xc000, 0xe000].forEach((a, i) => sample(a, i));
    write(0x8000, 0x46); // Mode changes apply immediately, no bank-data write.
    [0x8000, 0xa000, 0xc000, 0xe000].forEach((a, i) => sample(a, i + 4));
    select(0, 5); select(1, 9); select(2, 12); select(3, 13); select(4, 14); select(5, 15);
    if (chrRam) {
      select(0, 0); select(1, 2); select(2, 4); select(3, 5); select(4, 6); select(5, 7);
      ppuWrite(0, 0x19); ppuWrite(0x1000, 0x2a);
      select(2, 0); ppuSample(0x1000, 16); // Aliased bank 0.
      ppuWrite(0x1000, 0x35); ppuSample(0, 17);
      select(2, 4); ppuSample(0x1000, 18); // Physical bank 4 retained.
      write(0x8000, 0x80); ppuSample(0x1000, 19); ppuSample(0, 20);
    } else {
      for (let slot = 0; slot < 8; slot++) ppuSample(slot * 1024, 16 + slot);
      write(0x8000, 0x80);
      for (let slot = 0; slot < 8; slot++) ppuSample(slot * 1024, 24 + slot);
      ppuWrite(0, 0x99); ppuSample(0, 32); // CHR ROM write ignored.
    }
    write(0xa001, 0x80); write(0x6000, 0x52); sample(0x6000, 40);
    write(0xa001, 0xc0); write(0x6000, 0x63); sample(0x6000, 41);
    write(0xa001, 0); write(0x6000, 0x74); sample(0x6000, 43);
    write(0xa001, 0x80); sample(0x6000, 42);
    write(0xa000, 0); ppuWrite(0x2000, 0x11); ppuWrite(0x2400, 0x22);
    ppuSample(0x2800, 48); ppuSample(0x2c00, 49);
    write(0xa000, 1); ppuWrite(0x2000, 0x33); ppuSample(0x2400, 50);
    if (fourScreen) {
      ppuWrite(0x2800, 0x44); ppuWrite(0x2c00, 0x55);
      [0x2000, 0x2400, 0x2800, 0x2c00].forEach((a, i) => ppuSample(a, 52 + i));
    }
    write(0xc000, 3); write(0xc001, 0xa9); write(0xe001, 0);
    write(0x007f, 0xa5);
  }
  const loop = 0xe100 + code.length;
  code.push(0x4c, loop & 255, loop >> 8);
  rom.set(code, 16 + prgSize - 8192 + 0x100);
  // IRQ handler increments zero page, acknowledges mapper, and returns.
  rom.set([0xe6, 0x70, 0xa9, 0, 0x8d, 0, 0xe0, 0x40], 16 + prgSize - 8192 + 0x1f00);
  for (const offset of [0x1ffa, 0x1ffc, 0x1ffe]) {
    rom[16 + prgSize - 8192 + offset] = 0;
    rom[17 + prgSize - 8192 + offset] = offset === 0x1ffe ? 0xff : 0xe1;
  }
  return rom;
}

// Hold IRQ through SEI for > one APU frame, then return from the handler twice
// without clearing its source. The third entry clears all sources via CPU I/O.
export function mmc3HeldIrqDiagnostic(apuSource = null) {
  const rom = mmc3Diagnostic({irq: true});
  const prgEnd = 16 + 65536;
  const code = [0x78, 0xd8, 0xa2, 0xff, 0x9a];
  const write = (address, value) => code.push(0xa9, value, 0x8d, address & 255, address >> 8);
  write(0x70, 0); write(0x71, 0); write(0x2000, 8); write(0x2001, 0x18);
  write(0x4017, apuSource === 'frame' ? 0 : 0x40);
  if (apuSource === 'dmc') {
    write(0x4010, 0x80); write(0x4012, 0); write(0x4013, 0); write(0x4015, 0x10);
  }
  write(0xc000, 1); write(0xc001, 0); write(0xe001, 0);
  // LDY #40; outer: LDX #0; inner: DEX; BNE inner; DEY; BNE outer
  code.push(0xa0, 40, 0xa2, 0, 0xca, 0xd0, 0xfd, 0x88, 0xd0, 0xf8);
  write(0x71, 0xa5); // Observer stops here while SEI is still effective.
  code.push(0x58, 0xea); // CLI; NOP
  const loop = 0xe100 + code.length;
  code.push(0x4c, loop & 255, loop >> 8);
  rom.set(code, prgEnd - 8192 + 0x100);
  const handler = [0xe6, 0x70]; // INC count
  if (apuSource) handler.push(0xa9, 0, 0x8d, 0, 0xe0); // Ack mapper on FIRST entry.
  handler.push(0xa5, 0x70, 0xc9, 3, 0x90, 15); // BCC final RTI
  handler.push(0xa9, 0, 0x8d, 0, 0xe0); // Ack mapper on third entry.
  handler.push(0xa9, 0x40, 0x8d, 0x17, 0x40); // Inhibit/clear frame IRQ.
  handler.push(0xa9, 0, 0x8d, 0x15, 0x40); // Clear DMC IRQ.
  handler.push(0x40);
  rom.set(handler, prgEnd - 8192 + 0x1f00);
  return rom;
}
