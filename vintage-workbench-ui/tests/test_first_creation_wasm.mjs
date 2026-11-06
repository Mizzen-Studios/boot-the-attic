// Real RGBDS + binjgb wired into guide evidence. No browser/WebGL claims.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import vm from 'node:vm';
import { compileInWorker } from '../src/compilers/rgbds-core.mjs';
import { createBrowserGameBoyAdapter } from '../src/emulators/browser-gameboy.js';
import { createFirstCreationState, startXToken } from '../src/first-creation-state.mjs';
const hash = value => createHash('sha256').update(value).digest('hex');
const vendor = new URL('../src/vendor/', import.meta.url), wasmBinary = {};
for (const [name,file] of Object.entries({rgbasm:'rgbasm-DJFpVymF.wasm',rgblink:'rgblink-w5-xozLA.wasm',rgbfix:'rgbfix-CIGuq3nM.wasm'})) wasmBinary[name] = await readFile(new URL('rgbds/'+file,vendor));
const wrapper = await readFile(new URL('binjgb/binjgb.js',vendor),'utf8'), emulatorWasm = await readFile(new URL('binjgb/binjgb.wasm',vendor));
const source = await readFile(new URL('../src/examples/ghost-garden.asm',import.meta.url),'utf8');
function player(model, build, epoch) {
 const context = vm.createContext({console,WebAssembly,Uint8Array,Int8Array,Uint16Array,Int16Array,Uint32Array,Int32Array,Float32Array,Float64Array,ArrayBuffer,TextDecoder,TextEncoder,setTimeout,clearTimeout,performance,URL});
 vm.runInContext(wrapper,context);
 let callback, pixels, time=0;
 const event = type => model.observe(type,{machineId:'gameboy',build,epoch});
 const adapter = createBrowserGameBoyAdapter({runtimeFactory:options=>context.Binjgb({...options,wasmBinary:emulatorWasm}),
  requestFrame:cb=>{callback=cb;return 1;},cancelFrame:()=>{callback=null;},onFrame:()=>event('frame'),
  createCanvas:()=>({getContext:()=>({createImageData:()=>({data:new Uint8ClampedArray(92160)}),putImageData:image=>{pixels=image.data.slice();}})})});
 return {adapter, async start(){await adapter.start({program:build.program});event('started');},
  step(n=60){for(let i=0;i<n;i++){assert.ok(callback);const cb=callback;callback=null;cb(time);time+=1000/60;}},get pixels(){return pixels;}};
}
test('real guide journey compiles START_X edit, moves sprite 16 pixels, reimports edited bytes and replays identical frame',async()=>{
 const model=createFirstCreationState();model.observe('sample',{machineId:'gameboy',source});model.start();
 const token=startXToken(source),variant=source.slice(0,token.start)+'96'+source.slice(token.end);
 const original={...await compileInWorker(source,{wasmBinary}),source,kind:'compiled'};
 const first=player(model,original,1);let initial;
 try {await first.start();first.step();initial=first.pixels.slice();assert.equal(model.snapshot({machineId:'gameboy',source,build:original}).step,2);}finally{await first.adapter.stop();}
 const edited={...await compileInWorker(variant,{wasmBinary}),source:variant,kind:'compiled'};
 assert.notEqual(edited.binarySha256,original.binarySha256);
 const second=player(model,edited,2);let moved;
 try {await second.start();second.step();moved=second.pixels.slice();}finally{await second.adapter.stop();}
 const changes=[];
 for(let y=0;y<144;y++)for(let x=0;x<160;x++){const i=(y*160+x)*4;if(initial[i]!==moved[i])changes.push([x,y]);}
 assert.ok(changes.length>0 && changes.length<=128);
 assert.ok(changes.every(([x,y])=>y>=56&&y<64&&((x>=72&&x<80)||(x>=88&&x<96))),'Only the old and new sprite bounds changed');
 for(let y=56;y<64;y++)for(let x=72;x<80;x++)assert.deepEqual(initial.slice((y*160+x)*4,(y*160+x)*4+4),moved.slice((y*160+x+16)*4,(y*160+x+16)*4+4),'Sprite moved exactly 16 pixels');
 const state=build=>model.snapshot({machineId:'gameboy',source:variant,build});
 assert.equal(state(edited).step,4);model.observe('inspect',{machineId:'gameboy',build:edited});
 const download=new Blob([edited.program]);model.observe('export',{machineId:'gameboy',build:edited});
 const bytes=new Uint8Array(await download.arrayBuffer());assert.equal(hash(bytes),edited.binarySha256);
 const imported={kind:'imported',source:null,program:bytes,binarySha256:hash(bytes)};
 model.observe('import',{machineId:'gameboy',build:imported});assert.equal(state(imported).step,7);
 const replay=player(model,imported,3);let replayFrame;
 try {await replay.start();replay.step();replayFrame=hash(replay.pixels);assert.equal(replayFrame,hash(moved));assert.equal(state(imported).step,8);}finally{await replay.adapter.stop();}
 const evidence={scope:'Node real RGBDS + binjgb + guide model. No browser, WebGL, download-dialog, mobile or physical-device acceptance claim.',originalSourceSha256:original.sourceSha256,originalCartridgeSha256:original.binarySha256,editedSourceSha256:edited.sourceSha256,editedCartridgeSha256:edited.binarySha256,cartridgeBytes:bytes.length,changedPixels:changes.length,startXChange:{from:80,to:96,verifiedHorizontalPixels:16},editedFrameSha256:hash(moved),reimportedFrameSha256:replayFrame,stepsVerified:8};
 if(process.env.FIRST_CREATION_WRITE_EVIDENCE==='1'){const dir=new URL('../artifacts/first-creation/',import.meta.url);await mkdir(dir,{recursive:true});await writeFile(new URL('wasm-evidence.json',dir),JSON.stringify(evidence,null,2)+'\n');}
 console.log(JSON.stringify(evidence,null,2));
});
