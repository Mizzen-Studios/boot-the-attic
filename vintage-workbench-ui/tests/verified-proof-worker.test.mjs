import test from 'node:test';
import assert from 'node:assert/strict';
import {runVerifiedProofWorker} from '../src/verified-proof-worker.mjs';
const messages={cancelled:'Cancelled.',failed:'Failed.',loadFailed:'Load failed.',unreadable:'Unreadable.',timedOut:'Timed out.'};
const deferred=()=>{let resolve,reject;const promise=new Promise((a,b)=>{resolve=a;reject=b;});return {promise,resolve,reject};};
class Worker {sent=0;terminated=0;postMessage(){this.sent++;}terminate(){this.terminated++;}send(data){return this.onmessage({data});}}
function setup(extra={}){const worker=new Worker();return {worker,promise:runVerifiedProofWorker({messages,prepare:()=>({snapshot:true}),createWorker:()=>worker,validateProgress(){},validateResult:async x=>x,...extra})};}
test('abort during factory creation terminates owned worker without posting',async()=>{
 const controller=new AbortController(),worker=new Worker();
 await assert.rejects(runVerifiedProofWorker({messages,prepare:()=>({}),createWorker(){controller.abort();return worker;},signal:controller.signal,validateResult:x=>x}),{name:'AbortError'});
 assert.equal(worker.sent,0);assert.equal(worker.terminated,1);
});
test('abort during verification ignores late success and terminates exactly once',async()=>{
 const controller=new AbortController(),validation=deferred();let validations=0,progress=0;
 const {worker,promise}=setup({signal:controller.signal,validateResult(){validations++;return validation.promise;},onProgress(){progress++;}});
 const rejected=assert.rejects(promise,{name:'AbortError'}),delivery=worker.send({ok:true,result:1});
 assert.equal(worker.terminated,1);await worker.send({progress:{}});await worker.send({ok:true,result:2});controller.abort();await rejected;
 validation.resolve(1);await delivery;assert.equal(validations,1);assert.equal(progress,0);assert.equal(worker.terminated,1);
});
test('deadline covers asynchronous verification, not just worker execution',async()=>{
 const validation=deferred(),{worker,promise}=setup({timeoutMs:100,validateResult:()=>validation.promise});
 const rejected=assert.rejects(promise,/Timed out/),delivery=worker.send({ok:true,result:1});await rejected;validation.resolve(1);await delivery;assert.equal(worker.terminated,1);
});
test('late verification rejection is consumed after cancellation',async()=>{
 const controller=new AbortController(),validation=deferred(),{worker,promise}=setup({signal:controller.signal,validateResult:()=>validation.promise});
 const rejected=assert.rejects(promise,{name:'AbortError'}),delivery=worker.send({ok:true,result:1});controller.abort();await rejected;validation.reject(Error('late'));await delivery;
});
test('termination failure rejects promptly instead of leaving verification pending',async()=>{
 let validated=false;const {worker,promise}=setup({validateResult(){validated=true;}});worker.terminate=()=>{throw Error('termination failed');};
 const rejected=assert.rejects(promise,/termination failed/);await worker.send({ok:true,result:1});await rejected;assert.equal(validated,false);
});
test('callback exceptions, including falsy thrown values, reject and release worker',async()=>{
 const {worker,promise}=setup({onProgress(){throw null;}});const outcome=promise.then(()=>({resolved:true}),error=>({error}));await worker.send({progress:{stage:'compile'}});assert.deepEqual(await outcome,{error:null});assert.equal(worker.terminated,1);
});
test('only validator-returned progress and result cross the consumer boundary',async()=>{
 const reported=[];
 const {worker,promise}=setup({prepare:()=>({token:'snapshot'}),
  validateProgress(raw,request){assert.equal(request.token,'snapshot');return {stage:raw.stage};},
  onProgress:p=>reported.push(p),
  validateResult(raw,request){assert.equal(request.token,'snapshot');return {verified:raw.value};}});
 await worker.send({progress:{stage:'compile',untrusted:'discard'}});
 await worker.send({ok:true,result:{value:7,untrusted:'discard'}});
 assert.deepEqual(reported,[{stage:'compile'}]);assert.deepEqual(await promise,{verified:7});assert.equal(worker.terminated,1);
});
test('malformed envelopes and rejected validation never resolve a proof',async()=>{
 for(const data of [null,7,{}, {ok:'true',result:1}, {ok:false,error:42},{ok:true,result:null}]){
  const {worker,promise}=setup({validateResult(value){if(value===null)throw Error('Invalid proof.');return value;}});
  const rejected=assert.rejects(promise);await worker.send(data);await rejected;assert.equal(worker.terminated,1);
 }
});
test('invalid progress rejects once and late messages cannot reach validators',async()=>{
 let results=0,progress=0;const {worker,promise}=setup({validateProgress(){throw Error('Invalid progress.');},validateResult(){results++;},onProgress(){progress++;}});
 const rejected=assert.rejects(promise,/Invalid progress/);await worker.send({progress:{}});await rejected;
 await worker.send({ok:true,result:1});await worker.send({progress:{stage:'compile'}});
 assert.equal(progress,0);assert.equal(results,0);assert.equal(worker.terminated,1);
});
