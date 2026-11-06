import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { compileInWorker, validateSource } from '../src/compilers/rgbds-core.mjs';
import { compileGameBoy } from '../src/compilers/browser-rgbds.js';
const root = new URL('../src/vendor/rgbds/', import.meta.url);
const wasmBinary = {};
for (const [name,file] of Object.entries({rgbasm:'rgbasm-DJFpVymF.wasm',rgblink:'rgblink-w5-xozLA.wasm',rgbfix:'rgbfix-CIGuq3nM.wasm'})) wasmBinary[name] = await readFile(new URL(file,root));
const source = await readFile(new URL('../src/examples/ghost-garden.asm', import.meta.url), 'utf8');
test('official WASM builds original Ghost Garden into a checksum-valid native cartridge', async () => {
  const result = await compileInWorker(source, {wasmBinary});
  assert.equal(result.program.length,32768); assert.equal(result.binarySha256,'747572a005f77ed5c8b4ba6c434921d3191189ef9b0fc6167e8ac33bf72afa57');
  let check=0; for(let i=0x134;i<=0x14c;i++) check=(check-result.program[i]-1)&255;
  assert.equal(result.program[0x14d],check); assert.equal(result.sourceSha256.length,64);
});
test('invalid source produces actual RGBDS diagnostics', async () => {
  await assert.rejects(compileInWorker('    invalid_instruction',{wasmBinary}), /invalid_instruction/);
});
test('source limits and foreign includes rejected', () => {
  assert.throws(()=>validateSource('x'.repeat(32769)),/32 KiB/); assert.throws(()=>validateSource('INCLUDE "x"'),/INCLUDE/);
});
test('worker result, cancellation, timeout and load error always terminate worker', async () => {
  const original=globalThis.Worker; let latest;
  class WorkerMock { constructor(){latest=this;} postMessage(){} terminate(){this.terminated=true;} }
  globalThis.Worker=WorkerMock;
  try {
    const success=compileGameBoy(source); latest.onmessage({data:{ok:true,result:{program:new Uint8Array(32768)}}}); await success; assert.ok(latest.terminated);
    const controller=new AbortController(); const cancelled=compileGameBoy(source,{signal:controller.signal}); controller.abort(); await assert.rejects(cancelled,{name:'AbortError'}); assert.ok(latest.terminated);
    const timed=compileGameBoy(source,{timeoutMs:100}); await assert.rejects(timed,/timed out/); assert.ok(latest.terminated);
    const failed=compileGameBoy(source); latest.onerror({preventDefault(){},message:'missing WASM'}); await assert.rejects(failed,/missing WASM/); assert.ok(latest.terminated);
    const before=latest; await assert.rejects(compileGameBoy(source,{signal:controller.signal}),{name:'AbortError'}); assert.equal(latest,before);
  } finally {globalThis.Worker=original;}
});
