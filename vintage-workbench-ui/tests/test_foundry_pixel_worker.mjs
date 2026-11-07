// Actual unchanged browser worker and production compiler/runtime modules, hosted
// in worker_threads with file-only fetch/importScripts shims. Not browser/CSP QA.
import test from 'node:test';
import assert from 'node:assert/strict';
import {Worker} from 'node:worker_threads';
import {createHash} from 'node:crypto';
import {createFoundryPixels} from '../src/sprite-foundry-core.mjs';
const entry=new URL('../src/foundry-pixel-worker.js',import.meta.url).href;
const sha=value=>createHash('sha256').update(value).digest('hex');
const shim=String.raw`
const {parentPort,workerData}=require('node:worker_threads');
const fs=require('node:fs'),vm=require('node:vm');
const requests=[];
globalThis.self=globalThis;
self.location={href:workerData.entry};
function local(input){const url=new URL(input,self.location.href);const root=new URL('./',self.location.href).href;if(url.protocol!=='file:'||!url.href.startsWith(root))throw Error('Nonlocal asset blocked: '+url);return url;}
globalThis.fetch=async input=>{
 const url=local(input);requests.push({kind:'fetch',url:url.href});
 if(workerData.mode==='missing'&&url.href.endsWith('ghost-garden.asm'))return new Response('',{status:404});
 let bytes=fs.readFileSync(url);
 if(workerData.mode==='corrupt'&&url.href.endsWith('binjgb.wasm')){bytes=Buffer.from(bytes);bytes[10]^=1;}
 return new Response(bytes,{headers:{'Content-Type':url.href.endsWith('.wasm')?'application/wasm':'text/plain'}});
};
globalThis.importScripts=(...paths)=>{for(const path of paths){const url=local(path);requests.push({kind:'importScripts',url:url.href});vm.runInThisContext(fs.readFileSync(url,'utf8'),{filename:url.href});}};
self.postMessage=(data,transfer=[])=>{
 const lengths=transfer.map(b=>b.byteLength);
 parentPort.postMessage(data,transfer);
 if(Object.hasOwn(data,'ok'))parentPort.postMessage({audit:{requests,lengths,detached:transfer.map(b=>b.byteLength)}});
};
(async()=>{await import(workerData.entry);parentPort.on('message',data=>self.onmessage({data}));parentPort.postMessage({ready:true});})().catch(error=>{throw error;});
`;
async function start(mode){
 const worker=new Worker(shim,{eval:true,workerData:{entry,mode}}),messages=[];
 let notify;
 worker.on('message',data=>{messages.push(data);notify?.();});
 let failure;worker.on('error',error=>{failure=error;notify?.();});
 const until=async predicate=>{
  const deadline=Date.now()+60000;
  while(!predicate()){
   if(failure)throw failure;if(Date.now()>deadline)throw Error('Worker transport timed out.');
   await new Promise(resolve=>{const timer=setTimeout(resolve,100);notify=()=>{clearTimeout(timer);resolve();};});
  }
 };
 await until(()=>messages.some(m=>m.ready));
 return {worker,messages,until};
}
test('actual worker loads only local engines, compiles and replays, transfers results, ignores second request',{timeout:90000},async()=>{
 const {worker,messages,until}=await start();
 try {
  const pixels=createFoundryPixels();worker.postMessage(pixels);worker.postMessage(Array(64).fill(0));
  await until(()=>messages.some(m=>m.audit));
  const responses=messages.filter(m=>Object.hasOwn(m,'ok'));assert.equal(responses.length,1);assert.equal(responses[0].ok,true,responses[0].error);
  const result=responses[0].result;
  assert.deepEqual(result.pixels,pixels);assert.equal(result.version,'foundry-pixels-v1');assert.equal(result.drawingHash,sha(new Uint8Array(pixels)));
  assert.deepEqual(messages.filter(m=>m.progress).map(m=>m.progress),['gameboy','nes'].flatMap(target=>['compile','replay','verified'].map(stage=>({target,stage}))));
  assert.deepEqual(result.targets.map(t=>t.target),['gameboy','nes']);
  for(const t of result.targets){
   for(const key of ['program','frame','tileBytes'])assert.ok(t[key] instanceof Uint8Array,key);
   assert.equal(t.sourceHash,sha(t.source));assert.equal(t.nativeHash,sha(t.program));assert.equal(t.frameHash,sha(t.frame));
   assert.equal(t.blankFrameHash,t.blankFrameSha256);assert.match(t.blankFrameHash,/^[0-9a-f]{64}$/);
   assert.equal(t.calibrationFrameHash,t.calibrationFrameSha256);assert.match(t.calibrationFrameHash,/^[0-9a-f]{64}$/);
   assert.equal(t.expectedFrameHash,t.frameHash);assert.equal(t.verifiedCellCount,64);assert.ok(t.changedPixels>0&&t.changedPixels<=64);
   assert.equal(t.frame.length,t.width*t.height*4);assert.deepEqual(t.tileBytes,t.program.slice(t.tileOffset,t.tileOffset+16));
   assert.equal(t.sourceEndLine,t.sourceStartLine+1);assert.ok(t.compilerVersion&&t.runtimeVersion);
  }
  assert.match(result.targets[0].runtimeSha256,/^[0-9a-f]{64}$/);
  const audit=messages.find(m=>m.audit).audit;
  assert.deepEqual(audit.lengths,[32768,160*144*4,16,40976,256*240*4,16]);assert.deepEqual(audit.detached,Array(6).fill(0));
  for(const suffix of ['ghost-garden.asm','lantern-patrol.asm','binjgb.js','binjgb.wasm','rgbasm-DJFpVymF.wasm','rgblink-w5-xozLA.wasm','rgbfix-CIGuq3nM.wasm','ca65.wasm','ld65.wasm'])assert.ok(audit.requests.some(r=>r.url.endsWith(suffix)),suffix);
  assert.ok(audit.requests.every(r=>r.url.startsWith(new URL('../src/',import.meta.url).href)));
  worker.postMessage(pixels);await new Promise(resolve=>setTimeout(resolve,50));assert.equal(messages.filter(m=>Object.hasOwn(m,'ok')).length,1);
 }finally{await worker.terminate();}
});
for(const mode of ['corrupt','missing','invalid'])test('actual worker fails closed: '+mode,{timeout:30000},async()=>{
 const {worker,messages,until}=await start(mode);
 try{
  worker.postMessage(mode==='invalid'?[1,2,3]:createFoundryPixels());await until(()=>messages.some(m=>m.audit));
  const terminal=messages.find(m=>Object.hasOwn(m,'ok'));assert.equal(terminal.ok,false);assert.equal(terminal.result,undefined);
  assert.match(terminal.error,mode==='corrupt'?/fingerprint/:mode==='missing'?/could not load/:/exactly 64/);
  assert.equal(messages.filter(m=>m.progress).length,0);assert.deepEqual(messages.find(m=>m.audit).audit.lengths,[]);
 }finally{await worker.terminate();}
});
