'use strict';
// Actual room, Learning, Guide, Library and Foundry controllers with deterministic DOM,
// storage and runtime doubles. This is not rendered-browser or native proof QA.
// The project lessons (Draw a game on every computer, Remix SNEK on NES only, Explore Game Boy source on Game Boy only)
// are options in Learning's single native #learningSelect, listed before the shelf computer's own challenges. They are views
// inside the single Learning panel: no Start here tab, no second navigation, no rail entry, no second window.
// Learning follows the computer on the shelf and never switches it, so a lesson for another computer is brought to the shelf
// first with that computer's own native shelf control.
const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const {environment,ready,flush,respond,edit,start,until}=require('./test_room_ui.cjs');
const html=()=>fs.readFileSync(path.join(__dirname,'../src/room.html'),'utf8');
const SRC=path.resolve(__dirname,'../src');
// Resolve request URLs the way the page would (relative, root-relative or with a
// cache-busting query) against a fixed local origin, then map them into src/.
const localURL=url=>new URL(String(url),'http://local/');
const localSource=url=>{
 const parsed=localURL(url);assert.equal(parsed.origin,'http://local','Library source reads must stay on the local origin');
 const file=path.resolve(SRC,decodeURIComponent(parsed.pathname).replace(/^\/+/,''));
 assert.ok(file.startsWith(SRC+path.sep),'Library source reads must stay inside src/');
 return fs.readFileSync(file,'utf8');
};
const libraryRequests=e=>e.requests.filter(r=>{try{return localURL(r.url).pathname.startsWith('/examples/library/');}catch{return false;}});
// Select order for the Game Boy shelf is Draw, Game Boy source, then the native challenges; Remix is offered on the NES shelf only.
// Draw and Remix hand off with one button; the Game Boy lesson runs inline.
const DRAW=0,REMIX=1,GAMEBOY=2;
const PROJECTS=[
 {index:DRAW,id:'project-draw',machine:'gameboy',title:'Draw a game',meta:/^Game Boy or NES · Beginner · no code · about 10 min$/,action:'Open Create drawing'},
 {index:REMIX,id:'project-remix',machine:'nes',title:'Remix SNEK',meta:/^NES · NTSC NROM · Beginner · one-line source change · about 15 min$/,action:'Open Library guided copy'},
 {index:GAMEBOY,id:'project-gameboy-source',machine:'gameboy',title:'Explore Game Boy source',meta:/^Game Boy · RGBDS assembly · Beginner · reads assembly · about 15 min$/,action:''},
];
const HANDOFFS=[{name:'draw',index:DRAW,machine:'gameboy'},{name:'remix',index:REMIX,machine:'nes'}];
const gate=()=>{let resolve;const promise=new Promise(r=>resolve=r);return {promise,resolve};};
const project=e=>e.value('JSON.stringify(controller.project)');
function checkpoint(e){return {
 project:project(e),source:e.e.source.value,machine:e.value('controller.current'),
 dirty:e.value('controller.dirty'),revision:e.value('documentRevision'),epoch:e.value('runtimeEpoch'),
 build:e.value('lastBuild'),adapter:e.value('adapter'),selection:[e.e.source.selectionStart,e.e.source.selectionEnd],
 requests:e.requests.length,builds:e.builds.length,instances:e.instances.length,
 downloads:e.document.downloads.length,storage:[...e.storage],transactions:JSON.stringify(e.indexedDB.log),
};}
function unchanged(e,before,{network=false,storage=false}={}){
 const after=checkpoint(e);
 for(const key of ['project','source','machine','dirty','revision','epoch','build','adapter','builds','instances','downloads'])assert.equal(after[key],before[key],key+' must remain unchanged');
 assert.deepEqual(after.selection,before.selection,'editor caret/selection must remain unchanged');
 if(!network)assert.equal(after.requests,before.requests,'no request without explicit Library browsing');
 if(!storage){assert.deepEqual(after.storage,before.storage,'no localStorage write');assert.equal(after.transactions,before.transactions,'no persistence transaction');}
}
// Opening Learning reads its own saved-progress records (existing behaviour), so a baseline for
// "choosing a project lesson changed nothing" is taken once Learning is open.
async function openLearning(e){
 e.e.learningToggle.focus();e.e.learningToggle.click();await until(()=>!e.e.learningPanel.hidden);
 assert.equal(e.e.learningToggle.getAttribute('aria-expanded'),'true');
 // Opening Learning reads its saved-progress records; let that settle so later baselines are stable.
 await flush();
}
// Brings a computer to the shelf the way a learner does: its native shelf control, answering the example-source fetch that a
// clean first selection makes. Learning itself never switches the computer.
async function shelve(e,id){
 e.machine(id).click();respond(e.requests.at(-1),'.segment "CODE"\nreset: sei');
 await until(()=>e.value('controller.current')===id);await flush();
}
const readyOn=async(machine,options={})=>{const e=await ready(false,{nesReady:true,...options});if(machine!=='gameboy')await shelve(e,machine);return e;};
// Selects a project lesson the way a learner does: choose it in the native lesson select. The select keeps focus.
function pickProject(e,index){
 const item=PROJECTS[index];
 assert.ok(e.e.learningSelect.children.some(option=>option.value===item.id),item.title+' is offered for the computer on the shelf');
 e.e.learningSelect.focus();e.e.learningSelect.value=item.id;e.e.learningSelect.fire('change');
 assert.equal(e.e.learningSelect.value,item.id);assert.equal(e.document.activeElement?.id,'learningSelect','choosing keeps focus on the native select');
 assert.equal(e.e.learningProjectView.hidden,false);
 assert.equal(e.e.learningProjectTitle.textContent,item.title);
}
// Chooses a native challenge of the shelf computer in the same select, which leaves any project lesson.
const nativeIds=e=>e.e.learningSelect.children.map(option=>option.value).filter(value=>!/^project-/.test(value));
function chooseNative(e,id){
 assert.ok(e.e.learningSelect.children.some(option=>option.value===id),'the challenge is offered for the computer on the shelf');
 e.e.learningSelect.focus();e.e.learningSelect.value=id;e.e.learningSelect.fire('change');
 assert.equal(e.e.learningProjectView.hidden,true);assert.equal(e.e.learningSelect.value,id);
}
async function openProject(e,index){if(e.e.learningPanel.hidden)await openLearning(e);pickProject(e,index);}
// Opens the Game Boy project lesson from outside the panel (native-file handoff). Moves focus on purpose.
async function openProgrammatic(e,expression){e.value(expression);await until(()=>!e.e.learningPanel.hidden&&(!e.e.creationGuide.hidden||e.document.activeElement?.id==='learningSelect'));}
async function finishLibrary(e){
 // The Library module loads on first intent, so its pinned source read starts asynchronously.
 await until(()=>libraryRequests(e).length>0);
 for(const request of libraryRequests(e))respond(request,localSource(request.url));
 await until(()=>!e.e.libraryCopy.disabled||e.e.gameLibraryPanel.hidden||e.e.libraryStatus.textContent!=='Loading and checking the pinned local source…');
 assert.equal(e.e.libraryCopy.disabled,false,'Library should verify its bundled source: '+e.e.libraryStatus.textContent);
}
const selectedLesson=e=>e.e.learningSelect.value;

test('project lessons are options in the Learning lesson select, with no Start here tab, rail entry or window',async()=>{
 const e=await ready(false),text=html();
 assert.equal(e.e.creationGuide.hidden,true);assert.equal(e.e.learningProjectView.hidden,true);
 assert.equal(e.e.learningTabStart,undefined,'no Start here tab');assert.equal(e.e.creationToggle,undefined,'no separate activity rail entry');
 assert.equal(e.e.creationClose,undefined,'no separate window close button');
 assert.doesNotMatch(text,/id="learningTabStart"|id="creationToggle"|id="creationClose"|id="creationPaneTitle"|id="startHereDraw"|id="startHereRemix"|id="startHereLesson"/);
 assert.doesNotMatch(text,/>Start here<\/button>/,'no Start here button label');
 assert.doesNotMatch(text,/<(?:section|div) id="creationGuide"[^>]*data-ide-pane/,'the Game Boy lesson is not a managed window');
 assert.doesNotMatch(fs.readFileSync(path.join(SRC,'ide-window-controls.mjs'),'utf8'),/'creationGuide'/,'no maximize/float window for the lesson');
 // Two lesson tabs remain, for the native challenges only.
 const tabs=text.match(/<div id="learningTabs"[^>]*>([\s\S]*?)<\/div>/);assert.ok(tabs,'the lesson tab strip keeps its own id');
 assert.equal((tabs[1].match(/role="tab"/g)||[]).length,2);assert.match(tabs[1],/id="learningTabGuided"[\s\S]*id="learningTabChallenge"/);
 // The project view sits inside the single Learning panel; the inline Game Boy lesson sits inside the project view.
 const learning=text.indexOf('<section id="learningPanel"'),view=text.indexOf('<section id="learningProjectView"'),guide=text.indexOf('<section id="creationGuide"'),remix=text.indexOf('<section id="remixGuide"');
 assert.ok(learning>=0&&learning<view&&view<guide&&guide<remix,'project view and lesson are nested in learningPanel');
 // One native select holds the project lessons and the shelf computer's challenges. The picker dialog, cards, goal and computer choosers are gone.
 assert.equal((text.match(/<select id="learningSelect"/g)||[]).length,1);assert.match(text,/<select id="learningSelect" aria-label="Lesson"/);
 assert.ok(text.indexOf('<select id="learningSelect"')>=0&&text.indexOf('<select id="learningSelect"')<view,'the lesson select precedes the project view');
 assert.equal(e.e.learningPicker,undefined);assert.equal(e.e.learningProjectCards,undefined);assert.equal(e.e.learningStartBack,undefined);
 assert.doesNotMatch(text,/id="learningPicker"|id="learningBrowse|id="learningProjectCards"|id="learningLessonCards"|id="learningGoal|id="learningMachine"|id="learningStartBack"|Back to all lessons/);
 // The first-use entry is Learning, the first extra on the rail. It sits immediately before Create and before the Library.
 assert.match(text,/<button id="learningToggle" class="[^"]*\bide-activity-first-extra\b/);
 const learningAt=text.indexOf('<button id="learningToggle"'),createAt=text.indexOf('<button id="foundryToggle"'),libraryAt=text.indexOf('<button id="libraryOpen"');
 assert.ok(learningAt>=0&&learningAt<createAt&&createAt<libraryAt,'Learning, then Create, then Library');
 assert.equal((text.slice(learningAt+1,createAt).match(/<button\b/g)||[]).length,0,'no other rail button sits between Learning and Create');
 assert.doesNotMatch(text.match(/<button id="foundryToggle" class="([^"]*)"/)[1],/\bide-activity-first-extra\b/,'Create is no longer the first extra');
 assert.equal(e.builds.length,0);assert.equal(e.instances.length,0);
});

test('the lesson select lists the shelf computer\'s project lessons before its own challenges, apart from the native challenges',async()=>{
 const e=await ready(false);await openLearning(e);
 const native=JSON.parse(e.value('JSON.stringify(LEARNING_LESSONS.filter(item=>item.machineId==="gameboy").map(item=>item.id))')),before=checkpoint(e);
 const values=()=>e.e.learningSelect.children.map(option=>option.value),options=e.e.learningSelect.children;
 assert.equal(e.e.learningSelect.tagName,'SELECT');
 // Game Boy shelf: Draw (every computer) and the Game Boy lesson. Remix SNEK is NES-only and is not offered.
 assert.deepEqual(values(),['project-draw','project-gameboy-source',...native]);
 assert.equal(options[0].textContent,'Draw a game · project');assert.equal(options[1].textContent,'Explore Game Boy source · project');
 assert.ok(options.slice(2).every(option=>!/ · project$/.test(option.textContent)),'challenges are not labelled as projects');
 assert.equal(e.e.learningProjectsIntro,undefined,'no redundant intro above the project options');assert.doesNotMatch(html(),/id="learningProjectsIntro"/);
 // Until a project lesson is chosen, a native challenge of this computer is the selected lesson.
 const summary=e.e.learningPathSummary.textContent;assert.ok(native.includes(selectedLesson(e)));
 // They are not challenges: choosing one changes no option, challenge count or saved record.
 pickProject(e,DRAW);
 assert.deepEqual(values(),['project-draw','project-gameboy-source',...native],'options are unchanged by choosing a project lesson');
 assert.equal(e.e.learningPathSummary.textContent,summary,'challenge count is unchanged');assert.equal(selectedLesson(e),'project-draw');
 unchanged(e,before);
});

// Every computer's select offers only that computer's challenges, with Draw everywhere, Remix SNEK on NES only and the Game Boy
// source lesson on Game Boy only. Each computer is brought to the shelf with its own native shelf control. Learning never chooses
// the computer, never switches it, and a forced choice of another computer's lesson changes nothing.
for(const machine of ['gameboy','nes','dos','atari','atari2600','spectrum','c64'])test('the '+machine+' shelf offers only its own challenges and the project lessons for it',async()=>{
 const e=await readyOn(machine,{c64Ready:true});assert.equal(e.value('controller.current'),machine);
 await openLearning(e);const before=checkpoint(e);
 const lessons=JSON.parse(e.value('JSON.stringify(LEARNING_LESSONS.map(item=>({id:item.id,machineId:item.machineId})))'));
 const own=lessons.filter(item=>item.machineId===machine).map(item=>item.id),other=lessons.filter(item=>item.machineId!==machine);
 const values=e.e.learningSelect.children.map(option=>option.value);
 assert.ok(own.length>0);assert.deepEqual(values.filter(value=>!/^project-/.test(value)),own,'no challenge from another computer is listed');
 assert.deepEqual(values.filter(value=>/^project-/.test(value)),['project-draw',...(machine==='nes'?['project-remix']:[]),...(machine==='gameboy'?['project-gameboy-source']:[])]);
 const shown=selectedLesson(e);assert.ok(own.includes(shown),'the selected native lesson belongs to the computer on the shelf');
 // A forced choice of another computer's lesson or of a project lesson not offered here is refused without any side effect.
 assert.ok(other.length>0);e.e.learningSelect.value=other[0].id;e.e.learningSelect.fire('change');await flush();
 assert.equal(selectedLesson(e),shown);assert.equal(e.e.learningProjectView.hidden,true);assert.equal(e.value('controller.current'),machine);assert.equal(e.e.switchDialog.open,false);
 for(const id of ['project-remix','project-gameboy-source'].filter(id=>!values.includes(id))){
  e.e.learningSelect.value=id;e.e.learningSelect.fire('change');await flush();
  assert.equal(selectedLesson(e),shown);assert.equal(e.e.learningProjectView.hidden,true);assert.equal(e.e.creationGuide.hidden,true);
  assert.match(e.e.learningNotice.textContent,/Learning does not switch the computer/);
 }
 assert.equal(e.value('controller.current'),machine);unchanged(e,before);
});

for(const item of PROJECTS)test(item.title+' is a first-class selected lesson view with objective, steps and next action, not a tab',async()=>{
 const e=await readyOn(item.machine);await openLearning(e);const before=checkpoint(e);
 const lessonTitle=e.e.learningPillTitle.textContent,summary=e.e.learningPathSummary.textContent;assert.ok(lessonTitle);
 pickProject(e,item.index);
 assert.equal(e.e.learningProjectView.getAttribute('role'),'region');assert.equal(e.e.learningProjectView.getAttribute('aria-labelledby'),'learningProjectTitle');
 assert.match(e.e.learningProjectMeta.textContent,item.meta);
 assert.ok(e.e.learningProjectObjective.textContent.length>40,'a brief objective');
 // The pill names the selected project lesson. No empty extra tab: the challenge chrome is gone while it is selected.
 assert.equal(e.e.learningPillTitle.textContent,item.title);assert.equal(e.e.learningPathSummary.textContent,summary,'the challenge count is unchanged');
 assert.equal(e.e.learningSelect.value,item.id);assert.equal(e.e.learningSelect.getAttribute('aria-label'),'Lesson');
 assert.equal(e.e.learningTabs.hidden,true);assert.equal(e.e.learningGuidedPane.hidden,true);assert.equal(e.e.learningChallengePane.hidden,true);
 assert.equal(e.e.learningDock.hidden,true);assert.equal(e.e.learningFoot.hidden,true);assert.equal(e.e.learningPanel.getAttribute('data-lw-mode'),'project');
 assert.equal(e.e.learningTitle.hidden,true,'one visible and accessible title');
 assert.equal(e.document.activeElement?.id,'learningSelect','focus stays on the native select');
 assert.equal(e.e.learningNotice.textContent,'');assert.equal(e.value('controller.current'),item.machine,'the shelf computer is never changed');
 if(item.action){
  assert.equal(e.e.learningProjectSteps.hidden,false);assert.equal(e.e.learningProjectSteps.children.length,4);
  assert.equal(e.e.learningProjectNext.hidden,false);assert.equal(e.e.learningProjectAction.textContent,item.action);assert.equal(e.e.learningProjectAction.disabled,false);
  assert.equal(e.e.creationGuide.hidden,true,'only the Game Boy lesson shows the inline proof');
 }else{
  assert.equal(e.e.learningProjectSteps.hidden,true);assert.equal(e.e.learningProjectNext.hidden,true);
  assert.equal(e.e.creationGuide.hidden,false);assert.match(e.e.creationProgress.textContent,/Step \d of 8/);
  assert.equal(e.e.creationReset.tagName,'BUTTON');
 }
 // Selecting loads, copies, builds, runs, saves, downloads and requests nothing.
 unchanged(e,before);
});

test('Draw and Remix steps are concrete and match the controls they name',async()=>{
 const e=await readyOn('nes'),text=html();await openLearning(e);
 pickProject(e,DRAW);const draw=e.e.learningProjectSteps.children.map(li=>li.textContent).join('\n');
 assert.match(draw,/Moving sprite demo/);assert.match(draw,/Game Boy or NES/);assert.match(draw,/Index 0 is transparent/);assert.match(draw,/Build & play/);
 assert.match(text,/<option value="sprite">Moving sprite demo<\/option>/);assert.match(text,/Build &amp; play on Game Boy/);assert.match(text,/<option value="nes">NES · ca65/);
 assert.match(e.e.learningProjectNextText.textContent,/Nothing is built, saved or sent until you choose it there/);
 pickProject(e,REMIX);const remix=e.e.learningProjectSteps.children.map(li=>li.textContent).join('\n');
 assert.match(remix,/FIELD_COLOR = \$09/);assert.match(remix,/FIELD_COLOR = \$0C/);assert.match(remix,/Open guided remix copy/);assert.match(remix,/save your own work first/);
 assert.match(text,/id="libraryRemixCopy"[^>]*>Open guided remix copy</);assert.match(text,/FIELD_COLOR = \$09/);assert.match(text,/FIELD_COLOR = \$0C/);
 assert.match(e.e.learningProjectNextText.textContent,/No source is copied until you choose “Open guided remix copy”/);
});

test('Choosing a native challenge after a project lesson returns the selected challenge view and keeps machine and source',async()=>{
 const e=await ready(false);edit(e,'; keep my unsaved experiment');e.e.source.setSelectionRange(2,12);await openLearning(e);
 e.e.learningTabChallenge.click();assert.equal(e.e.learningChallengePane.hidden,false);
 const lessonId=selectedLesson(e),lessonTitle=e.e.learningPillTitle.textContent,summary=e.e.learningPathSummary.textContent,before=checkpoint(e);
 pickProject(e,DRAW);
 chooseNative(e,lessonId);
 assert.equal(e.e.learningProjectView.hidden,true);assert.equal(e.e.creationGuide.hidden,true);
 assert.equal(e.e.learningPillTitle.textContent,lessonTitle);assert.equal(e.e.learningPathSummary.textContent,summary);
 assert.equal(e.document.activeElement?.id,'learningSelect');
 // The challenge view it came from returns, with its chrome.
 assert.equal(e.e.learningTabChallenge.getAttribute('aria-selected'),'true');assert.equal(e.e.learningChallengePane.hidden,false);assert.equal(e.e.learningTabs.hidden,false);
 assert.equal(e.e.learningDock.hidden,false);assert.equal(e.e.learningFoot.hidden,false);assert.equal(e.e.learningNotice.textContent,'');
 unchanged(e,before);assert.equal(e.e.source.value,before.source);
});

test('the two lesson tabs are arrow-key navigable and Guided and Challenge stay for native challenges',async()=>{
 const e=await ready(false);await openLearning(e);
 assert.equal(e.e.learningTabs.hidden,false);assert.equal(e.e.learningTabGuided.getAttribute('aria-selected'),'true');assert.equal(e.e.learningGuidedPane.hidden,false);
 assert.equal(e.e.learningDock.hidden,false);assert.equal(e.e.learningFoot.hidden,false);assert.equal(e.e.learningPanel.getAttribute('data-lw-mode'),'guided');
 e.e.learningTabGuided.fire('keydown',{key:'ArrowRight'});assert.equal(e.e.learningTabChallenge.getAttribute('aria-selected'),'true');assert.equal(e.document.activeElement?.id,'learningTabChallenge');
 e.e.learningTabChallenge.fire('keydown',{key:'ArrowRight'});assert.equal(e.e.learningTabGuided.getAttribute('aria-selected'),'true');assert.equal(e.document.activeElement?.id,'learningTabGuided');
 e.e.learningTabGuided.fire('keydown',{key:'End'});assert.equal(e.e.learningTabChallenge.getAttribute('aria-selected'),'true');
 e.e.learningTabChallenge.fire('keydown',{key:'Home'});assert.equal(e.e.learningTabGuided.getAttribute('aria-selected'),'true');
 e.e.learningTabGuided.fire('keydown',{key:'ArrowLeft'});assert.equal(e.e.learningTabChallenge.getAttribute('aria-selected'),'true');
 // A project lesson replaces the tabs, and choosing a native challenge in the select returns them.
 const lessonId=selectedLesson(e);pickProject(e,DRAW);assert.equal(e.e.learningTabs.hidden,true);
 chooseNative(e,lessonId);assert.equal(e.e.learningTabs.hidden,false);assert.equal(e.e.learningTabChallenge.getAttribute('aria-selected'),'true');
});

for(const which of ['first','second'])test('choosing the '+which+' native challenge in the select leaves the project lesson',async()=>{
 const e=await ready(false);await openProject(e,DRAW);const before=checkpoint(e);
 const ids=nativeIds(e);assert.ok(ids.length>1);chooseNative(e,ids[which==='first'?0:1]);
 assert.equal(e.e.learningProjectView.hidden,true);assert.equal(e.e.learningTabs.hidden,false);assert.equal(e.e.learningTabGuided.getAttribute('aria-selected'),'true');
 assert.match(e.e.learningPathSummary.textContent,/complete$/);assert.equal(e.e.learningTitle.hidden,false);
 assert.equal(e.e.creationGuide.hidden,true);unchanged(e,before);
});

for(const compact of [false,true])test(`entry ${compact?'compact':'wide'}: open/close/reopen and Escape preserve dirty source and focus`,async()=>{
 const e=await ready(false);e.value(`modernWorkbench.setCompact(${compact})`);edit(e,'; keep my unsaved experiment');e.e.source.setSelectionRange(2,12);
 await openLearning(e);const before=checkpoint(e);
 pickProject(e,GAMEBOY);assert.equal(e.document.activeElement?.id,'learningSelect');
 unchanged(e,before);
 e.e.learningClose.click();assert.equal(e.e.creationGuide.hidden,true);assert.equal(e.e.learningPanel.hidden,true);assert.equal(e.document.activeElement?.id,'learningToggle');
 // Learning remembers the selected lesson; reopening shows it again without an extra click.
 e.e.learningToggle.click();assert.equal(e.e.creationGuide.hidden,false);assert.equal(e.e.learningProjectView.hidden,false);
 const escape=e.e.workbenchScreen.fire('keydown',{key:'Escape'});assert.equal(escape.prevented,true);
 assert.equal(e.e.creationGuide.hidden,true);assert.equal(e.e.learningToggle.getAttribute('aria-expanded'),'false');
 // Reopening Learning re-reads its saved progress (existing behaviour); nothing may be written.
 assert.equal(e.document.activeElement?.id,'learningToggle');unchanged(e,before,{storage:true});assert.deepEqual([...e.storage],before.storage,'no localStorage write');
 // Interrupted/repeated native input must not revive a closed lesson or navigate from it.
 for(let i=0;i<3;i++)e.e.learningProjectAction.click();await flush();unchanged(e,before,{storage:true});assert.deepEqual([...e.storage],before.storage,'no localStorage write');
 assert.equal(e.e.foundryPanel.hidden,true);assert.equal(e.e.gameLibraryPanel.hidden,true);
});

test('Escape inside the Learning panel closes it from a project lesson, with focus back on its rail button',async()=>{
 const e=await ready(false);await openProject(e,GAMEBOY);
 const escape=e.e.learningPanel.fire('keydown',{key:'Escape'});assert.equal(escape.prevented,true);
 assert.equal(e.e.learningPanel.hidden,true);assert.equal(e.e.creationGuide.hidden,true);assert.equal(e.document.activeElement?.id,'learningToggle');
});

test('Escape inside an open Learning drawer closes the drawer first and the lesson stays',async()=>{
 const e=await ready(false);await openLearning(e);const before=checkpoint(e);
 e.e.learningHintToggle.click();assert.equal(e.e.learningDrawer.hidden,false);
 e.e.learningPanel.fire('keydown',{key:'Escape'});assert.equal(e.e.learningDrawer.hidden,true);assert.equal(e.e.learningPanel.hidden,false);
 assert.equal(e.e.learningProjectView.hidden,true);unchanged(e,before);
 e.e.learningPanel.fire('keydown',{key:'Escape'});assert.equal(e.e.learningPanel.hidden,true);assert.equal(e.document.activeElement?.id,'learningToggle');
});

test('the Learning rail button closes the project lesson with Learning and reopens it on the same view',async()=>{
 const e=await ready(false);await openProject(e,GAMEBOY);
 e.e.learningToggle.click();assert.equal(e.e.learningPanel.hidden,true);assert.equal(e.e.creationGuide.hidden,true);
 e.e.learningToggle.click();assert.equal(e.e.learningPanel.hidden,false);assert.equal(e.e.creationGuide.hidden,false);assert.equal(e.e.learningProjectTitle.textContent,'Explore Game Boy source');
});

test('opening the lesson releases captured keys without stopping or pausing the live machine',async()=>{
 const e=await ready(false),live=await start(e);e.e.focusBtn.click();e.document.fire('keydown',{code:'ArrowLeft'});
 assert.equal(e.value('keyboard'),true);assert.equal(e.value('held.size'),1);const before=checkpoint(e);
 await openProject(e,GAMEBOY);assert.equal(e.value('keyboard'),false);assert.equal(e.value('held.size'),0);assert.deepEqual(live.keys.at(-1),['ArrowLeft',false]);
 assert.equal(live.stops,0);assert.equal(live.status.state,'running');assert.equal(e.document.activeElement?.id,'learningSelect');
 unchanged(e,before,{storage:true});assert.deepEqual([...e.storage],before.storage,'no localStorage write');
});

test('command palette has no Start here command and routes to the existing Learning command',async()=>{
 // The titlebar toggle opens Quick Open (files) first; switch to Commands mode.
 const e=await ready(false),before=checkpoint(e);e.e.ideCommandsToggle.click();
 assert.equal(e.e.ideModeFiles.getAttribute('aria-pressed'),'true');e.e.ideModeCommands.click();
 assert.equal(e.e.ideModeCommands.getAttribute('aria-pressed'),'true');
 const labels=e.e.ideCommandList.children.map(button=>button.textContent);
 assert.ok(!labels.some(label=>/Start here/i.test(label)),'no standalone Start here command');
 const commands=e.e.ideCommandList.children.filter(button=>button.textContent==='Open Learning challenges');assert.equal(commands.length,1);
 commands[0].click();assert.equal(e.e.ideCommands.hidden,true);await until(()=>!e.e.learningPanel.hidden);
 assert.equal(e.e.learningProjectView.hidden,true,'opening Learning selects no project lesson');assert.equal(e.e.creationGuide.hidden,true);
 assert.equal(e.e.learningTabGuided.getAttribute('aria-selected'),'true');
 await flush();unchanged(e,before,{storage:true});assert.deepEqual([...e.storage],before.storage);
});

for(const {name,index,machine} of HANDOFFS)test(name+' hand-off preserves a running adapter, dirty source, caret and build evidence',async()=>{
 const proofs=[];const runner=(...args)=>{proofs.push(args);throw Error('Entry must not run a proof');};
 const e=await readyOn(machine,{foundryProofRunner:runner,worldNativeProofRunner:runner,coordinateProofRunner:runner});
 edit(e,'; dirty source kept while opening a route');const live=await start(e);e.e.source.setSelectionRange(1,9);
 await openLearning(e);const before=checkpoint(e);let starts=0;e.document.addEventListener('second-life:library-remix-start',()=>starts++);
 pickProject(e,index);unchanged(e,before);e.e.learningProjectAction.click();await flush();
 if(name==='remix')await until(()=>!e.e.gameLibraryPanel.hidden);
 assert.equal(e.e.creationGuide.hidden,true);assert.equal(e.e.learningPanel.hidden,true,'a handoff leaves Learning');assert.equal(live.stops,0);assert.equal(live.status.state,'running');
 assert.equal(starts,0,'browsing must not start a copied-source lesson');assert.equal(proofs.length,0);
 unchanged(e,before,{network:name==='remix'});
 if(name==='draw'){
  assert.equal(e.e.foundryPanel.hidden,false);assert.equal(e.e.gameLibraryPanel.hidden,true);assert.equal(e.document.activeElement?.id,'worldMode');
 }else{
  assert.equal(e.e.gameLibraryPanel.hidden,false);assert.equal(e.e.foundryPanel.hidden,true);assert.equal(e.e.libraryTitle.textContent,'SNEK');
  assert.ok(e.requests.length>before.requests,'Library selection reads its pinned local source');
  for(const request of e.requests.slice(before.requests)){const url=localURL(request.url);assert.equal(url.origin,'http://local');assert.equal(url.pathname,'/examples/library/nes-snek/main.asm','only pinned local source reads');}
  await finishLibrary(e);unchanged(e,before,{network:true});
 }
 const settled=checkpoint(e);for(let i=0;i<2;i++)e.e.learningProjectAction.click();await flush();
 unchanged(e,settled);assert.equal(live.stops,0);assert.equal(starts,0);assert.equal(proofs.length,0);
});

test('Draw routes to existing Create without resetting a previously edited map or sprite',async()=>{
 const e=await ready(false);e.e.foundryToggle.click();e.e.worldMode.value='world';e.e.worldMode.fire('change');
 e.e.foundryPaint.value='2';e.e.foundryPaint.fire('change');e.e.foundryGrid.querySelectorAll('button')[0].click();
 e.e.worldPaint.value='1';e.e.worldPaint.fire('change');e.e.worldGrid.querySelectorAll('button')[30].click();
 const drawing=e.value('JSON.stringify(spriteFoundry.snapshot())');e.e.foundryClose.click();await openProject(e,DRAW);
 const before=checkpoint(e);e.e.learningProjectAction.click();
 assert.equal(e.value('JSON.stringify(spriteFoundry.snapshot())'),drawing);unchanged(e,before);
 assert.equal(e.document.activeElement?.id,'worldMode');e.e.foundryClose.click();assert.equal(e.document.activeElement?.id,'foundryToggle');
});

for(const close of ['button','Escape'])test('Remix return focus stays on visible Library trigger after '+close,async()=>{
 const e=await readyOn('nes');await openProject(e,REMIX);e.e.learningProjectAction.click();await finishLibrary(e);
 if(close==='button')e.e.libraryClose.click();else e.e.workbenchScreen.fire('keydown',{key:'Escape'});
 assert.equal(e.e.gameLibraryPanel.hidden,true);assert.equal(e.e.creationGuide.hidden,true);assert.equal(e.document.activeElement?.id,'libraryOpen');
});

test('Remix clears stale Library filters and selects SNEK without copying or switching machines',async()=>{
 const e=await readyOn('nes');e.e.libraryOpen.click();await until(()=>!e.e.gameLibraryPanel.hidden);e.e.librarySearch.value='nothing here';e.e.librarySearch.fire('input');
 e.e.libraryMachine.value='dos';e.e.libraryKind.value='example';e.e.libraryOriginFilter.value='original';e.e.libraryClose.click();
 await openProject(e,REMIX);const before=checkpoint(e);e.e.learningProjectAction.click();
 assert.equal(e.e.librarySearch.value,'');for(const id of ['libraryMachine','libraryKind','libraryOriginFilter'])assert.equal(e.e[id].value,'all');
 assert.equal(e.e.libraryTitle.textContent,'SNEK');await finishLibrary(e);unchanged(e,before,{network:true});
 assert.equal(e.value('controller.current'),'nes');assert.equal(e.e.remixGuide.hidden,true);
});

test('the Remix route retains the existing dirty-source copy guard',async()=>{
 const e=await readyOn('nes');edit(e,'; do not replace my unsaved source');await openProject(e,REMIX);e.e.learningProjectAction.click();await finishLibrary(e);
 const before=checkpoint(e);e.e.libraryRemixCopy.click();await flush();
 assert.match(e.e.libraryStatus.textContent,/Save the unsaved/);assert.equal(e.e.gameLibraryPanel.hidden,false);assert.equal(e.e.remixGuide.hidden,true);unchanged(e,before,{storage:true});
});

test('failed local Library source read cannot copy, switch machines or reopen the lesson',async()=>{
 const e=await readyOn('nes');await openProject(e,REMIX);const before=checkpoint(e);e.e.learningProjectAction.click();
 await until(()=>e.requests.length>before.requests);
 for(const request of e.requests.slice(before.requests))request.resolve({ok:false,status:404});await flush();
 assert.equal(e.e.creationGuide.hidden,true);assert.equal(e.e.learningPanel.hidden,true);assert.equal(e.e.gameLibraryPanel.hidden,false);assert.equal(e.e.libraryCopy.disabled,true);assert.equal(e.e.libraryRemixCopy.disabled,true);
 assert.match(e.e.libraryStatus.textContent,/unavailable/i);unchanged(e,before,{network:true});
 e.e.libraryClose.click();assert.equal(e.document.activeElement?.id,'libraryOpen');
});

for(const [button,panel] of [['foundryToggle','foundryPanel'],['libraryOpen','gameLibraryPanel'],['kiroToggle','kiroPanel']])test('project lesson and '+button+' remain mutually exclusive in both directions',async()=>{
 const e=await ready(false);await openProject(e,GAMEBOY);const before=project(e);e.e[button].click();await flush();
 // Library loads on first intent (room.js createLazyPanel).
 await until(()=>!e.e[panel].hidden);
 assert.equal(e.e.creationGuide.hidden,true);assert.equal(e.e.learningPanel.hidden,true);assert.equal(e.e[panel].hidden,false);assert.equal(e.e.learningToggle.getAttribute('aria-expanded'),'false');
 await openProject(e,GAMEBOY);assert.equal(e.e[panel].hidden,true);assert.equal(e.e.creationGuide.hidden,false);assert.equal(e.e.learningToggle.getAttribute('aria-expanded'),'true');assert.equal(project(e),before);assert.equal(e.builds.length,0);
});

test('Remix hand-off and an explicitly started remix guide coordinate without copying a second time',async()=>{
 const e=await readyOn('nes');await openProject(e,REMIX);e.e.learningProjectAction.click();await finishLibrary(e);e.e.libraryRemixCopy.click();await until(()=>!e.e.remixGuide.hidden);
 const before=project(e);await openProject(e,REMIX);assert.equal(e.e.remixGuide.hidden,true);e.e.remixToggle.click();
 assert.equal(e.e.creationGuide.hidden,true);assert.equal(e.e.learningPanel.hidden,true);assert.equal(e.e.remixGuide.hidden,false);assert.equal(project(e),before);assert.equal(e.builds.length,0);
});

test('draw hand-off does not auto-switch away from an unavailable machine',async()=>{
 const e=await ready(false,{c64Ready:false});e.machine('c64').click();await flush();assert.equal(e.value('controller.current'),'c64');
 await openProject(e,DRAW);const before=checkpoint(e);assert.equal(e.e.learningProjectAction.disabled,false);e.e.learningProjectAction.click();await flush();unchanged(e,before);
 assert.equal(e.value('controller.current'),'c64');assert.equal(e.e.switchDialog.open,false);
});

test('remix is not offered on an unavailable machine; forcing it neither hands off nor switches machines',async()=>{
 const e=await ready(false,{nesReady:true,c64Ready:false});e.machine('c64').click();await flush();assert.equal(e.value('controller.current'),'c64');
 await openLearning(e);const before=checkpoint(e),shown=selectedLesson(e);
 assert.ok(e.e.learningSelect.children.every(option=>option.value!=='project-remix'),'Remix SNEK is offered on the NES shelf only');
 e.e.learningSelect.value='project-remix';e.e.learningSelect.fire('change');await flush();
 assert.equal(e.e.learningProjectView.hidden,true);assert.equal(selectedLesson(e),shown);assert.match(e.e.learningNotice.textContent,/Learning does not switch the computer/);
 e.e.learningProjectAction.click();await flush();unchanged(e,before);
 assert.equal(e.value('controller.current'),'c64');assert.equal(e.e.switchDialog.open,false);assert.equal(e.e.gameLibraryPanel.hidden,true);
});

for(const action of ['source','files','find','run','output'])test('compact '+action+' navigation leaves the project lesson without source replacement',async()=>{
 const e=await ready(false);e.value('modernWorkbench.setCompact(true)');await openProject(e,GAMEBOY);const before=project(e);
 if(action==='source')e.value('modernWorkbench.openSource()');else e.e[{files:'ideFilesToggle',find:'ideFindToggle',run:'ideRunToggle',output:'ideOutputToggle'}[action]].click();
 assert.equal(e.e.creationGuide.hidden,true);assert.equal(e.e.learningPanel.hidden,true);assert.equal(e.e.learningToggle.getAttribute('aria-expanded'),'false');assert.equal(project(e),before);assert.equal(e.builds.length,0);
});

test('native round-trip lesson opens the Game Boy project lesson without auto-loading a sample',async()=>{
 const e=await ready(false),before=checkpoint(e);
 await openProgrammatic(e,'firstCreationGuide.setOpen(true)');
 assert.equal(e.e.learningPanel.hidden,false);assert.equal(e.e.creationGuide.hidden,false);assert.equal(e.e.learningProjectTitle.textContent,'Explore Game Boy source');
 assert.equal(e.e.learningPillTitle.textContent,'Explore Game Boy source');assert.equal(selectedLesson(e),'project-gameboy-source');
 assert.equal(e.document.activeElement?.id,'learningProjectTitle');
 unchanged(e,before,{storage:true});assert.deepEqual([...e.storage],before.storage);
 e.e.learningClose.click();assert.equal(e.e.creationGuide.hidden,true);
 // Asked for the chooser instead of the lesson, the programmatic open leaves the native lesson select focused.
 await openProgrammatic(e,'firstCreationGuide.setOpen(true,{startHere:true})');assert.equal(e.document.activeElement?.id,'learningSelect');
 // The Learning concept drawer opens the same lesson in place: Learning stays open and no second window appears.
 chooseNative(e,nativeIds(e)[0]);
 e.e.learningConceptToggle.click();e.e.learningNativeGuide.click();
 assert.equal(e.e.learningPanel.hidden,false);assert.equal(e.e.creationGuide.hidden,false);assert.equal(e.e.learningProjectTitle.textContent,'Explore Game Boy source');assert.equal(e.document.activeElement?.id,'learningProjectTitle');
 assert.equal(e.e.learningDrawer.hidden,true);
 assert.equal(project(e),before.project);assert.equal(e.requests.length,before.requests);assert.equal(e.builds.length,0);
});

test('Game Boy lesson selection is its only opt-in; earned evidence survives Back, other projects and reopening',async()=>{
 const e=environment();respond(e.requests[0],fs.readFileSync(path.join(__dirname,'../src/examples/ghost-garden.asm'),'utf8'));await flush();
 await openLearning(e);pickProject(e,DRAW);assert.equal(e.e.creationGuide.hidden,true);
 const ignored=await start(e);ignored.frame({width:160,height:144});await flush();
 pickProject(e,GAMEBOY);assert.match(e.e.creationProgress.textContent,/Step 2 of 8/,'browsing and other project lessons must not activate native lesson evidence');
 e.e.stopBtn.click();await flush();const credited=await start(e);credited.frame({width:160,height:144});await flush();assert.match(e.e.creationProgress.textContent,/Step 3 of 8/,'a run made after selecting the lesson counts');
 // Choosing a native challenge leaves and hides the lesson; nothing is built, downloaded, saved or requested.
 const before=checkpoint(e);chooseNative(e,nativeIds(e)[0]);
 assert.equal(e.e.creationGuide.hidden,true);unchanged(e,before);
 pickProject(e,GAMEBOY);assert.equal(e.e.creationGuide.hidden,false);assert.match(e.e.creationProgress.textContent,/Step 3 of 8/,'selecting the lesson again keeps earned progress');
 pickProject(e,DRAW);assert.equal(e.e.creationGuide.hidden,true);pickProject(e,GAMEBOY);assert.match(e.e.creationProgress.textContent,/Step 3 of 8/,'another project lesson keeps earned progress');
 const reopened=checkpoint(e);e.e.learningClose.click();await openLearning(e);
 assert.equal(e.e.creationGuide.hidden,false,'closing and reopening Learning returns to the selected lesson');assert.match(e.e.creationProgress.textContent,/Step 3 of 8/,'closing and reopening preserves progress');unchanged(e,reopened,{storage:true});
});

test('open Game Boy lesson allows captured play keys, while an open dialog blocks them',async()=>{
 const e=await ready(false),live=await start(e);await openProgrammatic(e,'firstCreationGuide.setOpen(true)');assert.equal(e.e.creationGuide.hidden,false);
 assert.equal(e.document.querySelector('dialog[open]')??null,null,'an open lesson must not be mistaken for an open DIALOG');
 e.e.focusBtn.click();assert.equal(e.value('keyboard'),true);assert.equal(e.document.fire('keydown',{code:'ArrowLeft'}).prevented,true);assert.deepEqual(live.keys.at(-1),['ArrowLeft',true]);e.document.fire('keyup',{code:'ArrowLeft'});
 // Isolate the modal guard from the separate focusin release behavior by
 // setting the fixture's native-dialog open state without a synthetic focus.
 e.e.roomControlsDialog.open=true;assert.equal(e.document.querySelector('dialog[open]'),e.e.roomControlsDialog);const calls=live.keys.length;
 assert.equal(e.document.fire('keydown',{code:'Space'}).prevented,false);assert.equal(live.keys.length,calls);
 e.e.roomControlsDialog.open=false;assert.equal(e.document.fire('keydown',{code:'Space'}).prevented,true);assert.deepEqual(live.keys.at(-1),['Space',true]);
});

for(const gameboy of [false,true])test('compact transition focuses the next control of the selected '+(gameboy?'Game Boy lesson':'hand-off lesson'),async()=>{
 const e=await ready(false);await openProject(e,gameboy?GAMEBOY:DRAW);
 // The legacy fixture retains only Library descendants. Add the real ancestry
 // needed for this focus test without changing the shared room harness.
 e.e.ideWorkspace.append(e.e.source);e.e.source.focus();e.value('modernWorkbench.setCompact(true)');
 assert.equal(e.document.activeElement?.id,gameboy?'creationAction':'learningProjectAction');
 assert.equal(e.e.learningProjectView.hidden,false);assert.equal(e.e.creationGuide.hidden,!gameboy);
});

test('opening a busy hand-off lesson disables its button and focus falls back to the lesson title',async()=>{
 const e=await ready(false);e.value('projectLoadBusy=true');
 await openProject(e,DRAW);assert.equal(e.e.learningProjectAction.disabled,true);assert.match(e.e.learningProjectNextText.textContent,/in progress\. Try again when it finishes/);
 e.e.ideWorkspace.append(e.e.source);e.e.source.focus();e.value('modernWorkbench.setCompact(true)');assert.equal(e.document.activeElement?.id,'learningProjectTitle');
});

test('lesson selection interrupts Library source verification and rejects its delayed completion',async()=>{
 const e=await readyOn('nes');await openProject(e,REMIX);const base=e.requests.length;e.e.learningProjectAction.click();await until(()=>e.requests.length>base);const pending=e.requests.slice(base),before=project(e);
 await openProject(e,REMIX);for(const request of pending)respond(request,localSource(request.url));await flush();
 assert.equal(e.e.learningProjectView.hidden,false);assert.equal(e.e.gameLibraryPanel.hidden,true);assert.equal(e.e.libraryCopy.disabled,true);assert.equal(e.e.librarySource.value,'');assert.equal(project(e),before);assert.equal(e.builds.length,0);
});

test('lesson selection interrupts an authoritative Library copy without replacement or guided start',async()=>{
 const pending=gate();let hold=false,reads=0;
 const e=await readyOn('nes',{projectStorageFactory:actual=>options=>{const store=actual(options);return {...store,read:async()=>{if(hold){reads++;await pending.promise;}return store.read();}};}});
 await openProject(e,REMIX);e.e.learningProjectAction.click();await finishLibrary(e);let starts=0;e.document.addEventListener('second-life:library-remix-start',()=>starts++);
 const before=project(e);hold=true;e.e.libraryRemixCopy.click();await until(()=>reads===1);await openProject(e,REMIX);pending.resolve();await flush();
 assert.equal(project(e),before);assert.equal(starts,0);assert.equal(e.e.remixGuide.hidden,true);assert.equal(e.e.learningProjectView.hidden,false);assert.equal(e.builds.length,0);
});

test('actual pending build disables the hand-off and stale clicks cannot navigate',async()=>{
 const e=await ready(false);await openProject(e,DRAW);e.e.startBtn.click();await until(()=>e.builds.length===1);
 const before=checkpoint(e);assert.equal(e.e.learningProjectAction.disabled,true);e.e.learningProjectAction.click();
 assert.equal(e.e.learningProjectView.hidden,false);assert.equal(e.e.foundryPanel.hidden,true);assert.equal(e.e.gameLibraryPanel.hidden,true);unchanged(e,before);
 e.e.stopBtn.click();await flush();assert.equal(e.e.learningProjectAction.disabled,false);
 const cancelled=checkpoint(e);e.builds[0].resolve({program:new Uint8Array([1,2]),diagnostics:[]});await flush();unchanged(e,cancelled);
 e.e.learningProjectAction.click();assert.equal(e.e.foundryPanel.hidden,false);
});

for(const flag of ['stopping','diskBusy','diskGuard','projectLoadBusy','projectRecoveryBusy'])test(flag+' gates the hand-offs at render time and at click time',async()=>{
 for(const index of [DRAW,REMIX]){
  const e=await readyOn(PROJECTS[index].machine);await openProject(e,index);const before=checkpoint(e);
  // No refresh before the first dispatch: action-time state, not a stale disabled
  // property alone, must protect a newly started operation.
  e.value(flag+'=true');e.e.learningProjectAction.click();
  assert.equal(e.e.learningProjectView.hidden,false);assert.equal(e.e.foundryPanel.hidden,true);assert.equal(e.e.gameLibraryPanel.hidden,true);unchanged(e,before);
  e.value('learningWorkbench.refresh()');assert.equal(e.e.learningProjectAction.disabled,true);
  e.value(flag+'=false;learningWorkbench.refresh()');assert.equal(e.e.learningProjectAction.disabled,false);
  e.e.learningProjectAction.click();
  if(index===DRAW)assert.equal(e.e.foundryPanel.hidden,false);else await until(()=>!e.e.gameLibraryPanel.hidden);
 }
});

test('pending machine confirmation blocks hand-offs and Cancel restores them',async()=>{
 const e=await ready();await openProject(e,DRAW);e.machine('dos').click();assert.equal(e.e.switchDialog.open,true);
 const before=checkpoint(e);assert.equal(e.e.learningProjectAction.disabled,true);e.e.learningProjectAction.click();
 assert.equal(e.e.learningProjectView.hidden,false);assert.equal(e.e.gameLibraryPanel.hidden,true);assert.equal(e.e.foundryPanel.hidden,true);unchanged(e,before);
 e.e.cancelSwitch.click();await flush();assert.equal(e.value('controller.current'),'gameboy');assert.equal(e.e.learningProjectAction.disabled,false);
});

test('pending authoritative source save blocks both hand-offs until the save settles',async()=>{
 const pending=gate();let entered=0;
 const e=await ready(false,{projectStorageFactory:actual=>options=>{const store=actual(options);return {...store,save:async value=>{entered++;await pending.promise;return store.save(value);}};}});
 edit(e,'; save this first');await openProject(e,DRAW);e.e.saveBtn.click();await until(()=>entered===1);
 assert.equal(e.value('controller.saving'),true);const before=checkpoint(e);
 assert.equal(e.e.learningProjectAction.disabled,true);e.e.learningProjectAction.click();
 assert.equal(e.e.learningProjectView.hidden,false);assert.equal(e.e.foundryPanel.hidden,true);assert.equal(e.e.gameLibraryPanel.hidden,true);unchanged(e,before);
 pending.resolve();await until(()=>!e.value('controller.saving'));assert.equal(e.e.learningProjectAction.disabled,false);
 e.e.learningProjectAction.click();assert.equal(e.e.foundryPanel.hidden,false);
});

// ---- Learning is the code monitor's default support panel ----
// The fixture has no 3D room surfaces, so these drive the real trigger: the first focus inside the IDE.
const focusIde=(e,target=e.e.source)=>{target.focus();return e.e.workbenchScreen.fire('focusin',{target});};
test('first focus of the IDE shows Learning once, without side effects or stolen focus; no project lesson is selected',async()=>{
 const e=await ready(false);assert.equal(e.e.learningPanel.hidden,true,'Learning is not forced open before the IDE is used');
 edit(e,'; unsaved');e.e.source.setSelectionRange(2,5);const before=checkpoint(e);
 focusIde(e);await until(()=>!e.e.learningPanel.hidden);
 assert.equal(e.e.learningToggle.getAttribute('aria-expanded'),'true');assert.equal(e.e.learningTabGuided.getAttribute('aria-selected'),'true');
 assert.equal(e.e.learningProjectView.hidden,true,'no project lesson is selected automatically');assert.equal(e.e.creationGuide.hidden,true,'the Game Boy lesson is not activated automatically');
 assert.equal(e.document.activeElement,e.e.source,'focus stays where the learner put it');
 assert.equal(e.e.foundryPanel.hidden,true);assert.equal(e.e.gameLibraryPanel.hidden,true);assert.equal(e.e.kiroPanel.hidden,true);
 assert.equal(e.document.querySelector('dialog[open]')??null,null);
 unchanged(e,before,{storage:true});assert.deepEqual([...e.storage],before.storage,'no save');assert.equal(e.builds.length,0);
});

test('a deliberate close, refocus and layout changes never reopen the default Learning panel',async()=>{
 const e=await ready(false);focusIde(e);await until(()=>!e.e.learningPanel.hidden);
 e.e.learningClose.click();assert.equal(e.e.learningPanel.hidden,true);
 focusIde(e);focusIde(e,e.e.ideCommandsToggle);await flush();assert.equal(e.e.learningPanel.hidden,true);
 e.value('modernWorkbench.setCompact(true)');e.value('modernWorkbench.setCompact(false)');focusIde(e);await flush();assert.equal(e.e.learningPanel.hidden,true);
 // The learner can still open it themselves.
 e.e.learningToggle.click();assert.equal(e.e.learningPanel.hidden,false);
});

test('compact phone: the default offer works, and focus held by the editor Learning hides moves to Learning',async()=>{
 const e=await ready(false);e.value('modernWorkbench.setCompact(true)');
 e.e.ideWorkspace.append(e.e.source);focusIde(e);await until(()=>!e.e.learningPanel.hidden);
 assert.equal(e.e.learningTabGuided.getAttribute('aria-selected'),'true');assert.equal(e.document.activeElement?.id,'learningTitle');assert.equal(e.e.creationGuide.hidden,true);assert.equal(e.e.learningProjectView.hidden,true);
});

test('a manual panel choice, an open dialog or an already open panel ends the default offer',async()=>{
 for(const setup of ['support-toggle','manual-panel','dialog','open-panel']){
  const e=await ready(false,{nesReady:true});
  if(setup==='support-toggle')focusIde(e,e.e.libraryOpen);
  if(setup==='manual-panel'){e.e.kiroToggle.click();assert.equal(e.e.kiroPanel.hidden,false);}
  if(setup==='dialog')e.e.roomControlsDialog.open=true;
  if(setup==='open-panel'){e.e.foundryToggle.click();assert.equal(e.e.foundryPanel.hidden,false);}
  focusIde(e);await flush();
  assert.equal(e.e.learningPanel.hidden,true,setup+' must not open Learning');
  if(setup==='dialog')e.e.roomControlsDialog.open=false;
  focusIde(e);await flush();assert.equal(e.e.learningPanel.hidden,true,setup+' stays settled after refocus');
 }
});

test('the default open does not fetch assets, switch machines, build, save or open Library or Kiro',async()=>{
 const e=await ready(false);const before=checkpoint(e);
 focusIde(e);await until(()=>!e.e.learningPanel.hidden);await flush();
 assert.equal(e.requests.length,before.requests,'no request');assert.equal(e.value('controller.current'),'gameboy');assert.equal(e.builds.length,0);
 assert.equal(e.e.gameLibraryPanel.hidden,true);assert.equal(e.e.kiroPanel.hidden,true);assert.deepEqual([...e.storage],before.storage);
});
