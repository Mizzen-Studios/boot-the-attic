import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {compileInWorker} from '../src/compilers/rgbds-core.mjs';
import {boundRgbdsMemory, loadBoundedRgbdsWasm, limitRgbdsFilesystem, RGBDS_MAX_WASM_PAGES, RGBDS_MAX_FILE_BYTES, RGBDS_MAX_OUTPUT_BYTES} from '../src/compilers/rgbds-resources.mjs';

const names = {rgbasm:'rgbasm-DJFpVymF.wasm', rgblink:'rgblink-w5-xozLA.wasm', rgbfix:'rgbfix-CIGuq3nM.wasm'};
const wasmBinary = {};
for (const [name, file] of Object.entries(names)) wasmBinary[name] = new Uint8Array(await readFile(new URL('../src/vendor/rgbds/' + file, import.meta.url)));
function sections(bytes) {
  let at = 8;
  const read = () => { let value=0, shift=0, byte; do {byte=bytes[at++];value+=(byte&127)*2**shift;shift+=7;}while(byte&128);return value; };
  const result=[];
  while(at<bytes.length){const id=bytes[at++],size=read(),data=bytes.slice(at,at+size);at+=size;result.push({id,data});}
  return result;
}
test('all pinned RGBDS stages retain every non-memory section and get a 512 MiB hard maximum',async()=>{
  for(const [tool,original] of Object.entries(wasmBinary)){
    const before=original.slice(),bounded=await loadBoundedRgbdsWasm(tool,original);
    assert.deepEqual(original,before);
    const input=sections(original),output=sections(bounded);
    assert.deepEqual(output.filter(s=>s.id!==5),input.filter(s=>s.id!==5));
    const memory=output.find(s=>s.id===5).data;
    assert.deepEqual([...memory.slice(-2)],[0x80,0x40]); // unsigned LEB 8192 pages
    assert.equal(RGBDS_MAX_WASM_PAGES*65536,512*1024*1024);
    assert.equal(WebAssembly.validate(bounded),true);
  }
});
test('unknown, corrupt and malformed compiler assets are rejected',async()=>{
  await assert.rejects(loadBoundedRgbdsWasm('other',wasmBinary.rgbasm),/Unknown/);
  const corrupt=wasmBinary.rgbasm.slice();corrupt[20]^=1;
  await assert.rejects(loadBoundedRgbdsWasm('rgbasm',corrupt),/integrity/);
  for(const value of [new Uint8Array(),new Uint8Array(RGBDS_MAX_FILE_BYTES+1),new Uint8Array([0,97,115,109,1,0,0,0]),new Uint8Array([0,97,115,109,1,0,0,0,5,1,0])])assert.throws(()=>boundRgbdsMemory(value),/memory declaration/);
});
test('file and diagnostic limits precede writes, truncation and newline buffering',()=>{
  let writes=0,attrs=0;
  const fs={isFile:mode=>mode==='file',write(){writes++;},doSetAttr(){attrs++;}};
  limitRgbdsFilesystem(fs);
  const file={node:{mode:'file',usedBytes:RGBDS_MAX_FILE_BYTES},position:0,flags:0};
  fs.write(file,new Uint8Array(1),0,1,0);assert.equal(writes,1); // valid overwrite
  file.position=RGBDS_MAX_FILE_BYTES;
  assert.throws(()=>fs.write(file,new Uint8Array(1),0,1),/working-file/);assert.equal(writes,1);
  file.position=0;file.flags=1024;
  assert.throws(()=>fs.write(file,new Uint8Array(1),0,1,0),/working-file/);assert.equal(writes,1);
  assert.throws(()=>fs.doSetAttr(null,file.node,{size:RGBDS_MAX_FILE_BYTES+1}),/working-file/);assert.equal(attrs,0);
  fs.doSetAttr(null,file.node,{size:1});assert.equal(attrs,1);
  const tty={node:{mode:'tty'}};
  fs.write(tty,new Uint8Array(RGBDS_MAX_OUTPUT_BYTES),0,RGBDS_MAX_OUTPUT_BYTES);
  assert.throws(()=>fs.write(tty,new Uint8Array(1),0,1),/diagnostics/);assert.equal(writes,2);
});
test('far-bank ROM output is stopped before unbounded MEMFS allocation',async()=>{
  await assert.rejects(compileInWorker('SECTION "Huge", ROMX[$4000], BANK[65535]\ndb 0',{wasmBinary}),/working-file limit/);
});
test('PRINT without a newline cannot accumulate an unbounded JavaScript TTY array',async()=>{
  await assert.rejects(compileInWorker('REPT 100000\nPRINT "a"\nENDR',{wasmBinary}),/diagnostics exceed/);
});
test('earlier normal output cannot hide the actual resource or asset failure',async()=>{
  for(const [body,reason] of [
    ['REPT 100000\nPRINT "a"\nENDR',/diagnostics exceed/],
    ['SECTION "Huge", ROMX[$4000], BANK[65535]\ndb 0',/working-file limit/],
  ])await assert.rejects(compileInWorker('PRINTLN "normal assembly output"\n'+body,{wasmBinary}),error=>{
    assert.match(error.message,/normal assembly output/);assert.match(error.message,reason);
    assert.match(error.diagnostics.join('\n'),reason);return true;
  });
  const corrupt=wasmBinary.rgblink.slice();corrupt[20]^=1;
  await assert.rejects(compileInWorker('PRINTLN "normal assembly output"\nSECTION "Main", ROM0\n db 0',{wasmBinary:{...wasmBinary,rgblink:corrupt}}),error=>{
    assert.match(error.message,/normal assembly output/);assert.match(error.message,/integrity check failed/);
    assert.match(error.diagnostics.join('\n'),/integrity check failed/);return true;
  });
});
test('ordinary ROMX bank 1 source remains accepted without forcing tiny-ROM mode',async()=>{
  const result=await compileInWorker('SECTION "Header", ROM0[$100]\n nop\n jp $150\n ds $150-@,0\nSECTION "Entry", ROM0[$150]\n jr @\nSECTION "Other bank", ROMX[$4000], BANK[1]\n db 42',{wasmBinary});
  assert.equal(result.program.length,32768);assert.equal(result.program[0x4000],42);
});
