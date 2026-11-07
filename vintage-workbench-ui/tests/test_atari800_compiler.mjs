import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {compileAtari800InWorker, validateAtari800Source} from '../src/compilers/atari800-compiler-core.mjs';
import {compileAtari800} from '../src/compilers/browser-atari800-compiler.js';
import {parseAtari800XEX, validateAtari800XEX, ATARI800_WIDTH, ATARI800_HEIGHT, ATARI800_FRAMERATE} from '../src/emulators/atari800-format.mjs';
const wasmBinary = Object.fromEntries(await Promise.all(['ca65','ld65'].map(async name => [name, await readFile(new URL(`../src/vendor/cc65/${name}.wasm`, import.meta.url))])));
const build = source => compileAtari800InWorker(source, {wasmBinary});
const hash = x => createHash('sha256').update(x).digest('hex');
const source = '.segment "CODE"\nsei\nlda #$36\nsta $d01a\nloop: jmp loop\n';
const record = (start, data) => [start & 255,start >> 8,(start + data.length - 1) & 255,(start + data.length - 1) >> 8,...data];
const xex = (...records) => Uint8Array.from([255,255,...records.flat()]);
const run = record(0x2e0,[0,0x20]);

test('real vendored WASM compiles source, edits, and native export with exact hashes', async () => {
  const first = await build(source);
  assert.deepEqual([...first.program], [255,255,0,32,8,32,0x78,0xa9,0x36,0x8d,0x1a,0xd0,0x4c,6,32,...run]);
  assert.deepEqual(first.diagnostics, []);
  assert.equal(first.sourceSha256,hash(source));
  assert.equal(first.binarySha256,hash(first.program));
  assert.match(first.compilerVersion,/ca65\/ld65/);
  const parsed = parseAtari800XEX(first.program);
  assert.equal(parsed.entry,0x2000);
  assert.equal(parsed.segments[0].start,0x2000);
  assert.equal(parsed.segments[1].start,0x2e0);
  const exported = new Uint8Array(await new Blob([first.program]).arrayBuffer());
  assert.deepEqual(parseAtari800XEX(exported), parsed);
  const edited = await build(source.replace('$36','$48'));
  assert.notEqual(first.binarySha256,edited.binarySha256);
  assert.equal(parseAtari800XEX(edited.program).segments[0].data[2],0x48);
  assert.equal(ATARI800_WIDTH,384); assert.equal(ATARI800_HEIGHT,240);
  assert.ok(Math.abs(ATARI800_FRAMERATE-59.92)<0.01);
});

test('full ca65 macros, expressions, addressing, zero page and BSS',async () => {
  const result = await build(`.segment "ZEROPAGE"
pointer: .res 2
.segment "CODE"
.macro load value
lda #value
.endmacro
load <($1234+1)
lda pointer
lda (pointer),y
.scope local
loop: jmp loop
.endscope
.repeat 3,I
.byte I*3
.endrepeat
.segment "RODATA"
.word $1234
.segment "DATA"
.byte 9
.segment "BSS"
buffer: .res 16
`);
  assert.deepEqual([...parseAtari800XEX(result.program).segments[0].data],[0xa9,0x35,0xa5,0x80,0xb1,0x80,0x4c,6,0x20,0,3,6,0x34,0x12,9]);
});

test('invalid source, external files, overflows and empty CODE reject',async () => {
  for (const s of ['', '\0', '.include "x.inc"', '.incbin "x"', '.macpack longbranch', 'x'.repeat(65537)]) assert.throws(()=>validateAtari800Source(s));
  validateAtari800Source('; .include "not a directive"\n.byte ".incbin"');
  for (const s of ['.segment "CODE"\nnot_an_opcode', '.segment "CODE"\nlda missing', '.segment "CODE"\n.res $a001', '.segment "ZEROPAGE"\n.res 129\n.segment "CODE"\nrts', '.segment "RODATA"\n.byte 1']) {
    await assert.rejects(build(s), error => error.diagnostics?.length > 0);
  }
  await assert.rejects(compileAtari800(source,{signal:AbortSignal.abort()}),{name:'AbortError'});
  await assert.rejects(compileAtari800(''),/Enter/);
});

test('strict XEX parser rejects malformed, overlapping, forbidden and missing records', () => {
  const payload = record(0x2000,[0x4c,0,0x20]);
  const valid = xex(payload,run);
  assert.equal(validateAtari800XEX(valid),valid);
  assert.equal(parseAtari800XEX(xex(run,payload)).entry,0x2000);
  assert.equal(parseAtari800XEX(xex(payload,[255,255],run)).entry,0x2000);
  assert.throws(()=>parseAtari800XEX([...valid]),TypeError);
  const cases = [
    valid.slice(1), valid.slice(0,-1), xex(payload), xex(run),
    xex(payload,run,run), xex(payload,record(0x2001,[0]),run),
    xex(payload,record(0x2e2,[0,32]),run),
    xex(record(0x1fff,[0]),run), xex(record(0xc000,[0]),run),
    xex(record(0xd000,[0]),run), xex(record(0xe000,[0]),run),
    xex(payload,record(0x2e0,[3,32])), xex(payload,record(0x2e0,[0,0])),
    xex(payload,run,[0]), xex(payload,run,[255,255]),
    xex([0,32,255,31],run), xex([0,32,255,191,0],run),
  ];
  for (const bytes of cases) assert.throws(()=>parseAtari800XEX(bytes));
  const max = xex(record(0x2000,new Array(0xa000).fill(0)),run);
  assert.equal(parseAtari800XEX(max).segments[0].data.length,0xa000);
  const parsed = parseAtari800XEX(valid); valid[6] = 0;
  assert.equal(parsed.segments[0].data[0],0x4c);
});
