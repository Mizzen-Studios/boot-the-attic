// Native WASM integration evidence, not browser visual QA.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import vm from 'node:vm';
import {compileInWorker} from '../src/compilers/rgbds-core.mjs';
import {createBrowserGameBoyAdapter} from '../src/emulators/browser-gameboy.js';
const hash=data=>createHash('sha256').update(data).digest('hex');
const vendor=new URL('../src/vendor/',import.meta.url), wasmBinary={};
for(const [name,file] of Object.entries({rgbasm:'rgbasm-DJFpVymF.wasm',rgblink:'rgblink-w5-xozLA.wasm',rgbfix:'rgbfix-CIGuq3nM.wasm'})) wasmBinary[name]=await readFile(new URL('rgbds/'+file,vendor));
const wrapper=await readFile(new URL('binjgb/binjgb.js',vendor),'utf8');
const emulatorWasm=await readFile(new URL('binjgb/binjgb.wasm',vendor));
const source=await readFile(new URL('../src/examples/ghost-garden.asm',import.meta.url),'utf8');
function player() {
  const context=vm.createContext({console,WebAssembly,Uint8Array,Int8Array,Uint16Array,Int16Array,Uint32Array,Int32Array,Float32Array,Float64Array,ArrayBuffer,TextDecoder,TextEncoder,setTimeout,clearTimeout,performance,URL});
  vm.runInContext(wrapper,context);
  let callback, pixels, time=0;
  const adapter=createBrowserGameBoyAdapter({runtimeFactory:options=>context.Binjgb({...options,wasmBinary:emulatorWasm}),requestFrame:cb=>{callback=cb;return 1;},cancelFrame:()=>{callback=null;},createCanvas:()=>({getContext:()=>({createImageData:()=>({data:new Uint8ClampedArray(92160)}),putImageData:image=>{pixels=image.data.slice();}})})});
  return {adapter,step(n=60){for(let i=0;i<n;i++){assert.ok(callback);const cb=callback;callback=null;cb(time);time+=1000/60;}},get pixels(){return pixels;}};
}
function difference(a,b) {let count=0;for(let i=0;i<a.length;i+=4)if(a[i]!==b[i]||a[i+1]!==b[i+1]||a[i+2]!==b[i+2])count++;return count;}
test('real compile → cartridge → directional sprite movement → palette → export/reimport source edit',async()=>{
  const original=await compileInWorker(source,{wasmBinary});const p=player();
  try {
    await p.adapter.start({program:original.program});p.step();const initial=p.pixels.slice();
    p.adapter.key('ArrowRight',true);p.step(12);p.adapter.key('ArrowRight',false);p.step(2);
    const moved=p.pixels.slice();const movedPixels=difference(initial,moved);
    assert.ok(movedPixels>0 && movedPixels<=128,`Directional sprite change: ${movedPixels} pixels`);
    p.adapter.key('KeyZ',true);p.step(2);p.adapter.key('KeyZ',false);p.step(2);const palette=p.pixels.slice();
    assert.ok(difference(moved,palette)>20000,'A changes the background palette across the screen');
    p.adapter.pause(true);assert.equal(p.adapter.key('ArrowRight',true),false);p.adapter.pause(false);p.step(650);
    assert.equal(p.adapter.status.state,'running','Input history recycling remains safe');
    const exportedROM=new Blob([original.program],{type:'application/octet-stream'});
    const importedROM=new Uint8Array(await exportedROM.arrayBuffer());
    assert.equal(hash(importedROM),original.binarySha256);
    await p.adapter.stop();
    const reopened=player();
    try {
      await reopened.adapter.start({program:importedROM});reopened.step();
      assert.equal(hash(reopened.pixels),hash(initial),'Exported ROM restarts identically in a fresh core');
    } finally {await reopened.adapter.stop();}
    const edited=source.replace(/DEF START_X\s+EQU 80/, 'DEF START_X           EQU 96');assert.notEqual(edited,source);
    // Match the Game Boy page's plain .asm Blob export and file.text() import.
    const exported=new Blob([edited],{type:'text/plain'});const reimported=await exported.text();
    assert.equal(reimported,edited);
    const variant=await compileInWorker(reimported,{wasmBinary});
    assert.notEqual(variant.sourceSha256,original.sourceSha256);assert.notEqual(variant.binarySha256,original.binarySha256);
    await p.adapter.start({program:variant.program});p.step();const variantPixels=p.pixels.slice();
    assert.ok(difference(initial,variantPixels)>0 && difference(initial,variantPixels)<=128);
    const evidence={evidence:'Node real RGBDS + binjgb WASM; no browser claim',sourceSha256:original.sourceSha256,romSha256:original.binarySha256,frameSha256:hash(initial),movedFrameSha256:hash(moved),movedPixels,paletteFrameSha256:hash(palette),editedSourceSha256:variant.sourceSha256,editedRomSha256:variant.binarySha256,editedFrameSha256:hash(variantPixels)};
    if(process.env.GAMEBOY_WRITE_EVIDENCE==='1') {
      const dir=new URL('../artifacts/browser-gameboy/',import.meta.url);await mkdir(dir,{recursive:true});
      await writeFile(new URL('e2e.json',dir),JSON.stringify(evidence,null,2)+'\n');
      await writeFile(new URL('ghost-garden.gb',dir),original.program);
      for(const [name,frame] of Object.entries({initial,moved,palette,edited:variantPixels}))await writeFile(new URL(name+'.rgba',dir),frame);
    }
    console.log(JSON.stringify(evidence,null,2));
  } finally {await p.adapter.stop();}
});
