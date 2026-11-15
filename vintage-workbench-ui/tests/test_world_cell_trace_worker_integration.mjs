// Actual unchanged production cell Worker + bundled compiler + JSNES under
// node:worker_threads. Existing file-only asset shim replaces HTTP fetch; this
// establishes real structured-clone/transfer transport, NOT browser/CSP acceptance.
import test from 'node:test';
import assert from 'node:assert/strict';
import {Worker} from 'node:worker_threads';
import {runWorldCellTrace} from '../src/world-cell-trace-client.mjs';
import {validateWorldCellTrace} from '../src/world-cell-trace-result.mjs';
import {proveWorldRoute} from '../src/world-native-proof.mjs';
import {generateWorldSource} from '../src/world-foundry-core.mjs';
import {compileDebugFixture} from './test_world_cell_helpers.mjs';

const entry=new URL('../src/world-cell-trace-worker.js',import.meta.url).href;
const host=new URL('./helpers/world-native-worker-host.mjs',import.meta.url);
let saved;
async function fixture(){return saved??=(async()=>{
  const tiles=Array(192).fill(0);tiles[18]=2;tiles[19]=3;const input={world:{tiles,start:17},pixels:Array(64).fill(1),route:['right','right']};
  const built=await compileDebugFixture(generateWorldSource('nes',input.pixels,input.world).source),proof=await proveWorldRoute(input,{compile:async()=>built});
  return {proof,request:{input,cellIndex:18,reference:Object.fromEntries(['inputSha256','sourceSha256','binarySha256','frameSha256'].map(k=>[k,proof[k]]))}};
})();}

async function start(t,mode){
  const worker=new Worker(host,{workerData:{entry,mode}}),messages=[];let failure,notify;
  t.after(()=>worker.terminate());worker.on('message',data=>{messages.push(data);notify?.();});worker.on('error',error=>{failure=error;notify?.();});
  async function until(predicate){const deadline=Date.now()+15000;while(!predicate()){
    if(failure)throw failure;if(Date.now()>deadline)throw Error('Production cell Worker timed out in Node host.');
    await new Promise(resolve=>{const timer=setTimeout(resolve,25);notify=()=>{clearTimeout(timer);resolve();};});
  }}
  await until(()=>messages.some(m=>m.ready));return {worker,messages,until};
}

test('[REAL WORKER] production trace transfers every copied snapshot and handles exactly one request',{timeout:30000},async t=>{
  const f=await fixture(),e=await start(t);e.worker.postMessage(f.request);e.worker.postMessage(f.request);await e.until(()=>e.messages.some(m=>m.audit));
  const terminal=e.messages.filter(m=>Object.hasOwn(m,'ok'));assert.equal(terminal.length,1);assert.equal(terminal[0].ok,true,terminal[0].error);
  const raw=terminal[0].result,summary=await validateWorldCellTrace(raw,f.request);assert.deepEqual(summary.checkpoints.map(p=>[p.frame,p.observedValue]),[[60,2],[68,0],[76,0]]);
  const audit=e.messages.find(m=>m.audit).audit;assert.deepEqual(audit.lengths,[40976,245760,192,192,192]);assert.deepEqual(audit.detached,[0,0,0,0,0]);
  assert.equal(new Set(raw.mapSnapshots.map(bytes=>bytes.buffer)).size,3);assert.equal(raw.proof.program.byteLength,40976);assert.equal(f.proof.program.byteLength,40976);
  assert.deepEqual(audit.requests.map(url=>new URL(url).pathname.split('/').at(-1)).sort(),['ca65.wasm','ld65.wasm']);
  assert.ok(audit.requests.every(url=>url.startsWith(new URL('../src/',import.meta.url).href)));
  e.worker.postMessage(f.request);await new Promise(resolve=>setTimeout(resolve,30));assert.equal(e.messages.filter(m=>Object.hasOwn(m,'ok')).length,1);
});

for(const mode of ['missing','corrupt','invalid','stale'])test('[REAL WORKER] '+mode+' fails without any transfer or predicted result',{timeout:30000},async t=>{
  const f=await fixture(),request=structuredClone(f.request),e=await start(t,mode);if(mode==='invalid')request.cellIndex=192;if(mode==='stale')request.reference.inputSha256='0'.repeat(64);
  e.worker.postMessage(request);await e.until(()=>e.messages.some(m=>m.audit));const terminal=e.messages.find(m=>Object.hasOwn(m,'ok'));
  assert.equal(terminal.ok,false);assert.equal(Object.hasOwn(terminal,'result'),false);assert.equal(typeof terminal.error,'string');assert.ok(terminal.error.length<=512);
  const audit=e.messages.find(m=>m.audit).audit;assert.deepEqual(audit.lengths,[]);assert.deepEqual(audit.detached,[]);
  if(mode==='invalid'||mode==='stale')assert.deepEqual(audit.requests,[]);
});

class ClientWorker{
  constructor(){
    this.terminated=0;this.worker=new Worker(host,{workerData:{entry}});this.ready=new Promise(resolve=>this.markReady=resolve);
    this.exit=new Promise(resolve=>this.worker.once('exit',resolve));
    this.worker.on('message',data=>{if(data.ready){this.markReady();return;}if(data.audit)return;this.onmessage?.({data});});
    this.worker.on('error',error=>this.onerror?.({message:error.message,preventDefault(){}}));
    this.worker.on('messageerror',()=>this.onmessageerror?.());
  }
  postMessage(request){this.ready.then(()=>{if(!this.terminated)this.worker.postMessage(request);});}
  terminate(){this.terminated++;return this.worker.terminate();}
}

test('[REAL WORKER] actual client and production Worker complete through cloned/transferred data',{timeout:30000},async t=>{
  const f=await fixture(),worker=new ClientWorker(),progress=[];t.after(()=>worker.terminate());
  const summary=await runWorldCellTrace(f.proof,18,{createWorker:()=>worker,onProgress:p=>progress.push(p),timeoutMs:15000});
  assert.equal(summary.checkpoints[0].observedValue,2);assert.equal(summary.checkpoints.at(-1).observedValue,0);assert.equal(summary.identities.binarySha256,f.proof.binarySha256);
  assert.ok(progress.some(p=>p.stage==='compile'));assert.ok(progress.some(p=>p.stage==='replay'));assert.ok(progress.some(p=>p.stage==='complete'));assert.ok(worker.terminated>=1);await worker.exit;
});

test('[REAL WORKER] client cancellation during actual compile/replay terminates isolated worker',{timeout:30000},async t=>{
  const f=await fixture(),worker=new ClientWorker(),controller=new AbortController();let cancelled=false;t.after(()=>worker.terminate());
  await assert.rejects(runWorldCellTrace(f.proof,18,{signal:controller.signal,createWorker:()=>worker,timeoutMs:15000,onProgress:p=>{if(p.stage==='replay'){cancelled=true;controller.abort();}}}),{name:'AbortError'});
  assert.equal(cancelled,true);assert.ok(worker.terminated>=1);await worker.exit;assert.equal(f.proof.program.byteLength,40976);
});
