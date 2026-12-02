'use strict';
// Real UI/controller modules with DOM/runtime doubles; not browser visual QA.
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {environment,respond,flush,edit,until,openLearning}=require('./test_room_ui.cjs');
const source=fs.readFileSync(path.join(__dirname,'../src/examples/ghost-garden.asm'),'utf8'),variant=source.replace('DEF START_X           EQU 80','DEF START_X           EQU 96');
async function ready(options){const e=environment(options);respond(e.requests[0],source);await flush();return e;}
// File-first lessons start at Load even when main matches the sample. Tests that run the
// original from main use the explicit legacy path (Reset drawer → Load into build entry).
// openLearning now stays on the Load slide (whose primary action opens the lesson file), so
// move to Predict explicitly; otherwise predict() would click "Open lesson file" instead.
// The footer drawers are real controls: Reset holds the legacy load and Clear, Ask Kiro holds the question button.
function openDrawer(e,toggle){if(e.e[toggle].attrs['aria-expanded']!=='true')e.e[toggle].click();assert.equal(e.e[toggle].attrs['aria-expanded'],'true');assert.equal(e.e.learningDrawer.hidden,false);}
function closeDrawer(e){if(!e.e.learningDrawer.hidden)e.e.learningDrawerClose.click();assert.equal(e.e.learningDrawer.hidden,true);}
async function loadLegacy(e){openDrawer(e,'learningResetToggle');
 if(!e.e.learningLoad.hidden){const before=e.requests.length;e.e.learningLoad.click();await until(()=>e.requests.length>before);respond(e.requests.at(-1),source);await flush();}
 // Compact layouts return to the source view after the sample loads, closing Learning; reopen before navigating.
 if(e.e.learningPanel.hidden)await openLearning(e);else closeDrawer(e);
 show(e,1);}
async function openLegacy(e){await openLearning(e);await loadLegacy(e);}
// The one native lesson list holds only the computer on the shelf: its project lessons, then its own challenges.
// Choosing an entry only selects it. A value that is not in the list (another computer's lesson) is refused by the workbench.
function select(e,id){e.e.learningSelect.value=id;e.e.learningSelect.fire('change');}
const optionIds=e=>Array.from(e.e.learningSelect.children).map(option=>option.value);
const catalogUrl=require('node:url').pathToFileURL(path.join(__dirname,'../src/learning-catalog.mjs')).href;
const workbenchUrl=require('node:url').pathToFileURL(path.join(__dirname,'../src/learning-workbench.mjs')).href;
async function listFor(machineId){
 const {LEARNING_PATHS}=await import(catalogUrl),{projectLessonsFor}=await import(workbenchUrl);
 const native=LEARNING_PATHS.find(item=>item.machineId===machineId).lessons;
 return {project:projectLessonsFor(machineId).map(item=>item.id),native:[...native],all:[...projectLessonsFor(machineId).map(item=>item.id),...native]};
}
function predict(e,value='0'){e.e.learningPrediction.value=value;e.e.learningPrediction.fire('change');e.e.learningAction.click();}
async function run(e,fill=1){const count=e.builds.length;e.e.learningAction.click();await until(()=>e.builds.length>count);e.builds.at(-1).resolve({program:new Uint8Array(32768).fill(fill),diagnostics:[],compilerVersion:'fixture compiler'});await until(()=>!e.value('starting'));const a=e.instances.at(-1);a.frame({width:160,height:144});await flush();return a;}
async function changed(e){await openLegacy(e);predict(e);await run(e);edit(e,variant);await run(e,2);}
// Carousel helpers: drive the slide that is actually on screen with Previous/Next.
const shown=e=>Number(/^Step (\d+) of 6/.exec(e.e.learningSlideTitle.textContent)[1])-1;
function show(e,index){for(let n=0;n<6&&shown(e)!==index;n++)(shown(e)>index?e.e.learningPrev:e.e.learningNext).click();assert.equal(shown(e),index);return e;}
// Load slide primary action. Opens the linked lesson file when the host supports one.
function openFileAction(e){show(e,0);e.e.learningAction.click();}
// Edit slide primary action: focuses the source, or the linked lesson file.
function editAction(e){show(e,3);e.e.learningAction.click();}
function finish(e){e.e.learningAction.click();assert.equal(e.document.activeElement,e.e.learningEvidenceHeading);e.e.learningObserved.checked=true;e.e.learningObserved.fire('change');e.e.learningAnswer.value='1';e.e.learningAnswer.fire('change');}

test('prediction acknowledgement expires when the original runs, not after a failed attempt',async()=>{
 const e=await ready();await openLegacy(e);predict(e);
 assert.match(e.e.learningNotice.textContent,/Prediction recorded/);
 e.e.learningClose.click();await openLearning(e);assert.match(e.e.learningNotice.textContent,/Prediction recorded/);
 e.e.learningAction.click();await until(()=>e.builds.length===1);e.builds[0].reject(Error('bad opcode'));await until(()=>!e.value('starting'));
 assert.match(e.e.learningNotice.textContent,/Prediction recorded/);
 await run(e);assert.equal(e.e.learningNotice.textContent,'');
 edit(e,variant);await run(e,2);finish(e);assert.doesNotMatch(e.e.learningNotice.textContent,/Run the original/);
 e.e.learningSaveProgress.click();await flush();e.value('learningWorkbench.refresh()');assert.match(e.e.learningNotice.textContent,/Completion saved in this browser/);
});

test('Learning is opt-in: opening and lesson selection never edit, build, switch, save or contact Kiro',async()=>{
 const e=await ready(),requests=e.requests.length;await openLearning(e);assert.equal(e.e.learningPanel.hidden,false);assert.equal(e.e.source.value,source);assert.equal(e.builds.length,0);assert.equal(e.storage.size,0);assert.equal(e.requests.length,requests);
 // The Kiro explanation lives in the Ask Kiro drawer of the footer.
 openDrawer(e,'learningKiroToggle');assert.match(e.e.learningKiroState.textContent,/Lessons run locally/);assert.match(e.e.learningKiroState.textContent,/copy a reviewed question to your own Kiro, then import its reply/);closeDrawer(e);
 // Recovery appears only when stored records need it.
 assert.equal(e.e.learningRecovery.hidden,true);
 // One native list: the shelf computer's own lessons. Another computer's lesson is not offered, and asking for it is refused.
 const expected=await listFor('gameboy'),current=e.e.learningSelect.value;
 assert.deepEqual(optionIds(e),expected.all);assert.equal(current,expected.native[0]);
 select(e,'atari-colour');assert.equal(e.e.learningSelect.value,current);assert.equal(e.value('controller.current'),'gameboy');assert.equal(e.e.source.value,source);assert.doesNotMatch(e.e.learningProgress.textContent,/Paused/);
 select(e,'ghost-height');assert.equal(e.e.learningSelect.value,'ghost-height');assert.equal(e.value('controller.current'),'gameboy');assert.equal(e.e.source.value,source);
 assert.equal(e.builds.length,0);assert.equal(e.storage.size,0);assert.equal(e.requests.length,requests);
 e.e.learningClose.click();assert.equal(e.document.activeElement,e.e.learningToggle);assert.equal(e.e.learningPanel.hidden,true);
});
test('complete journey requires real wiring events, local explanation, self-report and explicit save',async()=>{
 const e=await ready();await changed(e);assert.match(e.e.learningProgress.textContent,/Step 6/);assert.equal(e.e.learningCompletion.hidden,true);
 finish(e);assert.match(e.e.learningProgress.textContent,/complete this session/);assert.equal(e.e.learningCompletion.hidden,false);assert.equal(e.storage.size,0);
 // Save and export are Reflect actions. Nothing is saved or downloaded until one is pressed.
 assert.equal(e.e.learningSaveProgress.disabled,false);assert.equal(e.e.learningExportProject.disabled,false);assert.equal(e.authority('second-life.learning.v1').records.length,0);
 e.e.learningSaveProgress.click();await flush();assert.equal(e.authority('second-life.learning.v1').records.length,1);assert.equal(e.storage.size,0);assert.match(e.e.learningNotice.textContent,/Completion saved in this browser/);assert.equal(e.e.learningSaved.hidden,false);assert.match(e.e.learningSaved.textContent,/^Saved in this browser on \d{4}-\d{2}-\d{2}\.$/);
 const saved=JSON.stringify(e.authority('second-life.learning.v1'));assert.ok(!saved.includes('DEF START_X'));assert.match(e.e.learningEvidence.textContent,/Original and edited builds ran/);
 e.e.learningAction.click();assert.equal(e.e.learningSelect.value,'ghost-height');assert.equal(e.e.source.value,variant);
});
test('opening build-evidence disclosure also counts inspection without requiring a second button',async()=>{
 const e=await ready();await changed(e);e.e.learningEvidenceDetails.open=true;e.e.learningEvidenceDetails.fire('toggle');e.e.learningObserved.checked=true;e.e.learningObserved.fire('change');e.e.learningAnswer.value='1';e.e.learningAnswer.fire('change');assert.equal(e.e.learningCompletion.hidden,false);
});
test('Reflect shows short evidence checks; raw hashes appear only after an explicit request',async()=>{
 const e=await ready();await changed(e);show(e,5);e.e.learningAction.click();
 assert.doesNotMatch(e.e.learningEvidence.textContent,/SHA-256/);assert.match(e.e.learningEvidence.textContent,/Original and edited builds ran/);assert.doesNotMatch(e.e.learningEvidence.textContent,/Kiro assessment/);
 assert.equal(e.e.learningEvidenceRaw.hidden,true);assert.equal(e.e.learningEvidenceRaw.textContent,'');
 e.e.learningEvidenceRawToggle.click();assert.equal(e.e.learningEvidenceRaw.hidden,false);assert.match(e.e.learningEvidenceRaw.textContent,/Edited native SHA-256: /);
 assert.equal(e.e.learningEvidenceRawToggle.attrs['aria-expanded'],'true');
 // Quiz and the learner's own observation checkbox still gate completion.
 assert.equal(e.e.learningCompletion.hidden,true);e.e.learningObserved.checked=true;e.e.learningObserved.fire('change');assert.equal(e.e.learningCompletion.hidden,true);
 e.e.learningAnswer.value='1';e.e.learningAnswer.fire('change');assert.equal(e.e.learningCompletion.hidden,false);
 e.e.learningEvidenceRawToggle.click();assert.equal(e.e.learningEvidenceRaw.hidden,true);assert.equal(e.e.learningEvidenceRaw.textContent,'');
});
test('failed, cancelled and stale runtime runs never complete a lesson',async()=>{
 const e=await ready();await openLegacy(e);predict(e);e.e.learningAction.click();await until(()=>e.builds.length===1);e.builds[0].reject(Error('bad opcode'));await until(()=>!e.value('starting'));assert.match(e.e.learningProgress.textContent,/Step 3/);
 e.e.learningAction.click();await until(()=>e.builds.length===2);e.e.stopBtn.click();e.builds[1].resolve({program:new Uint8Array(32768),diagnostics:[]});await flush();assert.equal(e.instances.length,0);
 const a=await run(e);edit(e,variant);const count=e.builds.length;e.e.learningAction.click();await until(()=>e.builds.length>count);e.e.stopBtn.click();a.frame({width:160,height:144});e.builds.at(-1).resolve({program:new Uint8Array(32768).fill(2),diagnostics:[]});await flush();assert.equal(e.e.learningCompletion.hidden,true);
});
test('source edits invalidate completion, while close and restart preserve source/runtime',async()=>{
 const e=await ready();await changed(e);finish(e);const a=e.instances.at(-1),stops=a.stops;
 e.e.learningClose.click();await openLearning(e);assert.equal(e.e.learningCompletion.hidden,false);edit(e,variant+'; more');assert.equal(e.e.learningCompletion.hidden,true);assert.match(e.e.learningProgress.textContent,/Step 4/);
 openDrawer(e,'learningResetToggle');e.e.learningReset.click();assert.equal(e.e.source.value,variant+'; more');assert.equal(a.stops,stops);assert.match(e.e.learningProgress.textContent,/Step 1/);assert.equal(e.e.learningDrawer.hidden,true);
});
test('sample replacement and machine-switch cancellation preserve edits and running work',async()=>{
 const e=await ready();await changed(e);e.setConfirm(false);const a=e.instances.at(-1);openDrawer(e,'learningResetToggle');e.e.learningLoad.click();respond(e.requests.at(-1),source);await flush();assert.equal(e.e.source.value,variant);assert.equal(a.stops,0);
 // Learning never switches the computer. A switch is a shelf action, and cancelling its dialog keeps the edits and the running machine.
 e.machine('spectrum').click();await until(()=>e.e.switchDialog.open);e.e.cancelSwitch.click();await flush();assert.equal(e.value('controller.current'),'gameboy');assert.equal(e.e.source.value,variant);assert.equal(a.stops,0);
 assert.deepEqual(optionIds(e),(await listFor('gameboy')).all);
});
test('corrupt progress and unavailable storage leave source intact and never claim saved',async()=>{
 const e=await ready();e.storage.set('second-life.learning.v1','broken');await changed(e);finish(e);e.e.learningSaveProgress.click();await flush();assert.equal(e.storage.get('second-life.learning.v1'),'broken');assert.match(e.e.learningNotice.textContent,/not saved/);
 e.storage.delete('second-life.learning.v1');e.setStorageError(true);e.e.learningSaveProgress.click();await flush();assert.match(e.e.learningNotice.textContent,/not saved/);assert.equal(e.e.source.value,variant);
});
test('clear saved completion requires confirmation, touches only learning key and preserves current checks',async()=>{
 const e=await ready();await changed(e);finish(e);
 // Clear is a Reset drawer action and exists only once there is a record to clear.
 openDrawer(e,'learningResetToggle');assert.equal(e.e.learningClearProgress.hidden,true);closeDrawer(e);
 e.e.learningSaveProgress.click();await flush();e.storage.set('unrelated','keep');
 openDrawer(e,'learningResetToggle');assert.equal(e.e.learningClearProgress.hidden,false);e.setConfirm(false);e.e.learningClearProgress.click();await flush();assert.equal(e.authority('second-life.learning.v1').records.length,1);assert.equal(e.e.learningClearProgress.hidden,false);
 e.setConfirm(true);e.e.learningClearProgress.click();await flush();assert.equal(e.authority('second-life.learning.v1').records.length,0);assert.equal(e.storage.get('unrelated'),'keep');assert.equal(e.e.learningClearProgress.hidden,true);assert.equal(e.e.learningCompletion.hidden,false);assert.equal(e.e.source.value,variant);
});
test('compact Learning can return to source, Run, Files, commands and other support panels',async()=>{
 const e=await ready();e.value('modernWorkbench.setCompact(true)');await openLearning(e);assert.equal(e.e.ideOutputToggle.attrs['aria-expanded'],'false');
 // The Edit slide's primary action is the way back to the source editor.
 await loadLegacy(e);predict(e);await run(e);editAction(e);assert.equal(e.e.learningPanel.hidden,true);assert.equal(e.document.activeElement,e.e.source);
 await openLearning(e);e.e.ideRunToggle.click();assert.equal(e.e.learningPanel.hidden,true);assert.equal(e.e.ideRunPanel.hidden,false);
 await openLearning(e);e.e.ideFilesToggle.click();assert.equal(e.e.learningPanel.hidden,true);
 // A project lesson is chosen from the same one list. It shows the Game Boy source lesson inline, and choosing a challenge hides it again.
 await openLearning(e);select(e,'project-gameboy-source');assert.equal(e.e.learningPanel.hidden,false);assert.equal(e.e.creationGuide.hidden,false);assert.equal(e.e.learningProjectView.hidden,false);
 select(e,(await listFor('gameboy')).native[0]);assert.equal(e.e.creationGuide.hidden,true);assert.equal(e.e.learningProjectView.hidden,true);
 e.e.learningPanel.fire('keydown',{key:'Escape',stopPropagation(){}});assert.equal(e.document.activeElement,e.e.learningToggle);
});
test('optional Kiro question stays local, uses Learn, resets sharing choices and preserves unsent prompt on cancel',async()=>{
 const e=await ready(),requests=e.requests.length;await openLearning(e);openDrawer(e,'learningKiroToggle');e.e.kiroInstruction.value='My existing question';e.setConfirm(false);e.e.learningKiro.click();assert.equal(e.e.kiroInstruction.value,'My existing question');assert.equal(e.e.learningPanel.hidden,false);
 e.setConfirm(true);e.e.kiroIncludeSource.checked=true;e.e.kiroIncludeDiagnostics.checked=true;e.e.learningKiro.click();assert.equal(e.e.kiroMode.value,'learn');assert.match(e.e.kiroInstruction.value,/hints before a full solution/);assert.equal(e.e.kiroIncludeSource.checked,false);assert.equal(e.e.kiroIncludeDiagnostics.checked,false);assert.equal(e.e.kiroShare.checked,false);assert.equal(e.e.kiroSend.disabled,true);assert.equal(e.requests.length,requests);assert.equal(e.e.source.value,source);assert.equal(e.e.learningPanel.hidden,true);assert.equal(e.e.kiroPanel.hidden,false);
});

test('two-file challenge cannot reuse completion after collapsing the include and rebuilding identical bytes',async()=>{
 const e=await ready();await openLearning(e);select(e,'gameboy-files');await loadLegacy(e);predict(e,'1');await run(e);
 const line=variant.split('\n').find(value=>value.startsWith('DEF START_X'));
 const files=[{id:'main',path:'GARDEN.ASM',source:variant.replace(line,'INCLUDE "config.inc"')},{id:'config',path:'config.inc',source:line+'\n'}];
 e.value(`controller.updateWorkspace(${JSON.stringify(files)},{entryFileId:'main',activeFileId:'config'})`);await run(e,2);
 e.e.learningAction.click();e.e.learningObserved.checked=true;e.e.learningObserved.fire('change');e.e.learningAnswer.value='2';e.e.learningAnswer.fire('change');assert.equal(e.e.learningCompletion.hidden,false);
 e.value(`controller.updateWorkspace(${JSON.stringify([{id:'main',path:'GARDEN.ASM',source:variant}])},{entryFileId:'main',activeFileId:'main'})`);assert.equal(e.e.learningCompletion.hidden,true);
 await run(e,2);assert.equal(e.value('lastBuild.dependencies.length'),1);assert.equal(e.e.learningCompletion.hidden,true);assert.match(e.e.learningProgress.textContent,/Step 5/);
});

// Workbench-side identity gate only. The positive path needs a linked lesson file and the real adapter's
// startup reading, which this DOM double does not provide, so no measured value is claimed here.
test('startup position readout stays hidden for an unlinked or forged identity and the expected note stays labeled',async()=>{
 const e=await ready();await changed(e);
 const forged=build=>`learningWorkbench.positionSample({machineId:'gameboy',lessonId:'ghost-position',fileId:'main',epoch:1,build:${build},oamX:80,oamY:72,frame:1})`;
 e.value(forged(`{binarySha256:'a',sourceSha256:'b',lessonId:'ghost-position',fileId:'main'}`));
 e.value(forged('null'));
 e.value(`learningWorkbench.positionEnded({lessonId:'ghost-position',fileId:'main',epoch:1})`);
 show(e,2);assert.equal(e.e.learningMeasuredRun.hidden,true);assert.equal(e.e.learningMeasuredRun.textContent,'');
 show(e,4);assert.equal(e.e.learningMeasuredRebuild.hidden,true);assert.equal(e.e.learningMeasuredRebuildText.textContent,'');
 assert.match(e.e.learningExpectedNote.textContent,/^Expected: /);
});

// One native lesson list: deterministic DOM/runtime doubles, not browser or live-account evidence. The list belongs to the computer on the shelf.
// The tests drive the real #learningSelect and read #learningPathSummary from room.html. A computer switch is a real shelf action, and
// the room's own render path refreshes Learning (no manual refresh call).
const roomHtml=fs.readFileSync(path.join(__dirname,'../src/room.html'),'utf8');
async function switchComputer(e,id,text='; placeholder sample\n'){
 const before=e.requests.length;e.machine(id).click();await flush();
 if(e.requests.length>before){respond(e.requests.at(-1),text);await flush();}
 // Compact layouts return to the source view after a switch, closing Learning. Reopening is a real user action.
 if(e.e.learningPanel.hidden)await openLearning(e);
}
const slice=(from,to)=>{const start=roomHtml.indexOf(from),end=roomHtml.indexOf(to,start);assert.ok(start>=0&&end>start,`${from} … ${to}`);return roomHtml.slice(start,end);};
test('the real Learning markup has one native lesson select, a Reset drawer with the legacy load, Reflect save/export and a hidden recovery banner',()=>{
 const panel=slice('<section id="learningPanel"','<section id="remixGuide"');
 // One native select, no separate filters, goal controls, lesson cards or modal browser.
 assert.equal((panel.match(/<select id="learningSelect"[^>]*>/g)||[]).length,1);assert.match(panel,/<select id="learningSelect" aria-label="Lesson"/);
 for(const id of ['learningGoal','learningGoalStatus','learningMachine','learningPicker','learningBrowse','learningLessonCards','learningProjectCards','learningStartBack','learningBrowseClose','learningCourse','learningMore'])assert.ok(!panel.includes(`id="${id}"`),`${id} is gone`);
 assert.doesNotMatch(panel,/<span[^>]*>More<\/span>/);
 // The legacy load and Clear live in the Reset drawer. They are not on the Load slide.
 const reset=slice('id="learningDrawerReset"','id="learningDrawerKiro"');
 assert.ok(reset.includes('id="learningLoad"'));assert.ok(reset.includes('id="learningClearProgress"'));assert.ok(reset.includes('id="learningReset"'));
 const load=slice('id="learningSlide0"','id="learningSlide1"');assert.ok(!load.includes('id="learningLoad"'));
 // Completion save and export are Reflect actions.
 const reflect=slice('id="learningSlide5"','id="learningChallengePane"');
 assert.ok(reflect.includes('id="learningSaveProgress"'));assert.ok(reflect.includes('id="learningExportProject"'));assert.ok(!reflect.includes('id="learningClearProgress"'));
 // The recovery banner is a region that stays hidden until records need attention.
 assert.match(panel,/<section id="learningRecovery"[^>]*role="region"[^>]*hidden>/);
 // The step badge exists once and is labelled at runtime as "Step N of 6" (see the carousel helper).
 assert.ok(panel.includes('id="learningSlideTitle"'));assert.equal((roomHtml.match(/id="learningSelect"/g)||[]).length,1);
});
test('the workbench exposes no test-only goal handle and shows the path summary for the shelf computer',async()=>{
 const {LEARNING_PATHS}=await import(catalogUrl);
 const e=await ready();await openLearning(e);
 assert.equal(e.value('typeof learningWorkbench.goal'),'undefined');
 const shelf=LEARNING_PATHS.find(item=>item.machineId==='gameboy');
 assert.equal(e.e.learningPathSummary.textContent,`${shelf.title} · 0 of ${shelf.lessons.length} complete`);
 assert.equal(e.e.learningPillTitle.textContent,e.e.learningTitle.textContent);
});
test('the one lesson list follows the shelf computer across switches and never edits, builds, runs or saves',async()=>{
 const {LEARNING_PATHS}=await import(catalogUrl);
 const e=await ready();await openLearning(e);const requests=e.requests.length,text=e.e.source.value;
 const first=machineId=>LEARNING_PATHS.find(item=>item.machineId===machineId).lessons[0];
 assert.deepEqual(optionIds(e),(await listFor('gameboy')).all);assert.equal(e.e.learningSelect.value,first('gameboy'));
 select(e,'ghost-position');
 assert.equal(e.e.learningSelect.value,'ghost-position');
 assert.equal(e.value('controller.current'),'gameboy');assert.equal(e.e.source.value,text);assert.equal(e.requests.length,requests);assert.equal(e.builds.length,0);assert.equal(e.instances.length,0);assert.equal(e.storage.size,0);
 // The shelf remaps the list. A first visit carries the goal of the lesson being left onto the new computer's own lesson for that goal, and no Game Boy lesson is offered on it.
 // ghost-position is the Move goal, so the first NES visit opens nes-position, not the first NES lesson.
 await switchComputer(e,'nes');
 assert.equal(e.value('controller.current'),'nes');
 assert.deepEqual(optionIds(e),(await listFor('nes')).all);assert.ok(!optionIds(e).includes('ghost-position'));assert.equal(e.e.learningSelect.value,'nes-position');assert.notEqual(e.e.learningSelect.value,first('nes'));
 assert.doesNotMatch(e.e.learningProgress.textContent,/Paused/);assert.equal(e.builds.length,0);assert.equal(e.instances.length,0);assert.equal(e.storage.size,0);
 // Choosing a lesson on this computer only selects it. Nothing is substituted or built.
 select(e,'nes-boundary');
 assert.equal(e.e.learningSelect.value,'nes-boundary');assert.equal(e.value('controller.current'),'nes');
 const keyproofText=fs.readFileSync(path.join(__dirname,'../src/programs/dos/KEYPROOF.asm'),'utf8');
 const beforeDos=e.requests.length;
 await switchComputer(e,'dos',keyproofText);
 // The DOS mock starts from its own machine .COM starter, not from the KEYPROOF.asm text offered to a fetch.
 // Capture that baseline and check it is the starter, so the no-overwrite assertions below compare against what the mock really holds.
 const dosBaseline=e.e.source.value;
 for(const pattern of [/\bbits 16\b/i,/\bcpu 8086\b/i,/\borg 0x100\b/i,/\bint 0x20\b/i])assert.match(dosBaseline,pattern);
 const requestText=request=>{if(typeof request==='string')return request;try{return JSON.stringify(request);}catch{return String(request&&request.url);}};
 const dosFetches=e.requests.slice(beforeDos).map(requestText);
 assert.ok(!dosFetches.some(value=>/dos-boundary\.asm/.test(value)),'switching to DOS never fetches the dos-boundary sample');
 assert.equal(e.value('controller.current'),'dos');assert.deepEqual(optionIds(e),(await listFor('dos')).all);assert.equal(e.e.learningSelect.value,'dos-boundary');assert.notEqual(e.e.learningSelect.value,'dos-banner');assert.doesNotMatch(e.e.learningProgress.textContent,/Paused/);
 select(e,'dos-boundary');
 assert.equal(e.e.learningSelect.value,'dos-boundary');assert.doesNotMatch(e.e.learningProgress.textContent,/Paused/);
 // The dedicated sample is fetched only by an explicit Open. Choosing the lesson leaves the DOS source as it was.
 assert.equal(e.e.source.value,dosBaseline);assert.notEqual(e.e.source.value,'');
 assert.ok(!e.requests.slice(beforeDos).map(requestText).some(value=>/dos-boundary\.asm/.test(value)),'no dos-boundary sample fetch before an explicit Open');
 assert.equal(e.builds.length,0);assert.equal(e.instances.length,0);assert.equal(e.storage.size,0);
 // The list keeps following the shelf computer. The Stop-at-a-wall goal carried from DOS opens the first Commodore 64 visit at c64-boundary.
 await switchComputer(e,'c64');
 assert.equal(e.value('controller.current'),'c64');assert.deepEqual(optionIds(e),(await listFor('c64')).all);assert.equal(e.e.learningSelect.value,'c64-boundary');assert.doesNotMatch(e.e.learningProgress.textContent,/Paused/);
 assert.equal(e.builds.length,0);assert.equal(e.instances.length,0);assert.equal(e.storage.size,0);
});
test('Atari 2600, Spectrum and DOS boundary lessons open from their own shelf without editing, building, running or saving',async()=>{
 const {lessonById}=await import(catalogUrl);
 const e=await ready();await openLearning(e);
 for(const [machineId,lessonId] of [['atari2600','atari2600-boundary'],['spectrum','spectrum-boundary'],['dos','dos-boundary']]){
  await switchComputer(e,machineId);
  const lesson=lessonById(lessonId),text=e.e.source.value,requests=e.requests.length;
  assert.equal(e.value('controller.current'),machineId);assert.ok(optionIds(e).includes(lessonId),`${lessonId} is on the ${machineId} shelf list`);
  select(e,lessonId);
  assert.equal(e.e.learningSelect.value,lessonId);assert.equal(e.e.learningTitle.textContent,lesson.title);assert.equal(e.e.learningFrom.textContent,lesson.from);assert.equal(e.e.learningTo.textContent,lesson.to);
  assert.doesNotMatch(e.e.learningProgress.textContent,/Paused/);
  // Neither the title nor the lesson text implies a visible movable wall on the Atari 2600.
  if(machineId==='atari2600')assert.doesNotMatch(e.e.learningTitle.textContent,/movable|visible wall|marker/i);
  // Choosing the lesson again never edits, fetches, builds, runs or saves.
  select(e,lessonId);
  assert.equal(e.e.source.value,text);assert.equal(e.requests.length,requests);assert.equal(e.builds.length,0);assert.equal(e.instances.length,0);assert.equal(e.storage.size,0);
 }
});
test('switching to another computer shows only that lesson’s output and leaves the earlier lesson’s notice behind',async()=>{
 const {lessonById}=await import(catalogUrl);
 const e=await ready();await openLearning(e);
 const gb=lessonById('ghost-position'),nes=lessonById('nes-position');
 select(e,'ghost-position');
 assert.equal(e.e.learningFrom.textContent,gb.from);assert.equal(e.e.learningTitle.textContent,gb.title);
 await switchComputer(e,'nes');
 select(e,nes.id);
 assert.equal(e.e.learningSelect.value,nes.id);assert.equal(e.e.learningTitle.textContent,nes.title);
 assert.equal(e.e.learningFrom.textContent,nes.from);assert.equal(e.e.learningTo.textContent,nes.to);
 assert.doesNotMatch(e.e.learningFrom.textContent+e.e.learningTo.textContent+e.e.learningChallenge.textContent,/EQU|OAM/);
 // No Game Boy position plot or measured reading crosses over to the NES lesson.
 for(const id of ['learningMeasuredRun','learningMeasuredRebuild','learningStartup4','learningGhost1','learningGhost2','learningGhost4'])assert.equal(e.e[id].hidden,true,`${id} stays hidden`);
 assert.equal(e.e.learningMeasuredRunText.textContent,'');assert.equal(e.e.learningMeasuredRebuildText.textContent,'');
 // Selecting a lesson only selects it: no build, run or save came from it, and no Game Boy text sits in the lesson notice.
 assert.equal(e.value('controller.current'),'nes');assert.doesNotMatch(e.e.learningNotice.textContent,/Game Boy/);
 assert.equal(e.builds.length,0);assert.equal(e.instances.length,0);assert.equal(e.storage.size,0);
});
test('a lesson of another computer is refused by the one list and never switches the shelf or edits source',async()=>{
 const e=await ready();await openLearning(e);const requests=e.requests.length,text=e.e.source.value;
 const before=e.e.learningSelect.value,ids=optionIds(e);
 // A tampered value for a lesson that exists on a different computer snaps back to the lesson already open.
 select(e,'nes-position');assert.equal(e.e.learningSelect.value,before);assert.deepEqual(optionIds(e),ids);
 // A value that is not a lesson at all is ignored the same way.
 select(e,'not-a-lesson');assert.equal(e.e.learningSelect.value,before);
 // A project lesson offered only for another computer is refused with a notice and does not switch the computer.
 select(e,'project-remix');assert.equal(e.e.learningSelect.value,before);assert.match(e.e.learningNotice.textContent,/Learning does not switch the computer on the shelf/);assert.equal(e.e.learningProjectView.hidden,true);
 assert.equal(e.value('controller.current'),'gameboy');assert.equal(e.e.source.value,text);assert.equal(e.requests.length,requests);assert.equal(e.builds.length,0);assert.equal(e.instances.length,0);assert.equal(e.storage.size,0);
});
test('every computer lists exactly its own path in course order, each lesson once, after its project lessons',async()=>{
 const {LEARNING_LESSONS,LEARNING_PATHS}=await import(catalogUrl),{projectLessonsFor}=await import(workbenchUrl);
 // The catalog assigns every lesson to exactly one computer path. The list can therefore never hold a lesson twice or leave one out.
 const claimed=LEARNING_PATHS.flatMap(item=>item.lessons);
 assert.equal(new Set(claimed).size,claimed.length);assert.deepEqual([...claimed].sort(),LEARNING_LESSONS.map(item=>item.id).sort());
 for(const item of LEARNING_PATHS)for(const id of item.lessons)assert.equal(LEARNING_LESSONS.find(lesson=>lesson.id===id).machineId,item.machineId,id);
 // The shelf computer's rendered list is its project lessons then its path, with the course step in each native label.
 const e=await ready();const dosSample=fs.readFileSync(path.join(__dirname,'../src/programs/dos/KEYPROOF.asm'),'utf8');
 await switchComputer(e,'dos',dosSample);
 const projects=projectLessonsFor('dos').map(item=>item.id),dos=LEARNING_PATHS.find(item=>item.machineId==='dos').lessons;
 assert.deepEqual(optionIds(e),[...projects,...dos]);assert.equal(e.e.learningSelect.value,'dos-banner');
 assert.equal(dos[2],'dos-position');assert.equal(dos[3],'dos-colour');assert.equal(dos[7],'dos-exit');assert.equal(dos[8],'dos-boundary');
 const options=Array.from(e.e.learningSelect.children);
 options.slice(0,projects.length).forEach(option=>assert.match(option.textContent,/ · project$/));
 options.slice(projects.length).forEach((option,index)=>assert.match(option.textContent,new RegExp(`^${index+1}\\. `)));
 // Choosing the last DOS lesson only selects it: the default DOS source is left alone.
 const text=e.e.source.value,requests=e.requests.length;
 select(e,'dos-boundary');
 assert.equal(e.e.learningSelect.value,'dos-boundary');assert.doesNotMatch(e.e.learningProgress.textContent,/Paused/);
 assert.equal(e.e.source.value,text);assert.equal(e.requests.length,requests);assert.equal(e.builds.length,0);assert.equal(e.instances.length,0);assert.equal(e.storage.size,0);
});
test('Change a colour lesson opens the DOS dos-colour lesson without editing, fetching, building or running, and keeps the DOS movement lesson separate',async()=>{
 const {lessonById}=await import(catalogUrl);
 const e=await ready();const dosSample=fs.readFileSync(path.join(__dirname,'../src/programs/dos/KEYPROOF.asm'),'utf8');
 await switchComputer(e,'dos',dosSample);
 const text=e.e.source.value,requests=e.requests.length,colour=lessonById('dos-colour'),move=lessonById('dos-position');
 select(e,'dos-colour');
 assert.equal(e.e.learningSelect.value,'dos-colour');
 assert.equal(e.e.learningTitle.textContent,colour.title);assert.equal(e.e.learningFrom.textContent,colour.from);assert.equal(e.e.learningTo.textContent,colour.to);
 assert.doesNotMatch(e.e.learningProgress.textContent,/Paused/);
 // Selecting a lesson never edits, fetches, builds, runs or saves.
 assert.equal(e.value('controller.current'),'dos');assert.equal(e.e.source.value,text);assert.equal(e.requests.length,requests);assert.equal(e.builds.length,0);assert.equal(e.instances.length,0);assert.equal(e.storage.size,0);
 // The movement lesson is the other dedicated lesson on the same computer; the two never share a lesson.
 select(e,'dos-position');
 assert.equal(e.e.learningSelect.value,'dos-position');assert.equal(e.e.learningFrom.textContent,move.from);assert.notEqual(move.from,colour.from);
 select(e,'dos-colour');assert.equal(e.e.learningSelect.value,'dos-colour');
 assert.equal(e.e.source.value,text);assert.equal(e.requests.length,requests);assert.equal(e.builds.length,0);assert.equal(e.instances.length,0);assert.equal(e.storage.size,0);
 // The default DOS lessons stay reachable and untouched.
 select(e,'dos-banner');assert.equal(e.e.learningSelect.value,'dos-banner');assert.equal(e.e.source.value,text);assert.equal(e.builds.length,0);
});
test('picking a lesson by hand moves between this computer’s lessons, and a forged value is ignored',async()=>{
 const e=await ready();await openLegacy(e);predict(e);
 assert.equal(e.value('learningWorkbench.snapshot().prediction'),0);
 select(e,'gameboy-boundary');assert.equal(e.e.learningSelect.value,'gameboy-boundary');
 select(e,'gameboy-palette');assert.equal(e.e.learningSelect.value,'gameboy-palette');
 // A tampered select value that is not a lesson on this computer is ignored and the select shows the real lesson again.
 select(e,'not-a-lesson');assert.equal(e.e.learningSelect.value,'gameboy-palette');
 select(e,'ghost-height');assert.equal(e.e.learningSelect.value,'ghost-height');
 select(e,'ghost-position');assert.equal(e.e.learningSelect.value,'ghost-position');
 assert.equal(e.builds.length,0);assert.equal(e.storage.size,0);
});

test('course selection exposes six ordered lessons for the shelf computer without changing the machine or source',async()=>{
 const {lessonById}=await import(catalogUrl);
 const e=await ready();await openLearning(e);const requests=e.requests.length,gameboy=await listFor('gameboy');
 assert.deepEqual(optionIds(e),gameboy.all);assert.equal(gameboy.native.length,6);assert.match(e.e.learningPathSummary.textContent,/ · 0 of 6 complete$/);
 const options=Array.from(e.e.learningSelect.children).slice(gameboy.project.length);options.forEach((option,index)=>assert.match(option.textContent,new RegExp(`^${index+1}\\. `)));
 assert.equal(e.value('controller.current'),'gameboy');assert.equal(e.e.source.value,source);assert.equal(e.requests.length,requests);assert.equal(e.builds.length,0);assert.equal(e.storage.size,0);
 // Another computer's lesson is not on this list, so the shelf cannot be switched from here.
 select(e,'dos-banner');assert.equal(e.e.learningSelect.value,gameboy.native[0]);assert.equal(e.value('controller.current'),'gameboy');assert.equal(e.e.source.value,source);assert.equal(e.requests.length,requests);assert.equal(e.builds.length,0);assert.equal(e.storage.size,0);
 // The course order and its step labels follow the shelf. Each computer keeps its own selection when Learning is closed and reopened.
 await switchComputer(e,'spectrum');
 const spectrum=await listFor('spectrum'),labelOf=id=>Array.from(e.e.learningSelect.children).find(option=>option.value===id).textContent;
 assert.deepEqual(optionIds(e),spectrum.all);assert.equal(spectrum.native.indexOf('spectrum-delay')+1,5);assert.equal(spectrum.native.indexOf('spectrum-boundary')+1,7);
 assert.equal(labelOf('spectrum-delay'),`${lessonById('spectrum-delay').courseStep}. ${lessonById('spectrum-delay').title}`);assert.match(labelOf('spectrum-delay'),/^5\. /);assert.match(labelOf('spectrum-boundary'),/^7\. /);
 select(e,'spectrum-delay');
 e.e.learningClose.click();await openLearning(e);assert.equal(e.e.learningSelect.value,'spectrum-delay');assert.equal(e.value('controller.current'),'spectrum');
 await switchComputer(e,'atari2600');assert.match(Array.from(e.e.learningSelect.children).find(option=>option.value==='atari2600-boundary').textContent,/^7\. /);
 assert.equal(e.builds.length,0);assert.equal(e.storage.size,0);
});

test('fresh DOS selection opens its first lesson without side effects and later reopen resumes the chosen lesson',async()=>{
 const e=await ready();const before=e.requests.length;
 const dosSample=fs.readFileSync(path.join(__dirname,'../src/programs/dos/KEYPROOF.asm'),'utf8');
 e.machine('dos').click();await flush();
 if(e.requests.length>before){respond(e.requests.at(-1),dosSample);await flush();}
 const settled={machine:e.value('controller.current'),source:e.e.source.value,builds:e.builds.length,storage:e.storage.size,requests:e.requests.length};
 const choices=()=>{const values=Array.from(e.e.learningPrediction.children).map(child=>child.value);return values.length&&values[0]===''?values.slice(1):values;};
 e.e.learningToggle.click();await flush();
 assert.equal(e.e.learningPanel.hidden,false);assert.equal(e.e.learningSelect.value,'dos-banner');
 assert.equal(e.value('controller.current'),settled.machine);assert.equal(e.e.source.value,settled.source);assert.equal(e.builds.length,settled.builds);assert.equal(e.storage.size,settled.storage);assert.equal(e.requests.length,settled.requests);
 const first=choices();assert.ok(first.length>0);for(const value of first)assert.match(String(value),/^\d+$/);
 select(e,'dos-exit');assert.equal(e.e.learningSelect.value,'dos-exit');
 const second=choices();for(const value of second)assert.match(String(value),/^\d+$/);
 e.e.learningClose.click();assert.equal(e.e.learningPanel.hidden,true);
 e.e.learningToggle.click();await flush();
 assert.equal(e.e.learningPanel.hidden,false);assert.equal(e.e.learningSelect.value,'dos-exit');assert.deepEqual(choices(),second);
 assert.equal(e.value('controller.current'),settled.machine);assert.equal(e.e.source.value,settled.source);assert.equal(e.builds.length,settled.builds);assert.equal(e.requests.length,settled.requests);
});

test('course progress marks only explicit saved completions and clears without changing source',async()=>{
 const e=await ready();await changed(e);finish(e);
 const savedLabel=()=>Array.from(e.e.learningSelect.children).find(option=>option.value==='ghost-position').textContent;
 assert.match(e.e.learningPathSummary.textContent,/ · 0 of 6 complete$/);assert.ok(!savedLabel().includes('saved'));
 e.e.learningSaveProgress.click();await flush();assert.match(e.e.learningPathSummary.textContent,/ · 1 of 6 complete$/);assert.match(savedLabel(),/ · saved$/);
 // Clear lives in the Reset drawer and appears once a record exists.
 openDrawer(e,'learningResetToggle');assert.equal(e.e.learningClearProgress.hidden,false);
 e.e.learningClearProgress.click();await flush();assert.match(e.e.learningPathSummary.textContent,/ · 0 of 6 complete$/);assert.ok(!savedLabel().includes('saved'));assert.equal(e.e.source.value,variant);assert.equal(e.e.learningCompletion.hidden,false);
});

test('rendered prediction and answer choices place the correct value evenly across all 47 lessons',async()=>{
 const {LEARNING_LESSONS,LEARNING_PATHS}=await import(catalogUrl);
 const e=await ready();await openLearning(e);
 assert.equal(LEARNING_LESSONS.length,47);
 const rendered=element=>Array.from(element.children).slice(1).map(child=>Number(child.value));
 const prediction=[0,0,0],answer=[0,0,0];let visited=0;
 // Each computer's lessons are reachable only from that computer's shelf, so the shelf is switched for real before its lessons are selected.
 for(const {machineId,lessons} of LEARNING_PATHS){
  if(e.value('controller.current')!==machineId)await switchComputer(e,machineId);
  assert.equal(e.value('controller.current'),machineId);
  for(const id of lessons){
   const lesson=LEARNING_LESSONS.find(item=>item.id===id);
   select(e,lesson.id);assert.equal(e.e.learningSelect.value,lesson.id);visited++;
   const predictionValues=rendered(e.e.learningPrediction),answerValues=rendered(e.e.learningAnswer);
   // Rendered values are indices into lesson.prediction.choices and lesson.choices.
   assert.deepEqual([...predictionValues].sort((x,y)=>x-y),[0,1,2],`${lesson.id} prediction choice indices`);
   assert.deepEqual([...answerValues].sort((x,y)=>x-y),[0,1,2],`${lesson.id} answer choice indices`);
   const p=predictionValues.findIndex(value=>value===Number(lesson.prediction.answer)),a=answerValues.findIndex(value=>value===Number(lesson.answer));
   assert.ok(p>=0,`${lesson.id} prediction answer is offered`);assert.ok(a>=0,`${lesson.id} answer is offered`);
   prediction[p]++;answer[a]++;
  }
 }
 assert.equal(visited,47);
 // 47 is not divisible by three, so an even placement means the buckets differ by at most one lesson.
 for(const counts of [prediction,answer]){assert.equal(counts.reduce((sum,value)=>sum+value,0),47);assert.ok(Math.max(...counts)-Math.min(...counts)<=1,`balanced placement ${counts}`);}
});

test('first lesson selects only START_X numeric value, so typing 96 preserves the definition',async()=>{
 const e=await ready();await openLegacy(e);predict(e);await run(e);
 editAction(e);assert.equal(e.document.activeElement,e.e.source);
 const {selectionStart:start,selectionEnd:end}=e.e.source;assert.equal(e.e.source.value.slice(start,end),'80');
 edit(e,e.e.source.value.slice(0,start)+'96'+e.e.source.value.slice(end));assert.equal(e.e.source.value,variant);
 await openLearning(e);editAction(e);assert.equal(e.e.source.value.slice(e.e.source.selectionStart,e.e.source.selectionEnd),'96');
});
test('first lesson selects START_X in its actual included file, not an unrelated active tab',async()=>{
 const e=await ready();await openLegacy(e);predict(e);await run(e);const line='DEF START_X           EQU 80',config=line+'\n';
 e.value(`controller.updateWorkspace(${JSON.stringify([{id:'main',path:'GARDEN.ASM',source:source.replace(line,'INCLUDE "config.inc"')},{id:'config',path:'config.inc',source:config},{id:'notes',path:'notes.asm',source:'; leave this tab alone'}])},{entryFileId:'main',activeFileId:'notes'})`);
 editAction(e);assert.equal(e.value('controller.project.activeFileId'),'config');
 const {selectionStart:start,selectionEnd:end}=e.e.source;assert.equal(e.e.source.value.slice(start,end),'80');
 edit(e,e.e.source.value.slice(0,start)+'96'+e.e.source.value.slice(end));assert.equal(e.e.source.value,config.replace('EQU 80','EQU 96'));
 assert.equal(e.value('controller.project.files.find(f=>f.id==="notes").source'),'; leave this tab alone');
});

for(const compact of [false,true])test(`lesson numeric handoff reveals the selected line from a distant scroll in ${compact?'compact':'wide'} mode`,async()=>{
 const e=await ready();e.value(`modernWorkbench.setCompact(${compact})`);await openLegacy(e);predict(e);await run(e);
 e.e.source.clientHeight=compact?260:480;e.e.source.scrollTop=4000;e.e.source.scrollLeft=250;
 editAction(e);const editor=e.e.source,line=editor.value.slice(0,editor.selectionStart).split('\n').length,lineHeight=compact?25.6:22.4;
 assert.equal(editor.value.slice(editor.selectionStart,editor.selectionEnd),'80');assert.equal(e.document.activeElement,editor);
 assert.ok((line-1)*lineHeight>=editor.scrollTop);assert.ok(line*lineHeight<=editor.scrollTop+editor.clientHeight);
 assert.equal(editor.scrollLeft,0);assert.equal(e.e.ideLineNumbers.scrollTop,editor.scrollTop);assert.equal(e.builds.length,1);
});

test('Go to source without a lesson token preserves its saved caret and scroll',async()=>{
 // Continue freely is the Reflect-completion exit that carries no lesson token, so it must leave the editor exactly as the learner left it.
 const e=await ready();await changed(e);finish(e);assert.equal(e.e.learningCompletion.hidden,false);
 e.e.source.setSelectionRange(2,5);e.e.source.scrollTop=4000;e.e.source.scrollLeft=250;
 e.e.learningExplore.click();assert.equal(e.document.activeElement,e.e.source);
 assert.deepEqual([e.e.source.selectionStart,e.e.source.selectionEnd],[2,5]);assert.equal(e.e.source.scrollTop,4000);assert.equal(e.e.source.scrollLeft,250);
});

test('absent IndexedDB refuses learning writes while source and session evidence stay usable',async()=>{
 const e=await ready({indexedDB:null});await changed(e);finish(e);
 // The unreadable record store shows the recovery banner. Nothing else about the lesson is blocked.
 assert.equal(e.e.learningRecovery.hidden,false);assert.match(e.e.learningRecoveryText.textContent,/Progress could not be read/);
 e.e.learningSaveProgress.click();await flush();assert.equal(e.storage.size,0);assert.match(e.e.learningNotice.textContent,/not saved:.*IndexedDB/);
 assert.equal(e.e.learningCompletion.hidden,false);assert.equal(e.e.source.value,variant);
 // Clear is hidden because no record can be listed. Its handler still refuses a direct request and leaves other storage alone.
 openDrawer(e,'learningResetToggle');assert.equal(e.e.learningClearProgress.hidden,true);
 e.storage.set('second-life.learning.v1','existing');e.e.learningClearProgress.click();await flush();
 assert.equal(e.storage.get('second-life.learning.v1'),'existing');assert.match(e.e.learningNotice.textContent,/could not be cleared:.*IndexedDB/);
});

test('pending learning save waits for commit, prevents duplicate writes and Clear, and captures its original lesson',async()=>{
 const e=await ready();await changed(e);finish(e);await flush();
 let pending;e.indexedDB.beforeCommit=tx=>{pending=tx;return false;};
 e.e.learningSaveProgress.click();await until(()=>pending);assert.match(e.e.learningNotice.textContent,/Saving completion/);assert.equal(e.authority('second-life.learning.v1').records.length,0);
 assert.equal(e.e.learningSaveProgress.disabled,true);assert.equal(e.e.learningClearProgress.disabled,true);
 const count=e.indexedDB.log.length;e.e.learningSaveProgress.click();e.e.learningClearProgress.click();await flush();assert.equal(e.indexedDB.log.length,count);
 e.e.learningAction.click();assert.equal(e.e.learningSelect.value,'ghost-height');pending.commit();await flush();
 assert.deepEqual(e.authority('second-life.learning.v1').records.map(record=>record.id),['ghost-position']);
 assert.equal(e.e.learningSelect.value,'ghost-height');assert.equal(e.e.learningClearProgress.disabled,false);assert.match(e.e.learningNotice.textContent,/Completion saved in this browser: Move a ghost with a number/);assert.equal(e.e.learningSaved.hidden,true);assert.equal(e.e.learningSaved.textContent,'');
});

test('pending Clear never deletes a completion saved in another tab after confirmation',async()=>{
 let release,other,clears=0;
 const gate=new Promise(resolve=>release=resolve);
 const e=await ready({learningStorageFactory:actual=>options=>{other=actual(options);const own=actual(options);return {...own,async clear(snapshot){clears++;await gate;return own.clear(snapshot);}};}});
 await changed(e);finish(e);e.e.learningSaveProgress.click();await flush();
 openDrawer(e,'learningResetToggle');assert.equal(e.e.learningClearProgress.hidden,false);
 e.e.learningClearProgress.click();await until(()=>clears===1);assert.equal(e.e.learningClearProgress.disabled,true);
 await other.save(e.value('learningWorkbench.snapshot()'),new Date('2026-11-11T00:00:00.000Z'));
 release();await flush();
 assert.equal(e.authority('second-life.learning.v1').records[0].completedAt,'2026-11-11T00:00:00.000Z');assert.match(e.e.learningNotice.textContent,/changed in another tab/);
 assert.equal(e.e.learningClearProgress.disabled,false);assert.equal(e.e.source.value,variant);
});

// Linked lesson files: deterministic DOM/runtime doubles, not browser or live-account evidence.
const snapshotFiles=e=>JSON.parse(e.value('JSON.stringify({entry:controller.project.entryFileId||"main",files:workspaceFiles(controller.project,MACHINES[controller.current].file).map(f=>({id:f.id,path:f.path,source:f.source}))})'));
async function openLessonFile(e,{fetches}){
 const before=e.requests.length;openFileAction(e);
 if(fetches){await until(()=>e.requests.length>before);respond(e.requests.at(-1),source);}
 await flush();await flush();
 if(!fetches)assert.equal(e.requests.length,before,'reopening the same link must not fetch again');
}
test('linked lesson file: explicit open keeps a dirty original, never overwrites it, never builds',async()=>{
 const e=await ready();await openLearning(e);
 const dirty=variant+'; dirty original';edit(e,dirty);
 const before=snapshotFiles(e),original=before.files.find(f=>f.id===before.entry),requests=e.requests.length;
 assert.ok(original);assert.equal(original.source,dirty);
 select(e,'ghost-position');
 assert.equal(e.requests.length,requests,'selecting a lesson never fetches');assert.equal(snapshotFiles(e).files.length,before.files.length);
 await openLessonFile(e,{fetches:true});
 const first=snapshotFiles(e),lessonFiles=first.files.filter(f=>!before.files.some(b=>b.id===f.id));
 assert.equal(lessonFiles.length,1);assert.equal(first.entry,before.entry);
 assert.equal(first.files.find(f=>f.id===original.id).source,dirty);assert.equal(first.files.find(f=>f.id===original.id).path,original.path);
 assert.notEqual(lessonFiles[0].path,original.path);assert.equal(lessonFiles[0].source,source);
 assert.ok(e.e.learningFileName.textContent.includes(lessonFiles[0].path),'the small file label names the actual linked path');
 assert.equal(e.builds.length,0);assert.equal(e.instances.length,0);
 // Reopening the same link reuses the same file and keeps edits made in it.
 const lessonEdit=lessonFiles[0].source+'; learner edit';
 e.value(`controller.updateWorkspace(${JSON.stringify(first.files.map(f=>f.id===lessonFiles[0].id?{...f,source:lessonEdit}:f))},{entryFileId:${JSON.stringify(first.entry)},activeFileId:${JSON.stringify(original.id)}})`);
 await openLessonFile(e,{fetches:false});
 const again=snapshotFiles(e);assert.equal(again.files.length,first.files.length);assert.equal(again.entry,before.entry);
 assert.equal(again.files.find(f=>f.id===lessonFiles[0].id).source,lessonEdit);assert.equal(again.files.find(f=>f.id===original.id).source,dirty);
 assert.equal(e.builds.length,0);assert.equal(e.instances.length,0);
});
test('linked lesson file: tagged ID is rediscovered after the link map is lost; a same-path unrelated file is not adopted',async()=>{
 const e=await ready();await openLearning(e);
 select(e,'ghost-position');await openLessonFile(e,{fetches:true});
 const first=snapshotFiles(e),lessonFile=first.files.find(f=>/^lesson-ghost-position--[0-9a-f]{32}$/.test(f.id));
 assert.ok(lessonFile,'new lesson file ID carries the lesson slug and a 32-digit UUID');assert.ok(lessonFile.id.length<=64);
 const lessonEdit=lessonFile.source+'; learner edit',entry=first.entry;
 const put=files=>e.value(`controller.updateWorkspace(${JSON.stringify(files)},{entryFileId:${JSON.stringify(entry)},activeFileId:${JSON.stringify(entry)}})`);
 put(first.files.map(f=>f.id===lessonFile.id?{...f,source:lessonEdit}:f));
 // Fresh link map (as for a reloaded or renamed project): the tagged file is found by ID, not path.
 e.value('lessonFileLinks.clear()');e.value('learningWorkbench.refresh()');
 assert.ok(e.e.learningFileName.textContent.includes(lessonFile.path));
 await openLessonFile(e,{fetches:false});
 const again=snapshotFiles(e);assert.equal(again.files.length,first.files.length);assert.equal(again.files.find(f=>f.id===lessonFile.id).source,lessonEdit);
 // The tagged file is gone, but an unrelated file now uses its path: it stays unlinked.
 e.value('lessonFileLinks.clear()');
 put(first.files.map(f=>f.id===lessonFile.id?{id:'unrelated-file',path:f.path,source:'; mine'}:f));
 e.value('learningWorkbench.refresh()');
 assert.match(e.e.learningFileName.textContent,/created when you open it/);
 assert.equal(snapshotFiles(e).files.find(f=>f.id==='unrelated-file').source,'; mine');
});
test('linked lesson file: two tagged candidates are reported on Open and no duplicate is added',async()=>{
 const e=await ready();await openLearning(e);
 select(e,'ghost-position');await openLessonFile(e,{fetches:true});
 const first=snapshotFiles(e),lessonFile=first.files.find(f=>/^lesson-ghost-position--[0-9a-f]{32}$/.test(f.id));
 const twin={id:'lesson-ghost-position--'+'a'.repeat(32),path:'twin.asm',source:'; twin'};
 e.value(`controller.updateWorkspace(${JSON.stringify([...first.files,twin])},{entryFileId:${JSON.stringify(first.entry)}})`);
 e.value('lessonFileLinks.clear()');e.value('learningWorkbench.refresh()');
 const count=snapshotFiles(e).files.length;
 openFileAction(e);await flush();await flush();
 assert.equal(snapshotFiles(e).files.length,count);assert.match(e.e.learningNotice.textContent,/More than one file/);
 assert.ok(lessonFile);
});

test('linked lesson files: a changed lesson creates a second distinct file and leaves the first and the entry alone',async()=>{

 const e=await ready();await openLearning(e);
 const dirty=variant+'; dirty original';edit(e,dirty);
 const before=snapshotFiles(e);select(e,'ghost-position');await openLessonFile(e,{fetches:true});
 const one=snapshotFiles(e),firstFile=one.files.find(f=>!before.files.some(b=>b.id===f.id));
 select(e,'ghost-height');
 assert.equal(snapshotFiles(e).files.length,one.files.length,'selecting another lesson creates nothing');
 assert.match(e.e.learningFileName.textContent,/created when you open it/);
 await openLessonFile(e,{fetches:true});
 const two=snapshotFiles(e),secondFile=two.files.find(f=>!one.files.some(b=>b.id===f.id));
 assert.equal(two.files.length,one.files.length+1);assert.ok(secondFile);
 assert.notEqual(secondFile.id,firstFile.id);assert.notEqual(secondFile.path,firstFile.path);assert.equal(secondFile.source,source);
 assert.deepEqual(two.files.find(f=>f.id===firstFile.id),firstFile);
 assert.equal(two.files.find(f=>f.id===before.entry).source,dirty);assert.equal(two.entry,before.entry);
 assert.equal(e.builds.length,0);assert.equal(e.instances.length,0);
 // Returning to the first lesson shows its own link and creates nothing.
 select(e,'ghost-position');assert.ok(e.e.learningFileName.textContent.includes(firstFile.path));
 assert.equal(snapshotFiles(e).files.length,two.files.length);assert.equal(e.builds.length,0);
});

test('file-first lesson on a clean matching main starts at Load; Open creates lesson-ghost-height.asm, then Predict, and main is untouched',async()=>{
 const e=await ready();await openLearning(e);select(e,'ghost-height');
 const before=snapshotFiles(e),main=before.files.find(f=>f.id===before.entry);
 assert.equal(main.source,source,'main matches the canonical sample');
 assert.equal(shown(e),0);assert.match(e.e.learningProgress.textContent,/Step 1 of 6 · /);
 assert.match(e.e.learningFileName.textContent,/lesson-ghost-height\.asm/);assert.match(e.e.learningFileName.textContent,/created when you open it/);
 assert.match(e.e.learningAction.textContent,/^Open lesson-ghost-height\.asm$/);
 // Later slides cannot run or edit main while no exercise exists. Navigating creates and runs nothing.
 show(e,2);assert.equal(e.e.learningAction.disabled,true);show(e,3);assert.equal(e.e.learningAction.disabled,true);show(e,0);
 assert.equal(snapshotFiles(e).files.length,before.files.length);assert.equal(e.builds.length,0);
 // Reselecting the lesson keeps the Load view.
 show(e,1);select(e,'ghost-height');assert.equal(shown(e),0);
 await openLessonFile(e,{fetches:true});
 const after=snapshotFiles(e),created=after.files.filter(f=>!before.files.some(b=>b.id===f.id));
 assert.equal(created.length,1);assert.equal(created[0].path.split('/').pop(),'lesson-ghost-height.asm');
 assert.equal(after.entry,before.entry);
 const mainAfter=after.files.find(f=>f.id===before.entry);assert.equal(mainAfter.id,main.id);assert.equal(mainAfter.source,main.source);
 assert.equal(shown(e),1,'Open jumps to Predict');assert.equal(e.builds.length,0);assert.equal(e.instances.length,0);
 // A missing linked file falls back to Load without creating or running anything.
 e.value('lessonFileLinks.clear()');e.value(`controller.updateWorkspace(${JSON.stringify(before.files)},{entryFileId:${JSON.stringify(before.entry)},activeFileId:${JSON.stringify(before.entry)}})`);
 e.value('learningWorkbench.refresh()');
 assert.equal(shown(e),0);assert.equal(snapshotFiles(e).files.length,before.files.length);assert.equal(e.builds.length,0);
});

test('carousel navigation moves only the viewed slide: no build, edit, save, contact or progress change',async()=>{
 const e=await ready();await openLearning(e);const requests=e.requests.length,step=e.e.learningProgress.textContent;
 for(let i=0;i<8;i++)e.e.learningNext.click();assert.equal(shown(e),5);assert.equal(e.e.learningNext.disabled,true);
 for(let i=0;i<8;i++)e.e.learningPrev.click();assert.equal(shown(e),0);assert.equal(e.e.learningPrev.disabled,true);
 assert.equal(e.e.learningProgress.textContent,step);assert.equal(e.builds.length,0);assert.equal(e.storage.size,0);assert.equal(e.requests.length,requests);assert.equal(e.e.source.value,source);
 show(e,5);assert.equal(e.e.learningAction.disabled,true);
});

test('Reset lesson restarts session checks but keeps source and runtime',async()=>{
 const e=await ready();await changed(e);const a=e.instances.at(-1),stops=a.stops;
 // Reset is a footer drawer: the toggle opens it and the button inside restarts only the checks.
 assert.equal(e.e.learningDrawer.hidden,true);openDrawer(e,'learningResetToggle');assert.equal(e.e.learningDrawerReset.hidden,false);assert.equal(e.e.learningDrawerKiro.hidden,true);
 e.e.learningReset.click();await flush();
 assert.match(e.e.learningProgress.textContent,/Step 1/);assert.equal(e.e.source.value,variant);assert.equal(a.stops,stops);assert.equal(e.storage.size,0);assert.equal(e.e.learningDrawer.hidden,true);
});

test('the legacy load sits in the Reset drawer, not on the Load slide, and changes nothing until pressed',async()=>{
 const e=await ready();await openLearning(e);select(e,'ghost-position');const requests=e.requests.length,text=e.e.source.value;
 show(e,0);assert.equal(e.e.learningDrawer.hidden,true);assert.equal(e.e.learningDrawerReset.hidden,true);
 assert.match(e.e.learningAction.textContent,/^Open lesson-ghost-position\.asm$|^Open lesson file$/);
 openDrawer(e,'learningResetToggle');assert.equal(e.e.learningDrawerReset.hidden,false);assert.equal(e.e.learningLoad.hidden,false);assert.match(e.e.learningLoad.textContent,/^Load into build entry$/);assert.equal(e.e.learningLoadNote.hidden,false);
 assert.equal(e.requests.length,requests);assert.equal(e.e.source.value,text);assert.equal(e.builds.length,0);assert.equal(e.storage.size,0);
 closeDrawer(e);assert.equal(e.e.learningDrawerReset.hidden,true);
});

test('Challenge mode switches panes locally and returns to the guided lesson',async()=>{
 const e=await ready();await openLearning(e);const requests=e.requests.length;
 assert.equal(e.e.learningTryChallenge.hidden,true);e.e.learningTabChallenge.click();
 assert.equal(e.e.learningChallengePane.hidden,false);assert.equal(e.e.learningGuidedPane.hidden,true);
 e.e.learningBackToGuided.click();assert.equal(e.e.learningGuidedPane.hidden,false);assert.equal(e.e.learningChallengePane.hidden,true);
 assert.equal(e.builds.length,0);assert.equal(e.requests.length,requests);assert.equal(e.e.source.value,source);
 // Another computer's lessons have no independent practice. The shelf is switched for real, and its lesson shows the empty state.
 await switchComputer(e,'atari','.segment "CODE"\nloop: jmp loop');
 assert.equal(e.value('controller.current'),'atari');assert.equal(e.e.learningTryChallenge.hidden,true);
 e.e.learningTabChallenge.click();assert.equal(e.e.learningChallengeEmpty.hidden,false);e.e.learningBackToGuided.click();assert.equal(e.e.learningGuidedPane.hidden,false);
 assert.equal(e.builds.length,0);assert.equal(e.e.learningSelect.value,'atari-position');assert.notEqual(e.e.learningSelect.value,(await listFor('atari')).native[0]);
});

test('compact Jump is a navigation-only control that never builds, edits or saves',async()=>{
 const e=await ready();e.value('modernWorkbench.setCompact(true)');await openLegacy(e);predict(e);await run(e);
 show(e,3);const builds=e.builds.length;
 if(!e.e.learningJump.hidden){assert.equal(e.e.learningJump.disabled,false);e.e.learningJump.click();await flush();await flush();}
 assert.equal(e.builds.length,builds);assert.equal(e.e.source.value,source);assert.equal(e.storage.size,0);
});
