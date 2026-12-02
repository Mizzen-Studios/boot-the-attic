'use strict';
// Actual room, Learning, Guide, Library and Foundry controllers with deterministic DOM,
// storage and runtime doubles. This is not rendered-browser or native proof QA.
// The three project lessons (Draw a game, Remix SNEK, Explore Game Boy source) are selectable
// in the existing Learning lesson picker. They are views inside the single Learning panel:
// no Start here tab, no second navigation, no rail entry, no second window.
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
// Picker order. Draw and Remix hand off with one button; the Game Boy lesson runs inline.
const DRAW=0,REMIX=1,GAMEBOY=2;
const PROJECTS=[
 {index:DRAW,title:'Draw a game',meta:/^Game Boy or NES · Beginner · no code · about 10 min$/,action:'Open Create drawing'},
 {index:REMIX,title:'Remix SNEK',meta:/^NES · NTSC NROM · Beginner · one-line source change · about 15 min$/,action:'Open Library guided copy'},
 {index:GAMEBOY,title:'Explore Game Boy source',meta:/^Game Boy · RGBDS assembly · Beginner · reads assembly · about 15 min$/,action:''},
];
const HANDOFFS=[{name:'draw',index:DRAW},{name:'remix',index:REMIX}];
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
// Selects a project lesson the way a learner does: open the lesson picker, press its card.
function pickProject(e,index){
 e.e.learningPicker.click();assert.equal(e.e.learningBrowse.hidden,false);
 const cards=e.e.learningProjectCards.children;assert.equal(cards.length,3);
 cards[index].click();
 assert.equal(e.e.learningBrowse.hidden,true);assert.equal(e.e.learningProjectView.hidden,false);
 assert.equal(e.e.learningProjectTitle.textContent,PROJECTS[index].title);
}
async function openProject(e,index){if(e.e.learningPanel.hidden)await openLearning(e);pickProject(e,index);}
// Opens the Game Boy project lesson from outside the panel (native-file handoff). Moves focus on purpose.
async function openProgrammatic(e,expression){e.value(expression);await until(()=>!e.e.learningPanel.hidden&&(!e.e.creationGuide.hidden||!e.e.learningBrowse.hidden));}
async function finishLibrary(e){
 // The Library module loads on first intent, so its pinned source read starts asynchronously.
 await until(()=>libraryRequests(e).length>0);
 for(const request of libraryRequests(e))respond(request,localSource(request.url));
 await until(()=>!e.e.libraryCopy.disabled||e.e.gameLibraryPanel.hidden||e.e.libraryStatus.textContent!=='Loading and checking the pinned local source…');
 assert.equal(e.e.libraryCopy.disabled,false,'Library should verify its bundled source: '+e.e.libraryStatus.textContent);
}
const pressedCards=e=>e.e.learningProjectCards.children.map(card=>card.getAttribute('aria-pressed'));

test('project lessons are options in the Learning lesson picker, with no Start here tab, rail entry or window',async()=>{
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
 // The cards are in the existing picker dialog, before the goal and computer choosers.
 const picker=text.indexOf('id="learningBrowse"'),cards=text.indexOf('id="learningProjectCards"'),goal=text.indexOf('id="learningGoalHeading"'),cardsEnd=text.indexOf('id="learningLessonCards"');
 assert.ok(picker>=0&&picker<cards&&cards<goal&&goal<cardsEnd,'project cards live in the lesson picker');
 assert.match(text,/<button id="learningStartBack" type="button">Back to all lessons<\/button>/);
 // The first-use entry is still Learning on the rail, after the first specialist tool.
 assert.match(text,/<button id="foundryToggle" class="[^"]*\bide-activity-first-extra\b/);
 assert.ok(text.indexOf('id="foundryToggle"')<text.indexOf('id="learningToggle"'));
 assert.equal(e.builds.length,0);assert.equal(e.instances.length,0);
});

test('the picker lists three project lessons with machine, level and time details, apart from the native challenges',async()=>{
 const e=await ready(false);await openLearning(e);
 const challengeTotal=e.e.learningMachine.children[0].textContent,before=checkpoint(e);
 e.e.learningPicker.click();
 const cards=e.e.learningProjectCards.children;assert.equal(cards.length,3);
 for(const [i,item] of PROJECTS.entries()){
  assert.equal(cards[i].tagName,'BUTTON');assert.equal(cards[i].type,'button');
  assert.equal(cards[i].children[1].textContent,item.title);assert.match(cards[i].children[2].textContent,item.meta);
 }
 assert.deepEqual(pressedCards(e),['false','false','false']);
 assert.equal(e.e.learningProjectsIntro,undefined,'no redundant intro above the project cards');assert.doesNotMatch(html(),/id="learningProjectsIntro"/);
 // They are not challenges: not in the chooser, the goal list or the challenge cards, and no count changed.
 assert.ok(e.e.learningSelect.children.length>0&&e.e.learningSelect.children.every(option=>!/^project-/.test(option.value)));
 assert.ok(e.e.learningLessonCards.children.length>0);assert.ok(e.e.learningGoal.children.every(option=>!/project/i.test(option.value)));
 e.e.learningBrowseClose.click();pickProject(e,DRAW);e.e.learningPicker.click();assert.equal(e.e.learningMachine.children[0].textContent,challengeTotal,'challenge count is unchanged');
 assert.ok(e.e.learningSelect.children.every(option=>!/^project-/.test(option.value)));
 assert.deepEqual(pressedCards(e),['true','false','false']);
 assert.ok(e.e.learningLessonCards.children.every(card=>card.getAttribute('aria-pressed')==='false'),'no challenge card is current while a project lesson is');
 e.e.learningBrowseClose.click();unchanged(e,before);
});

for(const item of PROJECTS)test(item.title+' is a first-class selected lesson view with objective, steps and next action, not a tab',async()=>{
 const e=await ready(false);await openLearning(e);const before=checkpoint(e);
 const lessonTitle=e.e.learningPillTitle.textContent;assert.ok(lessonTitle);
 pickProject(e,item.index);
 assert.equal(e.e.learningProjectView.getAttribute('role'),'region');assert.equal(e.e.learningProjectView.getAttribute('aria-labelledby'),'learningProjectTitle');
 assert.match(e.e.learningProjectMeta.textContent,item.meta);
 assert.ok(e.e.learningProjectObjective.textContent.length>40,'a brief objective');
 // The pill names the selected project lesson. No empty extra tab: the challenge chrome is gone while it is selected.
 assert.equal(e.e.learningPillTitle.textContent,item.title);assert.equal(e.e.learningPathSummary.textContent,'Project lesson');
 assert.match(e.e.learningPicker.getAttribute('aria-label'),new RegExp(item.title+', project lesson'));
 assert.equal(e.e.learningTabs.hidden,true);assert.equal(e.e.learningGuidedPane.hidden,true);assert.equal(e.e.learningChallengePane.hidden,true);
 assert.equal(e.e.learningDock.hidden,true);assert.equal(e.e.learningFoot.hidden,true);assert.equal(e.e.learningPanel.getAttribute('data-lw-mode'),'project');
 assert.equal(e.e.learningTitle.hidden,true,'one visible and accessible title');
 assert.equal(e.document.activeElement?.id,'learningProjectTitle');
 assert.equal(e.e.learningProjectNote.textContent,`${item.title} selected.`);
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
 const e=await ready(false),text=html();await openLearning(e);
 pickProject(e,DRAW);const draw=e.e.learningProjectSteps.children.map(li=>li.textContent).join('\n');
 assert.match(draw,/Moving sprite demo/);assert.match(draw,/Game Boy or NES/);assert.match(draw,/Index 0 is transparent/);assert.match(draw,/Build & play/);
 assert.match(text,/<option value="sprite">Moving sprite demo<\/option>/);assert.match(text,/Build &amp; play on Game Boy/);assert.match(text,/<option value="nes">NES · ca65/);
 assert.match(e.e.learningProjectNextText.textContent,/Nothing is built, saved or sent until you choose it there/);
 pickProject(e,REMIX);const remix=e.e.learningProjectSteps.children.map(li=>li.textContent).join('\n');
 assert.match(remix,/FIELD_COLOR = \$09/);assert.match(remix,/FIELD_COLOR = \$0C/);assert.match(remix,/Open guided remix copy/);assert.match(remix,/save your own work first/);
 assert.match(text,/id="libraryRemixCopy"[^>]*>Open guided remix copy</);assert.match(text,/FIELD_COLOR = \$09/);assert.match(text,/FIELD_COLOR = \$0C/);
 assert.match(e.e.learningProjectNextText.textContent,/No source is copied until you choose “Open guided remix copy”/);
});

test('Back to all lessons opens the picker and keeps the selected challenge, machine and source',async()=>{
 const e=await ready(false);edit(e,'; keep my unsaved experiment');e.e.source.setSelectionRange(2,12);await openLearning(e);
 e.e.learningTabChallenge.click();assert.equal(e.e.learningChallengePane.hidden,false);
 const lessonTitle=e.e.learningPillTitle.textContent,summary=e.e.learningPathSummary.textContent,before=checkpoint(e);
 pickProject(e,REMIX);
 e.e.learningStartBack.click();
 assert.equal(e.e.learningProjectView.hidden,true);assert.equal(e.e.creationGuide.hidden,true);
 assert.equal(e.e.learningBrowse.hidden,false,'return to lesson browsing');assert.equal(e.document.activeElement?.id,'learningBrowseTitle');
 assert.equal(e.e.learningPillTitle.textContent,lessonTitle);assert.equal(e.e.learningPathSummary.textContent,summary);
 assert.deepEqual(pressedCards(e),['false','false','false']);
 e.e.learningBrowseClose.click();assert.equal(e.document.activeElement?.id,'learningPicker');
 // The challenge view it came from returns, with its chrome.
 assert.equal(e.e.learningTabChallenge.getAttribute('aria-selected'),'true');assert.equal(e.e.learningChallengePane.hidden,false);assert.equal(e.e.learningTabs.hidden,false);
 assert.equal(e.e.learningDock.hidden,false);assert.equal(e.e.learningFoot.hidden,false);assert.equal(e.e.learningProjectNote.textContent,'');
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
 // A project lesson replaces the tabs and returns them on leaving.
 pickProject(e,DRAW);assert.equal(e.e.learningTabs.hidden,true);
 e.e.learningStartBack.click();e.e.learningBrowseClose.click();assert.equal(e.e.learningTabs.hidden,false);assert.equal(e.e.learningTabChallenge.getAttribute('aria-selected'),'true');
});

for(const way of ['card','select','goal'])test('choosing a native challenge from the picker by '+way+' leaves the project lesson',async()=>{
 const e=await ready(false);await openProject(e,DRAW);const before=checkpoint(e);
 e.e.learningPicker.click();
 if(way==='card')e.e.learningLessonCards.children[0].click();
 if(way==='select'){e.e.learningSelect.value=e.e.learningSelect.children[0].value;e.e.learningSelect.fire('change');}
 if(way==='goal'){e.e.learningGoal.value=e.e.learningGoal.children[1].value;e.e.learningGoal.fire('change');}
 assert.equal(e.e.learningProjectView.hidden,true);assert.equal(e.e.learningTabs.hidden,false);assert.equal(e.e.learningTabGuided.getAttribute('aria-selected'),'true');
 assert.notEqual(e.e.learningPathSummary.textContent,'Project lesson');assert.equal(e.e.learningTitle.hidden,false);
 assert.equal(e.e.creationGuide.hidden,true);unchanged(e,before);
});

for(const compact of [false,true])test(`entry ${compact?'compact':'wide'}: open/close/reopen and Escape preserve dirty source and focus`,async()=>{
 const e=await ready(false);e.value(`modernWorkbench.setCompact(${compact})`);edit(e,'; keep my unsaved experiment');e.e.source.setSelectionRange(2,12);
 await openLearning(e);const before=checkpoint(e);
 pickProject(e,GAMEBOY);assert.equal(e.document.activeElement?.id,'learningProjectTitle');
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

test('Escape inside the picker closes the picker first and the project lesson stays',async()=>{
 const e=await ready(false);await openProject(e,DRAW);e.e.learningPicker.click();assert.equal(e.e.learningBrowse.hidden,false);
 e.e.learningPanel.fire('keydown',{key:'Escape'});assert.equal(e.e.learningBrowse.hidden,true);assert.equal(e.e.learningPanel.hidden,false);
 assert.equal(e.e.learningProjectView.hidden,false);assert.equal(e.document.activeElement?.id,'learningPicker');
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
 assert.equal(live.stops,0);assert.equal(live.status.state,'running');assert.equal(e.document.activeElement?.id,'learningProjectTitle');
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

for(const {name,index} of HANDOFFS)test(name+' hand-off preserves a running adapter, dirty source, caret and build evidence',async()=>{
 const proofs=[];const runner=(...args)=>{proofs.push(args);throw Error('Entry must not run a proof');};
 const e=await ready(false,{nesReady:true,foundryProofRunner:runner,worldNativeProofRunner:runner,coordinateProofRunner:runner});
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
 const e=await ready(false,{nesReady:true});await openProject(e,REMIX);e.e.learningProjectAction.click();await finishLibrary(e);
 if(close==='button')e.e.libraryClose.click();else e.e.workbenchScreen.fire('keydown',{key:'Escape'});
 assert.equal(e.e.gameLibraryPanel.hidden,true);assert.equal(e.e.creationGuide.hidden,true);assert.equal(e.document.activeElement?.id,'libraryOpen');
});

test('Remix clears stale Library filters and selects SNEK without copying or switching machines',async()=>{
 const e=await ready(false,{nesReady:true});e.e.libraryOpen.click();await until(()=>!e.e.gameLibraryPanel.hidden);e.e.librarySearch.value='nothing here';e.e.librarySearch.fire('input');
 e.e.libraryMachine.value='dos';e.e.libraryKind.value='example';e.e.libraryOriginFilter.value='original';e.e.libraryClose.click();
 await openProject(e,REMIX);const before=checkpoint(e);e.e.learningProjectAction.click();
 assert.equal(e.e.librarySearch.value,'');for(const id of ['libraryMachine','libraryKind','libraryOriginFilter'])assert.equal(e.e[id].value,'all');
 assert.equal(e.e.libraryTitle.textContent,'SNEK');await finishLibrary(e);unchanged(e,before,{network:true});
 assert.equal(e.value('controller.current'),'gameboy');assert.equal(e.e.remixGuide.hidden,true);
});

test('the Remix route retains the existing dirty-source copy guard',async()=>{
 const e=await ready(false,{nesReady:true});edit(e,'; do not replace my unsaved source');await openProject(e,REMIX);e.e.learningProjectAction.click();await finishLibrary(e);
 const before=checkpoint(e);e.e.libraryRemixCopy.click();await flush();
 assert.match(e.e.libraryStatus.textContent,/Save the unsaved/);assert.equal(e.e.gameLibraryPanel.hidden,false);assert.equal(e.e.remixGuide.hidden,true);unchanged(e,before,{storage:true});
});

test('failed local Library source read cannot copy, switch machines or reopen the lesson',async()=>{
 const e=await ready(false,{nesReady:true});await openProject(e,REMIX);const before=checkpoint(e);e.e.learningProjectAction.click();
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
 const e=await ready(false,{nesReady:true});await openProject(e,REMIX);e.e.learningProjectAction.click();await finishLibrary(e);e.e.libraryRemixCopy.click();await until(()=>!e.e.remixGuide.hidden);
 const before=project(e);await openProject(e,REMIX);assert.equal(e.e.remixGuide.hidden,true);e.e.remixToggle.click();
 assert.equal(e.e.creationGuide.hidden,true);assert.equal(e.e.learningPanel.hidden,true);assert.equal(e.e.remixGuide.hidden,false);assert.equal(project(e),before);assert.equal(e.builds.length,0);
});

for(const {name,index} of HANDOFFS)test(name+' hand-off does not auto-switch away from an unavailable machine',async()=>{
 const e=await ready(false,{c64Ready:false});e.machine('c64').click();await flush();assert.equal(e.value('controller.current'),'c64');
 await openProject(e,index);const before=checkpoint(e);assert.equal(e.e.learningProjectAction.disabled,false);e.e.learningProjectAction.click();await flush();unchanged(e,before,{network:name==='remix'});
 assert.equal(e.value('controller.current'),'c64');assert.equal(e.e.switchDialog.open,false);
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
 assert.equal(e.e.learningPillTitle.textContent,'Explore Game Boy source');assert.deepEqual(pressedCards(e),['false','false','true']);
 assert.equal(e.document.activeElement?.id,'learningProjectTitle');
 unchanged(e,before,{storage:true});assert.deepEqual([...e.storage],before.storage);
 e.e.learningClose.click();assert.equal(e.e.creationGuide.hidden,true);
 // Asked for the chooser instead of the lesson, the programmatic open shows the lesson picker.
 await openProgrammatic(e,'firstCreationGuide.setOpen(true,{startHere:true})');assert.equal(e.e.learningBrowse.hidden,false);assert.equal(e.document.activeElement?.id,'learningBrowseTitle');
 // The Learning concept drawer opens the same lesson in place: Learning stays open and no second window appears.
 e.e.learningLessonCards.children[0].click();assert.equal(e.e.learningProjectView.hidden,true);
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
 // Back returns to browsing and hides the lesson; nothing is built, downloaded, saved or requested.
 const before=checkpoint(e);e.e.learningStartBack.click();
 assert.equal(e.e.creationGuide.hidden,true);assert.equal(e.e.learningBrowse.hidden,false);unchanged(e,before);
 e.e.learningProjectCards.children[GAMEBOY].click();assert.equal(e.e.creationGuide.hidden,false);assert.match(e.e.creationProgress.textContent,/Step 3 of 8/,'selecting the lesson again keeps earned progress');
 pickProject(e,REMIX);assert.equal(e.e.creationGuide.hidden,true);pickProject(e,GAMEBOY);assert.match(e.e.creationProgress.textContent,/Step 3 of 8/,'another project lesson keeps earned progress');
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
 const e=await ready(false,{nesReady:true});await openProject(e,REMIX);e.e.learningProjectAction.click();await until(()=>e.requests.length>1);const pending=e.requests.slice(1),before=project(e);
 await openProject(e,REMIX);for(const request of pending)respond(request,localSource(request.url));await flush();
 assert.equal(e.e.learningProjectView.hidden,false);assert.equal(e.e.gameLibraryPanel.hidden,true);assert.equal(e.e.libraryCopy.disabled,true);assert.equal(e.e.librarySource.value,'');assert.equal(project(e),before);assert.equal(e.builds.length,0);
});

test('lesson selection interrupts an authoritative Library copy without replacement or guided start',async()=>{
 const pending=gate();let hold=false,reads=0;
 const e=await ready(false,{nesReady:true,projectStorageFactory:actual=>options=>{const store=actual(options);return {...store,read:async()=>{if(hold){reads++;await pending.promise;}return store.read();}};}});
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
  const e=await ready(false);await openProject(e,index);const before=checkpoint(e);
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
