// SPDX-License-Identifier: MIT
import test from 'node:test';
import assert from 'node:assert/strict';
import {validateViceFirmware, validateViceMedia, C64_VICE_MAX_MEDIA_BYTES} from '../src/emulators/c64-vice-media.mjs';
const ascii = (b, offset, value) => [...value].forEach((c, i) => { b[offset + i] = c.charCodeAt(0); });
const u16 = (b, p, n) => { b[p] = n; b[p + 1] = n >>> 8; };
const u32 = (b, p, n) => { u16(b, p, n); u16(b, p + 2, n >>> 16); };
const be16 = (b, p, n) => { b[p] = n >>> 8; b[p + 1] = n; };
const be32 = (b, p, n) => { be16(b, p, n >>> 16); be16(b, p + 2, n); };
function g64() {
  const b = new Uint8Array(26); ascii(b, 0, 'GCR-1541'); b[9] = 1;
  u16(b, 10, 4); u32(b, 12, 20); u32(b, 16, 3); u16(b, 20, 4); return b;
}
function t64(signature = 'C64 tape image file') {
  const b = new Uint8Array(98); ascii(b, 0, signature); u16(b, 32, 0x101);
  u16(b, 34, 1); u16(b, 36, 1); b[64] = 1; b[65] = 0x82;
  u16(b, 66, 0x801); u16(b, 68, 0x803); u32(b, 72, 96); return b;
}
function tap(version = 1, payload = [32, 0, 1, 2, 3]) {
  const b = new Uint8Array(20 + payload.length); ascii(b, 0, 'C64-TAPE-RAW'); b[12] = version;
  u32(b, 16, payload.length); b.set(payload, 20); return b;
}
function crt() {
  const b = new Uint8Array(80 + 8192); ascii(b, 0, 'C64 CARTRIDGE   ');
  be32(b, 16, 64); be16(b, 20, 0x100); ascii(b, 64, 'CHIP');
  be32(b, 68, 16 + 8192); be16(b, 76, 0x8000); be16(b, 78, 8192); return b;
}
test('firmware requires exact ROM lengths, permits optional 1541 and copies inputs', () => {
  const roms = {basic:new Uint8Array(8192), kernal:new Uint8Array(8192), chargen:new Uint8Array(4096)};
  const result = validateViceFirmware(roms); assert.deepEqual(Object.keys(result), Object.keys(roms));
  for (const key of Object.keys(roms)) { assert.notEqual(result[key], roms[key]); roms[key][0] = 42; assert.equal(result[key][0], 0); }
  assert.equal(validateViceFirmware({...roms, drive1541:new Uint8Array(16384)}).drive1541.length, 16384);
  for (const bad of [null, {}, {...roms, basic:new Uint8Array(8193)}, {...roms, chargen:[]}, {...roms, drive1541:new Uint8Array(8192)}, {...roms, unknown:1}]) assert.throws(() => validateViceFirmware(bad));
});
test('PRG import is bounded, copied, validates address range and normalizes extension', () => {
  const b = Uint8Array.of(1, 8, 0); const result = validateViceMedia(b, 'Hello World.PRG');
  assert.deepEqual(result, {bytes:b, name:'Hello World.PRG', kind:'prg', extension:'prg'});
  b[2] = 99; assert.equal(result.bytes[2], 0);
  assert.throws(() => validateViceMedia(Uint8Array.of(255, 255, 1, 2), 'wrap.prg'));
  assert.throws(() => validateViceMedia(new Uint8Array(2), 'empty.prg'));
  assert.throws(() => validateViceMedia([], 'bad.prg'));
  assert.throws(() => validateViceMedia(new Uint8Array(C64_VICE_MAX_MEDIA_BYTES + 1), 'large.d64'));
});
test('D64 accepts all 35/40/42 track sizes, with or without sector error maps', () => {
  for (const size of [174848,175531,196608,197376,205312,206114]) assert.equal(validateViceMedia(new Uint8Array(size), 'Disk.d64').kind, 'disk');
  for (const size of [0,174847,174849,196609,205313]) assert.throws(() => validateViceMedia(new Uint8Array(size), 'bad.d64'));
});
test('G64 checks track tables, lengths and optional variable speed tables', () => {
  assert.equal(validateViceMedia(g64(), 'Disk.g64').kind, 'disk');
  const variable = new Uint8Array(27); variable.set(g64()); u32(variable, 16, 26);
  assert.doesNotThrow(() => validateViceMedia(variable, 'variable.g64'));
  for (const mutate of [b => { b[8] = 1; }, b => { b[9] = 84; }, b => u32(b,12,0xffffffff), b => u16(b,20,5), b => u32(b,16,27), b => u32(b,12,1)]) {
    const b = g64(); mutate(b); assert.throws(() => validateViceMedia(b, 'bad.g64'));
  }
});
test('T64 supports common signatures and validates directory/data bounds', () => {
  for (const sig of ['C64 tape image file','C64S tape image file','C64S tape file']) assert.equal(validateViceMedia(t64(sig), 'Demo.t64').kind, 'tape');
  const boundary = t64(); u16(boundary,66,65534); u16(boundary,68,0); assert.doesNotThrow(() => validateViceMedia(boundary,'boundary.t64'));
  for (const mutate of [b => u16(b,34,2), b => u16(b,36,2), b => u32(b,72,64), b => u32(b,72,0xffffffff), b => u16(b,68,0x900)]) {
    const b = t64(); mutate(b); assert.throws(() => validateViceMedia(b, 'bad.t64'));
  }
});
test('TAP versions zero and one have distinct zero-pulse semantics', () => {
  assert.equal(validateViceMedia(tap(), 'Demo.tap').kind, 'tape');
  assert.doesNotThrow(() => validateViceMedia(tap(0, [0]), 'v0.tap'));
  for (const b of [tap(2), tap(1,[0]), tap(1,[0,1,2]), tap().subarray(0,21)]) assert.throws(() => validateViceMedia(b,'bad.tap'));
});
test('CRT validates header, CHIP framing, packet lengths and truncation', () => {
  assert.equal(validateViceMedia(crt(), 'Game.crt').kind, 'cartridge');
  for (const mutate of [b => be32(b,16,63), b => be32(b,16,0xffffffff), b => { b[64] = 0; }, b => be32(b,68,0xffffffff), b => be16(b,78,8191), b => { b[24] = 2; }]) {
    const b = crt(); mutate(b); assert.throws(() => validateViceMedia(b,'bad.crt'));
  }
  assert.throws(() => validateViceMedia(crt().subarray(0,80),'bad.crt'));
});
test('safe literal basenames only: reject paths, URLs, commands, archives and playlists', () => {
  for (const filename of ['../x.prg','x/hi.prg','C:\\x.prg','-autostart.prg','https://x.prg','x;run.prg','x$(run).prg','x\n.prg','x|run.prg','x`run`.prg','x.m3u','x.zip','x.prg ','.hidden.prg','x\0.prg']) assert.throws(() => validateViceMedia(Uint8Array.of(1,8,0),filename), filename);
  for (const filename of ['Game (1985) [v1].prg', 'Café.prg', "Sam's Game.prg"]) assert.doesNotThrow(() => validateViceMedia(Uint8Array.of(1,8,0),filename));
  for (const b of [g64(), t64(), tap(), crt()]) assert.throws(() => validateViceMedia(b,'disguised.prg'));
  for (const sig of ['PK\x03\x04','Rar!','7z\xbc\xaf\x27\x1c','\x1f\x8b','BZh','\xfd7zXZ\x00','#EXTM3U','[playlist]','#!/bin/sh']) { const b = new Uint8Array(20); ascii(b,0,sig); assert.throws(() => validateViceMedia(b,'archive.prg')); }
});
