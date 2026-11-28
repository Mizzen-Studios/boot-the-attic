'use strict';
// Actual room/controller/view modules; compile/runtime doubles, not browser QA.
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {environment,respond,flush,edit,until}=require('./test_room_ui.cjs');
const source=fs.readFileSync(path.join(__dirname,'../src/examples/ghost-garden.asm'),'utf8');
const attempt=source.replace('DEF START_X           EQU 80','DEF START_X           EQU 112').replace('DEF START_Y           EQU 72','DEF START_Y           EQU 104');
const defer=()=>{let resolve;const promise=new Promise(r=>resolve=r);return {promise,resolve};};
async function openLearning(e){
 e.e.learningToggle.click();
 // First open loads the production Learning module before its controls are ready.
 await until(()=>e.e.learningPanel.hidden===false);
}
async function setup(){const jobs=[],e=environment({coordinateProofRunner:(pair,options)=>{const job={...defer(),pair,options};jobs.push(job);return job.promise;}});respond(e.requests[0],source);await flush();await openLearning(e);e.e.learningPrediction.value='0';e.e.learningPrediction.fire('change');e.e.learningAction.click();e.e.learningAction.click();await until(()=>e.builds.length===1);e.builds[0].resolve({program:new Uint8Array(32768).fill(1),diagnostics:[]});await until(()=>!e.value('starting'));e.instances[0].frame({width:160,height:144});await flush();e.e.coordinateTransfer.open=true;e.e.coordinateTransfer.fire('toggle');return {...e,jobs};}
async function makeAttempt(e){edit(e,attempt);e.e.transferBuild.click();await until(()=>e.builds.length===2);e.builds[1].resolve({program:new Uint8Array(32768).fill(2),diagnostics:[]});await until(()=>!e.value('starting'));e.instances.at(-1).frame({width:160,height:144});await flush();}
test('transfer opens after baseline and ordinary source/build handoff preserves learner edits',async()=>{
 const e=await setup();assert.equal(e.e.transferVerify.disabled,true);assert.equal(e.jobs.length,0);assert.equal(e.e.source.value,source);await makeAttempt(e);assert.equal(e.e.source.value,attempt);assert.equal(e.e.transferVerify.disabled,false);e.e.transferVerify.click();assert.equal(e.jobs.length,1);assert.equal(e.jobs[0].pair.original.source,source);assert.equal(e.jobs[0].pair.edited.source,attempt);assert.equal(e.jobs[0].pair.goalId,'south-east');assert.equal(e.storage.size,0);
 e.e.transferCancel.click();assert.equal(e.jobs[0].options.signal.aborted,true);
});
test('actual source edit and panel navigation cancel local verification without stopping live game',async()=>{
 const e=await setup();await makeAttempt(e);const a=e.instances.at(-1),stops=a.stops;e.e.transferVerify.click();edit(e,attempt+'\n; extra');assert.equal(e.jobs[0].options.signal.aborted,true);assert.equal(a.stops,stops);assert.equal(e.e.transferVerify.disabled,true);
 edit(e,attempt);e.e.transferVerify.click();assert.equal(e.jobs.length,2);e.e.learningClose.click();assert.equal(e.jobs[1].options.signal.aborted,true);assert.equal(e.e.source.value,attempt);assert.equal(a.stops,stops);e.e.learningToggle.click();assert.equal(e.e.transferVerify.disabled,false);
 e.value('modernWorkbench.setCompact(true)');e.e.transferEdit.click();assert.equal(e.e.learningPanel.hidden,true);assert.equal(e.document.activeElement,e.e.source);assert.equal(e.e.source.value,attempt);
});
test('lesson switch preserves independent baseline and leaves source/build untouched',async()=>{
 const e=await setup();await makeAttempt(e);const build=e.value('lastBuild');e.e.transferVerify.click();e.e.learningSelect.value='ghost-height';e.e.learningSelect.fire('change');assert.equal(e.jobs[0].options.signal.aborted,false);assert.equal(e.value('lastBuild'),build);assert.equal(e.e.source.value,attempt);assert.match(e.e.transferReady.textContent,/Check this exact build/);e.e.transferCancel.click();
});

test('fresh independent practice captures original without confirming a lesson prediction',async()=>{
 const e=environment();respond(e.requests[0],source);await flush();await openLearning(e);e.e.coordinateTransfer.open=true;e.e.coordinateTransfer.fire('toggle');
 assert.equal(e.e.learningPrediction.value,'');assert.equal(e.e.transferBuild.textContent,'Build & run original');assert.equal(e.e.transferBuild.disabled,false);
 e.e.transferBuild.click();await until(()=>e.builds.length===1);e.builds[0].resolve({program:new Uint8Array(32768).fill(1),diagnostics:[]});await until(()=>!e.value('starting'));assert.equal(e.e.transferBuild.textContent,'Build & run original');e.instances[0].frame({width:160,height:144});await flush();
 assert.equal(e.e.transferBuild.textContent,'Stop & build my attempt');assert.equal(e.e.learningPrediction.value,'');assert.match(e.e.learningProgress.textContent,/Step 2/);
 await makeAttempt(e);assert.equal(e.e.transferVerify.disabled,false);assert.equal(e.e.learningPrediction.value,'');
});
test('opening original uses existing replacement confirmation and cancel preserves experiments',async()=>{
 const e=environment();respond(e.requests[0],source);await flush();edit(e,'keep my experiments');await openLearning(e);e.e.coordinateTransfer.open=true;e.e.coordinateTransfer.fire('toggle');assert.equal(e.e.transferBuild.disabled,true);e.setConfirm(false);e.e.transferOriginal.click();respond(e.requests.at(-1),source);await flush();assert.equal(e.e.source.value,'keep my experiments');assert.equal(e.builds.length,0);assert.equal(e.e.transferBuild.disabled,true);
});
