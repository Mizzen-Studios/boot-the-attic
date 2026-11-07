// Actual RGBDS/ca65 WASM and production binjgb/JSNES CPU/video execution.
// Node-hosted canvas capture is not browser, Worker/CSP or hardware acceptance.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import vm from 'node:vm';
import {createFoundryPixels} from '../src/sprite-foundry-core.mjs';
import {compileInWorker as compileGameBoy} from '../src/compilers/rgbds-core.mjs';
import {compileInWorker as compileNes} from '../src/compilers/cc65-core.mjs';
import {proveFoundryPixels} from '../src/foundry-pixel-proof.mjs';
import {parseRGBDSSymbols} from '../src/compilers/rgbds-symbols.mjs';
import {createNesCore} from '../src/emulators/nes-core.mjs';
const read = path => readFile(new URL(path, import.meta.url));
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const rgbWasm = Object.fromEntries(await Promise.all(Object.entries({rgbasm: 'rgbasm-DJFpVymF.wasm', rgblink: 'rgblink-w5-xozLA.wasm', rgbfix: 'rgbfix-CIGuq3nM.wasm'}).map(async ([tool, name]) => [tool, await read('../src/vendor/rgbds/' + name)])));
const ccWasm = Object.fromEntries(await Promise.all(['ca65', 'ld65'].map(async name => [name, await read('../src/vendor/cc65/' + name + '.wasm')])));
const gbWrapper = (await read('../src/vendor/binjgb/binjgb.js')).toString(), gbWasm = await read('../src/vendor/binjgb/binjgb.wasm');
const templates={gameboy:(await read('../src/examples/ghost-garden.asm')).toString(),nes:(await read('../src/examples/lantern-patrol.asm')).toString()};
const runtimeFactory=async()=>{
 const context=vm.createContext({console,WebAssembly,Uint8Array,Int8Array,Uint16Array,Int16Array,Uint32Array,Int32Array,Float32Array,Float64Array,ArrayBuffer,TextDecoder,TextEncoder,setTimeout,clearTimeout,performance,URL});
 vm.runInContext(gbWrapper,context);return context.Binjgb({wasmBinary:gbWasm,print(){},printErr(){}});
};
const compile={gameboy:source=>compileGameBoy(source,{wasmBinary:rgbWasm}),nes:source=>compileNes(source,{wasmBinary:ccWasm})};
const options={templates,compile,runtimeFactory};
for(const [name,art] of [
 ['spark',createFoundryPixels('spark')],
 ['scattered',Array.from({length:64},(_,i)=>((i*i+3*i+Math.floor(i/8))%7)%4)],
 ['edges',Array.from({length:64},(_,i)=>i<8||i>=56||i%8===0||i%8===7?(i+Math.floor(i/8))%4:i===19?3:0)],
 ['blank',Array(64).fill(0)],
])test('production native proof: '+name,{timeout:90000},async()=>{
 const original=art.slice(), pending=proveFoundryPixels(art,options);art.fill(3);
 const result=await pending;assert.deepEqual(result.pixels,original);
 assert.equal(result.targets.length,2);
 for(const t of result.targets){
  assert.equal(t.verifiedCellCount,64);assert.equal(t.frameHash,sha(t.frame));
  assert.equal(t.frameHash,t.expectedFrameSha256);assert.equal(t.nativeHash,sha(t.program));assert.equal(t.sourceHash,sha(t.source));
  assert.deepEqual(t.program.slice(t.tileOffset,t.tileOffset+16),t.tileBytes);
  assert.equal(t.sourceEndLine,t.sourceStartLine+1);
  assert.ok(t.changedPixels<=64);assert.equal(t.changedPixels===0,name==='blank');
 }
});
test('fails closed on compiler corruption and invalid symbols',async()=>{
 for(const mode of ['bytes','symbols','hash','outside'])await assert.rejects(proveFoundryPixels(createFoundryPixels(),{...options,compile:{...compile,gameboy:async source=>{
  const build=await compile.gameboy(source);
  if(mode==='bytes'){const offset=parseRGBDSSymbols(build.debugInfo.symbols).symbols.TileData.address;build.program[offset]^=1;build.binarySha256=sha(build.program);}
  if(mode==='outside'&&source.includes('DB $00,$00,$00,$00,$00,$00,$00,$00')){build.program[100]^=1;build.binarySha256=sha(build.program);}
  if(mode==='symbols')build.debugInfo.symbols='bad';
  if(mode==='hash')build.sourceSha256='bad';return build;
 }}}));
});
test('fails closed when runtime changes a pixel outside the drawing',async()=>{
 await assert.rejects(proveFoundryPixels(createFoundryPixels(),{...options,nesFactory:program=>{
  const core=createNesCore(program);let n=0;
  return {...core,frame(){const frame=core.frame();if(++n===60)frame.rgba[0]=program[32816];return frame;}};
 }}),/full-frame/);
});

test('template tampering rejected before any compiler invocation',async()=>{
 let calls=0;await assert.rejects(proveFoundryPixels(createFoundryPixels(),{...options,templates:{...templates,gameboy:templates.gameboy+'\n'},compile:{gameboy(){calls++;}}}),/template/);assert.equal(calls,0);
});
test('cancellation after first compile prevents further compiles or replay',async()=>{
 const abort=new AbortController();let count=0,runtimes=0;
 await assert.rejects(proveFoundryPixels(createFoundryPixels(),{...options,signal:abort.signal,runtimeFactory(){runtimes++;},compile:{...compile,gameboy:async source=>{count++;const build=await compile.gameboy(source);abort.abort();return build;}}}),{name:'AbortError'});
 assert.equal(count,1);assert.equal(runtimes,0);
});
