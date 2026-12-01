'use strict';
// Actual room/controller/view modules; compile/runtime doubles, not browser QA.
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {environment,respond,flush,edit,until,openLearning}=require('./test_room_ui.cjs');
const source=fs.readFileSync(path.join(__dirname,'../src/examples/ghost-garden.asm'),'utf8');
const attempt=source.replace('DEF START_X           EQU 80','DEF START_X           EQU 112').replace('DEF START_Y           EQU 72','DEF START_Y           EQU 104');
const defer=()=>{let resolve;const promise=new Promise(r=>resolve=r);return {promise,resolve};};
const CHALLENGE_ID=/^lesson-coordinate-transfer--[0-9a-f]{32}$/;
const compiled=fill=>({program:new Uint8Array(32768).fill(fill),diagnostics:[],compilerVersion:'fixture compiler',debugInfo:{format:'fixture-symbols',symbols:'fixture symbol text'}});
const files=e=>JSON.parse(e.value('JSON.stringify({entry:controller.project.entryFileId||"main",files:workspaceFiles(controller.project,MACHINES[controller.current].file).map(f=>({id:f.id,path:f.path,source:f.source}))})'));
const challengeFile=e=>files(e).files.find(file=>CHALLENGE_ID.test(file.id));
const mainFile=e=>{const snapshot=files(e);return snapshot.files.find(file=>file.id===snapshot.entry);};
function editChallenge(e,text){const snapshot=files(e),target=snapshot.files.find(file=>CHALLENGE_ID.test(file.id));assert.ok(target,'the Challenge file exists');e.value(`controller.updateWorkspace(${JSON.stringify(snapshot.files.map(file=>file.id===target.id?{...file,source:text}:file))},{entryFileId:${JSON.stringify(snapshot.entry)},activeFileId:${JSON.stringify(snapshot.entry)}})`);}
async function openChallenge(e){const before=e.requests.length;e.e.transferOriginal.click();await until(()=>e.requests.length>before);respond(e.requests.at(-1),source);await flush();await flush();}
async function runOriginal(e,fill=1){
 // The detached compile resolves first; the emulator instance appears only after the async launch continues.
 // `starting` is still false before launch begins, so wait for the new instance itself.
 const builds=e.builds.length,instances=e.instances.length;
 e.e.transferBuild.click();await until(()=>e.builds.length>builds);e.builds.at(-1).resolve(compiled(fill));
 await until(()=>e.instances.length>instances);await until(()=>!e.value('starting'));
 e.instances.at(-1).frame({width:160,height:144});await flush();
}
async function start(options={}){const jobs=[],e=environment({coordinateProofRunner:(pair,runOptions)=>{const job={...defer(),pair,options:runOptions};jobs.push(job);return job.promise;},...options});respond(e.requests[0],source);await flush();await openLearning(e);e.e.learningTabChallenge.click();e.e.coordinateTransfer.open=true;e.e.coordinateTransfer.fire('toggle');return {...e,jobs};}
async function setup(){const e=await start();await openChallenge(e);await runOriginal(e);return e;}
async function makeAttempt(e,fill=2){editChallenge(e,attempt);await runOriginal(e,fill);}
test('Challenge creates its own tagged file, leaves main untouched and reads the baseline from that file',async()=>{
 const e=await start(),before=files(e),main=mainFile(e);
 assert.equal(e.e.transferBuild.disabled,true);assert.match(e.e.transferReady.textContent,/Open the original/);
 await openChallenge(e);const after=files(e),created=challengeFile(e);
 assert.equal(after.files.length,before.files.length+1);assert.ok(created);assert.ok(created.id.length<=64);assert.equal(created.source,source);assert.equal(after.entry,before.entry);
 assert.equal(mainFile(e).id,main.id);assert.equal(mainFile(e).source,main.source);assert.equal(e.builds.length,0);assert.equal(e.instances.length,0);
 assert.equal(e.e.transferBuild.disabled,false);assert.equal(e.e.transferVerify.disabled,true);
 await runOriginal(e);assert.equal(e.e.transferBuild.textContent,'Stop & build my attempt');
 assert.equal(e.value('lastBuild.kind'),'foundry-preview');assert.equal(mainFile(e).source,main.source);
});
test('transfer opens after baseline; verification receives Challenge-only exact program, workspace hash, compiler and symbols from the same compile',async()=>{
 const e=await setup();assert.equal(e.e.transferVerify.disabled,true);assert.equal(e.jobs.length,0);await makeAttempt(e);
 assert.equal(challengeFile(e).source,attempt);assert.equal(mainFile(e).source,source);assert.equal(e.e.transferVerify.disabled,false);
 e.e.transferVerify.click();assert.equal(e.jobs.length,1);const {original,edited,goalId}=e.jobs[0].pair;
 assert.equal(goalId,'south-east');assert.equal(original.kind,'compiled');assert.equal(edited.kind,'compiled');
 assert.equal(original.source,source);assert.equal(edited.source,attempt);
 assert.equal(original.program.length,32768);assert.equal(original.program[0],1);assert.equal(edited.program.length,32768);assert.equal(edited.program[0],2);
 for(const build of [original,edited]){assert.match(build.workspaceSha256,/^[0-9a-f]{64}$/);assert.equal(build.compilerVersion,'fixture compiler');assert.equal(build.debugInfo.format,'fixture-symbols');assert.equal(build.debugInfo.symbols,'fixture symbol text');assert.equal(build.lessonId,'coordinate-transfer');assert.equal(build.fileId,challengeFile(e).id);}
 assert.notEqual(original.workspaceSha256,edited.workspaceSha256);assert.equal(e.storage.size,0);
 e.e.transferCancel.click();assert.equal(e.jobs[0].options.signal.aborted,true);
});
test('Guided lesson file stays separate from the Challenge file',async()=>{
 const e=await start();e.e.learningTabGuided.click();e.e.learningSelect.value='ghost-position';e.e.learningSelect.fire('change');
 const before=e.requests.length;e.e.learningAction.click();await until(()=>e.requests.length>before);respond(e.requests.at(-1),source);await flush();await flush();
 const guided=files(e).files.filter(file=>/^lesson-ghost-position--[0-9a-f]{32}$/.test(file.id));assert.equal(guided.length,1);assert.equal(challengeFile(e),undefined);
 e.e.learningTabChallenge.click();await openChallenge(e);const created=challengeFile(e);
 assert.ok(created);assert.notEqual(created.id,guided[0].id);assert.notEqual(created.path,guided[0].path);
 const after=files(e).files.find(file=>file.id===guided[0].id);assert.equal(after.source,guided[0].source);assert.equal(after.path,guided[0].path);
});
test('main-entry builds never become the Challenge baseline and running-program replacement is confirmed',async()=>{
 const e=await start();await openChallenge(e);
 e.value('void startSession()');await until(()=>e.builds.length===1);e.builds[0].resolve(compiled(9));await until(()=>!e.value('starting'));e.instances[0].frame({width:160,height:144});await flush();
 assert.equal(e.e.transferBuild.textContent,'Build & run original');assert.equal(e.e.transferVerify.disabled,true);
 const main=e.instances[0];e.setConfirm(false);e.e.transferBuild.click();await until(()=>e.builds.length===2);e.builds[1].resolve(compiled(1));await flush();await flush();
 assert.equal(main.stops,0);assert.equal(e.instances.length,1);assert.equal(e.e.transferBuild.textContent,'Build & run original');
 e.setConfirm(true);await runOriginal(e);assert.equal(main.stops,1);assert.equal(e.e.transferBuild.textContent,'Stop & build my attempt');
});
test('a running baseline is kept when replacement is declined, and no attempt is measured',async()=>{
 const e=await setup();const a=e.instances.at(-1);editChallenge(e,attempt);e.setConfirm(false);
 e.e.transferBuild.click();await until(()=>e.builds.length===2);e.builds[1].resolve(compiled(2));await flush();await flush();
 assert.equal(a.stops,0);assert.equal(e.instances.length,1);assert.equal(e.e.transferVerify.disabled,true);assert.equal(e.jobs.length,0);
});
test('actual Challenge file edit and panel navigation cancel local verification without stopping live game',async()=>{
 const e=await setup();await makeAttempt(e);const a=e.instances.at(-1),stops=a.stops;e.e.transferVerify.click();editChallenge(e,attempt+'\n; extra');assert.equal(e.jobs[0].options.signal.aborted,true);assert.equal(a.stops,stops);assert.equal(e.e.transferVerify.disabled,true);
 editChallenge(e,attempt);e.e.transferVerify.click();assert.equal(e.jobs.length,2);e.e.learningClose.click();assert.equal(e.jobs[1].options.signal.aborted,true);assert.equal(challengeFile(e).source,attempt);assert.equal(a.stops,stops);e.e.learningToggle.click();assert.equal(e.e.transferVerify.disabled,false);
 e.value('modernWorkbench.setCompact(true)');e.e.transferEdit.click();assert.equal(e.e.learningPanel.hidden,true);assert.equal(e.document.activeElement,e.e.source);assert.equal(challengeFile(e).source,attempt);assert.equal(mainFile(e).source,source);
});
test('lesson switch preserves independent baseline and leaves the Challenge file and build untouched',async()=>{
 const e=await setup();await makeAttempt(e);const build=e.value('lastBuild');e.e.transferVerify.click();e.e.learningSelect.value='ghost-height';e.e.learningSelect.fire('change');assert.equal(e.jobs[0].options.signal.aborted,false);assert.equal(e.value('lastBuild'),build);assert.equal(challengeFile(e).source,attempt);assert.match(e.e.transferReady.textContent,/Check this exact build/);e.e.transferCancel.click();
});
test('deleting and recreating the Challenge file discards the baseline and needs a new matched run',async()=>{
 const e=await setup();const first=challengeFile(e),snapshot=files(e);
 e.value(`controller.updateWorkspace(${JSON.stringify(snapshot.files.filter(file=>file.id!==first.id))},{entryFileId:${JSON.stringify(snapshot.entry)},activeFileId:${JSON.stringify(snapshot.entry)}})`);
 e.value('learningWorkbench.refresh()');assert.equal(e.e.transferBuild.textContent,'Build & run original');assert.equal(e.e.transferVerify.disabled,true);assert.equal(e.e.transferBuild.disabled,true);
 await openChallenge(e);const second=challengeFile(e);assert.ok(second);assert.notEqual(second.id,first.id);
 assert.equal(e.e.transferBuild.textContent,'Build & run original');assert.equal(e.e.transferVerify.disabled,true);
 await runOriginal(e);assert.equal(e.e.transferBuild.textContent,'Stop & build my attempt');
});
test('reopening a rediscovered Challenge file reuses it and re-reads the canonical sample',async()=>{
 const e=await setup();const first=challengeFile(e),count=files(e).files.length,before=e.requests.length;
 e.value('lessonFileLinks.clear()');e.value('learningWorkbench.refresh()');
 e.e.transferOriginal.click();await until(()=>e.requests.length>before);respond(e.requests.at(-1),source);await flush();await flush();
 assert.equal(files(e).files.length,count);assert.equal(challengeFile(e).id,first.id);
});
test('fresh independent practice captures original without confirming a lesson prediction',async()=>{
 const e=await start();
 assert.equal(e.e.learningPrediction.value,'');assert.equal(e.e.transferBuild.textContent,'Build & run original');assert.equal(e.e.transferBuild.disabled,true);
 await openChallenge(e);assert.equal(e.e.transferBuild.disabled,false);
 e.e.transferBuild.click();await until(()=>e.builds.length===1);e.builds[0].resolve(compiled(1));await until(()=>e.instances.length>0);await until(()=>!e.value('starting'));assert.equal(e.e.transferBuild.textContent,'Build & run original');e.instances[0].frame({width:160,height:144});await flush();
 assert.equal(e.e.transferBuild.textContent,'Stop & build my attempt');assert.equal(e.e.learningPrediction.value,'');assert.match(e.e.learningProgress.textContent,/Step 1/);
 await makeAttempt(e);assert.equal(e.e.transferVerify.disabled,false);assert.equal(e.e.learningPrediction.value,'');
});
test('opening the Challenge file never asks to replace or changes existing main experiments',async()=>{
 const e=environment();respond(e.requests[0],source);await flush();edit(e,'keep my experiments');await openLearning(e);e.e.learningTabChallenge.click();e.e.coordinateTransfer.open=true;e.e.coordinateTransfer.fire('toggle');
 assert.equal(e.e.transferBuild.disabled,true);e.setConfirm(false);const main=mainFile(e);
 const before=e.requests.length;e.e.transferOriginal.click();await until(()=>e.requests.length>before);respond(e.requests.at(-1),source);await flush();await flush();
 assert.equal(mainFile(e).source,main.source);assert.equal(mainFile(e).source,'keep my experiments');assert.equal(challengeFile(e).source,source);assert.equal(e.builds.length,0);assert.equal(e.e.transferBuild.disabled,false);
});
