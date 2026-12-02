'use strict';
// Actual editor + room sources with deterministic DOM/runtime doubles.
// No pixel rendering, layout, browser undo API or physical-device claim.
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const {ready, edit, flush, respond, until, start} = require('./test_room_ui.cjs');
const source = '; demo\nstart:\n  nop\n  jp start\n';
const GAMEBOY_PROJECT = 'Explore Game Boy source';
const PROJECT_IDS = {'Draw a game': 'project-draw', 'Remix SNEK': 'project-remix', [GAMEBOY_PROJECT]: 'project-gameboy-source'};
// Project lessons live in Learning's one native #learningSelect, which lists the computer on the shelf: its project lessons
// (labelled "<title> · project") first, then its native lessons. Open Learning if closed, wait for the lazy module, then choose
// by assigning the option value and firing the native change event. Returns the chosen option.
const optionsOf = e => e.e.learningSelect.children;
const projectLabels = e => optionsOf(e).map(option => option.textContent).filter(label => label.endsWith(' · project'));
const firstNative = e => optionsOf(e).find(option => !option.value.startsWith('project-')).value;
async function chooseLesson(e, id) {
 assert.ok(optionsOf(e).some(option => option.value === id), id + ' is offered for the computer on the shelf');
 e.e.learningSelect.value = id; e.e.learningSelect.fire('change'); await flush();
}
async function chooseProject(e, title) {
 if (e.e.learningPanel.hidden) { e.e.learningToggle.click(); await flush(); }
 assert.equal(e.e.learningPanel.hidden, false);
 const option = optionsOf(e).find(item => item.value === PROJECT_IDS[title] && item.textContent === title + ' · project');
 assert.ok(option, 'native select lists project lesson ' + title);
 await chooseLesson(e, option.value);
 assert.equal(e.e.learningProjectView.hidden, false);
 return option;
}
async function editor(text = source) { const e = await ready(false); edit(e, text); return e; }
function key(e, key, options = {}) { const event = e.e.workbenchScreen.fire('keydown', {target:e.e.source, key, code:key, ctrlKey:true, ...options, stopPropagation(){this.stopped=true;}}); return event; }
function selection(e, start, end = start) { e.e.source.setSelectionRange(start,end); e.e.source.fire('select'); }
function type(e, text, start = text.length) { e.e.source.fire('beforeinput', {inputType:'insertText'}); edit(e,text); selection(e,start); }

test('initial workspace reports actual single file, language, clean unsaved project, and idle runtime', async () => {
 const e=await ready(false); assert.equal(e.e.ideFileName.textContent,e.e.sourceLabel.textContent);
 assert.equal(e.e.ideSaveState.textContent,'Unchanged · not saved');assert.equal(e.e.ideRuntimeState.textContent,'Idle');
 assert.equal(e.e.ideMachine.value,'gameboy');assert.match(e.e.ideBuildState.textContent,/No successful/);
});
test('line gutter and caret track long source, selection and scroll without live caret announcements',async()=>{
 const e=await editor(Array.from({length:240},(_,i)=>`line ${i+1}`).join('\n'));
 const offset=e.e.source.value.indexOf('line 204')+5;selection(e,offset);
 assert.equal(e.e.ideCaret.textContent,'Ln 204, Col 6');assert.equal(e.e.ideLineNumbers.textContent.split('\n').length,240);
 e.e.source.scrollTop=300;e.e.source.fire('scroll');assert.equal(e.e.ideLineNumbers.scrollTop,300);
 const html=fs.readFileSync(path.join(__dirname,'../src/room.html'),'utf8');assert.ok(!/id="ideCaret"[^>]*aria-live/.test(html));
});
test('Find matches literal text, supports case, wraps in both directions and preserves source',async()=>{
 const e=await editor('Loop\nloop\nloop.*\n');selection(e,0);e.e.ideFindToggle.click();e.e.ideFindText.value='loop';e.e.ideFindText.fire('input');
 e.e.ideFindNext.click();assert.equal(e.e.source.selectionStart,0);assert.equal(e.e.source.selectionEnd,4);
 e.e.ideFindNext.click();assert.equal(e.e.source.selectionStart,5);e.e.ideFindPrevious.click();assert.equal(e.e.source.selectionStart,0);
 e.e.ideFindPrevious.click();assert.equal(e.e.source.selectionStart,10);
 e.e.ideFindCase.checked=true;e.e.ideFindCase.fire('change');assert.match(e.e.ideFindStatus.textContent,/2 matches/);
 e.e.ideFindText.value='.*';e.e.ideFindText.fire('input');assert.match(e.e.ideFindStatus.textContent,/1 match/);
 assert.equal(e.e.source.value,'Loop\nloop\nloop.*\n');
});
test('Find Enter/Shift+Enter navigate, composition is ignored, first Escape restores original caret and stays in room',async()=>{
 const e=await editor('one\none\none');selection(e,1);e.e.ideFindToggle.click();e.e.ideFindText.value='one';e.e.ideFindText.fire('input');
 e.e.ideFindText.fire('keydown',{key:'Enter'});assert.equal(e.e.source.selectionStart,4);
 e.e.ideFindText.fire('keydown',{key:'Enter',shiftKey:true});assert.equal(e.e.source.selectionStart,0);
 e.e.ideFindText.fire('keydown',{key:'Enter',isComposing:true});assert.equal(e.e.source.selectionStart,0);
 const escape=key(e,'Escape',{ctrlKey:false,target:e.e.ideFindText});assert.equal(escape.prevented,true);assert.equal(escape.stopped,true);
 assert.equal(e.e.ideFind.hidden,true);assert.equal(e.e.source.selectionStart,1);assert.equal(e.document.activeElement,e.e.source);
 assert.equal(key(e,'Escape',{ctrlKey:false}).prevented,false);
});
test('replace selection and replace all are literal, one undo restores the full edit, oversize replacement preserves source',async()=>{
 const e=await editor('one one');selection(e,0);e.e.ideFindToggle.click();e.e.ideFindText.value='one';e.e.ideFindText.fire('input');e.e.ideReplaceText.value='$1';
 e.e.ideFindNext.click();e.e.ideReplace.click();assert.equal(e.e.source.value,'$1 one');e.e.ideUndo.click();assert.equal(e.e.source.value,'one one');
 e.e.ideReplaceAll.click();assert.equal(e.e.source.value,'$1 $1');e.e.ideUndo.click();assert.equal(e.e.source.value,'one one');
 e.e.ideReplaceText.value='x'.repeat(32768);e.e.ideReplaceAll.click();assert.equal(e.e.source.value,'one one');assert.match(e.e.status.textContent,/exceeds/);
});
test('go-to-line validates bounds and preserves source then focuses exact requested line',async()=>{
 const e=await editor('first\nsecond\nthird');e.e.ideGoToggle.click();e.e.ideLine.value='4';e.e.ideGo.fire('submit');assert.equal(e.e.ideGo.hidden,false);assert.match(e.e.ideGoStatus.textContent,/1 to 3/);
 e.e.ideLine.value='2';e.e.ideGo.fire('submit');assert.equal(e.e.ideGo.hidden,true);assert.equal(e.e.source.selectionStart,6);assert.equal(e.document.activeElement,e.e.source);
 assert.equal(e.e.source.value,'first\nsecond\nthird');
});
test('indent/outdent respects selected full lines, newline-end boundary and leaves Tab as focus navigation',async()=>{
 const e=await editor('one\ntwo\nthree');selection(e,0,8);e.e.ideIndent.click();assert.equal(e.e.source.value,'  one\n  two\nthree');assert.equal(e.e.source.selectionStart,2);assert.equal(e.e.source.selectionEnd,12);
 e.e.ideOutdent.click();assert.equal(e.e.source.value,'one\ntwo\nthree');
 assert.equal(key(e,'Tab',{ctrlKey:false}).prevented,false);
 edit(e,'\nsecond');selection(e,0);e.e.ideIndent.click();assert.equal(e.e.source.value,'  \nsecond');
});
test('undo/redo follows typed edits and selections, branching drops redo, loaded machine never inherits previous undo',async()=>{
 const e=await editor('a');selection(e,1);type(e,'ab');type(e,'abc');e.e.ideUndo.click();assert.equal(e.e.source.value,'ab');e.e.ideUndo.click();assert.equal(e.e.source.value,'a');
 e.e.ideRedo.click();assert.equal(e.e.source.value,'ab');type(e,'ab!');assert.equal(e.e.ideRedo.disabled,true);
 e.machine('dos').click();e.e.discardSwitch.click();await flush();assert.equal(e.e.ideUndo.disabled,true);assert.equal(e.e.ideRedo.disabled,true);
});
test('native beforeinput historyUndo/historyRedo use canonical source without triggering browser double-undo',async()=>{
 const e=await editor('before');type(e,'after');const event=e.e.source.fire('beforeinput',{inputType:'historyUndo'});assert.equal(event.prevented,true);assert.equal(e.e.source.value,'before');
 e.e.source.fire('beforeinput',{inputType:'historyRedo'});assert.equal(e.e.source.value,'after');
});
test('source-edit shortcuts ignore Kiro fields and IME; save and command shortcuts are workbench-scoped',async()=>{
 const e=await editor();assert.equal(key(e,'f',{target:e.e.kiroInstruction}).prevented,false);assert.equal(key(e,'f',{isComposing:true}).prevented,false);
 assert.equal(key(e,'f').prevented,true);assert.equal(e.e.ideFind.hidden,false);
 e.e.ideFindClose.click();assert.equal(key(e,'p',{shiftKey:true}).prevented,true);assert.equal(e.e.ideCommands.hidden,false);
 key(e,'Escape',{ctrlKey:false});assert.equal(e.e.ideCommands.hidden,true);
 key(e,'s');await flush();assert.equal(e.e.ideSaveState.textContent,'Saved in this browser');
});
test('build/save/dirty states are distinct; source edit marks prior output stale and export remains explicit',async()=>{
 const e=await editor();e.e.ideSave.click();await flush();assert.equal(e.e.ideSaveState.textContent,'Saved in this browser');await start(e);
 assert.equal(e.e.ideRuntimeState.textContent,'Running');assert.equal(e.e.ideBuildState.textContent,'Matches current source');
 edit(e,source+'; changed');assert.equal(e.e.ideSaveState.textContent,'Unsaved edits');assert.match(e.e.ideBuildState.textContent,/Previous source/);assert.match(e.e.binaryBtn.textContent,/older source/);
 e.e.ideSave.click();await flush();assert.equal(e.e.ideSaveState.textContent,'Saved in this browser');assert.match(e.e.ideBuildState.textContent,/Previous source/);
});
test('failed attempt is visible even with an earlier successful binary',async()=>{
 const e=await editor();await start(e);e.e.stopBtn.click();await flush();e.e.startBtn.click();await flush();e.builds.at(-1).reject(new Error('line 8: invalid operand'));await until(()=>!e.value('starting'));
 assert.match(e.e.ideBuildState.textContent,/Last attempt failed/);assert.equal(e.e.ideOutput.hidden,false);assert.match(e.e.diagnostics.textContent,/invalid operand/);assert.equal(e.e.binaryBtn.disabled,false);
});
test('explorer uses guarded machine switch; cancel restores selected target and dirty source',async()=>{
 const e=await editor('my source');e.e.ideMachine.value='dos';e.e.ideMachine.fire('change');assert.equal(e.e.switchDialog.open,true);assert.equal(e.e.ideMachine.value,'gameboy');
 e.e.cancelSwitch.click();await flush();assert.equal(e.e.source.value,'my source');assert.equal(e.e.ideMachine.value,'gameboy');
 e.e.ideMachine.value='dos';e.e.ideMachine.fire('change');e.e.discardSwitch.click();await flush();assert.equal(e.e.ideMachine.value,'dos');
});
test('commands search real actions, do not run disabled commands, return focus on escape',async()=>{
 const e=await editor();e.e.source.focus();e.e.ideCommandsToggle.click();e.e.ideModeCommands.click();assert.equal(e.document.activeElement,e.e.ideCommandQuery);e.e.ideCommandQuery.value='pause';e.e.ideCommandQuery.fire('input');
 assert.equal(e.e.ideCommandList.children.length,1);assert.equal(e.e.ideCommandList.children[0].getAttribute('role'),'option');assert.equal(e.e.ideCommandList.children[0].getAttribute('aria-disabled'),'true');e.e.ideCommandQuery.fire('keydown',{key:'Enter'});assert.equal(e.e.ideCommands.hidden,false);
 e.e.ideCommandQuery.value='save project';e.e.ideCommandQuery.fire('input');e.e.ideCommandQuery.fire('keydown',{key:'Enter'});await flush();assert.equal(e.e.ideCommands.hidden,true);assert.equal(e.e.ideSaveState.textContent,'Saved in this browser');
 e.e.ideCommandsToggle.click();key(e,'Escape',{ctrlKey:false,target:e.e.ideCommandQuery});assert.equal(e.document.activeElement,e.e.source);
});
test('compact files and support panes close safely without a redundant Code action or source/model changes',async()=>{
 const e=await editor();e.value('modernWorkbench.setCompact(true)');assert.equal(e.e.workbenchScreen.classList.contains('ide-compact'),true);assert.equal(e.e.ideFilesToggle.attrs['aria-expanded'],'false');
 e.e.ideFilesToggle.click();assert.equal(e.e.workbenchScreen.classList.contains('files-peek'),true);e.e.kiroToggle.click();assert.equal(e.e.workbenchScreen.classList.contains('files-peek'),false);assert.equal(e.e.kiroPanel.hidden,false);
 e.e.ideKiroClose.click();assert.equal(e.e.kiroPanel.hidden,true);assert.equal(e.document.activeElement,e.e.source);
 e.e.learningToggle.click();await until(()=>!e.e.learningPanel.hidden);assert.equal(e.e.creationGuide.hidden,true);
 await chooseProject(e,GAMEBOY_PROJECT);assert.equal(e.e.creationGuide.hidden,false);
 // Choosing a native lesson in the same select leaves the project without closing Learning; Close ends the whole window.
 await chooseLesson(e,firstNative(e));assert.equal(e.e.creationGuide.hidden,true);assert.equal(e.e.learningPanel.hidden,false);assert.equal(e.e.learningProjectView.hidden,true);
 await chooseProject(e,GAMEBOY_PROJECT);assert.equal(e.e.creationGuide.hidden,false);
 await chooseLesson(e,firstNative(e));assert.equal(e.e.creationGuide.hidden,true);assert.equal(e.e.learningPanel.hidden,false);assert.equal(e.e.learningProjectView.hidden,true);
 await chooseProject(e,GAMEBOY_PROJECT);assert.equal(e.e.creationGuide.hidden,false);
 e.e.learningClose.click();assert.equal(e.e.creationGuide.hidden,true);assert.equal(e.e.learningPanel.hidden,true);assert.equal(e.e.source.value,source);assert.equal(e.requests.length,1);
});
test('Draw and Remix project lessons show their own view and need an explicit action before anything is copied or built',async()=>{
 // Remix SNEK is a NES lesson, so it is listed only after the NES is on the shelf. Learning never switches the computer.
 const e=await ready(false,{nesReady:true});edit(e,source);
 e.e.learningToggle.click();await flush();
 assert.deepEqual(projectLabels(e),['Draw a game · project',GAMEBOY_PROJECT+' · project']);
 assert.ok(!optionsOf(e).some(option=>option.value==='nes-position'),'no other computer\'s lessons');
 for(const [title,action,machine] of [['Draw a game',/Create/,'gameboy'],['Remix SNEK',/Library/,'nes']]){
  if(e.value('controller.current')!==machine){
   if(!e.e.learningPanel.hidden){e.e.learningClose.click();await flush();}
   e.machine(machine).click();if(e.e.switchDialog.open)e.e.discardSwitch.click();await flush();
   assert.equal(e.value('controller.current'),machine);
  }
  const before=e.e.source.value,revision=e.value('documentRevision'),requests=e.requests.length;
  await chooseProject(e,title);
  if(machine==='nes')assert.deepEqual(projectLabels(e),['Draw a game · project','Remix SNEK · project']);
  assert.equal(e.e.learningProjectTitle.textContent,title);assert.equal(e.e.creationGuide.hidden,true);assert.match(e.e.learningProjectAction.textContent,action);assert.equal(e.e.learningProjectAction.disabled,false);
  assert.equal(e.e.source.value,before);assert.equal(e.value('documentRevision'),revision);assert.equal(e.requests.length,requests);assert.equal(e.builds.length,0);
  await chooseLesson(e,firstNative(e));assert.equal(e.e.learningProjectView.hidden,true);assert.equal(e.e.learningPanel.hidden,false);
 }
});
test('wide support is docked rather than hiding source, while CSS makes compact panels exclusive without moving outer plane',()=>{
 const css=fs.readFileSync(path.join(__dirname,'../src/modern-workbench.css'),'utf8'),html=fs.readFileSync(path.join(__dirname,'../src/room.html'),'utf8');
 assert.match(css,/>\.ide-workspace\{grid-column:1;grid-row:3/);assert.match(css,/\.modern-workbench\.ide-compact:is\((?=[^)]*\.kiro-open)(?=[^)]*\.(?:creation-guide|learning)-open)[^)]*\)>\.ide-workspace\{display:none\}/);
 // Project lessons (including the Game Boy guide) live in Learning's existing chooser: no separate Start here tab or details.
 assert.ok(!/id="creation(?:Toggle|Close)"/.test(html));assert.match(html,/id="learningToggle"[^>]*aria-controls="learningPanel"/);
 for(const id of ['learningTabStart','startHereLesson'])assert.ok(!html.includes('id="'+id+'"'),id+' is gone');
 for(const id of ['learningSelect','learningProjectView','learningProjectAction'])assert.match(html,new RegExp('id="'+id+'"'));
 assert.match(html,/<select id="learningSelect" aria-label="Lesson" aria-describedby="learningPathSummary">/);
 for(const id of ['learningPicker','learningBrowse','learningBrowseClose','learningProjectCards','learningLessonCards','learningStartBack'])assert.ok(!html.includes('id="'+id+'"'),id+' is gone');
 assert.match(html,/<section id="learningPanel"[\s\S]*<section id="creationGuide"[^>]*hidden>/);
 for(const id of ['learningTabGuided','learningClose'])assert.match(html,new RegExp('id="'+id+'"'));
 assert.doesNotMatch(css,/(?:^|[;{])\s*(?:transform\s*:|position\s*:\s*fixed\b)/);assert.match(css,/#source\{display:block!important/);
 for(const name of ['ideExplorer','ideWorkspace','ideOutput','ideLineNumbers','ideCommands'])assert.match(html,new RegExp('id="'+name+'"'));
 assert.ok(!/<(?:iframe|canvas)[^>]*id="source"/.test(html));assert.match(html,/<textarea id="source"/);
});
test('focused source accepts explicit programmatic replacement exactly once and editor undo restores it',async()=>{
 const e=await editor('before');e.e.source.focus();const revision=e.value('documentRevision');e.value("controller.edit({source:'after'})");
 assert.equal(e.e.source.value,'after');assert.equal(e.value('documentRevision'),revision+1);e.e.ideUndo.click();assert.equal(e.e.source.value,'before');assert.equal(e.value('controller.project.source'),'before');
});
test('imported savedAt never claims browser persistence and failed save never claims success',async()=>{
 const e=await ready(false);e.value("controller.load({...controller.project,source:'imported',savedAt:'2026-01-01T00:00:00.000Z'},{discard:true})");
 assert.equal(e.e.ideSaveState.textContent,'Unchanged · not saved');e.setStorageError(true);e.e.ideSave.click();await flush();assert.equal(e.e.ideSaveState.textContent,'Unchanged · not saved');assert.match(e.e.status.textContent,/storage is full/);
 e.setStorageError(false);e.e.ideSave.click();await flush();assert.equal(e.e.ideSaveState.textContent,'Saved in this browser');
});
test('compact first-creation source navigation returns to the actual editor without clearing lesson',async()=>{
 const e=await editor();e.value('modernWorkbench.setCompact(true)');await chooseProject(e,GAMEBOY_PROJECT);assert.equal(e.e.creationGuide.hidden,false);
 e.e.ideSourceFile.click();assert.equal(e.e.creationGuide.hidden,true);assert.equal(e.e.learningPanel.hidden,true);assert.equal(e.document.activeElement,e.e.source);
 // Learning remembers its selected project, so the lesson is still one click away.
 e.e.learningToggle.click();assert.equal(e.e.creationGuide.hidden,false);
});
test('Ctrl/Command+S commits a pending project name and refuses an invalid name before saving',async()=>{
 const e=await editor();e.e.projectName.focus();e.e.projectName.value='New project name';key(e,'s',{target:e.e.projectName});await flush();
 assert.equal(e.value('controller.project.name'),'New project name');assert.equal(e.authority('second-life.project-disks.v1')[0].name,'New project name');
 e.e.projectName.value='   ';key(e,'s',{target:e.e.projectName});await flush();assert.match(e.e.status.textContent,/name must/);assert.equal(e.authority('second-life.project-disks.v1').length,1);
});
test('palette retains its active option and input focus across async state refresh',async()=>{
 const e=await editor();e.e.ideCommandsToggle.click();e.e.ideModeCommands.click();
 e.e.ideCommandQuery.value='save project';e.e.ideCommandQuery.fire('input');
 const option=e.e.ideCommandList.children[0],query=e.e.ideCommandQuery;
 assert.ok(option.id);assert.equal(query.getAttribute('aria-activedescendant'),option.id);
 assert.equal(e.document.activeElement,query);
 e.value('modernWorkbench.refresh()');
 assert.equal(e.e.ideCommandList.children[0],option);
 assert.equal(query.getAttribute('aria-activedescendant'),option.id);
 assert.equal(e.document.activeElement,query);
});
test('compact Output navigates to already-open diagnostics behind Kiro/Guide instead of closing it',async()=>{
 const e=await editor();e.value('modernWorkbench.setCompact(true)');e.e.ideOutputToggle.click();e.e.kiroToggle.click();assert.equal(e.e.ideOutput.hidden,false);assert.equal(e.e.kiroPanel.hidden,false);
 e.e.ideOutputToggle.click();assert.equal(e.e.kiroPanel.hidden,true);assert.equal(e.e.ideOutput.hidden,false);assert.equal(e.document.activeElement,e.e.ideOutputClose);
 await chooseProject(e,GAMEBOY_PROJECT);assert.equal(e.e.creationGuide.hidden,false);
 e.e.ideOutputToggle.click();assert.equal(e.e.creationGuide.hidden,true);assert.equal(e.e.learningPanel.hidden,true);assert.equal(e.e.ideOutput.hidden,false);
});
test('narrowing a wide docked editor moves focus out of panels hidden by compact layout',async()=>{
 const e=await editor();e.e.ideWorkspace.append(e.e.source);e.e.ideExplorer.append(e.e.projectName);e.e.kiroToggle.click();e.e.source.focus();e.value('modernWorkbench.setCompact(true)');assert.equal(e.document.activeElement,e.e.kiroInstruction);
 e.value('modernWorkbench.setCompact(false)');e.e.projectName.focus();e.value('modernWorkbench.setCompact(true)');assert.equal(e.document.activeElement,e.e.kiroInstruction);
});
test('project target navigation returns to code after successful switch, while physical machine requests retain room behavior',async()=>{
 const e=await editor('kept code');e.value("roomSurfaces={focused:'laptop',back(){this.focused=null;},focus(which){this.focused=which;},refresh(){}}");
 e.e.ideMachine.value='dos';e.e.ideMachine.fire('change');e.e.cancelSwitch.click();await flush();assert.equal(e.value('roomSurfaces.focused'),'laptop');
 e.e.ideMachine.value='dos';e.e.ideMachine.fire('change');e.e.discardSwitch.click();await flush();assert.equal(e.value('roomSurfaces.focused'),'laptop');
 e.machine('gameboy').click();assert.equal(e.value('roomSurfaces.focused'),null);
});
test('a running build identifies its captured source after new editor changes',async()=>{
 const e=await editor('first source');e.e.startBtn.click();await flush();assert.equal(e.e.ideBuildState.textContent,'Building current source…');edit(e,'new source');assert.equal(e.e.ideBuildState.textContent,'Building previous source…');
 e.builds.at(-1).resolve({program:new Uint8Array([1,2,3]),diagnostics:[]});await until(()=>!e.value('starting'));assert.match(e.e.ideRuntimeState.textContent,/previous source/);
});
test('repeated identical compiler failures reopen Output for each actual attempt',async()=>{
 const e=await editor();for(let attempt=0;attempt<2;attempt++){e.e.startBtn.click();await flush();e.builds.at(-1).reject(new Error('invalid operand'));await until(()=>!e.value('starting'));assert.equal(e.e.ideOutput.hidden,false);e.e.ideOutputClose.click();assert.equal(e.e.ideOutput.hidden,true);}
});
test('opening projects rechecks saved status after backing browser storage changes',async()=>{
 const e=await editor();e.e.ideSave.click();await flush();assert.equal(e.e.ideSaveState.textContent,'Saved in this browser');e.indexedDB.records.delete('second-life.project-disks.v1');e.e.ideProjectsOpen.click();await flush();assert.equal(e.e.ideSaveState.textContent,'Unchanged · not saved');assert.match(e.e.diskList.children[0].textContent,/empty/);
});

test('invalid lesson selection ranges do not change focus, caret or scroll',async()=>{
 const e=await ready();e.e.source.setSelectionRange(3,7);e.e.source.scrollTop=700;e.e.source.scrollLeft=90;e.e.ideCommandsToggle.focus();
 for(const range of [[-1,0],[5,2],[0,1e9],[null,2]]){
  assert.equal(e.value(`modernWorkbench.revealSelection(${JSON.stringify(range[0])},${JSON.stringify(range[1])})`),false);
  assert.equal(e.document.activeElement,e.e.ideCommandsToggle);assert.deepEqual([e.e.source.selectionStart,e.e.source.selectionEnd],[3,7]);assert.equal(e.e.source.scrollTop,700);assert.equal(e.e.source.scrollLeft,90);
 }
});

test('first Run activation reveals controls hidden by the transition to compact mode',async()=>{
 const e=await editor();
 e.e.ideWorkspace.append(e.e.source);e.e.ideExplorer.append(e.e.ideRunPanel);e.e.ideRunPanel.append(e.e.ideEntryFile);
 e.e.ideRunToggle.click(); assert.equal(e.e.ideRunPanel.hidden,false);
 e.e.source.focus();
 e.value('modernWorkbench.setCompact(true)');
 assert.equal(e.e.workbenchScreen.classList.contains('files-peek'),false);
 assert.equal(e.e.ideRunToggle.attrs['aria-expanded'],'false');
 e.e.ideRunToggle.click();
 assert.equal(e.e.workbenchScreen.classList.contains('files-peek'),true);
 assert.equal(e.e.ideRunToggle.attrs['aria-expanded'],'true');
 assert.equal(e.e.ideRunPanel.hidden,false);
 assert.equal(e.document.activeElement,e.e.ideEntryFile);
 e.e.ideRunToggle.click();
 assert.equal(e.e.ideRunPanel.hidden,true);
 assert.equal(e.e.ideRunToggle.attrs['aria-expanded'],'false');
});
