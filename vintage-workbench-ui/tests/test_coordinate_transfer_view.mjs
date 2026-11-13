import test from 'node:test';
import assert from 'node:assert/strict';
import {createCoordinateTransferView} from '../src/coordinate-transfer-view.mjs';
import {runCoordinateTransferProof} from '../src/coordinate-transfer-client.mjs';
const defer=()=>{let resolve,reject;const promise=new Promise((a,b)=>{resolve=a;reject=b;});return {promise,resolve,reject};};
class Element{
 constructor(doc,tag=''){this.doc=doc;this.tag=tag;this.listeners={};this.children=[];this.attrs={};this.textContent='';this.open=false;}
 addEventListener(k,f){(this.listeners[k]||=[]).push(f);}fire(k){for(const f of this.listeners[k]||[])f();}click(){if(!this.disabled)this.fire('click');}
 setAttribute(k,v){this.attrs[k]=v;}append(...n){this.children.push(...n);}replaceChildren(...n){this.children=n;}focus(){this.doc.activeElement=this;}
 getContext(){return {createImageData:()=>({data:new Uint8Array(92160)}),putImageData(){}};}
}
const flush=async()=>{for(let i=0;i<15;i++)await Promise.resolve();};
const allText=n=>[n.textContent,...n.children.map(allText)].join('\n');
const trace=(x,y)=>({frame:new Uint8Array(92160),frameSha256:'f'.repeat(64),identity:{sourceSha256:'s',binarySha256:'b',workspaceSha256:'w'},final:{oamX:x+8,oamY:y+16,ticks:4194304}});
const proof={recipe:'ghost-garden-coordinate-transfer-v1',goal:{id:'south-east',screenX:104,screenY:88,oamX:112,oamY:104},original:trace(72,56),edited:trace(104,88),picture:{changedPixels:108},differences:[],runtimeVersion:'fixture',runtimeSha256:'r',targetTicks:4194304,input:'none'};
function env({withBaseline=true}={}){
 const nodes={},doc={getElementById:id=>nodes[id]||=new Element(doc),createElement:tag=>new Element(doc,tag)};
 const baseline={kind:'compiled',source:'original'},build={kind:'compiled',source:'attempt'};
 let state={machineId:'gameboy',source:'attempt',build,buildCurrent:true,busy:false};const jobs=[],calls=[],receipts=[];
 const view=createCoordinateTransferView({document:doc,getState:()=>state,actions:{build:async()=>calls.push('build'),loadSample:async()=>calls.push('load'),focusSource:()=>calls.push('edit'),viewMachine:()=>calls.push('view'),downloadTransfer:r=>receipts.push(r)},runProof:(pair,options)=>{const job={...defer(),pair,options};jobs.push(job);return job.promise;}});
 const refresh=(changes={},visible=true,original=baseline)=>{state={...state,...changes};if(original===null)view.observe('sample',{machineId:'gameboy',source:'other original'});view.refresh({visible});};
 state={...state,build:baseline,source:'original'};view.observe('sample',{machineId:'gameboy',source:'original'});if(withBaseline){view.observe('started',{machineId:'gameboy',build:baseline,epoch:1});view.observe('frame',{machineId:'gameboy',build:baseline,epoch:1});}state={...state,build,source:'attempt'};refresh();nodes.coordinateTransfer.open=true;nodes.coordinateTransfer.fire('toggle');return {nodes,doc,view,jobs,calls,receipts,refresh,state:()=>state,baseline};
}
test('opening and choosing targets are local and never edit, build, store or request verification',()=>{
 const e=env();assert.equal(e.jobs.length,0);assert.equal(e.calls.length,0);assert.equal(e.nodes.transferGoalSelect.children.length,3);
 e.nodes.transferGoalSelect.value='north-east';e.nodes.transferGoalSelect.fire('change');assert.match(e.nodes.transferGoal.textContent,/104, Y 24/);assert.equal(e.jobs.length,0);assert.equal(e.calls.length,0);assert.equal(e.state().source,'attempt');
});
test('verification eligibility requires baseline and current compiled Game Boy attempt',()=>{
 for(const change of [{machineId:'nes'},{busy:true},{buildCurrent:false},{source:'changed'},{build:{kind:'imported',source:'attempt'}}]){const e=env();e.refresh(change);assert.equal(e.nodes.transferVerify.disabled,true);e.nodes.transferVerify.click();assert.equal(e.jobs.length,0);}
 const e=env();e.refresh({},true,null);assert.equal(e.nodes.transferVerify.disabled,true);assert.match(e.nodes.transferReady.textContent,/Open the original/);
 e.refresh({build:e.baseline,source:'original'});assert.equal(e.nodes.transferVerify.disabled,true);
});
test('exact matching proof renders measured frames and minimal explicitly downloaded receipt',async()=>{
 const e=env();e.nodes.transferVerify.click();assert.equal(e.jobs.length,1);assert.equal(e.jobs[0].pair.edited,e.state().build);assert.equal(e.jobs[0].pair.goalId,'south-east');assert.equal(e.nodes.transferVerify.disabled,true);
 e.jobs[0].resolve(proof);await flush();assert.match(e.nodes.transferStatus.textContent,/Verified locally/);assert.match(allText(e.nodes.transferOutput),/Goal reached: screen X 104, Y 88/);assert.match(allText(e.nodes.transferOutput),/does not assess understanding/);assert.equal(e.receipts.length,0);e.nodes.transferReceipt.click();assert.equal(e.receipts.length,1);assert.equal('frame' in e.receipts[0].edited,false);assert.equal('source' in e.receipts[0].edited,false);assert.equal(e.calls.length,0);
});
test('source/build/machine/busy/lesson/hide invalidation aborts and rejects late responses',async()=>{
 for(const [change,visible,baseline] of [[{source:'other'},true],[{buildCurrent:false},true],[{build:{kind:'compiled',source:'attempt'}},true],[{machineId:'nes'},true],[{busy:true},true],[{},false],[{},true,null]]){
 const e=env();e.nodes.transferVerify.click();const job=e.jobs[0];e.refresh(change,visible,baseline===null?null:e.baseline);assert.equal(job.options.signal.aborted,true);job.resolve(proof);await flush();assert.equal(e.nodes.transferOutput.children.length,0);assert.equal(e.nodes.transferReceipt.disabled,true);assert.doesNotMatch(e.nodes.transferStatus.textContent,/Verified locally/);
 }
});
test('close, cancel, newer target and replacement request cannot publish stale success',async()=>{
 for(const action of ['close','cancel','target']){const e=env();e.nodes.transferVerify.click();const old=e.jobs[0];if(action==='close'){e.nodes.coordinateTransfer.open=false;e.nodes.coordinateTransfer.fire('toggle');}if(action==='cancel')e.nodes.transferCancel.click();if(action==='target'){e.nodes.transferGoalSelect.value='south-west';e.nodes.transferGoalSelect.fire('change');}assert.equal(old.options.signal.aborted,true);old.resolve(proof);await flush();assert.equal(e.nodes.transferReceipt.disabled,true);}
 const e=env();e.nodes.transferVerify.click();const old=e.jobs[0];e.nodes.transferCancel.click();e.nodes.transferVerify.click();const current=e.jobs[1];old.resolve(proof);await flush();assert.equal(e.nodes.transferReceipt.disabled,true);current.resolve(proof);await flush();assert.equal(e.nodes.transferReceipt.disabled,false);
});
test('failure keeps source untouched and never substitutes evidence; explicit actions remain separate',async()=>{
 const e=env();e.nodes.transferVerify.click();e.jobs[0].reject(Error('Wrong target'));await flush();assert.match(e.nodes.transferStatus.textContent,/Not verified: Wrong target/);assert.equal(e.nodes.transferReceipt.disabled,true);assert.equal(e.state().source,'attempt');e.nodes.transferEdit.click();e.nodes.transferBuild.click();e.nodes.transferView.click();assert.deepEqual(e.calls,['edit','build','view']);
});
const build=()=>({kind:'compiled',source:'s',program:new Uint8Array(32768),workspaceIdentity:'{}',debugInfo:{symbols:''}});
const worker=()=>({sent:[],stopped:0,postMessage(...a){this.sent.push(a);},terminate(){this.stopped++;}});
test('worker client copies inputs and terminates on success, failure, abort and malformed response',async()=>{
 for(const mode of ['success','error','abort','malformed','runtime']){const w=worker(),c=new AbortController(),original=build(),edited=build();const p=runCoordinateTransferProof({original,edited,goalId:'south-east'},{createWorker:()=>w,signal:c.signal});assert.notEqual(w.sent[0][0].original.program,original.program);if(mode==='success'){w.onmessage({data:{ok:true,result:proof}});assert.equal(await p,proof);}else{if(mode==='error')w.onmessage({data:{ok:false,error:'fail'}});if(mode==='abort')c.abort();if(mode==='malformed')w.onmessageerror();if(mode==='runtime')w.onerror({message:'fail'});await assert.rejects(p);}w.onmessage({data:{ok:true,result:proof}});assert.equal(w.stopped,1);}
});
test('worker client bounds hung or pre-aborted startup',async()=>{
 const w=worker();await assert.rejects(runCoordinateTransferProof({original:build(),edited:build(),goalId:'south-east'},{createWorker:()=>w,timeoutMs:100}),/timed out/);assert.equal(w.stopped,1);
 const c=new AbortController();c.abort();await assert.rejects(runCoordinateTransferProof(null,{signal:c.signal,createWorker:()=>{throw Error('must not start');}}),{name:'AbortError'});
});
