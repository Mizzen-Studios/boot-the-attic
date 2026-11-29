// Native CPU/video/compiler checks under Node; not browser or physical-device acceptance.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {Worker} from 'node:worker_threads';
import vm from 'node:vm';
import {GAME_LIBRARY} from '../src/game-library-catalog.mjs';
import {createLibraryProject,verifyLibrarySource} from '../src/game-library-core.mjs';
import {prepareWorkspaceBuild} from '../src/workspace-source.mjs';
import {compileInWorker as rgbds} from '../src/compilers/rgbds-core.mjs';
import {compileInWorker as nes} from '../src/compilers/cc65-core.mjs';
import {compileC64InWorker as c64} from '../src/compilers/c64-compiler-core.mjs';
import {compileAtari800InWorker as atari} from '../src/compilers/atari800-compiler-core.mjs';
import {compileAtari2600InWorker as atari2600} from '../src/compilers/atari2600-compiler-core.mjs';
import {compileSpectrumInWorker as spectrum} from '../src/compilers/spectrum-compiler-core.mjs';
import {createBrowserGameBoyAdapter} from '../src/emulators/browser-gameboy.js';
import {createNesCore} from '../src/emulators/nes-core.mjs';
import {createC64Core} from '../src/emulators/c64-core.mjs';
import {createAtari800Machine} from '../src/emulators/atari800-machine.mjs';
import {createAtari2600Core} from '../src/emulators/atari2600-core.mjs';
import {createSpectrumCore} from '../src/emulators/spectrum-core.mjs';
import {createBrowserNasmCompiler} from './fixtures/legacy-dos-nasm.mjs';
import {createBrowserDosAdapter} from '../src/emulators/browser-dos.js';
const read=p=>readFile(new URL(p,import.meta.url)),hash=x=>createHash('sha256').update(x).digest('hex');
const cc=Object.fromEntries(await Promise.all(['ca65','ld65'].map(async n=>[n,await read('../src/vendor/cc65/'+n+'.wasm')])));
const rgb=Object.fromEntries(await Promise.all(Object.entries({rgbasm:'rgbasm-DJFpVymF.wasm',rgblink:'rgblink-w5-xozLA.wasm',rgbfix:'rgbfix-CIGuq3nM.wasm'}).map(async([n,p])=>[n,await read('../src/vendor/rgbds/'+p)])));
const atariWasm=await read('../src/vendor/atari800/atari800.wasm'),gbWasm=await read('../src/vendor/binjgb/binjgb.wasm'),gbWrapper=(await read('../src/vendor/binjgb/binjgb.js')).toString();
async function gb(program){const context=vm.createContext({console,WebAssembly,Uint8Array,Int8Array,Uint16Array,Int16Array,Uint32Array,Int32Array,Float32Array,Float64Array,ArrayBuffer,TextDecoder,TextEncoder,setTimeout,clearTimeout,performance,URL});vm.runInContext(gbWrapper,context);let callback,rgba,time=0;const adapter=createBrowserGameBoyAdapter({runtimeFactory:o=>context.Binjgb({...o,wasmBinary:gbWasm}),requestFrame:fn=>{callback=fn;return 1;},cancelFrame:()=>callback=null,createCanvas:()=>({getContext:()=>({createImageData:()=>({data:new Uint8ClampedArray(92160)}),putImageData:im=>rgba=im.data.slice()})})});await adapter.start({program});return {frame(){callback(time);time+=1000/60;return {rgba};},key:(...a)=>adapter.key(...a),releaseKeys:()=>{for(const key of ['ArrowUp','ArrowDown','ArrowLeft','ArrowRight','KeyZ','KeyX','Enter','ShiftRight'])adapter.key(key,false);},dispose:()=>adapter.stop()};}
const compilers={gameboy:s=>rgbds(s,{wasmBinary:rgb}),nes:s=>nes(s,{wasmBinary:cc}),c64:s=>c64(s,{wasmBinary:cc}),atari:s=>atari(s,{wasmBinary:cc}),atari2600:s=>atari2600(s,{wasmBinary:cc}),spectrum};
const cores={gameboy:gb,nes:createNesCore,c64:p=>createC64Core(p,{readAsset:readFile}),atari:p=>createAtari800Machine(p,{wasmBinary:atariWasm}),atari2600:createAtari2600Core,spectrum:createSpectrumCore};
const frames=(core,n=60)=>{let f;for(let i=0;i<n;i++)f=core.frame();return f.rgba;},evidence=[];
for(const item of GAME_LIBRARY.filter(x=>x.rightsStatus==='project-original'&&x.machineId!=='dos'))test(item.id+': catalog copy builds, responds and visibly remixes',{timeout:90000},async()=>{
 const source=(await read('../src/'+item.sourcePath.slice(2))).toString();await verifyLibrarySource(item.id,source);const input=prepareWorkspaceBuild(createLibraryProject(item.id,source),'main.asm');assert.equal(input.source,source);const build=await compilers[item.machineId](input.source),core=await cores[item.machineId](build.program);
 try{const initial=frames(core);assert.equal(hash(frames(core,10)),hash(initial),'matched idle control remains stable');core.key('ArrowRight',true);const moved=frames(core,10);core.releaseKeys();assert.notEqual(hash(moved),hash(initial),'actual input changes pixels');const edited=source.replace(item.change.fromText,item.change.toText);assert.notEqual(edited,source);const rebuilt=await compilers[item.machineId](edited),remix=await cores[item.machineId](rebuilt.program);
  try{const changed=frames(remix);assert.notEqual(hash(rebuilt.program),hash(build.program));assert.notEqual(hash(changed),hash(initial),'documented source edit changes native framebuffer');evidence.push({id:item.id,sourceSha256:hash(source),nativeSha256:hash(build.program),initialFrameSha256:hash(initial),inputFrameSha256:hash(moved),editedSourceSha256:hash(edited),editedNativeSha256:hash(rebuilt.program),editedFrameSha256:hash(changed)});}finally{await remix.dispose();}
 }finally{await core.dispose();}
});
for(const item of GAME_LIBRARY.filter(x=>x.rightsStatus==='project-original'&&x.machineId==='dos'))test(item.id+': exact NASM source executes in real FreeDOS/v86',{timeout:180000},async()=>{
 const workers=[],createWorker=script=>{const worker=new Worker(new URL('./fixtures/library-v86-node-worker.mjs',import.meta.url),{workerData:{script:String(script)}});workers.push(worker);const bridge={postMessage:(...a)=>worker.postMessage(...a),terminate:()=>worker.terminate()};worker.on('message',data=>bridge.onmessage?.({data}));worker.on('error',e=>bridge.onerror?.(e));return bridge;};
 const fetchAsset=async name=>new Uint8Array(await read('../src/vendor/'+name)),compiler=createBrowserNasmCompiler({createWorker,fetchAsset,fetchFile:async name=>new Uint8Array(await read('./fixtures/private-legacy-nasm/'+name))});let output='',pixels=null,count=0;
 const adapter=createBrowserDosAdapter({createWorker,fetchAsset,onOutput:s=>output+=s,onFrame:()=>count++,createCanvas:()=>({getContext:()=>({createImageData:(w,h)=>({data:new Uint8ClampedArray(w*h*4)}),putImageData:im=>pixels=im.data.slice()})})});const wait=ms=>new Promise(r=>setTimeout(r,ms));
 try{const source=(await read('../src/'+item.sourcePath.slice(2))).toString();await verifyLibrarySource(item.id,source);const input=prepareWorkspaceBuild(createLibraryProject(item.id,source),'main.asm'),build=await compiler.compile(input.source);await adapter.start({program:build.program});for(let i=0;i<500&&(count<5||item.kind==='example'&&!output.includes('BROWSER-BUILT DOS'));i++)await wait(20);assert.ok(count>=5);await wait(500);const initial=hash(pixels);
 if(item.kind==='example'){assert.match(output,/BROWSER-BUILT DOS/);adapter.key('ShiftLeft',true);adapter.key('KeyA',true);await wait(40);adapter.key('KeyA',false);adapter.key('ShiftLeft',false);for(let i=0;i<500&&!output.includes('0x41');i++)await wait(20);assert.match(output,/0x41/);}else{adapter.key('ArrowRight',true);await wait(150);adapter.key('ArrowRight',false);await wait(500);assert.notEqual(hash(pixels),initial);}
 const edited=source.replace(item.change.fromText,item.change.toText),rebuilt=await compiler.compile(edited);assert.notEqual(hash(build.program),hash(rebuilt.program));await adapter.stop();count=0;pixels=null;output='';await adapter.start({program:rebuilt.program});for(let i=0;i<500&&count<5;i++)await wait(20);await wait(500);assert.ok(pixels);assert.notEqual(hash(pixels),initial);if(item.kind==='example')assert.match(output,/MY LIBRARY REMIX/);
 evidence.push({id:item.id,sourceSha256:hash(source),nativeSha256:hash(build.program),editedNativeSha256:hash(rebuilt.program),editedFrameSha256:hash(pixels),scope:'Real NASM/FreeDOS/v86; DOS input is smoke evidence, not timed gameplay completion.'});
 }finally{await adapter.dispose();compiler.dispose();await Promise.all(workers.map(w=>w.terminate()));}
});
test.after(async()=>{const dir=new URL('../artifacts/game-library/originals/',import.meta.url);await mkdir(dir,{recursive:true});await writeFile(new URL('native-evidence.json',dir),JSON.stringify({scope:'Fresh tests on retained Nov9 baseline and reconstructed library. Node native evidence, not aa275776/browser acceptance.',results:evidence},null,2)+'\n');});
