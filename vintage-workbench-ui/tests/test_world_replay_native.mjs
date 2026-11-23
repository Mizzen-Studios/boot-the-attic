import assert from 'node:assert/strict';
import test from 'node:test';
import {readFile} from 'node:fs/promises';
import vm from 'node:vm';
import {createWorldReplayAdapter, runWorldReplay} from '../src/world-replay-native.mjs';
import {captureWorldReplay, validateWorldReplay} from '../src/world-replay-contract.mjs';

const read=f=>readFile(new URL('../src/vendor/'+f,import.meta.url));
const cc=Object.fromEntries(await Promise.all(['ca65','ld65'].map(async name=>[name,await read('cc65/'+name+'.wasm')])));
const rgb=Object.fromEntries(await Promise.all(Object.entries({rgbasm:'rgbasm-DJFpVymF.wasm',rgblink:'rgblink-w5-xozLA.wasm',rgbfix:'rgbfix-CIGuq3nM.wasm'}).map(async ([name,file])=>[name,await read('rgbds/'+file)])));
const binjgb=await read('binjgb/binjgb.js');
const context=vm.createContext({console,WebAssembly,Uint8Array,Int8Array,Uint16Array,Int16Array,Uint32Array,Int32Array,Float32Array,Float64Array,ArrayBuffer,TextDecoder,TextEncoder,setTimeout,clearTimeout,performance,URL});
vm.runInContext(binjgb.toString(),context);
const assets={readAsset:async url=>new Uint8Array(await readFile(url)),atariWasm:await read('atari800/atari800.wasm'),
 gameboyOptions:{factory:context.Binjgb,wasmBinary:await read('binjgb/binjgb.wasm')}};
const build={
 nes:(await import('../src/compilers/cc65-core.mjs')).compileInWorker,
 gameboy:(await import('../src/compilers/rgbds-core.mjs')).compileInWorker,
 c64:(await import('../src/compilers/c64-compiler-core.mjs')).compileC64InWorker,
 atari:(await import('../src/compilers/atari800-compiler-core.mjs')).compileAtari800InWorker,
 atari2600:(await import('../src/compilers/atari2600-compiler-core.mjs')).compileAtari2600InWorker,
 spectrum:(await import('../src/compilers/spectrum-compiler-core.mjs')).compileSpectrumInWorker,
};
const tiles=Array(192).fill(0);tiles[16]=3;tiles[18]=1;tiles[33]=tiles[34]=2;
for(const target of Object.keys(build))test(target+': complete worker computation compares real RAM from the same generated build', {timeout:30000},async()=>{
 const captured=captureWorldReplay({target,world:{tiles,start:17},pixels:Array(64).fill(3),route:['down','right'],attempt:2,alternate:'up',cell:34});
 let builds=0;const events=[];
 const result=await runWorldReplay(captured,{onProgress:event=>events.push(event.stage),
  adapterFor:()=>createWorldReplayAdapter(target,captured.world,assets),
  compilerFor:()=>source=>{builds++;return build[target](source,{wasmBinary:target==='gameboy'?rgb:cc});}});
 const valid=validateWorldReplay(result,captured);
 assert.equal(builds,1);assert.deepEqual(events,['build','replay']);
 assert.deepEqual(valid.baseline.reading,{tile:0,position:34,remaining:0});
 assert.deepEqual(valid.alternate.reading,{tile:2,position:17,remaining:1});
 assert.throws(()=>validateWorldReplay({...result,alternate:{...result.alternate,reading:{...result.alternate.reading,tile:1}}},captured),/did not match/);
});
