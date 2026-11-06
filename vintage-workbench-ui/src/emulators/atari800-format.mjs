// ROM-free Atari 800 lane: one RAM program plus an explicit native RUNAD record.
export const ATARI800_WIDTH = 384;
export const ATARI800_HEIGHT = 240;
export const ATARI800_FRAMERATE = 1789772.5 / (114 * 262);
export const ATARI800_MAX_XEX_BYTES = 0xa000 + 12;
export const ATARI800_KEYS = Object.freeze({ArrowUp: 1, ArrowDown: 2, ArrowLeft: 4, ArrowRight: 8, Space: 16, Enter: 32});

export function parseAtari800XEX(input) {
  if (!(input instanceof Uint8Array)) throw new TypeError('Atari 800 XEX must be a Uint8Array.');
  if (input.length < 13 || input.length > ATARI800_MAX_XEX_BYTES + 4) throw new Error('Atari 800 XEX size is outside the supported RAM lane.');
  const bytes = new Uint8Array(input);
  const word = i => bytes[i] | bytes[i + 1] << 8;
  if (word(0) !== 0xffff) throw new Error('Atari 800 XEX must start with $FFFF.');
  const segments = [];
  let offset = 2;
  while (offset < bytes.length) {
    // Native XEX permits an optional $FFFF separator before later records.
    if (offset + 2 <= bytes.length && word(offset) === 0xffff) offset += 2;
    if (offset + 4 > bytes.length) throw new Error('Truncated Atari 800 XEX segment header.');
    const start = word(offset), end = word(offset + 2);
    offset += 4;
    if (end < start) throw new Error('Atari 800 XEX segment range is reversed.');
    const length = end - start + 1;
    if (offset + length > bytes.length) throw new Error('Truncated Atari 800 XEX segment payload.');
    if (segments.some(s => start <= s.start + s.data.length - 1 && end >= s.start)) throw new Error('Overlapping Atari 800 XEX segments are not supported.');
    if (!(start === 0x2000 && end <= 0xbfff) && !(start === 0x02e0 && end === 0x02e1)) throw new Error('Only one $2000-$BFFF program segment and RUNAD $02E0-$02E1 are supported; no INITAD, OS, ROM or I/O segments.');
    segments.push({start, data: bytes.slice(offset, offset + length)});
    offset += length;
  }
  const program = segments.find(s => s.start === 0x2000);
  const run = segments.find(s => s.start === 0x02e0);
  if (segments.length !== 2 || !program || !run) throw new Error('Atari 800 XEX requires one program segment and a mandatory RUNAD vector.');
  const entry = run.data[0] | run.data[1] << 8;
  if (entry < program.start || entry >= program.start + program.data.length) throw new Error('Atari 800 RUNAD must point inside the loaded program payload.');
  return {bytes, segments, entry};
}
export function validateAtari800XEX(program) {
  parseAtari800XEX(program);
  return program;
}
