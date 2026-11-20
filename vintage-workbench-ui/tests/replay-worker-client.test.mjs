import {test} from 'node:test';
import assert from 'node:assert/strict';
import {runReplayWorker,replayTimeout} from '../src/replay-worker-client.mjs';
import {runGhostByteProof} from '../src/ghost-byte-client.mjs';
import {runCoordinateTransferProof} from '../src/coordinate-transfer-client.mjs';
const messages={cancelled:'cancelled',failed:'failed',loadFailed:'load',unreadable:'unreadable',timedOut:'timeout'};
function worker(){return {terminated:0,sent:[],postMessage(...args){this.sent.push(args);},terminate(){this.terminated++;}};}
function options(w,extra={}){return {createWorker:()=>w,prepare:()=>({payload:'request',transfer:[]}),messages,...extra};}
test('one reply settles; later messages and abort cannot terminate twice',async()=>{
 const w=worker(),c=new AbortController(),p=runReplayWorker(options(w,{signal:c.signal}));
 w.onmessage({data:{ok:true,result:'done'}});assert.equal(await p,'done');
 w.onmessage({data:{ok:false,error:'late'}});c.abort();assert.equal(w.terminated,1);
});
test('abort listener removed after success and failure',async()=>{
 for(const success of [true,false]){
  const w=worker(),c=new AbortController();let added=0,removed=0;
  const signal={get aborted(){return c.signal.aborted;},addEventListener(...args){added++;c.signal.addEventListener(...args);},removeEventListener(...args){removed++;c.signal.removeEventListener(...args);}};
  const p=runReplayWorker(options(w,{signal}));w.onmessage({data:{ok:success,result:'done'}});
  if(success)await p;else await assert.rejects(p,/failed/);
  assert.equal(added,1);assert.equal(removed,1);
 }
});
test('pre-abort and prepare-time abort do not create a worker',async()=>{
 for(const pre of [true,false]){
  const c=new AbortController();if(pre)c.abort();
  await assert.rejects(runReplayWorker({messages,signal:c.signal,prepare:()=>{c.abort();return{payload:null,transfer:[]};},createWorker:()=>{assert.fail('must not create');}}),{name:'AbortError'});
 }
});
test('abort during worker creation acquires and terminates worker but never posts',async()=>{
 const w=worker(),c=new AbortController();
 await assert.rejects(runReplayWorker(options(w,{signal:c.signal,createWorker:()=>{c.abort();return w;}})),{name:'AbortError'});
 assert.equal(w.terminated,1);assert.equal(w.sent.length,0);
});
test('prepare, constructor and post failure reject without leaking owned worker',async()=>{
 const w=worker();
 await assert.rejects(runReplayWorker(options(w,{prepare:()=>{throw Error('prepare');}})),/prepare/);assert.equal(w.terminated,0);
 await assert.rejects(runReplayWorker(options(w,{createWorker:()=>{throw Error('constructor');}})),/constructor/);
 w.postMessage=()=>{throw Error('post');};await assert.rejects(runReplayWorker(options(w)),/post/);assert.equal(w.terminated,1);
});
test('error, unreadable reply and timeout terminate independently owned workers',async()=>{
 for(const kind of ['error','unreadable','timeout']){
  const w=worker(),p=runReplayWorker(options(w,{timeoutMs:100}));
  if(kind==='error')w.onerror({message:'worker failed',preventDefault(){}});
  if(kind==='unreadable')w.onmessageerror();
  await assert.rejects(p);assert.equal(w.terminated,1);
 }
});
test('two requests own separate workers and cancellation does not stop the other',async()=>{
 const a=worker(),b=worker(),c=new AbortController();
 const first=runReplayWorker(options(a,{signal:c.signal})),second=runReplayWorker(options(b));
 c.abort();await assert.rejects(first,{name:'AbortError'});assert.equal(b.terminated,0);
 b.onmessage({data:{ok:true,result:2}});assert.equal(await second,2);
});
test('invalid timeouts use bounded default rather than immediate timer',()=>{
 for(const value of [NaN,Infinity,-Infinity])assert.equal(replayTimeout(value),20000);
 assert.equal(replayTimeout(-1),100);assert.equal(replayTimeout(999999),20000);assert.equal(replayTimeout(250),250);
});
test('termination failure cannot leave the request promise pending',async()=>{
 const w=worker();w.terminate=()=>{throw Error('termination');};
 const p=runReplayWorker(options(w));w.onmessage({data:{ok:true,result:'done'}});await assert.rejects(p,/termination/);
});
function build(){return{kind:'compiled',source:'source',program:new Uint8Array(32768),workspaceIdentity:'identity',debugInfo:{symbols:'symbols'}};}
for(const run of [runGhostByteProof,runCoordinateTransferProof])test(run.name+' transfers copies, never live source buffers',async()=>{
 const original=build(),edited=build(),w=worker();let received;
 original.program[0]=7;edited.program[0]=9;
 w.postMessage=(payload,transfer)=>{received=structuredClone(payload,{transfer});};
 const p=run({original,edited,goalId:'south-east'},{createWorker:()=>w});
 assert.equal(original.program.byteLength,32768);assert.equal(edited.program.byteLength,32768);
 assert.equal(received.original.program[0],7);assert.equal(received.edited.program[0],9);
 received.original.program[0]=4;assert.equal(original.program[0],7);
 w.onmessage({data:{ok:true,result:'done'}});assert.equal(await p,'done');assert.equal(w.terminated,1);
});

test('replay accepts only a complete, explicitly successful reply',async()=>{
 for(const data of [{ok:1,result:'accepted before'},{ok:true},{ok:true,result:undefined}]){
  const w=worker(),p=runReplayWorker(options(w));
  w.onmessage({data});
  await assert.rejects(p,{message:messages.failed});
  assert.equal(w.terminated,1);
 }
 const w=worker(),p=runReplayWorker(options(w));
 w.onmessage({data:{ok:true,result:0}});
 assert.equal(await p,0);
});

test('replay bounds worker diagnostics without losing the leading error',async()=>{
 const w=worker(),p=runReplayWorker(options(w));
 const message='Diagnostic: '+'x'.repeat(800);
 w.onmessage({data:{ok:false,error:message}});
 await assert.rejects(p,{message:message.slice(0,512)});
 assert.equal(w.terminated,1);
});
