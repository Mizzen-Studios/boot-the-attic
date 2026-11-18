// Worker lifecycle protocol tests. Result fixture is independently compiled and replayed.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {runWorldNativeProof} from '../src/world-native-proof-client.mjs';
import {proveWorldRoute} from '../src/world-native-proof.mjs';
import {createFoundryPixels} from '../src/sprite-foundry-core.mjs';
import {compileInWorker} from '../src/compilers/cc65-core.mjs';
const wasmBinary=Object.fromEntries(await Promise.all(['ca65','ld65'].map(async k=>[k,await readFile(new URL('../src/vendor/cc65/'+k+'.wasm',import.meta.url))])));
const input=()=>{const tiles=Array(192).fill(0);tiles[18]=2;tiles[19]=3;return {world:{tiles,start:17},pixels:createFoundryPixels(),route:['right','right']};};
let saved;async function proof(){return saved??=await proveWorldRoute(input(),{compile:s=>compileInWorker(s,{wasmBinary})});}
class FakeWorker{constructor(){this.terminated=0;}postMessage(value){this.input=value;}terminate(){this.terminated++;}send(data){return this.onmessage({data});}}
test('client sends a captured input once, validates actual result and terminates Worker',{timeout:30000},async()=>{
  const fixture=input(),worker=new FakeWorker(),pending=runWorldNativeProof(fixture,{createWorker:()=>worker});fixture.route[0]='left';fixture.pixels.fill(3);assert.deepEqual(worker.input.route,['right','right']);
  await worker.send({ok:true,result:await proof()});const result=await pending;assert.equal(result.status,'matched');assert.equal(result.observations.at(-1).observed.won,1);assert.ok(worker.terminated>=1);
});
test('pre-abort constructs no Worker; active abort rejects and ignores late result',async()=>{
  const controller=new AbortController();controller.abort();let created=false;
  await assert.rejects(runWorldNativeProof(input(),{signal:controller.signal,createWorker:()=>{created=true;return new FakeWorker();}}),{name:'AbortError'});assert.equal(created,false);
  const active=new AbortController(),worker=new FakeWorker(),pending=runWorldNativeProof(input(),{signal:active.signal,createWorker:()=>worker});active.abort();await assert.rejects(pending,{name:'AbortError'});await worker.send({ok:true,result:await proof()});assert.ok(worker.terminated>=1);
});
test('malformed results, worker errors and invalid progress fail closed',async()=>{
  for(const dispatch of [async w=>{const result=structuredClone(await proof());result.program[90]^=1;return w.send({ok:true,result});},w=>w.send({progress:{stage:'replay',step:99,total:2}}),w=>w.onerror({message:'Worker unavailable',preventDefault(){}}),w=>w.onmessageerror(),w=>w.send({ok:false,error:'Compile failed'})]){
    const worker=new FakeWorker(),pending=runWorldNativeProof(input(),{createWorker:()=>worker});const check=assert.rejects(pending);await dispatch(worker);await check;assert.ok(worker.terminated>=1);
  }
});
test('progress callback errors terminate and no-result timeout rejects',async()=>{
  const worker=new FakeWorker(),pending=runWorldNativeProof(input(),{createWorker:()=>worker,onProgress(){throw Error('progress error');}});const check=assert.rejects(pending,/progress error/);await worker.send({progress:{stage:'compile',step:0,total:2}});await check;
  const timed=new FakeWorker();await assert.rejects(runWorldNativeProof(input(),{createWorker:()=>timed,timeoutMs:100}),/timed out/);assert.ok(timed.terminated>=1);
});

test('factory cancellation never posts proof work after abort',async()=>{
 const controller=new AbortController(),worker=new FakeWorker();
 await assert.rejects(runWorldNativeProof(input(),{signal:controller.signal,createWorker:()=>{controller.abort();return worker;}}),{name:'AbortError'});
 assert.equal(worker.terminated,1);
 assert.equal(worker.input,undefined);
});
