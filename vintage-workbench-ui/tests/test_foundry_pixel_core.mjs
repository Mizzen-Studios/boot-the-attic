import test from 'node:test';
import assert from 'node:assert/strict';
import {runFoundryPixelProof} from '../src/foundry-pixel-client.mjs';
import {proveFoundryPixels} from '../src/foundry-pixel-proof.mjs';
const drawing=()=>Array.from({length:64},(_,i)=>(i+Math.floor(i/8))%4);
function worker(){return {terminated:0,terminate(){this.terminated++;},postMessage(value){this.sent=value;}};}
test('strict validation rejects sparse, accessor, extra, inherited and non-integer pixels before spawning',async()=>{
 const hole=drawing();delete hole[0];const getter=drawing();Object.defineProperty(getter,'0',{enumerable:true,get(){throw Error('must not invoke');}});
 const extra=drawing();extra.tag=true;const inherited=drawing();Object.setPrototypeOf(inherited,{});
 for(const art of [hole,getter,extra,inherited,Array(64).fill('1'),Array(64).fill(4),Array(64).fill(-1),Array(64).fill(1.1),new Uint8Array(63),null]) {
  let spawned=false;await assert.rejects(runFoundryPixelProof(art,{createWorker(){spawned=true;}}));assert.equal(spawned,false);
  await assert.rejects(proveFoundryPixels(art));
 }
});
test('capture is immutable before posting; progress does not finish; success terminates once',async()=>{
 const w=worker(),art=drawing(),original=art.slice(),progress=[];
 const promise=runFoundryPixelProof(art,{createWorker:()=>w,onProgress:p=>progress.push(p)});art.fill(3);
 assert.deepEqual(w.sent,original);w.onmessage({data:{progress:{target:'gameboy',stage:'compile'}}});assert.equal(w.terminated,0);
 const result={version:'test'};w.onmessage({data:{ok:true,result}});assert.equal(await promise,result);assert.equal(w.terminated,1);assert.equal(progress.length,1);
 w.onmessage({data:{ok:false,error:'late'}});assert.equal(w.terminated,1);
});
test('cancel before spawn and during work terminates, late completion ignored',async()=>{
 const early=new AbortController();early.abort();let spawned=false;
 await assert.rejects(runFoundryPixelProof(drawing(),{signal:early.signal,createWorker(){spawned=true;}}),{name:'AbortError'});assert.equal(spawned,false);
 const signal=new AbortController(),w=worker();const pending=runFoundryPixelProof(drawing(),{signal:signal.signal,createWorker:()=>w});signal.abort();
 await assert.rejects(pending,{name:'AbortError'});assert.equal(w.terminated,1);w.onmessage({data:{ok:true,result:{}}});assert.equal(w.terminated,1);
 await assert.rejects(proveFoundryPixels(drawing(),{signal:early.signal}),{name:'AbortError'});
});
test('hard timeout terminates unresponsive worker',async()=>{
 const w=worker();await assert.rejects(runFoundryPixelProof(drawing(),{createWorker:()=>w,timeoutMs:100}),/timed out/);assert.equal(w.terminated,1);
});
test('worker errors, unreadable results and throwing progress terminate',async()=>{
 for(const mode of ['error','messageerror','failure','progress']){
  const w=worker(),p=runFoundryPixelProof(drawing(),{createWorker:()=>w,onProgress(){throw Error('progress failure');}});
  if(mode==='error')w.onerror({message:'error'});if(mode==='messageerror')w.onmessageerror();
  if(mode==='failure')w.onmessage({data:{ok:false,error:'failure'}});if(mode==='progress')w.onmessage({data:{progress:{}}});
  await assert.rejects(p);assert.equal(w.terminated,1);
 }
});
