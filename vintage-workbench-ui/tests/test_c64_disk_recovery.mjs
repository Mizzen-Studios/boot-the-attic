// Production adapter/Worker error paths with deterministic native-core doubles.
// These probes do not claim a reproduced game crash or real-browser acceptance.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import vm from 'node:vm';
import {createBrowserC64Adapter} from '../src/emulators/browser-c64.js';
import {ViceProbeRejectedError} from '../src/emulators/c64-vice-core.mjs';
const bytes=()=>{const b=new Uint8Array(174848);b[99]=73;return b;};
const firmware={basic:new Uint8Array(8192),kernal:new Uint8Array(8192),chargen:new Uint8Array(4096),drive1541:new Uint8Array(16384)};
// vm.runInNewContext compiles a classic script, so module syntax must go. The production file is never edited.
// Imports are replaced by the test's doubles. The additive `export function` declarations lose only the `export `
// keyword; each function body stays intact and still becomes a global of the context. The counts are asserted so a new
// or different module construct (export list, default export, multi-line import, re-export) fails loudly instead of being dropped.
const EXPECTED_WORKER_IMPORTS=2,EXPECTED_WORKER_EXPORTS=['handleViceProbeMessage'];
function workerScriptSource(text){
  const imports=text.match(/^import\b/gm)||[];
  const singleLineImports=text.match(/^import [^\r\n]*;[ \t]*\r?\n/gm)||[];
  assert.equal(imports.length,EXPECTED_WORKER_IMPORTS,'unexpected number of import statements in the production Worker');
  assert.equal(singleLineImports.length,EXPECTED_WORKER_IMPORTS,'every production Worker import must be a single-line statement');
  const exports=text.match(/^export\b[^\r\n]*/gm)||[];
  const names=exports.map(line=>/^export function ([A-Za-z_$][\w$]*)\(/.exec(line)?.[1]);
  assert.deepEqual(names,EXPECTED_WORKER_EXPORTS,'production Worker exports changed; update the fixture deliberately');
  const script=text.replace(/^import [^\r\n]*;[ \t]*\r?\n/gm,'').replace(/^export (?=function [A-Za-z_$][\w$]*\()/gm,'');
  assert.equal(/^(?:import|export)\b/m.test(script),false,'module syntax remained in the Worker script');
  return script;
}
function harness(){
  let worker,terminated=false,raf;const timers=new Map();let nextTimer=0;
  const adapter=createBrowserC64Adapter({
    workerFactory:()=>worker={messages:[],postMessage(value){this.messages.push(value);},terminate(){terminated=true;}},
    createCanvas:()=>({getContext:()=>({createImageData:(w,h)=>({data:new Uint8ClampedArray(w*h*4)}),putImageData(){}})}),
    requestFrame:cb=>{raf=cb;return 1;},cancelFrame:()=>{raf=null;},setTimer:(cb,ms)=>{timers.set(++nextTimer,{cb,ms});return nextTimer;},clearTimer:id=>timers.delete(id),
  });
  return {adapter,timers,get worker(){return worker;},get terminated(){return terminated;},step(){const f=raf;raf=null;f(0);},async start(){
    const pending=adapter.start({engine:'vice',program:new Uint8Array(174848),filename:'disk.d64',firmware,diskWritable:true});
    worker.onmessage({data:{type:'ready',disk:{name:'disk.d64',writable:true},stateSupported:true}});await pending;
  },error(disk){worker.onmessage({data:{type:'error',error:'Injected native failure',disk}});}};
}
test('valid current D64 recovery survives worker termination and each export is an isolated copy',async()=>{
  const h=harness();await h.start();const disk={bytes:bytes(),name:'disk.d64',writable:true};h.error(disk);
  assert.equal(h.terminated,true);assert.equal(h.adapter.status.state,'error');assert.equal(h.adapter.status.disk.recovered,true);assert.equal(h.adapter.status.disk.writable,true);
  assert.match(h.adapter.status.error,/Current D64 recovered/);assert.doesNotMatch(h.adapter.status.error,/may be lost/);
  disk.bytes[99]=0;const first=await h.adapter.captureDisk();assert.equal(first.bytes[99],73);first.bytes.fill(0);
  assert.equal((await h.adapter.captureDisk()).bytes[99],73);
  await h.adapter.stop();assert.equal(h.adapter.status.disk,null);await assert.rejects(h.adapter.captureDisk(),/Pause the C64/);
});
test('missing, malformed or mismatched recovery never substitutes the imported disk',async()=>{
  for(const disk of [null,{bytes:new Uint8Array(5),name:'disk.d64',writable:true},{bytes:bytes(),name:'other.d64',writable:true},{bytes:bytes(),name:'disk.d64',writable:false}]){
    const h=harness();await h.start();h.error(disk);assert.equal(h.adapter.status.disk.recovered,false);assert.equal(h.adapter.status.disk.writable,true);
    assert.match(h.adapter.status.error,/unsaved disk writes may be lost/);assert.doesNotMatch(h.adapter.status.error,/Current D64 recovered/);
    await assert.rejects(h.adapter.captureDisk(),/No stale imported bytes/);await h.adapter.stop();
  }
});
test('hard Worker crash and frame timeout preserve warning but make no recovery claim',async()=>{
  for(const mode of ['crash','watchdog']){
    const h=harness();await h.start();
    if(mode==='crash')h.worker.onerror({message:'Worker crashed',preventDefault(){}});
    else{h.step();[...h.timers.values()].find(t=>t.ms===2000).cb();}
    assert.equal(h.adapter.status.state,'error');assert.equal(h.adapter.status.disk.recovered,false);assert.equal(h.terminated,true);
    assert.match(h.adapter.status.error,/unsaved disk writes may be lost/);await assert.rejects(h.adapter.captureDisk(),/recovery is unavailable/);await h.adapter.stop();
  }
});
test('fault while a capture is pending rejects that request but retains recovered bytes',async()=>{
  const h=harness();await h.start();h.adapter.pause(true);const pending=h.adapter.captureDisk();
  h.error({bytes:bytes(),name:'disk.d64',writable:true});await assert.rejects(pending,/capture cancelled/);
  assert.equal((await h.adapter.captureDisk()).bytes[99],73);await h.adapter.stop();
});
test('production Worker captures live D64 before disposing a failed core; capture failure stays explicit',async()=>{
  const source=workerScriptSource(await readFile(new URL('../src/emulators/browser-c64-worker.js',import.meta.url),'utf8'));
  for(const available of [true,false]){
    const messages=[],order=[];const core={status:{disk:{name:'disk.d64',writable:true}},screen:()=>new Uint8ClampedArray(4),frame(){throw Error('CPU failure');},captureDisk(){order.push('capture');if(!available)throw Error('Cannot capture');return {bytes:bytes(),name:'disk.d64',writable:true};},dispose(){order.push('dispose');}};
    const self={postMessage:(message,transfers)=>messages.push({message,transfers})};vm.runInNewContext(source,{self,createC64Core:async()=>core,createC64ViceCore:async()=>core,ViceProbeRejectedError});
    self.onmessage({data:{type:'load',engine:'vice'}});await new Promise(r=>setImmediate(r));
    self.onmessage({data:{type:'frame',count:1,id:1}});await new Promise(r=>setImmediate(r));
    assert.deepEqual(order,['capture','dispose']);const {message,transfers}=messages.at(-1);assert.equal(message.type,'error');assert.equal(message.error,'CPU failure');
    if(available){assert.equal(message.disk.bytes[99],73);assert.equal(transfers.length,1);assert.equal(transfers[0],message.disk.bytes.buffer);}else{assert.equal(message.disk,null);assert.equal(transfers.length,0);}
  }
});
