// Original 6502 diagnostics, assembled as explicit instruction bytes. No game
// content, firmware, upstream test ROM or copyrighted cartridge is embedded.
export function cartridge(mapper, prgBanks, chrBanks) {
  const bytes = new Uint8Array(16 + prgBanks * 16384 + chrBanks * 8192);
  bytes.set([0x4e, 0x45, 0x53, 0x1a, prgBanks, chrBanks, mapper << 4, mapper & 0xf0]);
  return bytes;
}
export function mapperDiagnostic(mapper) {
  const cnrom = mapper === 3, axrom = mapper === 7;
  if (![2, 3, 7].includes(mapper)) throw new Error('Diagnostic only covers UxROM, CNROM and AxROM.');
  const bytes = cartridge(mapper, 4, cnrom ? 4 : 0);
  // CNROM only decodes 16/32 KiB; use two PRG banks for that board.
  const rom = cnrom ? cartridge(mapper, 2, 4) : bytes;
  const prgBytes = rom[4] * 16384;
  const codeAddress = axrom || cnrom ? 0x8100 : 0xc100;
  const code = [0x78, 0xd8, 0xa2, 0xff, 0x9a]; // SEI; CLD; LDX #$FF; TXS
  const lda = value => code.push(0xa9, value);
  const sta = address => code.push(0x8d, address & 255, address >> 8);
  const load = address => code.push(0xad, address & 255, address >> 8);
  const sample = (address, zeroPage) => { load(address); code.push(0x85, zeroPage); };
  const ppuAddress = address => { load(0x2002); lda(address >> 8); sta(0x2006); lda(address & 255); sta(0x2006); };
  const ppuSample = (address, zeroPage) => { ppuAddress(address); load(0x2007); sample(0x2007, zeroPage); };
  if (axrom) { ppuAddress(0x2000); lda(0x33); sta(0x2007); ppuSample(0x2c00, 8); }
  if (cnrom) {
    for (let bank = 0; bank < 4; bank++) rom.fill(0x40 + bank, 16 + prgBytes + bank * 8192, 16 + prgBytes + (bank + 1) * 8192);
    for (let bank = 0; bank < 4; bank++) { lda(bank); sta(0x8001); ppuSample(0, bank); }
  } else {
    const bankSize = axrom ? 32768 : 16384;
    for (let bank = 0; bank < prgBytes / bankSize; bank++) { rom[16 + bank * bankSize] = 0x20 + bank; rom[16 + bank * bankSize + 1] = 0xff; }
    sample(0x8000, 0);
    for (let bank = 1; bank < prgBytes / bankSize; bank++) { lda(bank); sta(0x8001); sample(0x8000, bank); }
    if (axrom) {
      // Both single-screen pages: each must retain independent nametable data.
      lda(1); sta(0x8001); ppuAddress(0x2000); lda(0x15); sta(0x2007);
      lda(0x11); sta(0x8001); ppuAddress(0x2000); lda(0x2a); sta(0x2007);
      ppuSample(0x2400, 4); ppuSample(0x3000, 6); lda(1); sta(0x8001); ppuSample(0x2400, 5); ppuSample(0x3c00, 7);
    } else {
      // Fixed high PRG bank remains readable after low-bank changes.
      sample(0xc000, 4);
    }
  }
  lda(0xa5); code.push(0x85, 0x7f); // Completion can only be written by real CPU execution.
  const loop = codeAddress + code.length;
  code.push(0x4c, loop & 255, loop >> 8);
  if (axrom) {
    // Whole-bank switching changes code too. Identical code in both banks keeps
    // the instruction following STA valid, as actual AxROM cartridges must do.
    for (let bank = 0; bank < prgBytes / 32768; bank++) rom.set(code, 16 + bank * 32768 + 0x100);
  } else rom.set(code, 16 + (cnrom ? 0x100 : prgBytes - 16384 + 0x100));
  if (cnrom) rom[17] = 0xff; // No bus-conflict dependence at the switching address.
  const vectorBanks = axrom ? [0, 32768] : [prgBytes - 32768];
  for (const bank of vectorBanks) for (let offset = 0x7ffa; offset < 0x8000; offset += 2) {
    rom[16 + bank + offset] = codeAddress & 255; rom[17 + bank + offset] = codeAddress >> 8;
  }
  return rom;
}
