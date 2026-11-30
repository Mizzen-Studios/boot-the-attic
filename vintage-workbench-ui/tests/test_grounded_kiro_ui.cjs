'use strict';
// Real UI wiring with deterministic compiler/runtime doubles. No live model call.
const test=require('node:test'),assert=require('node:assert/strict');
const {environment,respond,flush,edit,until}=require('./test_room_ui.cjs');
async function ready(){const e=environment();respond(e.requests[0],'DEF START_X EQU 80\nNOT_AN_OPCODE');await flush();return e;}
async function fail(e){const count=e.builds.length;e.e.startBtn.click();await until(()=>e.builds.length>count);e.builds.at(-1).reject(Error('main.asm(2): Unknown instruction NOT_AN_OPCODE'));await until(()=>!e.value('starting'));}
test('current failed compile opens a bounded repair draft with all sharing and sending opt-in',async()=>{
  const e=await ready();assert.equal(e.e.kiroRepairBuild.hidden,true);await fail(e);
  assert.equal(e.e.kiroRepairBuild.hidden,false);assert.equal(e.e.kiroRepairBuild.disabled,false);
  const requests=e.requests.length,builds=e.builds.length,source=e.e.source.value;
  e.e.kiroIncludeSource.checked=e.e.kiroIncludeDiagnostics.checked=e.e.kiroShare.checked=true;
  e.e.kiroRepairBuild.click();assert.equal(e.e.kiroPanel.hidden,false);assert.equal(e.e.kiroMode.value,'build');
  assert.match(e.e.kiroInstruction.value,/Unknown instruction NOT_AN_OPCODE/);assert.equal(e.e.kiroIncludeSource.checked,false);assert.equal(e.e.kiroIncludeDiagnostics.checked,false);assert.equal(e.e.kiroShare.checked,false);
  assert.equal(e.e.kiroPreview.value,'');assert.equal(e.requests.length,requests);assert.equal(e.builds.length,builds);assert.equal(e.e.source.value,source);
  e.e.kiroPrepare.click();assert.match(e.e.kiroPreview.value,/Unknown instruction/);assert.match(e.e.kiroPreview.value,/Current source: NOT SHARED/);assert.equal(e.e.kiroSend.disabled,true);
});
test('new source, a new build attempt and detached stale repair actions cannot reuse old evidence',async()=>{
  const e=await ready();await fail(e);e.e.kiroRepairBuild.click();e.e.kiroPrepare.click();e.e.kiroShare.checked=true;
  edit(e,'new source');assert.equal(e.e.kiroRepairBuild.disabled,true);assert.equal(e.e.kiroShare.checked,false);assert.equal(e.e.kiroPreview.value,'');
  const instruction=e.e.kiroInstruction.value;e.e.kiroRepairBuild.click();assert.equal(e.e.kiroInstruction.value,instruction);
  await fail(e);e.e.kiroRepairBuild.click();e.e.kiroPrepare.click();e.e.kiroShare.checked=true;
  e.e.startBtn.click();await until(()=>e.builds.length===3);assert.equal(e.e.kiroRepairBuild.hidden,true);assert.equal(e.e.kiroPreview.value,'');assert.equal(e.e.kiroShare.checked,false);
  e.e.kiroPrepare.click();assert.equal(e.e.kiroPreview.value,'');
  e.builds.at(-1).reject(Error('new failure'));await until(()=>!e.value('starting'));
});
test('compiler reply arriving after an edit stays labelled older and cannot seed a repair',async()=>{
  const e=await ready();e.e.startBtn.click();await until(()=>e.builds.length===1);edit(e,'newer edit');
  e.builds[0].reject(Error('old source failed'));await until(()=>!e.value('starting'));
  assert.equal(e.e.kiroRepairBuild.disabled,true);e.e.kiroRepairBuild.click();assert.equal(e.e.kiroInstruction.value,'');
});
test('repair respects cancellation of unsent draft replacement',async()=>{
  const e=await ready();await fail(e);e.e.kiroInstruction.value='Keep my own request';e.setConfirm(false);e.e.kiroRepairBuild.click();assert.equal(e.e.kiroInstruction.value,'Keep my own request');assert.equal(e.e.kiroPanel.hidden,true);
});
test('challenge coaching includes bounded local evidence and refuses a stale lesson selection',async()=>{
  const e=await ready();e.e.learningToggle.click();
  // The panel loads lazily and its first open selects a default lesson. Wait for that open, then choose the lesson explicitly.
  await until(()=>e.value('learningWorkbench.snapshot()')!==undefined&&e.e.learningPanel.hidden===false);await flush();
  e.e.learningSelect.value='ghost-position';e.e.learningSelect.fire('change');
  assert.equal(e.value('learningWorkbench.snapshot().lesson.id'),'ghost-position');assert.equal(e.value('learningWorkbench.snapshot().wrongMachine'),false);
  const requests=e.requests.length;e.e.learningKiro.click();assert.equal(e.e.kiroMode.value,'learn');assert.match(e.e.kiroInstruction.value,/Captured local evidence/);assert.match(e.e.kiroInstruction.value,/"originalRun":null/);assert.equal(e.requests.length,requests);
  e.e.kiroPrepare.click();assert.ok(e.e.kiroPreview.value);e.e.learningToggle.click();e.e.learningSelect.value='ghost-height';e.e.learningSelect.fire('change');
  e.e.kiroPrepare.click();assert.equal(e.e.kiroPreview.value,'');assert.equal(e.e.kiroShare.checked,false);
});

test('workspace resolution errors have their own phase and never claim compiler execution',async()=>{
  const e=await ready();edit(e,'INCLUDE "missing.inc"');e.e.startBtn.click();await flush();
  assert.equal(e.builds.length,0);assert.equal(e.e.kiroRepairBuild.disabled,false);e.e.kiroRepairBuild.click();assert.match(e.e.kiroInstruction.value,/"phase":"workspace"/);assert.equal(e.e.kiroIncludeSource.checked,false);
});

test('repair reply is text-only when another build starts at the same source revision',async()=>{
  const e=await ready();await fail(e);e.e.kiroRepairBuild.click();
  const response=(request,data)=>request.resolve({ok:true,headers:{get:()=> 'application/json'},json:async()=>data});
  e.e.kiroToken.value='t'.repeat(43);e.e.kiroPair.click();response(e.requests.at(-1),{state:'ready'});await flush();
  e.e.kiroPrepare.click();e.e.kiroShare.checked=true;e.e.kiroShare.fire('change');e.e.kiroSend.click();const pending=e.requests.at(-1);assert.equal(pending.url,'/api/kiro/prompt');
  const revision=e.value('documentRevision'),source=e.e.source.value;e.e.startBtn.click();await until(()=>e.builds.length===2);assert.equal(e.value('documentRevision'),revision);
  response(pending,{status:{state:'ready'},text:JSON.stringify({format:'second-life-source-v1',machineId:'gameboy',summary:'Fabricated response fixture',source:'new source proposal'})});await flush();
  assert.equal(e.e.kiroReview.hidden,true);assert.equal(e.e.kiroApply.disabled,true);assert.match(e.e.kiroStatus.textContent,/context changed/);assert.match(e.e.kiroResponse.textContent,/Fabricated response fixture/);
  e.e.kiroApprove.checked=true;e.e.kiroApply.click();assert.equal(e.e.source.value,source);e.builds.at(-1).reject(Error('second attempt'));await until(()=>!e.value('starting'));
});
