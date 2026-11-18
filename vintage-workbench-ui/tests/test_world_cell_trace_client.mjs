// Explicit fake Worker transport/lifecycle. Successful result uses a real local
// compiler/JSNES trace; these tests do not claim browser Worker/CSP acceptance.
import test from 'node:test';
import assert from 'node:assert/strict';
import {runWorldCellTrace} from '../src/world-cell-trace-client.mjs';
import {proveWorldRoute} from '../src/world-native-proof.mjs';
import {traceWorldCell} from '../src/world-cell-trace.mjs';
import {generateWorldSource} from '../src/world-foundry-core.mjs';
import {compileDebugFixture} from './test_world_cell_helpers.mjs';
let saved;
async function fixture(){return saved??=(async()=>{
  const tiles=Array(192).fill(0);tiles[18]=2;tiles[19]=3;const input={world:{tiles,start:17},pixels:Array(64).fill(1),route:['right','right']};
  const built=await compileDebugFixture(generateWorldSource('nes',input.pixels,input.world).source),proof=await proveWorldRoute(input,{compile:async()=>built});
  const request={input,cellIndex:18,reference:Object.fromEntries(['inputSha256','sourceSha256','binarySha256','frameSha256'].map(k=>[k,proof[k]]))};
  return {proof,raw:await traceWorldCell(request,{compile:async()=>built})};
})();}
class FakeWorker{
  constructor(){this.terminated=0;this.messages=[];}
  postMessage(...args){this.messages.push(args);}
  terminate(){this.terminated++;}
  send(data){return this.onmessage({data});}
}
async function pending(options={}){const f=await fixture(),worker=new FakeWorker();return {...f,worker,promise:runWorldCellTrace(f.proof,18,{createWorker:()=>worker,...options})};}

test('client captures one immutable request, does not transfer prior proof buffers, and validates success',{timeout:30000},async()=>{
  const f=await fixture(),proof=structuredClone(f.proof),worker=new FakeWorker(),progress=[],promise=runWorldCellTrace(proof,18,{createWorker:()=>worker,onProgress:p=>progress.push(p)});
  assert.equal(worker.messages.length,1);assert.equal(worker.messages[0].length,1);const sent=worker.messages[0][0];
  assert.deepEqual(Object.keys(sent),['input','cellIndex','reference']);assert.ok(Object.isFrozen(sent.input.world.tiles));
  proof.world.tiles[18]=0;proof.pixels.fill(2);proof.route[0]='left';proof.binarySha256='0'.repeat(64);
  assert.equal(sent.input.world.tiles[18],2);assert.equal(sent.input.pixels[0],1);assert.equal(sent.input.route[0],'right');assert.equal(sent.reference.binarySha256,f.proof.binarySha256);
  for(const stage of ['compile','replay','complete'])await worker.send({progress:{stage,step:stage==='compile'?0:2,total:2}});
  assert.deepEqual(progress.map(p=>p.stage),['compile','replay','complete']);await worker.send({ok:true,result:f.raw});const result=await promise;
  assert.equal(result.checkpoints.at(-1).observedValue,0);assert.ok(worker.terminated>=1);assert.equal(proof.program.byteLength,40976);assert.equal(proof.frame.byteLength,245760);
});

test('proof eligibility and cell bounds fail before constructing a Worker',async()=>{
  const f=await fixture();
  for(const mutate of [p=>{p.status='mismatch';},p=>{p.target='c64';},p=>{p.version=2;},p=>{p.format='other';},p=>{p.frameSha256='bad';}]){
    const proof=structuredClone(f.proof);mutate(proof);let created=0;await assert.rejects(runWorldCellTrace(proof,18,{createWorker:()=>{created++;return new FakeWorker();}}));assert.equal(created,0);
  }
  let created=0;await assert.rejects(runWorldCellTrace(f.proof,192,{createWorker:()=>{created++;return new FakeWorker();}}));assert.equal(created,0);
});

test('pre-abort starts no Worker; active abort terminates and ignores late progress/results',async()=>{
  const f=await fixture(),early=new AbortController();early.abort();let created=0;await assert.rejects(runWorldCellTrace(f.proof,18,{signal:early.signal,createWorker:()=>{created++;return new FakeWorker();}}),{name:'AbortError'});assert.equal(created,0);
  const controller=new AbortController();let progress=0;const e=await pending({signal:controller.signal,onProgress:()=>progress++}),check=assert.rejects(e.promise,{name:'AbortError'});
  controller.abort();await check;await e.worker.send({progress:{stage:'replay',step:1,total:2}});await e.worker.send({ok:true,result:e.raw});assert.equal(progress,0);assert.equal(e.worker.terminated,1);
});

test('abort while successful payload is still being validated prevents resolution',async()=>{
  const controller=new AbortController(),e=await pending({signal:controller.signal}),check=assert.rejects(e.promise,{name:'AbortError'});
  const receiving=e.worker.send({ok:true,result:e.raw});controller.abort();await receiving;await check;assert.ok(e.worker.terminated>=1);
});

test('duplicate results and late progress cannot replace first validation',async()=>{
  let progress=0;const e=await pending({onProgress:()=>progress++}),receiving=e.worker.send({ok:true,result:e.raw});
  await e.worker.send({ok:false,error:'late failure'});await e.worker.send({progress:{stage:'compile',step:0,total:2}});await receiving;
  assert.equal((await e.promise).checkpoints.length,3);assert.equal(progress,0);await e.worker.send({ok:false,error:'after completion'});assert.equal(progress,0);
});

for(const [name,dispatch]of [
  ['empty message',w=>w.send(undefined)],['empty envelope',w=>w.send({})],['nonboolean success',w=>w.send({ok:'true',result:{}})],
  ['missing success result',w=>w.send({ok:true})],['explicit Worker failure',w=>w.send({ok:false,error:'compile unavailable'})],
  ['invalid progress stage',w=>w.send({progress:{stage:'predicted',step:0,total:2}})],['negative progress',w=>w.send({progress:{stage:'replay',step:-1,total:2}})],
  ['fractional progress',w=>w.send({progress:{stage:'replay',step:0.5,total:2}})],['out-of-range progress',w=>w.send({progress:{stage:'replay',step:3,total:2}})],
  ['wrong total',w=>w.send({progress:{stage:'compile',step:0,total:3}})],['string progress',w=>w.send({progress:{stage:'replay',step:'1',total:2}})],
  ['message decoding failure',w=>w.onmessageerror()],['Worker load failure',w=>w.onerror({message:'load failure',preventDefault(){}})],
])test('client fails closed on '+name,async()=>{const e=await pending(),check=assert.rejects(e.promise);await dispatch(e.worker);await check;assert.ok(e.worker.terminated>=1);});

test('successful envelope with corrupted selected-independent byte is rejected',async()=>{
  const e=await pending(),raw=structuredClone(e.raw);raw.mapSnapshots[0][191]^=1;const check=assert.rejects(e.promise,/snapshot differs/);await e.worker.send({ok:true,result:raw});await check;
});

test('progress callback exception and callback-triggered abort both clean up',async()=>{
  const e=await pending({onProgress(){throw Error('consumer progress failure');}}),check=assert.rejects(e.promise,/consumer progress failure/);
  await e.worker.send({progress:{stage:'compile',step:0,total:2}});await check;assert.equal(e.worker.terminated,1);
  const controller=new AbortController(),a=await pending({signal:controller.signal,onProgress(){controller.abort();}}),aborted=assert.rejects(a.promise,{name:'AbortError'});
  await a.worker.send({progress:{stage:'compile',step:0,total:2}});await aborted;assert.equal(a.worker.terminated,1);
});

test('construction and postMessage exceptions reject without leaving a running Worker',async()=>{
  const f=await fixture();await assert.rejects(runWorldCellTrace(f.proof,18,{createWorker(){throw Error('construction failed');}}),/construction failed/);
  const worker=new FakeWorker();worker.postMessage=()=>{throw Error('post failed');};await assert.rejects(runWorldCellTrace(f.proof,18,{createWorker:()=>worker}),/post failed/);assert.equal(worker.terminated,1);
});

test('timeout terminates and late valid results cannot resurrect the operation',async()=>{
  const e=await pending({timeoutMs:1});await assert.rejects(e.promise,/timed out.*source and live game are unchanged/);assert.equal(e.worker.terminated,1);
  await e.worker.send({ok:true,result:e.raw});assert.equal(e.worker.terminated,1);
});

test('Worker error message is bounded and its default is clear',async()=>{
  const e=await pending(),check=assert.rejects(e.promise,error=>error.message.length===512);await e.worker.send({ok:false,error:'x'.repeat(2000)});await check;
  const a=await pending(),fallback=assert.rejects(a.promise,/Native cell trace failed/);await a.worker.send({ok:false,error:{untrusted:true}});await fallback;
});

test('factory cancellation never posts proof work after abort',async()=>{
 const controller=new AbortController(),worker=new FakeWorker();
 await assert.rejects(runWorldCellTrace((await fixture()).proof,18,{signal:controller.signal,createWorker:()=>{controller.abort();return worker;}}),{name:'AbortError'});
 assert.equal(worker.terminated,1);
 assert.equal(worker.messages.length,0);
});
