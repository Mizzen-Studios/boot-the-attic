import test from 'node:test';
import assert from 'node:assert/strict';
import {Worker} from 'node:worker_threads';
import {readFile} from 'node:fs/promises';
import {createBrowserC64Adapter} from '../src/emulators/browser-c64.js';
import {createC64Core} from '../src/emulators/c64-core.mjs';
import {compileC64InWorker} from '../src/compilers/c64-compiler-core.mjs';

const wasmBinary=Object.fromEntries(await Promise.all(['ca65','ld65'].map(async tool=>[tool,new Uint8Array(await readFile(new URL('../src/vendor/cc65/'+tool+'.wasm',import.meta.url)))])));
const source='.segment "CODE"\n sei\n lda #5\n sta $c000\n inc $c000\nLoop: jmp Loop\n';
const {program,debugInfo}=await compileC64InWorker(source,{wasmBinary});
const [sei,lda,sta,inc,loop]=debugInfo.locations.map(row=>row[0]);
function workerFactory(){
 const url=new URL('../src/emulators/browser-c64-worker.js',import.meta.url);
 const init=`import {parentPort} from 'node:worker_threads';import fs from 'node:fs/promises';
 globalThis.fetch=async url=>{if(new URL(url).protocol!=='file:')throw Error('Unexpected network');const raw=await fs.readFile(url);return new Response(raw);};
 globalThis.self={postMessage:(data,transfer)=>parentPort.postMessage(data,transfer)};await import(${JSON.stringify(url.href)});
 parentPort.on('message',data=>self.onmessage({data}));`;
 const thread=new Worker(new URL('data:text/javascript,'+encodeURIComponent(init)));
 const worker={postMessage:(message,transfer)=>thread.postMessage(message,transfer),terminate:()=>thread.terminate()};
 thread.on('message',data=>worker.onmessage?.({data}));thread.on('error',error=>worker.onerror?.({message:error.message}));
 return worker;
}
test('C64 source debugging stops at the first opcode and steps real WASM through the browser Worker',async()=>{
 let tick=null,observe=()=>{};
 const adapter=createBrowserC64Adapter({workerFactory,requestFrame(fn){tick=fn;return 1;},cancelFrame(){tick=null;},
  createCanvas:()=>({getContext:()=>({createImageData:(w,h)=>({data:new Uint8ClampedArray(w*h*4)}),putImageData(){}})}),
  onStatus:state=>observe(state),
 });
 const when=(action,condition)=>new Promise((resolve,reject)=>{
  const timeout=setTimeout(()=>reject(new Error('Missed state '+JSON.stringify(adapter.status))),2500);
  observe=state=>{if(condition(state)||state.state==='error'){clearTimeout(timeout);observe=()=>{};state.state==='error'?reject(new Error(state.error)):resolve(state);}};
  action();
 });
 try{
  await adapter.start({program,debug:true});
  assert.equal(adapter.status.state,'paused');
  assert.equal(adapter.status.debug.pc,sei);
  assert.equal(adapter.status.stateSupported,false);
  await assert.rejects(adapter.captureState());
  const step=()=>when(()=>assert.equal(adapter.debugCommand('step',0xc000),true),s=>!s.debugBusy&&s.debug?.reason==='step');
  assert.equal((await step()).debug.pc,lda);
  const load=await step();assert.equal(load.debug.pc,sta);assert.equal(load.debug.a,5);
  const store=await step();assert.equal(store.debug.pc,inc);assert.equal(store.debug.bytes[0],5);
  assert.equal(adapter.setDebugBreakpoints([loop]),true);
  adapter.pause(false);
  const hit=await when(()=>tick(20),s=>s.debug?.reason==='breakpoint');
  assert.equal(hit.debug.pc,loop);assert.equal(hit.debug.bytes[0],6);
  assert.equal((await step()).debug.pc,loop);
  adapter.setDebugBreakpoints([]);adapter.pause(false);
  const drained=await when(()=>{tick(40);adapter.pause();assert.equal(adapter.status.debugBusy,true);},s=>s.state==='paused'&&!s.debugBusy);
  assert.ok(drained.frames>=1 && drained.debug.atInstruction);
 }finally{await adapter.stop();}
});
test('debug clock frame/audio parity is unchanged by briefly stopping and stepping',async()=>{
 const readAsset=async url=>new Uint8Array(await readFile(url));
 const a=await createC64Core(program,{debug:true,readAsset}),b=await createC64Core(program,{debug:true,readAsset});
 try{
  const stop=a.frame(1,[inc],0xc000);assert.equal(stop.debug.pc,inc);
  assert.equal(a.debugCommand('step',0xc000).debug.pc,loop);
  assert.deepEqual(a.frame(1),b.frame(1));
  assert.deepEqual(a.frame(2),b.frame(2));
 }finally{a.dispose();b.dispose();}
});
