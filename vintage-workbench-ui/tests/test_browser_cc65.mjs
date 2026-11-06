import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { Worker as NodeWorker } from 'node:worker_threads';
import { compileInWorker, validateSource, boundWasmMemory, MAX_WASM_PAGES } from '../src/compilers/cc65-core.mjs';
import { compileNes } from '../src/compilers/browser-cc65.js';
const wasmBinary = {};
for (const tool of ['ca65', 'ld65']) wasmBinary[tool] = await readFile(new URL(`../src/vendor/cc65/${tool}.wasm`, import.meta.url));
const source = await readFile(new URL('../src/examples/lantern-patrol.asm', import.meta.url), 'utf8');
const fixture = code => `.segment "HEADER"
.byte $4e,$45,$53,$1a,2,1,1,0,0,0,0,0,0,0,0,0
.segment "ZEROPAGE"
pointer: .res 2
.segment "CODE"
reset:
${code}
.segment "VECTORS"
.word reset,reset,reset
.segment "CHARS"
.res 8192,0
`;
const build = text => compileInWorker(text, { wasmBinary });

test('real pinned WASM compiles original homebrew into a native mapper-0 cartridge', async () => {
  const result = await build(source);
  assert.equal(result.program.length, 40976);
  assert.deepEqual(result.diagnostics, []);
  assert.equal(result.sourceSha256, 'fb1fbbd0720b21aa558771c4a4c36446ece031660be410fe1cde775a30d4c104');
  assert.equal(result.binarySha256, '9e931ddeb4913cd0b054441338399bcf902afded217804c9d89b851a81a215b1');
  assert.match(result.compilerVersion, /ca65\/ld65 V2.19/);
  assert.deepEqual(result.program.subarray(0, 8), Uint8Array.of(0x4e, 0x45, 0x53, 0x1a, 2, 1, 1, 0));
});

test('full ca65 addressing, macros, scopes, expressions, alignment and repeats work', async () => {
  const code = `.macro load value
lda #value
.endmacro
load <($1234 + 1)
.scope local
label: lda pointer
lda pointer,x
lda $1234
lda $1234,x
lda $1234,y
lda (pointer,x)
lda (pointer),y
asl a
bit $1234
jsr subroutine
bne label
subroutine: rts
.endscope
.assert * - reset > 20, error, "instructions not emitted"
.align 16
.repeat 4,I
.byte I*3
.endrepeat`;
  const result = await build(fixture(code));
  assert.deepEqual([...result.program.subarray(16, 39)], [0xa9,0x35,0xa5,0,0xb5,0,0xad,0x34,0x12,0xbd,0x34,0x12,0xb9,0x34,0x12,0xa1,0,0xb1,0,0x0a,0x2c,0x34,0x12]);
  assert.deepEqual([...result.program.subarray(48, 52)], [0,3,6,9]);
});

test('separate builds are deterministic and edited machine code changes both hashes', async () => {
  const a = await build(fixture('lda #1\nrts'));
  const b = await build(fixture('lda #1\nrts'));
  const c = await build(fixture('lda #2\nrts'));
  assert.equal(a.binarySha256, b.binarySha256);
  assert.notEqual(a.binarySha256, c.binarySha256);
  assert.notEqual(a.sourceSha256, c.sourceSha256);
  assert.equal(c.program[17], 2);
});

test('genuine assembler errors retain line-number diagnostics', async () => {
  await assert.rejects(build(fixture('not_a_real_opcode #9')), error => {
    assert.match(error.message, /main.asm:7: Error:/);
    assert.ok(error.diagnostics.some(line => line.includes('Error:')));
    return true;
  });
});

test('genuine linker errors and branch range errors are not fabricated success', async () => {
  await assert.rejects(build(fixture('.import missing\njsr missing')), /Unresolved external|Unresolved symbol/);
  await assert.rejects(build(fixture('bne faraway\n.res 200,0\nfaraway: rts')), /Range error/);
  await assert.rejects(build(fixture('.res 32768,0')), /overflow|too large/i);
});

test('invalid cartridge metadata and missing/short vectors are rejected', async () => {
  await assert.rejects(build(fixture('rts').replace('$1a,2,1,1,0', '$1a,2,1,3,0')), /mapper 0/);
  await assert.rejects(build(fixture('rts').replace('$4e,$45', '$4f,$45')), /iNES signature/);
  await assert.rejects(build(fixture('rts').replace('.word reset,reset,reset', '.word reset,reset')), /VECTORS must contain exactly 6/);
  await assert.rejects(build(fixture('rts').replace('.word reset,reset,reset', '.word 0,reset,reset')), /vectors must point/);
  await assert.rejects(build(fixture('rts').replace('.res 8192,0', '.res 8,0')), /CHARS must contain exactly 8192/);
  await assert.rejects(build(fixture('rts').replace('.segment "CHARS"\n.res 8192,0', '')), /CHARS must contain exactly 8192/);
  await assert.rejects(build(fixture('rts').replace('.res 8192,0', '.res 8193,0')), /overflow|too large/i);
  await assert.rejects(build(fixture('rts').replace(',0,0,0,0,0,0,0,0,0\n', ',0,0,0,0,0,0,0,0\n')), /HEADER must contain exactly 16/);
});

test('source limits count UTF-8 bytes; directives are blocked without false string/comment positives', () => {
  for (const value of ['', null, '   ', 'x'.repeat(65537), ';' + 'é'.repeat(32768), 'abc\0']) assert.throws(() => validateSource(value));
  for (const directive of ['.include "secrets"', '.incbin "rom"', '.macpack generic']) assert.throws(() => validateSource(directive), /single-file/);
  assert.doesNotThrow(() => validateSource('; .include "note"\n.byte ".incbin", ";"'));
});

test('WASM memory maximum is actually enforced by the engine', async () => {
  const { WASIRunner } = await import('../src/vendor/cc65/wasishim.mjs');
  const runner = new WASIRunner();
  runner.loadSync(boundWasmMemory(wasmBinary.ca65));
  const memory = runner.exports().memory;
  const initialPages = memory.buffer.byteLength / 65536;
  memory.grow(MAX_WASM_PAGES - initialPages);
  assert.equal(memory.buffer.byteLength, 64 * 1024 * 1024);
  assert.throws(() => memory.grow(1), RangeError);
  assert.throws(() => boundWasmMemory(new Uint8Array(20)), /memory declaration/);
});

test('altered compiler bytes fail their pinned integrity check', async () => {
  const ca65 = new Uint8Array(wasmBinary.ca65); ca65[ca65.length - 1] ^= 1;
  await assert.rejects(compileInWorker(source, { wasmBinary: { ...wasmBinary, ca65 } }), /integrity check failed/);
});

test('working file allocation and compiler diagnostic output are bounded', async () => {
  const { WASIMemoryFilesystem } = await import('../src/vendor/cc65/wasishim.mjs');
  const fs = new WASIMemoryFilesystem();
  assert.throws(() => fs.putFile('huge', new Uint8Array(2 * 1024 * 1024 + 1)), /2 MiB/);
  const result = await build(fixture(`.repeat 5\n.warning "${'w'.repeat(5000)}"\n.endrepeat\nrts`));
  assert.ok(result.diagnostics.some(line => /truncated/.test(line)));
  assert.ok(result.diagnostics.join('\n').length < 16500);
});

test('worker success, compiler errors, cancellation, timeout and transport errors terminate once', async () => {
  const original = globalThis.Worker; const workers = [];
  class WorkerMock { constructor(url, options) { this.url = url; this.options = options; workers.push(this); this.terminations = 0; } postMessage(data) { this.data = data; } terminate() { this.terminations++; } }
  globalThis.Worker = WorkerMock;
  const latest = () => workers.at(-1);
  try {
    const success = compileNes(source); const successful = latest();
    successful.onmessage({ data: { ok: true, result: { program: Uint8Array.of(1) } } });
    assert.deepEqual((await success).program, Uint8Array.of(1)); assert.equal(successful.terminations, 1);
    successful.onmessage({ data: { ok: false, error: 'late' } }); assert.equal(successful.terminations, 1);
    const failed = compileNes(source); latest().onmessage({ data: { ok: false, error: 'bad source', diagnostics: ['line 2'] } });
    await assert.rejects(failed, error => error.diagnostics[0] === 'line 2'); assert.equal(latest().terminations, 1);
    const controller = new AbortController(); const cancelled = compileNes(source, { signal: controller.signal }); controller.abort();
    await assert.rejects(cancelled, { name: 'AbortError' }); assert.equal(latest().terminations, 1);
    const count = workers.length; await assert.rejects(compileNes(source, { signal: controller.signal }), { name: 'AbortError' }); assert.equal(workers.length, count);
    const timed = compileNes(source, { timeoutMs: 100 }); await assert.rejects(timed, /timed out/); assert.equal(latest().terminations, 1);
    const load = compileNes(source); latest().onerror({ preventDefault() {}, message: 'WASM missing' }); await assert.rejects(load, /WASM missing/); assert.equal(latest().terminations, 1);
    const unreadable = compileNes(source); latest().onmessageerror(); await assert.rejects(unreadable, /unreadable/); assert.equal(latest().terminations, 1);
    assert.equal(successful.options.type, 'module'); assert.match(String(successful.url), /cc65-worker.js$/);
    await assert.rejects(compileNes('x'.repeat(65537)), /64 KiB/);
  } finally { globalThis.Worker = original; }
});

test('actual production worker compiles under Node bridge and supports termination', async () => {
  const original = globalThis.Worker;
  class Bridge {
    constructor() {
      this.worker = new NodeWorker(new URL('./fixtures/nes-compiler-worker.mjs', import.meta.url));
      this.worker.on('message', data => this.onmessage?.({ data }));
      this.worker.on('error', error => this.onerror?.({ message: error.message, preventDefault() {} }));
    }
    postMessage(data) { this.worker.postMessage(data); }
    terminate() { this.worker.terminate(); }
  }
  globalThis.Worker = Bridge;
  try {
    const result = await compileNes(source);
    assert.equal(result.binarySha256, '9e931ddeb4913cd0b054441338399bcf902afded217804c9d89b851a81a215b1');
    const controller = new AbortController();
    const pending = compileNes(fixture('.repeat 10000000\n.byte 0\n.endrepeat'), { signal: controller.signal });
    setTimeout(() => controller.abort(), 20);
    await assert.rejects(pending, { name: 'AbortError' });
    await assert.rejects(compileNes(fixture('.repeat 10000000\n.byte 0\n.endrepeat'), { timeoutMs: 100 }), /timed out/);
  } finally { globalThis.Worker = original; }
});
