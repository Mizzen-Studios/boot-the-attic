import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {Worker as NodeWorker} from 'node:worker_threads';
import {compileAtari2600InWorker,validateAtari2600Source} from '../src/compilers/atari2600-compiler-core.mjs';
import {compileAtari2600} from '../src/compilers/browser-atari2600-compiler.js';
const wasmBinary={};for(const n of ['ca65','ld65']) wasmBinary[n]=await readFile(new URL(`../src/vendor/cc65/${n}.wasm`,import.meta.url));
const build=source=>compileAtari2600InWorker(source,{wasmBinary});
const fixture=code=>`.segment "CODE"\nreset: ${code}\n.segment "VECTORS"\n.word reset,reset,reset\n`;
const source=fixture('sei\nloop: jmp loop');
const binarySha256=(await build(source)).binarySha256;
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
    const successful = compileAtari2600(source), worker = latest();
    assert.equal(worker.data.source, source);
    assert.equal(worker.options.type, 'module');
    assert.match(String(worker.url), /atari2600-compiler-worker.js$/);
    worker.onmessage({ data: { ok: true, result: { program: Uint8Array.of(1) } } });
    assert.deepEqual((await successful).program, Uint8Array.of(1));
    assert.equal(worker.terminations, 1);
    worker.onmessage({ data: { ok: false, error: 'late' } });
    assert.equal(worker.terminations, 1);
    const failed = compileAtari2600(source); latest().onmessage({ data: { ok: false, error: 'bad source', diagnostics: ['line 2'] } });
    await assert.rejects(failed, error => error.diagnostics[0] === 'line 2');
    assert.equal(latest().terminations, 1);
    const controller = new AbortController(), cancelled = compileAtari2600(source, { signal: controller.signal }); controller.abort();
    await assert.rejects(cancelled, { name: 'AbortError' });
    assert.equal(latest().terminations, 1);
    const count = workers.length;
    await assert.rejects(compileAtari2600(source, { signal: controller.signal }), { name: 'AbortError' });
    await assert.rejects(compileAtari2600(' '), /Enter Atari 2600/);
    await assert.rejects(compileAtari2600('x'.repeat(65537)), /64 KiB/);
    assert.equal(workers.length, count);
    const timeout = compileAtari2600(source, { timeoutMs: 100 }); await assert.rejects(timeout, /timed out/);
    assert.equal(latest().terminations, 1);
    const loading = compileAtari2600(source); latest().onerror({ preventDefault() {}, message: 'WASM missing' }); await assert.rejects(loading, /WASM missing/);
    assert.equal(latest().terminations, 1);
    const message = compileAtari2600(source); latest().onmessageerror(); await assert.rejects(message, /unreadable/);
    assert.equal(latest().terminations, 1);
    globalThis.Worker = class extends WorkerMock { postMessage() { throw new Error('post failed'); } };
    await assert.rejects(compileAtari2600(source), /post failed/);
    assert.equal(latest().terminations, 1);
    globalThis.Worker = class { constructor() { throw new Error('worker blocked'); } };
    await assert.rejects(compileAtari2600(source), /worker blocked/);
  } finally { globalThis.Worker = original; }
});

test('actual production module Worker compiles and genuinely terminates under a test-only Node bridge', async () => {
  const original = globalThis.Worker, workers = [];
  class Bridge {
    constructor() {
      this.worker = new NodeWorker(new URL('./fixtures/atari2600-compiler-worker.mjs', import.meta.url));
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
    const result = await compileAtari2600(source);
    assert.equal(result.binarySha256, binarySha256);
    await assert.rejects(compileAtari2600(fixture('bad_opcode')), /main.asm:2: Error:/);
    const controller = new AbortController();
    const pending = compileAtari2600(fixture('.repeat 10000000\n.byte 0\n.endrepeat'), { signal: controller.signal });
    setTimeout(() => controller.abort(), 100);
    await assert.rejects(pending, { name: 'AbortError' });
    await assert.rejects(compileAtari2600(fixture('.repeat 10000000\n.byte 0\n.endrepeat'), { timeoutMs: 100 }), /timed out/);
    await Promise.all(workers.map(worker => worker.exited));
  } finally { globalThis.Worker = original; workers.forEach(worker => worker.terminate()); }
});



test('full ca65 is deterministic and preserves original diagnostics and native size',async()=>{
 const s=await readFile(new URL('../src/examples/signal-garden.asm',import.meta.url),'utf8');
 const a=await build(s),b=await build(s),c=await build(s.replace('START_X = 64','START_X = 84'));
 assert.equal(a.program.length,4096);assert.equal(a.binarySha256,b.binarySha256);assert.notEqual(a.binarySha256,c.binarySha256);assert.notEqual(a.sourceSha256,c.sourceSha256);
 assert.deepEqual(a.diagnostics,[]);assert.match(a.compilerVersion,/ca65\/ld65/);
 await assert.rejects(build(fixture('bad_opcode')),/main.asm:2: Error:/);
 await assert.rejects(build(fixture('.res 4091,0')),/overflow|fit/i);
 await assert.rejects(build(fixture('rts').replace('.word reset,reset,reset','.word reset')),/VECTORS|vectors/);
 await assert.rejects(build(fixture('rts').replace('.word reset,reset,reset','.word $100,$100,$100')),/vectors/);
 // Native 6507 imports ignore IRQ/NMI, but source builds must keep all three
 // linker vectors strict even when their reset vector is valid.
 for(const vectors of ['$8000,reset,reset','reset,reset,$8000','reset,$1000,reset'])
  await assert.rejects(build(fixture('rts').replace('.word reset,reset,reset','.word '+vectors)),/Source vectors/);
});
test('bounded single-file input rejects includes, NUL and missing source',()=>{
 for(const s of ['', ' ', 'a'.repeat(65537), 'lda #0\0', '.include "x"', '.incbin "x"','.macpack longbranch']) assert.throws(()=>validateAtari2600Source(s));
 validateAtari2600Source('; .include ignored in comment\n.segment "CODE"\nlda #1');
});
