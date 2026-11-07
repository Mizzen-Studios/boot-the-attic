'use strict';
// Real UI/controller modules with DOM/runtime doubles; not browser visual QA.
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {environment,respond,flush,edit,until}=require('./test_room_ui.cjs');
const source=fs.readFileSync(path.join(__dirname,'../src/examples/ghost-garden.asm'),'utf8'),variant=source.replace('DEF START_X           EQU 80','DEF START_X           EQU 96');
async function ready(){const e=environment();respond(e.requests[0],source);await flush();return e;}
function select(e,id){e.e.learningSelect.value=id;e.e.learningSelect.fire('change');}
function predict(e,value='0'){e.e.learningPrediction.value=value;e.e.learningPrediction.fire('change');}
async function run(e,fill=1){const count=e.builds.length;e.e.learningAction.click();await until(()=>e.builds.length>count);e.builds.at(-1).resolve({program:new Uint8Array(32768).fill(fill),diagnostics:[],compilerVersion:'fixture compiler'});await until(()=>!e.value('starting'));const a=e.instances.at(-1);a.frame({width:160,height:144});await flush();return a;}
async function changed(e){e.e.learningToggle.click();predict(e);await run(e);edit(e,variant);await run(e,2);}
function finish(e){e.e.learningAction.click();e.e.learningObserved.checked=true;e.e.learningObserved.fire('change');e.e.learningAnswer.value='1';e.e.learningAnswer.fire('change');}

test('Learning is opt-in: opening and lesson selection never edit, build, switch, save or contact Kiro',async()=>{
 const e=await ready(),requests=e.requests.length;e.e.learningToggle.click();assert.equal(e.e.learningPanel.hidden,false);assert.equal(e.e.source.value,source);assert.equal(e.builds.length,0);assert.equal(e.storage.size,0);assert.equal(e.requests.length,requests);assert.match(e.e.learningKiroState.textContent,/No verified Kiro/);
 select(e,'atari-colour');assert.equal(e.value('controller.current'),'gameboy');assert.equal(e.e.source.value,source);assert.match(e.e.learningProgress.textContent,/Paused/);assert.equal(e.e.learningEdit.disabled,true);
 e.e.learningClose.click();assert.equal(e.document.activeElement,e.e.learningToggle);assert.equal(e.e.learningPanel.hidden,true);
});
test('complete journey requires real wiring events, local explanation, self-report and explicit save',async()=>{
 const e=await ready();await changed(e);assert.match(e.e.learningProgress.textContent,/Step 6/);assert.equal(e.e.learningCompletion.hidden,true);
 finish(e);assert.match(e.e.learningProgress.textContent,/complete this session/);assert.equal(e.e.learningCompletion.hidden,false);assert.equal(e.storage.size,0);
 e.e.learningSaveProgress.click();assert.equal(e.storage.size,1);assert.match(e.e.learningNotice.textContent,/saved and read back/);assert.match(e.e.learningSaved.textContent,/Previously completed/);
 const saved=e.storage.get('second-life.learning.v1');assert.ok(!saved.includes('DEF START_X'));assert.match(e.e.learningEvidence.textContent,/not a Kiro assessment/);
 e.e.learningAction.click();assert.equal(e.e.learningSelect.value,'ghost-height');assert.equal(e.e.source.value,variant);
});
test('opening build-evidence disclosure also counts inspection without requiring a second button',async()=>{
 const e=await ready();await changed(e);e.e.learningEvidenceDetails.open=true;e.e.learningEvidenceDetails.fire('toggle');e.e.learningObserved.checked=true;e.e.learningObserved.fire('change');e.e.learningAnswer.value='1';e.e.learningAnswer.fire('change');assert.equal(e.e.learningCompletion.hidden,false);
});
test('failed, cancelled and stale runtime runs never complete a lesson',async()=>{
 const e=await ready();e.e.learningToggle.click();predict(e);e.e.learningAction.click();await until(()=>e.builds.length===1);e.builds[0].reject(Error('bad opcode'));await until(()=>!e.value('starting'));assert.match(e.e.learningProgress.textContent,/Step 3/);
 e.e.learningAction.click();await until(()=>e.builds.length===2);e.e.stopBtn.click();e.builds[1].resolve({program:new Uint8Array(32768),diagnostics:[]});await flush();assert.equal(e.instances.length,0);
 const a=await run(e);edit(e,variant);const count=e.builds.length;e.e.learningAction.click();await until(()=>e.builds.length>count);e.e.stopBtn.click();a.frame({width:160,height:144});e.builds.at(-1).resolve({program:new Uint8Array(32768).fill(2),diagnostics:[]});await flush();assert.equal(e.e.learningCompletion.hidden,true);
});
test('source edits invalidate completion, while close and restart preserve source/runtime',async()=>{
 const e=await ready();await changed(e);finish(e);const a=e.instances.at(-1),stops=a.stops;
 e.e.learningClose.click();e.e.learningToggle.click();assert.equal(e.e.learningCompletion.hidden,false);edit(e,variant+'; more');assert.equal(e.e.learningCompletion.hidden,true);assert.match(e.e.learningProgress.textContent,/Step 4/);
 e.e.learningReset.click();assert.equal(e.e.source.value,variant+'; more');assert.equal(a.stops,stops);assert.match(e.e.learningProgress.textContent,/Step 1/);
});
test('sample replacement and machine-switch cancellation preserve edits and running work',async()=>{
 const e=await ready();await changed(e);e.setConfirm(false);const a=e.instances.at(-1);e.e.learningLoad.click();respond(e.requests.at(-1),source);await flush();assert.equal(e.e.source.value,variant);assert.equal(a.stops,0);
 select(e,'spectrum-attributes');e.e.learningAction.click();assert.equal(e.e.switchDialog.open,true);e.e.cancelSwitch.click();await flush();assert.equal(e.value('controller.current'),'gameboy');assert.equal(e.e.source.value,variant);assert.equal(a.stops,0);
});
test('corrupt progress and unavailable storage leave source intact and never claim saved',async()=>{
 const e=await ready();e.storage.set('second-life.learning.v1','broken');await changed(e);finish(e);e.e.learningSaveProgress.click();assert.equal(e.storage.get('second-life.learning.v1'),'broken');assert.match(e.e.learningNotice.textContent,/not saved/);
 e.storage.delete('second-life.learning.v1');e.setStorageError(true);e.e.learningSaveProgress.click();assert.match(e.e.learningNotice.textContent,/not saved/);assert.equal(e.e.source.value,variant);
});
test('clear saved completion requires confirmation, touches only learning key and preserves current checks',async()=>{
 const e=await ready();await changed(e);finish(e);e.e.learningSaveProgress.click();e.storage.set('unrelated','keep');e.setConfirm(false);e.e.learningClearProgress.click();assert.ok(e.storage.has('second-life.learning.v1'));
 e.setConfirm(true);e.e.learningClearProgress.click();assert.equal(e.storage.has('second-life.learning.v1'),false);assert.equal(e.storage.get('unrelated'),'keep');assert.equal(e.e.learningCompletion.hidden,false);assert.equal(e.e.source.value,variant);
});
test('compact Learning can return to source, Run, Files, commands and other support panels',async()=>{
 const e=await ready();e.value('modernWorkbench.setCompact(true)');e.e.learningToggle.click();assert.equal(e.e.ideOutputToggle.attrs['aria-expanded'],'false');e.e.learningEdit.click();assert.equal(e.e.learningPanel.hidden,true);assert.equal(e.document.activeElement,e.e.source);
 e.e.learningToggle.click();e.e.ideRunToggle.click();assert.equal(e.e.learningPanel.hidden,true);assert.equal(e.e.ideRunPanel.hidden,false);
 e.e.learningToggle.click();e.e.ideFilesToggle.click();assert.equal(e.e.learningPanel.hidden,true);
 e.e.learningToggle.click();e.e.creationToggle.click();assert.equal(e.e.learningPanel.hidden,true);assert.equal(e.e.creationGuide.hidden,false);
 e.e.learningToggle.click();assert.equal(e.e.creationGuide.hidden,true);e.e.learningPanel.fire('keydown',{key:'Escape',stopPropagation(){}});assert.equal(e.document.activeElement,e.e.learningToggle);
});
test('optional Kiro question stays local, uses Learn, resets sharing choices and preserves unsent prompt on cancel',async()=>{
 const e=await ready(),requests=e.requests.length;e.e.learningToggle.click();e.e.kiroInstruction.value='My existing question';e.setConfirm(false);e.e.learningKiro.click();assert.equal(e.e.kiroInstruction.value,'My existing question');assert.equal(e.e.learningPanel.hidden,false);
 e.setConfirm(true);e.e.kiroIncludeSource.checked=true;e.e.kiroIncludeDiagnostics.checked=true;e.e.learningKiro.click();assert.equal(e.e.kiroMode.value,'learn');assert.match(e.e.kiroInstruction.value,/hints before a full solution/);assert.equal(e.e.kiroIncludeSource.checked,false);assert.equal(e.e.kiroIncludeDiagnostics.checked,false);assert.equal(e.e.kiroShare.checked,false);assert.equal(e.e.kiroSend.disabled,true);assert.equal(e.requests.length,requests);assert.equal(e.e.source.value,source);assert.equal(e.e.learningPanel.hidden,true);assert.equal(e.e.kiroPanel.hidden,false);
});

test('two-file challenge cannot reuse completion after collapsing the include and rebuilding identical bytes',async()=>{
 const e=await ready();e.e.learningToggle.click();select(e,'gameboy-files');predict(e,'1');await run(e);
 const line=variant.split('\n').find(value=>value.startsWith('DEF START_X'));
 const files=[{id:'main',path:'GARDEN.ASM',source:variant.replace(line,'INCLUDE "config.inc"')},{id:'config',path:'config.inc',source:line+'\n'}];
 e.value(`controller.updateWorkspace(${JSON.stringify(files)},{entryFileId:'main',activeFileId:'config'})`);await run(e,2);
 e.e.learningAction.click();e.e.learningObserved.checked=true;e.e.learningObserved.fire('change');e.e.learningAnswer.value='2';e.e.learningAnswer.fire('change');assert.equal(e.e.learningCompletion.hidden,false);
 e.value(`controller.updateWorkspace(${JSON.stringify([{id:'main',path:'GARDEN.ASM',source:variant}])},{entryFileId:'main',activeFileId:'main'})`);assert.equal(e.e.learningCompletion.hidden,true);
 await run(e,2);assert.equal(e.value('lastBuild.dependencies.length'),1);assert.equal(e.e.learningCompletion.hidden,true);assert.match(e.e.learningProgress.textContent,/Step 5/);
});

test('course selection exposes six ordered lessons without changing the machine or source',async()=>{
 const e=await ready();e.e.learningToggle.click();const requests=e.requests.length;
 assert.equal(e.e.learningMachine.value,'gameboy');assert.equal(e.e.learningSelect.children.length,6);assert.match(e.e.learningCourse.textContent,/challenge 1 of 6/);
 e.e.learningMachine.value='dos';e.e.learningMachine.fire('change');
 assert.equal(e.e.learningSelect.value,'dos-banner');assert.equal(e.e.learningSelect.children.length,6);assert.equal(e.e.learningSelect.children[5].value,'dos-exit');
 assert.equal(e.value('controller.current'),'gameboy');assert.equal(e.e.source.value,source);assert.equal(e.requests.length,requests);assert.equal(e.builds.length,0);assert.equal(e.storage.size,0);
 assert.match(e.e.learningProgress.textContent,/Paused/);assert.match(e.e.learningNotice.textContent,/unchanged/);
 e.e.learningMachine.value='all';e.e.learningMachine.fire('change');assert.equal(e.e.learningSelect.children.length,42);assert.equal(e.e.learningSelect.value,'dos-banner');
 select(e,'spectrum-delay');assert.match(e.e.learningCourse.textContent,/ZX Spectrum: challenge 5 of 6/);
 e.e.learningClose.click();e.e.learningToggle.click();assert.equal(e.e.learningSelect.value,'spectrum-delay');assert.equal(e.e.learningMachine.value,'all');
});

test('course progress marks only explicit saved completions and clears without changing source',async()=>{
 const e=await ready();await changed(e);finish(e);
 assert.match(e.e.learningCourse.textContent,/0\/6 completions saved/);assert.ok(!e.e.learningSelect.children[0].textContent.includes('saved'));
 e.e.learningSaveProgress.click();assert.match(e.e.learningCourse.textContent,/1\/6 completions saved/);assert.match(e.e.learningSelect.children[0].textContent,/saved/);
 e.e.learningClearProgress.click();assert.match(e.e.learningCourse.textContent,/0\/6 completions saved/);assert.equal(e.e.source.value,variant);assert.equal(e.e.learningCompletion.hidden,false);
});

test('first lesson selects only START_X numeric value, so typing 96 preserves the definition',async()=>{
 const e=await ready();e.e.learningToggle.click();predict(e);await run(e);
 e.e.learningAction.click();assert.equal(e.document.activeElement,e.e.source);
 const {selectionStart:start,selectionEnd:end}=e.e.source;assert.equal(e.e.source.value.slice(start,end),'80');
 edit(e,e.e.source.value.slice(0,start)+'96'+e.e.source.value.slice(end));assert.equal(e.e.source.value,variant);
 e.e.learningToggle.click();e.e.learningEdit.click();assert.equal(e.e.source.value.slice(e.e.source.selectionStart,e.e.source.selectionEnd),'96');
});
test('first lesson selects START_X in its actual included file, not an unrelated active tab',async()=>{
 const e=await ready();e.e.learningToggle.click();predict(e);await run(e);const line='DEF START_X           EQU 80',config=line+'\n';
 e.value(`controller.updateWorkspace(${JSON.stringify([{id:'main',path:'GARDEN.ASM',source:source.replace(line,'INCLUDE "config.inc"')},{id:'config',path:'config.inc',source:config},{id:'notes',path:'notes.asm',source:'; leave this tab alone'}])},{entryFileId:'main',activeFileId:'notes'})`);
 e.e.learningAction.click();assert.equal(e.value('controller.project.activeFileId'),'config');
 const {selectionStart:start,selectionEnd:end}=e.e.source;assert.equal(e.e.source.value.slice(start,end),'80');
 edit(e,e.e.source.value.slice(0,start)+'96'+e.e.source.value.slice(end));assert.equal(e.e.source.value,config.replace('EQU 80','EQU 96'));
 assert.equal(e.value('controller.project.files.find(f=>f.id==="notes").source'),'; leave this tab alone');
});
