import test from 'node:test';
import assert from 'node:assert/strict';
import {createCoordinateTransferView,TRANSFER_LESSON} from '../src/coordinate-transfer-view.mjs';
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
const FILE=Object.freeze({id:'lesson-coordinate-transfer--'+'a'.repeat(32),path:'lesson-coordinate-transfer.asm'});
// The host's detached projection for the Challenge file only.
const own=(source,extra={})=>({kind:'compiled',source,lessonId:'coordinate-transfer',fileId:FILE.id,...extra});
const event=(build,extra={})=>({machineId:'gameboy',build,epoch:1,lessonId:'coordinate-transfer',fileId:FILE.id,...extra});
function env({withBaseline=true}={}){
 const nodes={},doc={getElementById:id=>nodes[id]||=new Element(doc),createElement:tag=>new Element(doc,tag)};
 const baseline=own('original'),build=own('attempt');
 let state={machineId:'gameboy',source:'attempt',build,buildCurrent:true,busy:false,lessonFileSupported:true,lessonFile:FILE,lessonFileMissing:false};const jobs=[],calls=[],receipts=[],asked=[],lessons=[],options=[];const behaviour={outcome:{status:'started'}};
 const file=name=>async(lesson,option)=>{calls.push(name);lessons.push(lesson);options.push(option);return behaviour.outcome;};
 const view=createCoordinateTransferView({document:doc,getState:lesson=>{asked.push(lesson);return state;},actions:{openLessonFile:file('open'),runLessonFile:file('run'),focusLessonFile:()=>{calls.push('edit');return true;},viewMachine:()=>calls.push('view'),downloadTransfer:r=>receipts.push(r),build:async()=>calls.push('main-build'),loadSample:async()=>calls.push('main-load'),focusSource:()=>calls.push('main-edit')},runProof:(pair,options)=>{const job={...defer(),pair,options};jobs.push(job);return job.promise;}});
 const refresh=(changes={},visible=true,original=baseline)=>{state={...state,...changes};if(original===null)view.observe('sample',{machineId:'gameboy',source:'other original'});view.refresh({visible});};
 state={...state,build:baseline,source:'original'};view.observe('sample',{machineId:'gameboy',source:'original'});if(withBaseline){view.observe('started',event(baseline));view.observe('frame',event(baseline));}state={...state,build,source:'attempt'};refresh();nodes.coordinateTransfer.open=true;nodes.coordinateTransfer.fire('toggle');return {nodes,doc,view,jobs,calls,receipts,asked,lessons,options,behaviour,refresh,state:()=>state,baseline};
}
test('opening and choosing targets are local and never edit, build, store or request verification',()=>{
 const e=env();assert.equal(e.jobs.length,0);assert.equal(e.calls.length,0);assert.equal(e.nodes.transferGoalSelect.children.length,3);
 e.nodes.transferGoalSelect.value='north-east';e.nodes.transferGoalSelect.fire('change');assert.match(e.nodes.transferGoal.textContent,/104, Y 24/);assert.equal(e.jobs.length,0);assert.equal(e.calls.length,0);assert.equal(e.state().source,'attempt');
});
test('state is always read for the Challenge lesson, never the main entry',()=>{
 const e=env();assert.ok(e.asked.length>0);assert.ok(e.asked.every(lesson=>lesson===TRANSFER_LESSON));
 assert.equal(TRANSFER_LESSON.id,'coordinate-transfer');assert.equal(TRANSFER_LESSON.byteEvidence,true);assert.ok(TRANSFER_LESSON.id.length<=23);assert.equal(Object.isFrozen(TRANSFER_LESSON),true);
});
test('verification eligibility requires baseline and current compiled Game Boy attempt from the Challenge file',()=>{
 const other={id:'lesson-coordinate-transfer--'+'b'.repeat(32),path:'other.asm'};
 for(const change of [{machineId:'nes'},{busy:true},{buildCurrent:false},{source:'changed'},{build:{kind:'imported',source:'attempt'}},{build:{kind:'compiled',source:'attempt'}},{build:own('attempt',{fileId:other.id})},{build:own('attempt',{lessonId:'ghost-position'})},{lessonFile:null},{lessonFile:other},{lessonFileMissing:true}]){const e=env();e.refresh(change);assert.equal(e.nodes.transferVerify.disabled,true,JSON.stringify(change));e.nodes.transferVerify.click();assert.equal(e.jobs.length,0);}
 const e=env();e.refresh({},true,null);assert.equal(e.nodes.transferVerify.disabled,true);assert.match(e.nodes.transferReady.textContent,/Open the original/);
 e.refresh({build:e.baseline,source:'original'});assert.equal(e.nodes.transferVerify.disabled,true);
});
test('baseline needs matched started and frame from this Challenge file and build; main, other files and mismatches never count',()=>{
 {const e=env({withBaseline:false});e.refresh({build:e.baseline,source:'original'});assert.equal(e.nodes.transferVerify.disabled,true);assert.match(e.nodes.transferReady.textContent,/Build & run the original/);}
 for(const [label,mutate] of [['started only',(e,b)=>{e.view.observe('started',event(b));}],['frame only',(e,b)=>{e.view.observe('frame',event(b));}],
  ['epoch mismatch',(e,b)=>{e.view.observe('started',event(b,{epoch:1}));e.view.observe('frame',event(b,{epoch:2}));}],
  ['untagged main event',(e,b)=>{const {lessonId,fileId,...main}=event(b);e.view.observe('started',main);e.view.observe('frame',main);}],
  ['other lesson',(e,b)=>{e.view.observe('started',event(b,{lessonId:'ghost-position'}));e.view.observe('frame',event(b,{lessonId:'ghost-position'}));}],
  ['other file',(e,b)=>{e.view.observe('started',event(b,{fileId:'x'}));e.view.observe('frame',event(b,{fileId:'x'}));}],
  ['different build objects',(e,b)=>{e.view.observe('started',event(b));e.view.observe('frame',event({...b}));}],
  ['main build object',(e,b)=>{const main={kind:'compiled',source:'original'};e.refresh({build:main,source:'original'});e.view.observe('started',event(main));e.view.observe('frame',event(main));}]]){
  const e=env({withBaseline:false}),b=e.baseline;e.refresh({build:b,source:'original'});mutate(e,b);e.refresh({build:own('attempt'),source:'attempt'});
  assert.equal(e.nodes.transferVerify.disabled,true,label);assert.equal(e.nodes.transferBuild.textContent,'Build & run original',label);
 }
 const e=env({withBaseline:false}),b=e.baseline;e.refresh({build:b,source:'original'});e.view.observe('started',event(b));assert.equal(e.nodes.transferBuild.textContent,'Build & run original');e.view.observe('frame',event(b));assert.equal(e.nodes.transferBuild.textContent,'Stop & build my attempt');
});
test('a missing, deleted or recreated Challenge file discards the baseline and any measurement',async()=>{
 for(const change of [{lessonFile:null,lessonFileMissing:true},{lessonFile:{id:'lesson-coordinate-transfer--'+'c'.repeat(32),path:'again.asm'}}]){
  const e=env();assert.equal(e.nodes.transferBuild.textContent,'Stop & build my attempt');e.nodes.transferVerify.click();const job=e.jobs[0];
  e.refresh(change);assert.equal(job.options.signal.aborted,true);assert.equal(e.nodes.transferBuild.textContent,'Build & run original');assert.equal(e.nodes.transferVerify.disabled,true);
  assert.match(e.nodes.transferStatus.textContent,/Challenge file changed or is missing/);
  job.resolve(proof);await flush();assert.equal(e.nodes.transferReceipt.disabled,true);assert.equal(e.nodes.transferOutput.children.length,0);
  // Returning to the old ID does not revive the discarded baseline.
  e.refresh({lessonFile:FILE,lessonFileMissing:false});assert.equal(e.nodes.transferBuild.textContent,'Build & run original');assert.equal(e.nodes.transferVerify.disabled,true);
 }
 const e=env();e.view.observe('sample',{machineId:'gameboy',source:'different canonical sample'});assert.equal(e.nodes.transferBuild.textContent,'Build & run original');
});
test('Challenge file actions use only the lesson file lane, one at a time, and never touch the main entry',async()=>{
 const e=env({withBaseline:false});
 e.nodes.transferOriginal.click();assert.deepEqual(e.calls,['open']);assert.equal(e.lessons[0],TRANSFER_LESSON);assert.equal(typeof e.options[0].isCurrent,'function');assert.equal(e.options[0].isCurrent(),true);
 assert.equal(e.nodes.transferOriginal.disabled,true);e.nodes.transferOriginal.click();e.nodes.transferBuild.click();assert.deepEqual(e.calls,['open']);
 await flush();assert.match(e.nodes.transferStatus.textContent,/Challenge file opened/);assert.equal(e.nodes.transferOriginal.disabled,false);
 // Original not yet captured: running needs the unedited sample in the Challenge file.
 e.refresh({source:'edited early'});e.nodes.transferBuild.click();assert.deepEqual(e.calls,['open']);
 e.refresh({source:'original'});e.nodes.transferBuild.click();assert.deepEqual(e.calls,['open','run']);assert.equal(e.lessons[1],TRANSFER_LESSON);await flush();assert.match(e.nodes.transferStatus.textContent,/Started the Challenge file/);
 e.nodes.transferEdit.click();assert.deepEqual(e.calls,['open','run','edit']);
 assert.ok(!e.calls.some(call=>call.startsWith('main-')));
});
test('running attempt delegates to the host run, whose replace-running confirmation stays in force; cancellation measures nothing',async()=>{
 const e=env();e.behaviour.outcome={status:'cancelled',message:'Cancelled. The current run was kept.'};
 e.nodes.transferBuild.click();await flush();assert.deepEqual(e.calls,['run']);assert.equal(e.nodes.transferStatus.textContent,'Cancelled. The current run was kept.');assert.equal(e.jobs.length,0);assert.equal(e.nodes.transferReceipt.disabled,true);
 e.behaviour.outcome={status:'started'};e.nodes.transferBuild.click();await flush();assert.equal(e.calls.length,2);
});
test('hiding or closing while a file action is pending cancels its follow-up',async()=>{
 const nodes={},doc={getElementById:id=>nodes[id]||=new Element(doc),createElement:tag=>new Element(doc,tag)};
 const state={machineId:'gameboy',source:'original',build:own('original'),buildCurrent:true,busy:false,lessonFileSupported:true,lessonFile:FILE,lessonFileMissing:false};
 let seen,gate;const view=createCoordinateTransferView({document:doc,getState:()=>state,actions:{openLessonFile:(lesson,option)=>{seen=option;gate=defer();return gate.promise;},runLessonFile:async()=>({status:'started'}),focusLessonFile:()=>true,viewMachine(){}},runProof:async()=>proof});
 view.refresh({visible:true});nodes.coordinateTransfer.open=true;nodes.coordinateTransfer.fire('toggle');
 nodes.transferOriginal.click();assert.equal(seen.isCurrent(),true);view.refresh({visible:false});assert.equal(seen.isCurrent(),false);
 gate.resolve({status:'opened'});await flush();assert.doesNotMatch(nodes.transferStatus.textContent,/Challenge file opened/);
});
test('exact matching proof renders measured frames and minimal explicitly downloaded receipt',async()=>{
 const e=env();e.nodes.transferVerify.click();assert.equal(e.jobs.length,1);assert.equal(e.jobs[0].pair.edited,e.state().build);assert.equal(e.jobs[0].pair.original,e.baseline);assert.equal(e.jobs[0].pair.goalId,'south-east');assert.equal(e.nodes.transferVerify.disabled,true);
 e.jobs[0].resolve(proof);await flush();assert.match(e.nodes.transferStatus.textContent,/Verified locally/);assert.match(allText(e.nodes.transferOutput),/Goal reached: screen X 104, Y 88/);assert.match(allText(e.nodes.transferOutput),/Explain to yourself/);assert.equal(e.receipts.length,0);e.nodes.transferReceipt.click();assert.equal(e.receipts.length,1);assert.equal('frame' in e.receipts[0].edited,false);assert.equal('source' in e.receipts[0].edited,false);assert.equal(e.calls.length,0);
});
test('source/build/machine/busy/lesson/hide/file invalidation aborts and rejects late responses',async()=>{
 for(const [change,visible,baseline] of [[{source:'other'},true],[{buildCurrent:false},true],[{build:own('attempt')},true],[{build:{kind:'compiled',source:'attempt'}},true],[{machineId:'nes'},true],[{busy:true},true],[{},false],[{},true,null],[{lessonFile:{id:'lesson-coordinate-transfer--'+'d'.repeat(32),path:'n.asm'}},true]]){
 const e=env();e.nodes.transferVerify.click();const job=e.jobs[0];e.refresh(change,visible,baseline===null?null:e.baseline);assert.equal(job.options.signal.aborted,true);job.resolve(proof);await flush();assert.equal(e.nodes.transferOutput.children.length,0);assert.equal(e.nodes.transferReceipt.disabled,true);assert.doesNotMatch(e.nodes.transferStatus.textContent,/Verified locally/);
 }
});
test('close, cancel, newer target and replacement request cannot publish stale success',async()=>{
 for(const action of ['close','cancel','target']){const e=env();e.nodes.transferVerify.click();const old=e.jobs[0];if(action==='close'){e.nodes.coordinateTransfer.open=false;e.nodes.coordinateTransfer.fire('toggle');}if(action==='cancel')e.nodes.transferCancel.click();if(action==='target'){e.nodes.transferGoalSelect.value='south-west';e.nodes.transferGoalSelect.fire('change');}assert.equal(old.options.signal.aborted,true);old.resolve(proof);await flush();assert.equal(e.nodes.transferReceipt.disabled,true);}
 const e=env();e.nodes.transferVerify.click();const old=e.jobs[0];e.nodes.transferCancel.click();e.nodes.transferVerify.click();const current=e.jobs[1];old.resolve(proof);await flush();assert.equal(e.nodes.transferReceipt.disabled,true);current.resolve(proof);await flush();assert.equal(e.nodes.transferReceipt.disabled,false);
});
test('failure keeps source untouched and never substitutes evidence; explicit actions remain separate',async()=>{
 const e=env();e.nodes.transferVerify.click();e.jobs[0].reject(Error('Wrong target'));await flush();assert.match(e.nodes.transferStatus.textContent,/Not verified: Wrong target/);assert.equal(e.nodes.transferReceipt.disabled,true);assert.equal(e.state().source,'attempt');e.nodes.transferEdit.click();e.nodes.transferBuild.click();e.nodes.transferView.click();assert.deepEqual(e.calls,['edit','run','view']);
});
const build=()=>({kind:'compiled',source:'s',program:new Uint8Array(32768),workspaceIdentity:'{}',debugInfo:{symbols:''}});
const worker=()=>({sent:[],stopped:0,postMessage(...a){this.sent.push(a);},terminate(){this.stopped++;}});
test('a different project with a copied Challenge file ID discards baseline, sample and measurement; same-project edits keep them',async()=>{
 const e=env();assert.equal(e.nodes.transferBuild.textContent,'Stop & build my attempt');
 e.refresh({source:'attempt edited again',buildCurrent:false});assert.equal(e.nodes.transferBuild.textContent,'Stop & build my attempt');
 e.refresh({source:'attempt',buildCurrent:true});e.nodes.transferVerify.click();const job=e.jobs[0];
 e.refresh({projectId:2,build:own('attempt',{projectId:2})});
 assert.equal(job.options.signal.aborted,true);assert.equal(e.nodes.transferBuild.textContent,'Build & run original');assert.equal(e.nodes.transferVerify.disabled,true);
 assert.match(e.nodes.transferStatus.textContent,/project changed/);
 job.resolve(proof);await flush();assert.equal(e.nodes.transferReceipt.disabled,true);assert.equal(e.nodes.transferOutput.children.length,0);
 // The stale sample is gone, so a run of the copied file is not offered until the original is opened again.
 e.refresh({source:'original'});assert.equal(e.nodes.transferBuild.disabled,true);
 // A sample observed under the old project is ignored.
 e.view.observe('sample',{machineId:'gameboy',source:'original',projectId:1});e.refresh();assert.equal(e.nodes.transferBuild.disabled,true);
 e.view.observe('sample',{machineId:'gameboy',source:'original',projectId:2});e.refresh();assert.equal(e.nodes.transferBuild.disabled,false);
});
test('a changed Challenge file is restored through the host reset, never by deleting it',async()=>{
 const resets=[];
 const nodes={},doc={getElementById:id=>nodes[id]||=new Element(doc),createElement:tag=>new Element(doc,tag)};
 let state={machineId:'gameboy',source:'edited',build:null,buildCurrent:false,busy:false,lessonFileSupported:true,lessonFile:FILE,lessonFileMissing:false};
 nodes.transferOriginal=new Element(doc);nodes.transferOriginal.textContent='Open original';
 const view=createCoordinateTransferView({document:doc,getState:()=>state,actions:{openLessonFile:async()=>{resets.push('open');return {status:'opened'};},resetLessonFile:async(lesson,option)=>{resets.push(['reset',lesson,typeof option.isCurrent]);return true;},runLessonFile:async()=>({status:'started'}),focusLessonFile:()=>true,viewMachine(){}},runProof:async()=>proof});
 view.observe('sample',{machineId:'gameboy',source:'original'});view.refresh({visible:true});
 assert.equal(nodes.transferOriginal.textContent,'Reset file to original');assert.doesNotMatch(nodes.transferReady.textContent,/Delete the file/);
 nodes.transferOriginal.click();await flush();assert.deepEqual(resets,[['reset',TRANSFER_LESSON,'function']]);assert.match(nodes.transferStatus.textContent,/reset to the original/);
 state={...state,source:'original'};view.refresh({visible:true});assert.equal(nodes.transferOriginal.textContent,'Open original');
 nodes.transferOriginal.click();await flush();assert.equal(resets.at(-1),'open');
 // Declined or failed reset reports that nothing changed.
 {const nodes2={},doc2={getElementById:id=>nodes2[id]||=new Element(doc2),createElement:tag=>new Element(doc2,tag)};
  const declined=createCoordinateTransferView({document:doc2,getState:()=>({machineId:'gameboy',source:'edited',build:null,buildCurrent:false,busy:false,lessonFileSupported:true,lessonFile:FILE,lessonFileMissing:false}),actions:{resetLessonFile:async()=>false,openLessonFile:async()=>({status:'opened'}),runLessonFile:async()=>({status:'started'}),focusLessonFile:()=>true,viewMachine(){}},runProof:async()=>proof});
  declined.observe('sample',{machineId:'gameboy',source:'original'});declined.refresh({visible:true});nodes2.transferOriginal.click();await flush();assert.match(nodes2.transferStatus.textContent,/not reset/);}
});
test('worker client copies inputs and terminates on success, failure, abort and malformed response',async()=>{
 for(const mode of ['success','error','abort','malformed','runtime']){const w=worker(),c=new AbortController(),original=build(),edited=build();const p=runCoordinateTransferProof({original,edited,goalId:'south-east'},{createWorker:()=>w,signal:c.signal});assert.notEqual(w.sent[0][0].original.program,original.program);if(mode==='success'){w.onmessage({data:{ok:true,result:proof}});assert.equal(await p,proof);}else{if(mode==='error')w.onmessage({data:{ok:false,error:'fail'}});if(mode==='abort')c.abort();if(mode==='malformed')w.onmessageerror();if(mode==='runtime')w.onerror({message:'fail'});await assert.rejects(p);}w.onmessage({data:{ok:true,result:proof}});assert.equal(w.stopped,1);}
});
test('worker client bounds hung or pre-aborted startup',async()=>{
 const w=worker();await assert.rejects(runCoordinateTransferProof({original:build(),edited:build(),goalId:'south-east'},{createWorker:()=>w,timeoutMs:100}),/timed out/);assert.equal(w.stopped,1);
 const c=new AbortController();c.abort();await assert.rejects(runCoordinateTransferProof(null,{signal:c.signal,createWorker:()=>{throw Error('must not start');}}),{name:'AbortError'});
});
