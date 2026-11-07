// The synthetic line names are specific to our pinned rgbds-live build.
export const COMPILER_VERSION = 'RGBDS v1.0.4 (f7b8207322aa; rgbds-live a8eb8bbbad57)';
export const SYMBOL_FORMAT = 'rgbds-live-a8eb8bbbad57-sym-v1';
export function parseRGBDSSymbols(text) {
  if (typeof text !== 'string' || text.length > 131072) throw new Error('Debug symbols exceed the supported limit.');
  const symbols = Object.create(null), lines = Object.create(null);
  for (const row of text.split('\n')) {
    if (!row.trim() || row.startsWith(';')) continue;
    const match = /^([0-9a-f]{2}):([0-9a-f]{4}) ([A-Za-z_][A-Za-z0-9_.]*)$/i.exec(row);
    if (!match) throw new Error('Unsupported debug symbol format.');
    const [, bank, address, name] = match;
    if (Object.hasOwn(symbols, name)) throw new Error('Ambiguous duplicate debug symbol.');
    const value = { bank: parseInt(bank, 16), address: parseInt(address, 16) };
    symbols[name] = value;
    const line = /^__SEC_[0-9a-f]+_([0-9a-f]+)_main\.asm$/i.exec(name);
    if (line) {
      const number = parseInt(line[1], 16);
      if (Object.hasOwn(lines, number)) throw new Error('Ambiguous source-line address.');
      lines[number] = value;
    }
  }
  return { symbols, lines };
}
