import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { Worker as NodeWorker } from 'node:worker_threads';
import {
  compileC64InWorker, validateC64Source, validateCompiledC64,
  C64_STARTUP_SOURCE, C64_PRG_PREFIX, C64_CONFIG,
  C64_LOAD_ADDRESS, C64_ENTRY_ADDRESS, MAX_C64_PRG_BYTES,
} from '../src/compilers/c64-compiler-core.mjs';
import { compileC64 } from '../src/compilers/browser-c64-compiler.js';

const wasmBinary = Object.fromEntries(await Promise.all(['ca65', 'ld65'].map(async name => [name, await readFile(new URL(`../src/vendor/cc65/${name}.wasm`, import.meta.url))])));
const build = source => compileC64InWorker(source, { wasmBinary });
const hash = bytes => createHash('sha256').update(bytes).digest('hex');
const source = '.segment "CODE"\nsei\ncld\nlda #6\nsta $d020\nloop: jmp loop\n';
const fixture = code => `.segment "CODE"\n${code}\n`;
const sourceSha256 = '967e873f4f0015a4a8a9ac9b8ac68a371e34c2c65bae6666e9e19b6dee6e45ec';
const binarySha256 = 'a99b79e677c038206ee921b00e721591c8655966024ee6fbad58bf3d3e54da96';

test('genuine ca65/ld65 compile untouched source into native PRG with explicit startup', async () => {
  const result = await build(source);
  assert.deepEqual([...result.program], [...C64_PRG_PREFIX, 0x78, 0xd8, 0xa9, 6, 0x8d, 0x20, 0xd0, 0x4c, 0x14, 0x08]);
  assert.deepEqual(result.diagnostics, []);
  assert.equal(result.sourceSha256, sourceSha256);
  assert.equal(result.binarySha256, binarySha256);
  assert.equal(hash(source), result.sourceSha256);
  assert.equal(hash(result.program), result.binarySha256);
  assert.match(result.compilerVersion, /ca65\/ld65 V2.19/);
  assert.equal(C64_LOAD_ADDRESS, 0x0801);
  assert.equal(C64_ENTRY_ADDRESS, 0x080d);
  assert.equal(result.program[0] | result.program[1] << 8, C64_LOAD_ADDRESS);
  assert.equal(Number(new TextDecoder().decode(result.program.subarray(7, 11))), C64_ENTRY_ADDRESS);
});

test('fixed header and original BASIC SYS2061 stub are pinned independently of user source', () => {
  assert.equal(hash(C64_STARTUP_SOURCE), '9311a6250142cdbdd6b1606727baf114809f79e3a3f9a16ade6d056e87d892e2');
  assert.equal(hash(Uint8Array.from(C64_PRG_PREFIX)), 'cbeb9bdacaf92f4a82113c41e51e44ecf11d5469cfceb5568a4172dca6467551');
  assert.equal(C64_PRG_PREFIX.length, 2 + C64_ENTRY_ADDRESS - C64_LOAD_ADDRESS);
  assert.match(C64_CONFIG, /MAIN: start = \$080D, size = \$97F3/);
});

test('full assembler handles zero page, addressing modes, macros, scopes, expressions and repeats', async () => {
  const result = await build(`.segment "ZEROPAGE"
pointer: .res 2
.segment "CODE"
.macro load value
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
.repeat 4,I
.byte I*3
.endrepeat
`);
  assert.deepEqual([...result.program.subarray(14, 37)], [0xa9,0x35,0xa5,2,0xb5,2,0xad,0x34,0x12,0xbd,0x34,0x12,0xb9,0x34,0x12,0xa1,2,0xb1,2,0x0a,0x2c,0x34,0x12]);
  assert.deepEqual([...result.program.subarray(-4)], [0, 3, 6, 9]);
});

test('code, readonly data, initialized data and uninitialized BSS have honest contiguous semantics', async () => {
  const result = await build(`.segment "CODE"
.import __BSS_RUN__, __BSS_SIZE__
.word text, value, buffer, __BSS_RUN__, __BSS_SIZE__
.segment "RODATA"
text: .byte $41,$42
.segment "DATA"
value: .byte $99
.segment "BSS"
buffer: .res 3
`);
  assert.deepEqual([...result.program.subarray(14)], [0x17, 0x08, 0x19, 0x08, 0x1a, 0x08, 0x1a, 0x08, 3, 0, 0x41, 0x42, 0x99]);
  assert.equal(result.program.length, 27); // BSS does not pretend to contain serialized zero bytes.
});

test('builds are deterministic, editing affects executable bytes and no state leaks across builds', async () => {
  const a = await build(source), b = await build(source), c = await build(source.replace('#6', '#7'));
  assert.equal(a.binarySha256, b.binarySha256);
  assert.notEqual(a.binarySha256, c.binarySha256);
  assert.notEqual(a.sourceSha256, c.sourceSha256);
  assert.equal(c.program[17], 7);
  const concurrent = await Promise.all([build(fixture('lda #1\nrts')), build(fixture('lda #2\nrts'))]);
  assert.equal(concurrent[0].program[15], 1);
  assert.equal(concurrent[1].program[15], 2);
});

test('genuine diagnostics preserve original source line numbers, warnings and unresolved symbols', async () => {
  await assert.rejects(build(fixture('not_an_opcode #9')), error => {
    assert.match(error.message, /main.asm:2: Error:/);
    assert.ok(error.diagnostics.some(line => line.includes('main.asm:2:')));
    return true;
  });
  const warned = await build(fixture('.warning "original warning"\nrts'));
  assert.ok(warned.diagnostics.some(line => /main.asm:2: Warning:.*original warning/.test(line)));
  await assert.rejects(build(fixture('.import missing\njsr missing')), /Unresolved external|Unresolved symbol/);
  await assert.rejects(build(fixture('bne faraway\n.res 200,0\nfaraway: rts')), /Range error/);
});

test('strict PRG size and memory layout reject CODE, zero-page, BSS and startup overflow', async () => {
  const largest = await build(fixture('.res $97f3,$ea'));
  assert.equal(largest.program.length, MAX_C64_PRG_BYTES);
  assert.equal(largest.program.at(-1), 0xea);
  await assert.rejects(build(fixture('.res $97f4,$ea')), /overflow|too large/i);
  await assert.rejects(build(fixture('rts\n.segment "ZEROPAGE"\n.res 255')), /overflow|too large/i);
  await assert.rejects(build(fixture('rts\n.segment "BSS"\n.res $97f3')), /overflow|too large/i);
  await assert.rejects(build(fixture('rts\n.segment "__SL_BASIC"\n.byte 0')), /overflow|too large/i);
  await assert.rejects(build(fixture('rts\n.segment "__SL_LOADADDR"\n.byte 0')), /overflow|too large/i);
  await assert.rejects(build('; no machine code'), /C64 PRG|CODE/);
  await assert.rejects(build('.segment "RODATA"\n.byte 1'), /CODE/);
  await assert.rejects(build(fixture('rts\n.segment "unknown"\n.byte 1')), /unknown|not defined/i);
});

test('compiled output validation rejects changed headers, entry points and malformed maps', async () => {
  const result = await build(source);
  const map = '__SL_LOADADDR 000000 000001 000002 00001\n__SL_BASIC 000801 00080C 00000C 00001\nCODE 00080D 000816 00000A 00001\n';
  assert.doesNotThrow(() => validateCompiledC64(result.program, map));
  for (const offset of [0, 1, 2, 6, 10, 12]) {
    const changed = result.program.slice(); changed[offset] ^= 1;
    assert.throws(() => validateCompiledC64(changed, map), /C64 PRG|Only C64 PRGs/);
  }
  assert.throws(() => validateCompiledC64(result.program, map.replace('00080D', '00080E')), /CODE/);
  assert.throws(() => validateCompiledC64(result.program, map.replace('00000C', '00000B')), /__SL_BASIC/);
  assert.throws(() => validateCompiledC64(result.program, ''), /__SL_LOADADDR/);
  assert.throws(() => validateCompiledC64(new Uint8Array(MAX_C64_PRG_BYTES + 1), map), /PRG/);
  assert.throws(() => validateCompiledC64(new ArrayBuffer(20), map), /PRG/);
});

test('source accepts the shared room limit and 64 KiB API limit while counting UTF-8 bytes', async () => {
  const valid = fixture('rts') + ';';
  const exact = valid.padEnd(65536, 'a');
  assert.doesNotThrow(() => validateC64Source(exact));
  assert.equal((await build(exact)).sourceSha256, hash(exact));
  for (const value of ['', null, '   ', 'x'.repeat(65537), ';' + 'é'.repeat(32768), 'abc\0']) assert.throws(() => validateC64Source(value));
  for (const directive of ['.include "secrets"', '.incbin "rom"', '.macpack generic']) assert.throws(() => validateC64Source(directive), /single-file/);
  assert.doesNotThrow(() => validateC64Source('; .include "comment"\n.byte ".incbin", ";"'));
});

test('both compiler binaries require matching pinned hashes', async () => {
  for (const tool of ['ca65', 'ld65']) {
    const changed = new Uint8Array(wasmBinary[tool]); changed[changed.length - 1] ^= 1;
    await assert.rejects(compileC64InWorker(source, { wasmBinary: { ...wasmBinary, [tool]: changed } }), new RegExp(`${tool} compiler integrity check failed`));
  }
});

test('working-file growth and diagnostics remain bounded for real C64 assembly', async () => {
  const { WASIMemoryFilesystem } = await import('../src/vendor/cc65/wasishim.mjs');
  assert.throws(() => new WASIMemoryFilesystem().putFile('huge', new Uint8Array(2 * 1024 * 1024 + 1)), /2 MiB/);
  await assert.rejects(build(fixture('.repeat 40\n.res 65535,$ea\n.endrepeat')), /2 MiB|memory|failed/i);
  const result = await build(fixture(`.repeat 5\n.warning "${'w'.repeat(5000)}"\n.endrepeat\nrts`));
  assert.ok(result.diagnostics.some(line => /truncated/.test(line)));
  assert.ok(result.diagnostics.join('\n').length < 16500);
});

test('missing or oversized local compiler assets fail explicitly', async () => {
  const original = globalThis.fetch;
  try {
    globalThis.fetch = async () => ({ ok: false, status: 404 });
    await assert.rejects(compileC64InWorker(source), /ca65.*HTTP 404/);
    await assert.rejects(compileC64InWorker(source, { wasmBinary: { ca65: new Uint8Array(2 * 1024 * 1024 + 1) } }), /asset exceeds/);
  } finally { globalThis.fetch = original; }
});

test('browser Worker lifecycle handles success, late messages, cancellation, timeout and transport failures', async () => {
  const original = globalThis.Worker, workers = [];
  class WorkerMock {
    constructor(url, options) { this.url = url; this.options = options; this.terminations = 0; workers.push(this); }
    postMessage(data) { this.data = data; }
    terminate() { this.terminations++; }
  }
  globalThis.Worker = WorkerMock;
  const latest = () => workers.at(-1);
  try {
    const successful = compileC64(source), worker = latest();
    assert.equal(worker.data.source, source);
    assert.equal(worker.options.type, 'module');
    assert.match(String(worker.url), /c64-compiler-worker.js$/);
    worker.onmessage({ data: { ok: true, result: { program: Uint8Array.of(1) } } });
    assert.deepEqual((await successful).program, Uint8Array.of(1));
    assert.equal(worker.terminations, 1);
    worker.onmessage({ data: { ok: false, error: 'late' } });
    assert.equal(worker.terminations, 1);
    const failed = compileC64(source); latest().onmessage({ data: { ok: false, error: 'bad source', diagnostics: ['line 2'] } });
    await assert.rejects(failed, error => error.diagnostics[0] === 'line 2');
    assert.equal(latest().terminations, 1);
    const controller = new AbortController(), cancelled = compileC64(source, { signal: controller.signal }); controller.abort();
    await assert.rejects(cancelled, { name: 'AbortError' });
    assert.equal(latest().terminations, 1);
    const count = workers.length;
    await assert.rejects(compileC64(source, { signal: controller.signal }), { name: 'AbortError' });
    await assert.rejects(compileC64(' '), /Enter C64/);
    await assert.rejects(compileC64('x'.repeat(65537)), /64 KiB/);
    assert.equal(workers.length, count);
    const timeout = compileC64(source, { timeoutMs: 100 }); await assert.rejects(timeout, /timed out/);
    assert.equal(latest().terminations, 1);
    const loading = compileC64(source); latest().onerror({ preventDefault() {}, message: 'WASM missing' }); await assert.rejects(loading, /WASM missing/);
    assert.equal(latest().terminations, 1);
    const message = compileC64(source); latest().onmessageerror(); await assert.rejects(message, /unreadable/);
    assert.equal(latest().terminations, 1);
    globalThis.Worker = class extends WorkerMock { postMessage() { throw new Error('post failed'); } };
    await assert.rejects(compileC64(source), /post failed/);
    assert.equal(latest().terminations, 1);
    globalThis.Worker = class { constructor() { throw new Error('worker blocked'); } };
    await assert.rejects(compileC64(source), /worker blocked/);
  } finally { globalThis.Worker = original; }
});

test('actual production module Worker compiles and genuinely terminates under a test-only Node bridge', async () => {
  const original = globalThis.Worker, workers = [];
  class Bridge {
    constructor() {
      this.worker = new NodeWorker(new URL('./fixtures/c64-compiler-worker.mjs', import.meta.url));
      this.worker.on('message', data => this.onmessage?.({ data }));
      this.worker.on('error', error => this.onerror?.({ message: error.message, preventDefault() {} }));
      this.exited = new Promise(resolve => this.worker.on('exit', resolve));
      workers.push(this);
    }
    postMessage(data) { this.worker.postMessage(data); }
    terminate() { this.worker.terminate(); }
  }
  globalThis.Worker = Bridge;
  try {
    const result = await compileC64(source);
    assert.equal(result.binarySha256, binarySha256);
    await assert.rejects(compileC64(fixture('bad_opcode')), /main.asm:2: Error:/);
    const controller = new AbortController();
    const pending = compileC64(fixture('.repeat 10000000\n.byte 0\n.endrepeat'), { signal: controller.signal });
    setTimeout(() => controller.abort(), 100);
    await assert.rejects(pending, { name: 'AbortError' });
    await assert.rejects(compileC64(fixture('.repeat 10000000\n.byte 0\n.endrepeat'), { timeoutMs: 100 }), /timed out/);
    await Promise.all(workers.map(worker => worker.exited));
  } finally { globalThis.Worker = original; workers.forEach(worker => worker.terminate()); }
});


test('original Firefly Field builds as a real PRG and protects its custom character RAM', async () => {
  const sample = await readFile(new URL('../src/examples/firefly-field.asm', import.meta.url), 'utf8');
  const result = await build(sample);
  assert.deepEqual(result.diagnostics, []);
  assert.equal(result.sourceSha256, hash(sample));
  assert.ok(C64_LOAD_ADDRESS + result.program.length - 2 <= 0x2000);
  assert.deepEqual([...result.program.subarray(0, 14)], C64_PRG_PREFIX);
  assert.equal(result.program[14], 0x78); // Explicit SEI, not implicit startup initialization.
  await assert.rejects(build(sample.replace('ProgramEnd:', '.res $2000,0\nProgramEnd:')), /overlaps its custom character RAM/);
});


test('NES and C64 share runner mechanics without changing either target in one JavaScript realm', async () => {
  const { compileInWorker: compileNesInWorker } = await import('../src/compilers/cc65-core.mjs');
  const nesSource = await readFile(new URL('../src/examples/lantern-patrol.asm', import.meta.url), 'utf8');
  const [nes, c64] = await Promise.all([compileNesInWorker(nesSource, { wasmBinary }), build(source)]);
  assert.equal(nes.binarySha256, '9e931ddeb4913cd0b054441338399bcf902afded217804c9d89b851a81a215b1');
  assert.equal(c64.binarySha256, binarySha256);
  assert.deepEqual(nes.diagnostics, []);
  assert.deepEqual(c64.diagnostics, []);
});
