// Fixtures: run with `node --test tests/cc65-c64-source-span.test.mjs` from vintage-workbench-ui.
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  parseC64DebugLines,
  parseNesDebugLines,
  parseAtari800DebugLines,
} from '../src/compilers/cc65-debug.mjs';
import { captureViceSourceBuild } from '../src/vice-source-proof.mjs';

// main.asm as assembled. Line numbers are one-based.
const SOURCE = [
  '.segment "CODE"',    // 1
  'start:',             // 2 label only, no code
  '  lda #$01',         // 3 a9 01
  '  sta $d020',        // 4 8d 20 d0
  '  inx',              // 5 e8
  'loop: jmp loop',     // 6 4c lo hi
  '  .byte $ea,$ea',    // 7 data
  'table: .word start', // 8 data
  '  rts',              // 9 60
  '',
].join('\n');

// Span ids as ld65 writes them: start is relative to the segment, size is the
// encoded length. Id 0 is the whole segment and has no line record.
const SPANS = [
  [0, 0, 14],
  [1, 0, 2],  // lda #$01
  [2, 2, 3],  // sta $d020
  [3, 5, 1],  // inx
  [4, 6, 3],  // jmp loop
  [5, 9, 2],  // .byte
  [6, 11, 2], // .word
  [7, 13, 1], // rts
];
const LINES = [[0, 3, 1], [1, 4, 2], [2, 5, 3], [3, 6, 4], [4, 7, 5], [5, 8, 6], [6, 9, 7]];

const hex6 = (n) => `0x${n.toString(16).toUpperCase().padStart(6, '0')}`;
const hex4 = (n) => `0x${n.toString(16).toUpperCase().padStart(4, '0')}`;

/**
 * Debug info in the ld65 `--dbgfile` layout: tab-separated record type, then
 * comma-separated key=value pairs. Numbers are written the way ld65 writes
 * them (seg start/size and file mtime in hex, the rest decimal).
 */
function debugInfo({
  source = SOURCE, segName = 'CODE', segStart = 0x080d, headerBytes = 14, origin = 0x080d,
  segSize = 14, spans = SPANS, lines = LINES, fileSize = new TextEncoder().encode(source).length,
  oname = 'game.prg',
} = {}) {
  const rows = [
    'version\tmajor=2,minor=0',
    'info\tcsym=0,file=1,lib=0,line=' + lines.length + ',mod=1,scope=1,seg=1,span=' + spans.length + ',sym=0,type=3',
    `file\tid=0,name="main.asm",size=${fileSize},mtime=0x66A1B2C3,mod=0`,
    'lib\tid=0,name="c64.lib"',
    'mod\tid=0,name="main.o",file=0',
    `seg\tid=0,name="${segName}",start=${hex6(segStart)},size=${hex4(segSize)},addrsize=absolute,type=rw,oname="${oname}",ooffs=${headerBytes + segStart - origin}`,
    'scope\tid=0,name="",mod=0,size=' + segSize + ',span=0',
  ];
  for (const [id, start, size, seg = 0] of spans) rows.push(`span\tid=${id},seg=${seg},start=${start},size=${size}`);
  for (const [id, line, span, file = 0] of lines) rows.push(`line\tid=${id},file=${file},line=${line},span=${span}`);
  return rows.join('\n') + '\n';
}

// The PRG that goes with SOURCE at $080D: load address, BASIC stub, code.
const PRG = Uint8Array.from([
  0x01, 0x08,
  0x0b, 0x08, 0x0a, 0x00, 0x9e, 0x32, 0x30, 0x36, 0x31, 0x00, 0x00, 0x00,
  0xa9, 0x01, 0x8d, 0x20, 0xd0, 0xe8, 0x4c, 0x13, 0x08, 0xea, 0xea, 0x0d, 0x08, 0x60,
]);

test('C64 rows are exact [address, line, size] triples at the linked address', () => {
  assert.deepEqual(parseC64DebugLines(debugInfo(), SOURCE), [
    [0x080d, 3, 2],
    [0x080f, 4, 3],
    [0x0812, 5, 1],
    [0x0813, 6, 3],
    [0x081a, 9, 1],
  ]);
});

test('sizes are relative to the relocated segment start', () => {
  const text = debugInfo({ segStart: 0x0900 });
  assert.deepEqual(parseC64DebugLines(text, SOURCE), [
    [0x0900, 3, 2],
    [0x0902, 4, 3],
    [0x0905, 5, 1],
    [0x0906, 6, 3],
    [0x090d, 9, 1],
  ]);
});

test('sizes agree with the opcodes stored in the PRG', () => {
  const length = { 0xa9: 2, 0x8d: 3, 0xe8: 1, 0x4c: 3, 0x60: 1 };
  const rows = parseC64DebugLines(debugInfo(), SOURCE);
  for (const [address, , size] of rows) {
    assert.equal(length[PRG[2 + address - 0x0801]], size, `size at $${address.toString(16)}`);
  }
});

test('data directives and label-only lines produce no span', () => {
  const addresses = parseC64DebugLines(debugInfo(), SOURCE).map(([address]) => address);
  assert.ok(!addresses.includes(0x0816), '.byte');
  assert.ok(!addresses.includes(0x0818), '.word');
  const lines = parseC64DebugLines(debugInfo(), SOURCE).map(([, line]) => line);
  for (const data of [1, 2, 7, 8]) assert.ok(!lines.includes(data), `line ${data}`);
});

test('consumers that destructure pairs still work', () => {
  const map = new Map();
  for (const [address, line] of parseC64DebugLines(debugInfo(), SOURCE)) map.set(address, line);
  assert.equal(map.get(0x080d), 3);
  assert.equal(map.get(0x081a), 9);
  assert.equal(map.size, 5);
});

test('rows are accepted by the VICE source proof capture', () => {
  const lineMap = parseC64DebugLines(debugInfo(), SOURCE)
    .map(([address, line, size]) => ({ address, size, path: 'main.asm', line }));
  const result = captureViceSourceBuild({ program: PRG, lineMap, runId: 'run-1', projectVersion: 'v1' });
  assert.equal(result.ok, true);
  assert.equal(result.build.mappingCount, 5);
});

test('segments other than CODE are ignored', () => {
  assert.deepEqual(parseC64DebugLines(debugInfo({ segName: 'RODATA' }), SOURCE), []);
});

test('a segment that does not match the PRG offset is ignored', () => {
  assert.deepEqual(parseC64DebugLines(debugInfo({ headerBytes: 15 }), SOURCE), []);
});

test('a file whose size differs from the source is ignored', () => {
  assert.deepEqual(parseC64DebugLines(debugInfo({ fileSize: SOURCE.length + 1 }), SOURCE), []);
});

test('spans of size 0, over 3, or past the segment end are dropped', () => {
  const spans = [[1, 0, 0], [2, 2, 4], [3, 5, 1], [4, 12, 3]];
  const lines = [[0, 3, 1], [1, 4, 2], [2, 5, 3], [3, 9, 4]];
  assert.deepEqual(parseC64DebugLines(debugInfo({ spans, lines }), SOURCE), [[0x0812, 5, 1]]);
});

test('conflicting sizes for one address drop that address only', () => {
  const spans = [...SPANS, [8, 0, 3]];
  const lines = [...LINES, [7, 3, 8]];
  assert.deepEqual(parseC64DebugLines(debugInfo({ spans, lines }), SOURCE).map(([a]) => a), [0x080f, 0x0812, 0x0813, 0x081a]);
});

test('an identical repeated record is kept once', () => {
  const lines = [...LINES, [7, 3, 1]];
  assert.equal(parseC64DebugLines(debugInfo({ lines }), SOURCE).filter(([a]) => a === 0x080d).length, 1);
});

test('instructions starting at or after $A000 are dropped', () => {
  const text = debugInfo({ segStart: 0x9ffe });
  assert.deepEqual(parseC64DebugLines(text, SOURCE), [[0x9ffe, 3, 2]]);
});

test('malformed input returns no rows', () => {
  assert.deepEqual(parseC64DebugLines(undefined, SOURCE), []);
  assert.deepEqual(parseC64DebugLines('', SOURCE), []);
});

test('NES stays [address, line] pairs', () => {
  const source = 'lda #1\nrts\n';
  const text = [
    `file\tid=0,name="main.asm",size=${source.length},mtime=0x1,mod=0`,
    'seg\tid=0,name="CODE",start=0x008000,size=0x0003,addrsize=absolute,type=ro,oname="g.nes",ooffs=16',
    'span\tid=0,seg=0,start=0,size=2',
    'span\tid=1,seg=0,start=2,size=1',
    'line\tid=0,file=0,line=1,span=0',
    'line\tid=1,file=0,line=2,span=1',
  ].join('\n');
  assert.deepEqual(parseNesDebugLines(text, source), [[0x8000, 1], [0x8002, 2]]);
});

test('Atari 800 keeps its triples', () => {
  const source = 'lda #1\n';
  const text = [
    `file\tid=0,name="main.asm",size=${source.length},mtime=0x1,mod=0`,
    'seg\tid=0,name="CODE",start=0x002000,size=0x0002,addrsize=absolute,type=rw,oname="g.xex",ooffs=0',
    'span\tid=0,seg=0,start=0,size=2',
    'line\tid=0,file=0,line=1,span=0',
  ].join('\n');
  assert.deepEqual(parseAtari800DebugLines(text, source), [[0x2000, 1, 2]]);
});
