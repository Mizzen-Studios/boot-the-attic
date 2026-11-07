// SPDX-License-Identifier: MIT
// Local, host-independent validation. No ROMs, archive expansion or host commands.
import {inspectC64NativePRG} from './c64-media.mjs';

export const C64_VICE_DISK_WRITES_SUPPORTED=true; // Native writable D64 bridge verified; runtime also checks its exports.
export const C64_VICE_MAX_MEDIA_BYTES = 16 * 1024 * 1024;
const ROM_SIZES = {basic:8192, kernal:8192, chargen:4096, drive1541:16384};
export function validateViceFirmware(firmware) {
  if (!firmware || typeof firmware !== 'object' || Array.isArray(firmware)) throw new TypeError('Choose the C64 BASIC, KERNAL and character ROM files.');
  if (Object.keys(firmware).some(key => !Object.hasOwn(ROM_SIZES, key))) throw new Error('Unknown C64 firmware field.');
  const result = {};
  for (const [key, size] of Object.entries(ROM_SIZES)) {
    if (key === 'drive1541' && firmware[key] === undefined) continue;
    if (!(firmware[key] instanceof Uint8Array) || firmware[key].length !== size) throw new Error(`C64 ${key} firmware must be exactly ${size} bytes.`);
    result[key] = new Uint8Array(firmware[key]);
  }
  return result;
}
const signature = (bytes, value) => [...value].every((character, index) => bytes[index] === character.charCodeAt(0));
const le16 = (b, p) => b[p] + b[p + 1] * 256;
const le32 = (b, p) => le16(b, p) + le16(b, p + 2) * 65536;
const be16 = (b, p) => b[p] * 256 + b[p + 1];
const be32 = (b, p) => be16(b, p) * 65536 + be16(b, p + 2);
function requireFormat(condition, format) {
  if (!condition) throw new Error(`Invalid or truncated C64 ${format} image.`);
}
function inspectG64(b) {
  requireFormat(b.length >= 12 && signature(b, 'GCR-1541') && b[8] === 0, 'G64');
  const tracks = b[9], maximum = le16(b, 10), tableEnd = 12 + tracks * 8;
  requireFormat(tracks > 0 && tracks <= 168 && maximum > 0 && b.length >= tableEnd, 'G64');
  for (let i = 0; i < tracks; i++) {
    const offset = le32(b, 12 + i * 4), speed = le32(b, 12 + tracks * 4 + i * 4);
    if (offset === 0) continue; // Unformatted and absent half-tracks are legal.
    requireFormat(offset >= tableEnd && offset + 2 <= b.length, 'G64');
    const length = le16(b, offset);
    requireFormat(length > 0 && length <= maximum && offset + 2 + length <= b.length, 'G64');
    requireFormat(speed <= 3 || (speed >= tableEnd && speed + Math.ceil(length / 4) <= b.length), 'G64');
  }
}
export const C64_T64_MAX_ENTRIES = 1024;
const t64Name = bytes => Array.from(bytes, value => value === 0xa0 || value === 0 ? ' ' : String.fromCharCode(value >= 0xc1 && value <= 0xda ? value - 0x80 : value >= 32 && value <= 126 ? value : 63)).join('').trim() || '(unnamed)';
function inspectT64(b) {
  requireFormat(b instanceof Uint8Array && b.length >= 64 && b.length <= C64_VICE_MAX_MEDIA_BYTES && (signature(b, 'C64 tape image file') || signature(b, 'C64S tape image file') || signature(b, 'C64S tape file')), 'T64');
  const version = le16(b, 32), maximum = le16(b, 34), used = le16(b, 36), tableEnd = 64 + maximum * 32;
  requireFormat((version === 0x100 || version === 0x101) && maximum > 0 && maximum <= C64_T64_MAX_ENTRIES && used <= maximum && tableEnd <= b.length, 'T64');
  const entries = [], ranges = []; let active = 0;
  for (let index = 0; index < maximum; index++) {
    const p = 64 + index * 32;
    if (b[p] === 0) continue;
    active++;
    const startAddress = le16(b, p + 2), end = le16(b, p + 4), offset = le32(b, p + 8);
    // Zero is the exact $10000 end boundary, not a missing-length heuristic.
    const endAddress = end === 0 ? 65536 : end, byteLength = endAddress - startAddress;
    requireFormat(byteLength > 0 && offset >= tableEnd && offset + byteLength <= b.length, 'T64');
    ranges.push({start:offset, end:offset + byteLength});
    // Directory type 1 with PRG type bits. Locked/closed flags are orthogonal.
    if (b[p] === 1 && [0x02,0x42,0x82,0xc2].includes(b[p + 1])) entries.push({index, name:t64Name(b.subarray(p + 16,p + 32)), startAddress, endAddress, byteLength, offset});
  }
  requireFormat(active === used, 'T64');
  ranges.sort((a,b)=>a.start-b.start);
  for (let i = 1; i < ranges.length; i++) requireFormat(ranges[i].start >= ranges[i-1].end, 'T64');
  return entries;
}
export function inspectT64Entries(bytes) {
  return inspectT64(bytes).map(({offset,...entry})=>entry);
}
export function extractT64PRG(bytes, index) {
  const entries = inspectT64(bytes);
  if (index === undefined && entries.length === 1) index = entries[0].index;
  if (!entries.length) throw new Error('This T64 has no supported PRG entries.');
  if (!Number.isInteger(index) || index < 0 || index >= C64_T64_MAX_ENTRIES) throw new Error('Choose a T64 PRG entry before starting.');
  const selected = entries.find(entry => entry.index === index);
  if (!selected) throw new Error('The selected T64 entry is absent or is not a supported PRG.');
  const {offset,...entry} = selected, program = new Uint8Array(entry.byteLength + 2);
  program[0] = entry.startAddress & 255; program[1] = entry.startAddress >>> 8;
  program.set(bytes.subarray(offset,offset + entry.byteLength),2);
  inspectC64NativePRG(program);
  return {program,entry};
}

function inspectTAP(b) {
  requireFormat(b.length >= 20 && signature(b, 'C64-TAPE-RAW') && b[12] <= 1 && le32(b, 16) === b.length - 20, 'TAP');
  if (b[12] === 1) {
    for (let p = 20; p < b.length; p++) if (b[p] === 0) {
      requireFormat(p + 3 < b.length, 'TAP');
      p += 3;
    }
  }
}
function inspectCRT(b) {
  requireFormat(b.length >= 64 && signature(b, 'C64 CARTRIDGE   '), 'CRT');
  const header = be32(b, 16), version = be16(b, 20);
  requireFormat(header >= 64 && header <= b.length && [0x100, 0x101, 0x200].includes(version) && b[24] <= 1 && b[25] <= 1, 'CRT');
  let p = header, chips = 0;
  while (p < b.length) {
    requireFormat(p + 16 <= b.length && signature(b.subarray(p), 'CHIP'), 'CRT');
    const packet = be32(b, p + 4), size = be16(b, p + 14);
    requireFormat(packet === size + 16 && size > 0 && p + packet <= b.length && be16(b, p + 8) <= 2, 'CRT');
    p += packet;
    chips++;
  }
  requireFormat(chips > 0, 'CRT');
}
export function validateViceMedia(bytes, filename) {
  if (!(bytes instanceof Uint8Array)) throw new TypeError('C64 media must be a Uint8Array.');
  if (bytes.length === 0 || bytes.length > C64_VICE_MAX_MEDIA_BYTES) throw new Error('C64 media must contain 1 byte to 16 MiB.');
  // A single literal basename only, never a path, switch, URL, playlist or command.
  if (typeof filename !== 'string' || filename.length > 200 || !/^[\p{L}\p{N}_][\p{L}\p{N}_ .()\[\]+,'!-]*\.[a-zA-Z0-9]+$/u.test(filename) || filename.includes('..')) throw new Error('Choose a safe local media filename without paths or commands.');
  const extension = filename.slice(filename.lastIndexOf('.') + 1).toLowerCase();
  const kinds = {prg:'prg', d64:'disk', g64:'disk', t64:'tape', tap:'tape', crt:'cartridge'};
  if (!Object.hasOwn(kinds, extension)) throw new Error('Supported C64 media: PRG, D64, G64, T64, TAP and CRT.');
  const copy = new Uint8Array(bytes);
  const detected = signature(copy, 'GCR-1541') ? 'g64' : signature(copy, 'C64-TAPE-RAW') ? 'tap' : signature(copy, 'C64 CARTRIDGE   ') ? 'crt' : (signature(copy, 'C64S tape') || signature(copy, 'C64 tape image')) ? 't64' : null;
  if (detected && detected !== extension) throw new Error('C64 media signature does not match its filename extension.');
  if (signature(copy, 'PK\x03\x04') || signature(copy, 'PK\x05\x06') || signature(copy, 'PK\x07\x08') || signature(copy, 'Rar!') || signature(copy, '7z\xbc\xaf\x27\x1c') || signature(copy, '\x1f\x8b') || signature(copy, 'BZh') || signature(copy, '\xfd7zXZ\x00') || signature(copy.subarray(257), 'ustar')) throw new Error('Extract archives before importing C64 media.');
  if (signature(copy, '#EXTM3U') || signature(copy, '[playlist]') || signature(copy, '#!')) throw new Error('Playlists and executable scripts are not C64 media.');
  if (extension === 'prg') inspectC64NativePRG(copy);
  if (extension === 'd64') requireFormat([174848,175531,196608,197376,205312,206114].includes(copy.length), 'D64');
  if (extension === 'g64') inspectG64(copy);
  if (extension === 't64') inspectT64(copy);
  if (extension === 'tap') inspectTAP(copy);
  if (extension === 'crt') inspectCRT(copy);
  return {bytes:copy, name:filename, kind:kinds[extension], extension};
}
