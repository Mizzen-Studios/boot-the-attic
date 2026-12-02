'use strict';
// Real UI/controller modules with DOM/runtime doubles; not browser visual QA.
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {environment,respond,flush,edit,until,openLearning}=require('./test_room_ui.cjs');
const source=fs.readFileSync(path.join(__dirname,'../src/examples/ghost-garden.asm'),'utf8'),variant=source.replace('DEF START_X           EQU 80','DEF START_X           EQU 96');
async function ready(options){const e=environment(options);respond(e.requests[0],source);await flush();return e;}
// File-first lessons start at Load even when main matches the sample. Tests that run the
// original from main use the explicit legacy path (More → Load into build entry).
// openLearning now stays on the Load slide (whose primary action opens the lesson file), so
// move to Predict explicitly; otherwise predict() would click "Open lesson file" instead.
async function loadLegacy(e){if(!e.e.learningLoad.hidden){const before=e.requests.length;e.e.learningLoad.click();await until(()=>e.requests.length>before);respond(e.requests.at(-1),source);await flush();}
 // Compact layouts return to the source view after the sample loads, closing Learning; reopen before navigating.
 if(e.e.learningPanel.hidden)await openLearning(e);
 show(e,1);}
async function openLegacy(e){await openLearning(e);await loadLegacy(e);}
function select(e,id){e.e.learningSelect.value=id;e.e.learningSelect.fire('change');}
function predict(e,value='0'){e.e.learningPrediction.value=value;e.e.learningPrediction.fire('change');e.e.learningAction.click();}
async function run(e,fill=1){const count=e.builds.length;e.e.learningAction.click();await until(()=>e.builds.length>count);e.builds.at(-1).resolve({program:new Uint8Array(32768).fill(fill),diagnostics:[],compilerVersion:'fixture compiler'});await until(()=>!e.value('starting'));const a=e.instances.at(-1);a.frame({width:160,height:144});await flush();return a;}
async function changed(e){await openLegacy(e);predict(e);await run(e);edit(e,variant);await run(e,2);}
// Carousel helpers: drive the slide that is actually on screen with Previous/Next.
const shown=e=>Number(/^(\d+) of 6/.exec(e.e.learningSlideTitle.textContent)[1])-1;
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
 const e=await ready(),requests=e.requests.length;await openLearning(e);assert.equal(e.e.learningPanel.hidden,false);assert.equal(e.e.source.value,source);assert.equal(e.builds.length,0);assert.equal(e.storage.size,0);assert.equal(e.requests.length,requests);assert.match(e.e.learningKiroState.textContent,/Lessons run locally/);assert.match(e.e.learningKiroState.textContent,/copy a reviewed question to your own Kiro, then import its reply/);
 select(e,'atari-colour');assert.equal(e.value('controller.current'),'gameboy');assert.equal(e.e.source.value,source);assert.match(e.e.learningProgress.textContent,/Paused/);assert.equal(e.e.learningJump.disabled,true);assert.match(e.e.learningAction.textContent,/Choose /);
 e.e.learningClose.click();assert.equal(e.document.activeElement,e.e.learningToggle);assert.equal(e.e.learningPanel.hidden,true);
});
test('complete journey requires real wiring events, local explanation, self-report and explicit save',async()=>{
 const e=await ready();await changed(e);assert.match(e.e.learningProgress.textContent,/Step 6/);assert.equal(e.e.learningCompletion.hidden,true);
 finish(e);assert.match(e.e.learningProgress.textContent,/complete this session/);assert.equal(e.e.learningCompletion.hidden,false);assert.equal(e.storage.size,0);
 e.e.learningSaveProgress.click();await flush();assert.equal(e.authority('second-life.learning.v1').records.length,1);assert.equal(e.storage.size,0);assert.match(e.e.learningNotice.textContent,/Completion saved in this browser/);assert.match(e.e.learningSaved.textContent,/Previously completed/);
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
 e.e.learningReset.click();assert.equal(e.e.source.value,variant+'; more');assert.equal(a.stops,stops);assert.match(e.e.learningProgress.textContent,/Step 1/);
});
test('sample replacement and machine-switch cancellation preserve edits and running work',async()=>{
 const e=await ready();await changed(e);e.setConfirm(false);const a=e.instances.at(-1);e.e.learningLoad.click();respond(e.requests.at(-1),source);await flush();assert.equal(e.e.source.value,variant);assert.equal(a.stops,0);
 select(e,'spectrum-attributes');e.e.learningAction.click();assert.equal(e.e.switchDialog.open,true);e.e.cancelSwitch.click();await flush();assert.equal(e.value('controller.current'),'gameboy');assert.equal(e.e.source.value,variant);assert.equal(a.stops,0);
});
test('corrupt progress and unavailable storage leave source intact and never claim saved',async()=>{
 const e=await ready();e.storage.set('second-life.learning.v1','broken');await changed(e);finish(e);e.e.learningSaveProgress.click();await flush();assert.equal(e.storage.get('second-life.learning.v1'),'broken');assert.match(e.e.learningNotice.textContent,/not saved/);
 e.storage.delete('second-life.learning.v1');e.setStorageError(true);e.e.learningSaveProgress.click();await flush();assert.match(e.e.learningNotice.textContent,/not saved/);assert.equal(e.e.source.value,variant);
});
test('clear saved completion requires confirmation, touches only learning key and preserves current checks',async()=>{
 const e=await ready();await changed(e);finish(e);e.e.learningSaveProgress.click();await flush();e.storage.set('unrelated','keep');e.setConfirm(false);e.e.learningClearProgress.click();await flush();assert.equal(e.authority('second-life.learning.v1').records.length,1);
 e.setConfirm(true);e.e.learningClearProgress.click();await flush();assert.equal(e.authority('second-life.learning.v1').records.length,0);assert.equal(e.storage.get('unrelated'),'keep');assert.equal(e.e.learningCompletion.hidden,false);assert.equal(e.e.source.value,variant);
});
test('compact Learning can return to source, Run, Files, commands and other support panels',async()=>{
 const e=await ready();e.value('modernWorkbench.setCompact(true)');await openLearning(e);assert.equal(e.e.ideOutputToggle.attrs['aria-expanded'],'false');e.e.learningExplore.click();assert.equal(e.e.learningPanel.hidden,true);assert.equal(e.document.activeElement,e.e.source);
 await openLearning(e);e.e.ideRunToggle.click();assert.equal(e.e.learningPanel.hidden,true);assert.equal(e.e.ideRunPanel.hidden,false);
 await openLearning(e);e.e.ideFilesToggle.click();assert.equal(e.e.learningPanel.hidden,true);
 await openLearning(e);e.e.learningPicker.click();e.e.learningProjectCards.children[2].click();assert.equal(e.e.learningPanel.hidden,false);assert.equal(e.e.creationGuide.hidden,false);
 e.e.learningStartBack.click();assert.equal(e.e.creationGuide.hidden,true);e.e.learningBrowseClose.click();e.e.learningPanel.fire('keydown',{key:'Escape',stopPropagation(){}});assert.equal(e.document.activeElement,e.e.learningToggle);
});
test('optional Kiro question stays local, uses Learn, resets sharing choices and preserves unsent prompt on cancel',async()=>{
 const e=await ready(),requests=e.requests.length;await openLearning(e);e.e.kiroInstruction.value='My existing question';e.setConfirm(false);e.e.learningKiro.click();assert.equal(e.e.kiroInstruction.value,'My existing question');assert.equal(e.e.learningPanel.hidden,false);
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

// Lesson goals: deterministic DOM/runtime doubles, not browser or live-account evidence. A goal only selects an existing lesson.
// The tests drive the real #learningGoal select and read #learningGoalStatus from room.html. There is no test-only handle,
// and a computer switch relies on the room's own render path to refresh Learning (no manual refresh call).
const catalogUrl=require('node:url').pathToFileURL(path.join(__dirname,'../src/learning-catalog.mjs')).href;
const roomHtml=fs.readFileSync(path.join(__dirname,'../src/room.html'),'utf8');
function chooseGoal(e,id){e.e.learningGoal.value=id;e.e.learningGoal.fire('change');}
async function switchComputer(e,id,text='; placeholder sample\n'){
 const before=e.requests.length;e.machine(id).click();await flush();
 if(e.requests.length>before){respond(e.requests.at(-1),text);await flush();}
 // Compact layouts return to the source view after a switch, closing Learning. Reopening is a real user action.
 if(e.e.learningPanel.hidden)await openLearning(e);
}
test('goal selection and browse by computer are separate, labelled controls in the real Learning markup',()=>{
 const browse=roomHtml.slice(roomHtml.indexOf('id="learningBrowse"'),roomHtml.indexOf('id="learningGuidedPane"'));
 assert.ok(browse.length>0);
 assert.match(browse,/<label for="learningGoal">Goal<\/label><select id="learningGoal" aria-describedby="learningGoalStatus"><\/select><p id="learningGoalStatus"[^>]*role="status"[^>]*aria-live="polite"/);
 assert.match(browse,/<h4[^>]*>Start from a goal<\/h4>/);assert.match(browse,/<h4[^>]*>Or browse by computer<\/h4>/);
 assert.ok(browse.indexOf('id="learningGoal"')<browse.indexOf('Or browse by computer'),'goal controls come before the browse group');
 assert.ok(browse.indexOf('Or browse by computer')<browse.indexOf('id="learningMachine"'),'Computer and Challenge sit under the browse heading');
 assert.equal((roomHtml.match(/id="learningGoal"/g)||[]).length,1);assert.equal((roomHtml.match(/id="learningGoalStatus"/g)||[]).length,1);
});
test('the workbench exposes no test-only goal handle',async()=>{
 const e=await ready();await openLearning(e);
 assert.equal(e.value('typeof learningWorkbench.goal'),'undefined');
 assert.match(e.e.learningGoalStatus.textContent,/^Pick a goal and the lesson follows the computer you choose\./);
});
test('a goal opens the active computer’s lesson, keeps the goal across console changes and never edits, builds or saves',async()=>{
 const e=await ready();await openLearning(e);const requests=e.requests.length,text=e.e.source.value;
 const goal=e.e.learningGoal,status=e.e.learningGoalStatus;
 assert.equal(goal.value,'');assert.deepEqual(Array.from(goal.children).map(option=>option.value),['','move','limit','colour']);
 chooseGoal(e,'move');
 assert.equal(goal.value,'move');assert.equal(e.e.learningSelect.value,'ghost-position');assert.match(status.textContent,/^Move a character on Game Boy: Move a ghost with a number\./);
 assert.equal(e.value('controller.current'),'gameboy');assert.equal(e.e.source.value,text);assert.equal(e.requests.length,requests);assert.equal(e.builds.length,0);assert.equal(e.instances.length,0);assert.equal(e.storage.size,0);
 await switchComputer(e,'nes');
 assert.equal(e.value('controller.current'),'nes');assert.equal(goal.value,'move');
 assert.equal(e.e.learningSelect.value,'nes-position');assert.match(status.textContent,/^Move a character on NES: /);assert.match(e.e.learningNotice.textContent,/opened .* for NES/);
 assert.doesNotMatch(e.e.learningProgress.textContent,/Paused/);assert.equal(e.builds.length,0);assert.equal(e.instances.length,0);assert.equal(e.storage.size,0);
 // Every goal now has a native lesson on every computer, so following a goal never meets a gap. Nothing is substituted or built.
 chooseGoal(e,'limit');
 assert.equal(goal.value,'limit');assert.equal(e.e.learningSelect.value,'nes-boundary');assert.match(status.textContent,/^Stop at a wall on NES: /);
 const keyproofText=fs.readFileSync(path.join(__dirname,'../src/programs/dos/KEYPROOF.asm'),'utf8');
 const beforeDos=e.requests.length;
 await switchComputer(e,'dos',keyproofText);
 // The DOS mock starts from its own machine .COM starter, not from the KEYPROOF.asm text offered to a fetch.
 // Capture that baseline and check it is the starter, so the no-overwrite assertions below compare against what the mock really holds.
 const dosBaseline=e.e.source.value;
 for(const pattern of [/\bbits 16\b/i,/\bcpu 8086\b/i,/\borg 0x100\b/i,/\bint 0x20\b/i])assert.match(dosBaseline,pattern);
 const requestText=request=>{if(typeof request==='string')return request;try{return JSON.stringify(request);}catch{return String(request&&request.url);}};
 const dosFetches=e.requests.slice(beforeDos).map(requestText);
 assert.ok(!dosFetches.some(value=>/dos-boundary\.asm/.test(value)),'switching to DOS with a goal selected never fetches the dos-boundary sample');
 assert.equal(e.value('controller.current'),'dos');assert.equal(goal.value,'limit');assert.equal(e.e.learningSelect.value,'dos-boundary');
 assert.match(status.textContent,/^Stop at a wall on DOS PC: Stop the @ at a new wall\./);assert.match(e.e.learningNotice.textContent,/opened .* for DOS PC/);assert.doesNotMatch(e.e.learningProgress.textContent,/Paused/);
 // The dedicated sample is fetched only by an explicit Open. Following the goal leaves the DOS source as it was.
 assert.equal(e.e.source.value,dosBaseline);assert.notEqual(e.e.source.value,'');
 assert.ok(!e.requests.slice(beforeDos).map(requestText).some(value=>/dos-boundary\.asm/.test(value)),'no dos-boundary sample fetch before an explicit Open');
 assert.equal(e.builds.length,0);assert.equal(e.instances.length,0);assert.equal(e.storage.size,0);
 // The goal keeps following the active computer.
 await switchComputer(e,'c64');
 assert.equal(e.value('controller.current'),'c64');assert.equal(goal.value,'limit');assert.equal(e.e.learningSelect.value,'c64-boundary');assert.doesNotMatch(e.e.learningProgress.textContent,/Paused/);
 assert.equal(e.builds.length,0);assert.equal(e.instances.length,0);assert.equal(e.storage.size,0);
});
test('Stop at a wall opens the Atari 2600, Spectrum and DOS boundary lessons without editing, building, running or saving',async()=>{
 const {lessonById}=await import(catalogUrl);
 const e=await ready();await openLearning(e);const goal=e.e.learningGoal,status=e.e.learningGoalStatus;
 chooseGoal(e,'limit');
 for(const [machineId,lessonId,pattern] of [
  ['atari2600','atari2600-boundary',/^Stop at a wall on Atari 2600: Stop the lantern at a new limit\. The Atari 2600 draws no wall here\./],
  ['spectrum','spectrum-boundary',/^Stop at a wall on ZX Spectrum: Move the square's wall\.$/],
  ['dos','dos-boundary',/^Stop at a wall on DOS PC: Stop the @ at a new wall\.$/],
 ]){
  await switchComputer(e,machineId);
  const lesson=lessonById(lessonId),text=e.e.source.value,requests=e.requests.length;
  assert.equal(e.value('controller.current'),machineId);assert.equal(goal.value,'limit');assert.equal(e.e.learningSelect.value,lessonId);
  assert.match(status.textContent,pattern);assert.equal(e.e.learningTitle.textContent,lesson.title);assert.equal(e.e.learningFrom.textContent,lesson.from);assert.equal(e.e.learningTo.textContent,lesson.to);
  assert.doesNotMatch(e.e.learningProgress.textContent,/Paused/);
  // Neither the goal text nor the lesson implies a visible movable wall on the Atari 2600.
  if(machineId==='atari2600')assert.doesNotMatch(status.textContent+e.e.learningTitle.textContent,/movable|visible wall|marker/i);
  // Choosing the goal again never edits, fetches, builds, runs or saves.
  chooseGoal(e,'limit');
  assert.equal(e.e.source.value,text);assert.equal(e.requests.length,requests);assert.equal(e.builds.length,0);assert.equal(e.instances.length,0);assert.equal(e.storage.size,0);
 }
});
test('following a goal to another computer shows only that lesson’s output and keeps goal text out of the lesson notice',async()=>{
 const {lessonById}=await import(catalogUrl);
 const e=await ready();await openLearning(e);
 chooseGoal(e,'move');
 const gb=lessonById('ghost-position'),nes=lessonById('nes-position');
 assert.equal(e.e.learningFrom.textContent,gb.from);assert.equal(e.e.learningTitle.textContent,gb.title);
 await switchComputer(e,'nes');
 assert.equal(e.e.learningSelect.value,nes.id);assert.equal(e.e.learningTitle.textContent,nes.title);
 assert.equal(e.e.learningFrom.textContent,nes.from);assert.equal(e.e.learningTo.textContent,nes.to);
 assert.doesNotMatch(e.e.learningFrom.textContent+e.e.learningTo.textContent+e.e.learningChallenge.textContent,/EQU|OAM/);
 // No Game Boy position plot or measured reading crosses over to the NES lesson.
 for(const id of ['learningMeasuredRun','learningMeasuredRebuild','learningStartup4','learningGhost1','learningGhost2','learningGhost4'])assert.equal(e.e[id].hidden,true,`${id} stays hidden`);
 assert.equal(e.e.learningMeasuredRunText.textContent,'');assert.equal(e.e.learningMeasuredRebuildText.textContent,'');
 // The goal status and the lesson notice are separate outputs and never carry each other's text.
 assert.match(e.e.learningGoalStatus.textContent,/^Move a character on NES: /);assert.doesNotMatch(e.e.learningNotice.textContent,/^Move a character on NES: /);
 assert.match(e.e.learningNotice.textContent,/Goal Move a character: opened .* for NES\./);assert.doesNotMatch(e.e.learningGoalStatus.textContent,/opened/);
 // Following a goal only selects a lesson: no build, run or save came from it.
 assert.equal(e.value('controller.current'),'nes');
 assert.equal(e.builds.length,0);assert.equal(e.instances.length,0);assert.equal(e.storage.size,0);
});
test('browsing by computer clears the goal and never selects one silently',async()=>{
 const {LEARNING_PATHS}=await import(catalogUrl);
 const e=await ready();await openLearning(e);const requests=e.requests.length,text=e.e.source.value;
 chooseGoal(e,'limit');assert.equal(e.e.learningSelect.value,'gameboy-boundary');assert.equal(e.e.learningGoal.value,'limit');
 e.e.learningMachine.value='nes';e.e.learningMachine.fire('change');
 assert.equal(e.e.learningGoal.value,'');assert.match(e.e.learningGoalStatus.textContent,/^Pick a goal and the lesson follows the computer you choose\./);
 assert.equal(e.e.learningSelect.value,LEARNING_PATHS.find(item=>item.machineId==='nes').lessons[0]);
 assert.doesNotMatch(e.e.learningPicker.attrs['aria-label'],/Goal:/);
 assert.equal(e.value('controller.current'),'gameboy');assert.equal(e.e.source.value,text);assert.equal(e.requests.length,requests);assert.equal(e.builds.length,0);assert.equal(e.storage.size,0);
 // A goal chosen afterwards follows the active computer again.
 chooseGoal(e,'colour');assert.equal(e.e.learningGoal.value,'colour');assert.equal(e.e.learningSelect.value,'gameboy-palette');
});
test('no goal has a gap on any computer, and the gap report text stays in the workbench for a computer a goal cannot cover',async()=>{
 const {LEARNING_GOALS,LEARNING_PATHS,goalGaps,goalLessonId}=await import(catalogUrl);
 // Every goal maps a native lesson on every computer, so the gap branch is unreachable with the real catalog.
 for(const goal of LEARNING_GOALS){
  assert.deepEqual(goalGaps(goal.id),[],goal.id);
  for(const {machineId} of LEARNING_PATHS)assert.ok(goalLessonId(goal.id,machineId),`${goal.id} on ${machineId}`);
 }
 // The gap messages remain in the workbench so a future goal without a lesson is still reported and never filled by a near match.
 const code=fs.readFileSync(path.join(__dirname,'../src/learning-workbench.mjs'),'utf8');
 assert.ok(code.includes('lesson yet. The current lesson is unchanged.'));
 assert.ok(code.includes('lesson yet. ${lesson.machineId===machineId?'));
 assert.ok(code.includes('${goal.label} has no ${machineName(machineId)} lesson yet.'));
 // Following the Stop at a wall goal to DOS opens its own lesson and leaves the machine's default source alone.
 const e=await ready();const dosSample=fs.readFileSync(path.join(__dirname,'../src/programs/dos/KEYPROOF.asm'),'utf8');
 await switchComputer(e,'dos',dosSample);
 assert.equal(e.e.learningSelect.value,'dos-banner');const text=e.e.source.value,requests=e.requests.length,goal=e.e.learningGoal,status=e.e.learningGoalStatus;
 for(const id of ['limit']){
  chooseGoal(e,id);
  assert.equal(goal.value,id);assert.equal(e.e.learningSelect.value,'dos-boundary');assert.match(status.textContent,/^Stop at a wall on DOS PC: /);
  assert.doesNotMatch(status.textContent,/no DOS PC lesson yet/);assert.doesNotMatch(e.e.learningProgress.textContent,/Paused/);
 }
 assert.equal(e.e.source.value,text);assert.equal(e.requests.length,requests);assert.equal(e.builds.length,0);assert.equal(e.instances.length,0);assert.equal(e.storage.size,0);
});
test('Change a colour opens the DOS dos-colour lesson without editing, fetching, building or running, and keeps the DOS movement lesson separate',async()=>{
 const {lessonById}=await import(catalogUrl);
 const e=await ready();const dosSample=fs.readFileSync(path.join(__dirname,'../src/programs/dos/KEYPROOF.asm'),'utf8');
 await switchComputer(e,'dos',dosSample);
 const text=e.e.source.value,requests=e.requests.length,goal=e.e.learningGoal,status=e.e.learningGoalStatus,colour=lessonById('dos-colour'),move=lessonById('dos-position');
 chooseGoal(e,'colour');
 assert.equal(goal.value,'colour');assert.equal(e.e.learningSelect.value,'dos-colour');
 assert.match(status.textContent,/^Change a colour on DOS PC: Change a text colour\. /);assert.match(status.textContent,/only the text foreground/);
 assert.equal(e.e.learningTitle.textContent,colour.title);assert.equal(e.e.learningFrom.textContent,colour.from);assert.equal(e.e.learningTo.textContent,colour.to);
 assert.doesNotMatch(e.e.learningProgress.textContent,/Paused/);
 // Selecting a lesson never edits, fetches, builds, runs or saves.
 assert.equal(e.value('controller.current'),'dos');assert.equal(e.e.source.value,text);assert.equal(e.requests.length,requests);assert.equal(e.builds.length,0);assert.equal(e.instances.length,0);assert.equal(e.storage.size,0);
 // Move a character picks the other dedicated lesson on the same computer; the two never share a lesson.
 chooseGoal(e,'move');
 assert.equal(e.e.learningSelect.value,'dos-position');assert.equal(e.e.learningFrom.textContent,move.from);assert.notEqual(move.from,colour.from);
 chooseGoal(e,'colour');assert.equal(e.e.learningSelect.value,'dos-colour');
 assert.equal(e.e.source.value,text);assert.equal(e.requests.length,requests);assert.equal(e.builds.length,0);assert.equal(e.instances.length,0);assert.equal(e.storage.size,0);
 // The default DOS lessons stay reachable and untouched.
 select(e,'dos-banner');assert.equal(e.e.learningGoal.value,'');assert.equal(e.e.learningSelect.value,'dos-banner');assert.equal(e.e.source.value,text);assert.equal(e.builds.length,0);
});
test('a goal keeps the lesson already open, picking a lesson by hand clears the goal, and a forged goal is ignored',async()=>{
 const e=await ready();await openLegacy(e);predict(e);const goal=e.e.learningGoal,status=e.e.learningGoalStatus;
 assert.equal(e.value('learningWorkbench.snapshot().prediction'),0);
 chooseGoal(e,'move');
 assert.equal(e.e.learningSelect.value,'ghost-position');assert.equal(e.value('learningWorkbench.snapshot().prediction'),0,'the lesson that already matches keeps its session checks');
 // The goal's lesson for this computer, not the first lesson in the path.
 chooseGoal(e,'limit');assert.equal(e.e.learningSelect.value,'gameboy-boundary');
 chooseGoal(e,'colour');assert.equal(e.e.learningSelect.value,'gameboy-palette');assert.match(status.textContent,/four shades.*after pressing Z/);
 assert.match(e.e.learningPicker.attrs['aria-label'],/^Choose lesson\. Current: .*Goal: Change a colour$/);
 // A tampered select value that is not a catalog goal is ignored and the select shows the real goal again.
 goal.value='not-a-goal';goal.fire('change');
 assert.equal(goal.value,'colour');assert.equal(e.e.learningSelect.value,'gameboy-palette');
 select(e,'ghost-height');assert.equal(goal.value,'');assert.doesNotMatch(e.e.learningPicker.attrs['aria-label'],/Goal:/);
 chooseGoal(e,'move');assert.equal(e.e.learningSelect.value,'ghost-position');
 e.e.learningPicker.click();e.e.learningLessonCards.children[2].click();assert.equal(goal.value,'');
 chooseGoal(e,'limit');goal.value='';goal.fire('change');
 assert.equal(goal.value,'');assert.equal(e.e.learningSelect.value,'gameboy-boundary');assert.match(e.e.learningNotice.textContent,/Goal cleared/);
 assert.equal(e.builds.length,0);assert.equal(e.storage.size,0);
});

test('course selection exposes six ordered lessons without changing the machine or source',async()=>{
 const e=await ready();await openLearning(e);const requests=e.requests.length;
 assert.equal(e.e.learningMachine.value,'gameboy');assert.equal(e.e.learningSelect.children.length,6);assert.match(e.e.learningCourse.textContent,/challenge 1 of 6/);
 e.e.learningMachine.value='dos';e.e.learningMachine.fire('change');
 assert.equal(e.e.learningSelect.value,'dos-banner');assert.equal(e.e.learningSelect.children.length,9);assert.equal(e.e.learningSelect.children[2].value,'dos-position');assert.equal(e.e.learningSelect.children[3].value,'dos-colour');assert.equal(e.e.learningSelect.children[7].value,'dos-exit');assert.equal(e.e.learningSelect.children[8].value,'dos-boundary');
 assert.equal(e.value('controller.current'),'gameboy');assert.equal(e.e.source.value,source);assert.equal(e.requests.length,requests);assert.equal(e.builds.length,0);assert.equal(e.storage.size,0);
 assert.match(e.e.learningProgress.textContent,/Paused/);assert.match(e.e.learningNotice.textContent,/Path selected/);
 e.e.learningMachine.value='all';e.e.learningMachine.fire('change');assert.equal(e.e.learningSelect.children.length,47);assert.equal(e.e.learningSelect.value,'dos-banner');
 select(e,'spectrum-delay');assert.match(e.e.learningCourse.textContent,/ZX Spectrum: challenge 5 of 7/);
 select(e,'spectrum-boundary');assert.match(e.e.learningCourse.textContent,/ZX Spectrum: challenge 7 of 7/);select(e,'atari2600-boundary');assert.match(e.e.learningCourse.textContent,/Atari 2600: challenge 7 of 7/);
 assert.equal(e.value('controller.current'),'gameboy');assert.equal(e.e.source.value,source);assert.equal(e.requests.length,requests);assert.equal(e.builds.length,0);assert.equal(e.storage.size,0);
 select(e,'spectrum-delay');
 e.e.learningClose.click();await openLearning(e);assert.equal(e.e.learningSelect.value,'spectrum-delay');assert.equal(e.e.learningMachine.value,'all');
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
 assert.match(e.e.learningCourse.textContent,/0\/6 completions saved/);assert.ok(!e.e.learningSelect.children[0].textContent.includes('saved'));
 e.e.learningSaveProgress.click();await flush();assert.match(e.e.learningCourse.textContent,/1\/6 completions saved/);assert.match(e.e.learningSelect.children[0].textContent,/saved/);
 e.e.learningClearProgress.click();await flush();assert.match(e.e.learningCourse.textContent,/0\/6 completions saved/);assert.equal(e.e.source.value,variant);assert.equal(e.e.learningCompletion.hidden,false);
});

test('rendered prediction and answer choices place the correct value evenly across all 47 lessons',async()=>{
 const {LEARNING_LESSONS}=await import(require('node:url').pathToFileURL(path.join(__dirname,'../src/learning-catalog.mjs')).href);
 const e=await ready();await openLearning(e);e.e.learningMachine.value='all';e.e.learningMachine.fire('change');
 assert.equal(LEARNING_LESSONS.length,47);
 const rendered=element=>Array.from(element.children).slice(1).map(child=>Number(child.value));
 const prediction=[0,0,0],answer=[0,0,0];
 for(const lesson of LEARNING_LESSONS){
  select(e,lesson.id);assert.equal(e.e.learningSelect.value,lesson.id);
  const predictionValues=rendered(e.e.learningPrediction),answerValues=rendered(e.e.learningAnswer);
  // Rendered values are indices into lesson.prediction.choices and lesson.choices.
  assert.deepEqual([...predictionValues].sort((x,y)=>x-y),[0,1,2],`${lesson.id} prediction choice indices`);
  assert.deepEqual([...answerValues].sort((x,y)=>x-y),[0,1,2],`${lesson.id} answer choice indices`);
  const p=predictionValues.findIndex(value=>value===Number(lesson.prediction.answer)),a=answerValues.findIndex(value=>value===Number(lesson.answer));
  assert.ok(p>=0,`${lesson.id} prediction answer is offered`);assert.ok(a>=0,`${lesson.id} answer is offered`);
  prediction[p]++;answer[a]++;
 }
 // 47 is not divisible by three, so an even placement means the buckets differ by at most one lesson.
 for(const counts of [prediction,answer]){assert.equal(counts.reduce((sum,value)=>sum+value,0),47);assert.ok(Math.max(...counts)-Math.min(...counts)<=1,`balanced placement ${counts}`);}
 assert.equal(e.value('controller.current'),'gameboy');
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
 const e=await ready();e.e.source.setSelectionRange(2,5);e.e.source.scrollTop=4000;e.e.source.scrollLeft=250;
 await openLearning(e);e.e.learningExplore.click();assert.equal(e.document.activeElement,e.e.source);
 assert.deepEqual([e.e.source.selectionStart,e.e.source.selectionEnd],[2,5]);assert.equal(e.e.source.scrollTop,4000);assert.equal(e.e.source.scrollLeft,250);
});

test('absent IndexedDB refuses learning writes while source and session evidence stay usable',async()=>{
 const e=await ready({indexedDB:null});await changed(e);finish(e);
 e.e.learningSaveProgress.click();await flush();assert.equal(e.storage.size,0);assert.match(e.e.learningNotice.textContent,/not saved:.*IndexedDB/);
 assert.equal(e.e.learningCompletion.hidden,false);assert.equal(e.e.source.value,variant);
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
 assert.equal(e.e.learningSelect.value,'ghost-height');assert.equal(e.e.learningClearProgress.disabled,false);assert.match(e.e.learningNotice.textContent,/Completion saved in this browser: Move a ghost with a number/);assert.match(e.e.learningSaved.textContent,/No completion saved for this lesson/);
});

test('pending Clear never deletes a completion saved in another tab after confirmation',async()=>{
 let release,other,clears=0;
 const gate=new Promise(resolve=>release=resolve);
 const e=await ready({learningStorageFactory:actual=>options=>{other=actual(options);const own=actual(options);return {...own,async clear(snapshot){clears++;await gate;return own.clear(snapshot);}};}});
 await changed(e);finish(e);e.e.learningSaveProgress.click();await flush();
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
 e.e.learningReset.click();await flush();
 assert.match(e.e.learningProgress.textContent,/Step 1/);assert.equal(e.e.source.value,variant);assert.equal(a.stops,stops);assert.equal(e.storage.size,0);
});

test('Challenge mode switches panes locally and returns to the guided lesson',async()=>{
 const e=await ready();await openLearning(e);const requests=e.requests.length;
 assert.equal(e.e.learningTryChallenge.hidden,true);e.e.learningTabChallenge.click();
 assert.equal(e.e.learningChallengePane.hidden,false);assert.equal(e.e.learningGuidedPane.hidden,true);
 e.e.learningBackToGuided.click();assert.equal(e.e.learningGuidedPane.hidden,false);assert.equal(e.e.learningChallengePane.hidden,true);
 select(e,'atari-colour');assert.equal(e.e.learningTryChallenge.hidden,true);
 assert.equal(e.builds.length,0);assert.equal(e.requests.length,requests);assert.equal(e.e.source.value,source);
});

test('compact Jump is a navigation-only control that never builds, edits or saves',async()=>{
 const e=await ready();e.value('modernWorkbench.setCompact(true)');await openLegacy(e);predict(e);await run(e);
 show(e,3);const builds=e.builds.length;
 if(!e.e.learningJump.hidden){assert.equal(e.e.learningJump.disabled,false);e.e.learningJump.click();await flush();await flush();}
 assert.equal(e.builds.length,builds);assert.equal(e.e.source.value,source);assert.equal(e.storage.size,0);
});
