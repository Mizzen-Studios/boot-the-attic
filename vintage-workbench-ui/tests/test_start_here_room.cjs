'use strict';
// Actual room, Learning, Guide, Library and Foundry controllers with deterministic DOM,
// storage and runtime doubles. This is not rendered-browser or native proof QA.
// Start here is a view inside the single Learning panel (no rail entry, no second window).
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
const controls=['startHereDraw','startHereRemix'];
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
// "choosing Start here changed nothing" is taken once Learning is open.
async function openLearning(e){
 e.e.learningToggle.focus();e.e.learningToggle.click();await until(()=>!e.e.learningPanel.hidden);
 assert.equal(e.e.learningToggle.getAttribute('aria-expanded'),'true');
 // Opening Learning reads its saved-progress records; let that settle so later baselines are stable.
 await flush();
}
function selectStart(e){
 e.e.learningTabStart.click();
 assert.equal(e.e.creationGuide.hidden,false);assert.equal(e.e.learningTabStart.getAttribute('aria-selected'),'true');
 assert.equal(e.e.learningTabGuided.getAttribute('aria-selected'),'false');assert.equal(e.e.learningGuidedPane.hidden,true);
}
async function openEntry(e){if(e.e.learningPanel.hidden)await openLearning(e);selectStart(e);}
// Opens Start here from outside the panel (command palette / native-file handoff). Moves focus on purpose.
async function openEntryProgrammatic(e,expression){e.value(expression);await until(()=>!e.e.creationGuide.hidden);}
async function finishLibrary(e){
 // The Library module loads on first intent, so its pinned source read starts asynchronously.
 await until(()=>libraryRequests(e).length>0);
 for(const request of libraryRequests(e))respond(request,localSource(request.url));
 await until(()=>!e.e.libraryCopy.disabled||e.e.gameLibraryPanel.hidden||e.e.libraryStatus.textContent!=='Loading and checking the pinned local source…');
 assert.equal(e.e.libraryCopy.disabled,false,'Library should verify its bundled source: '+e.e.libraryStatus.textContent);
}

test('Start here is a Learning tab with two native choices and a collapsed lesson, not a rail entry or window',async()=>{
 const e=await ready(false),text=html();
 assert.equal(e.e.creationGuide.hidden,true);
 assert.equal(e.e.creationToggle,undefined,'no separate Start here activity rail entry');
 assert.equal(e.e.creationClose,undefined,'no separate Start here window close button');
 assert.doesNotMatch(text,/id="creationToggle"|id="creationClose"|id="creationPaneTitle"/);
 assert.doesNotMatch(text,/<section id="creationGuide"[^>]*data-ide-pane/,'Start here is not a managed window');
 assert.doesNotMatch(fs.readFileSync(path.join(SRC,'ide-window-controls.mjs'),'utf8'),/'creationGuide'/,'no Start here maximize/float window');
 // The view sits inside the single Learning panel, before the other panes.
 const learning=text.indexOf('<section id="learningPanel"'),guide=text.indexOf('<section id="creationGuide"'),remix=text.indexOf('<section id="remixGuide"');
 assert.ok(learning>=0&&learning<guide&&guide<remix,'creationGuide is nested in learningPanel');
 assert.equal(e.e.learningTabStart.tagName,'BUTTON');assert.equal(e.e.learningTabStart.getAttribute('role'),'tab');
 assert.equal(e.e.learningTabStart.getAttribute('aria-controls'),'creationGuide');assert.equal(e.e.creationGuide.getAttribute('role'),'tabpanel');
 assert.match(text,/<button id="learningTabStart"[^>]*>Start here<\/button>/);
 for(const [id,label] of [['startHereDraw','Draw a game'],['startHereRemix','Remix SNEK']]){
  assert.equal(e.e[id].tagName,'BUTTON');assert.equal(e.e[id].getAttribute('type'),'button');
  assert.match(text,new RegExp('<button\\b[^>]*id="'+id+'"[^>]*>'+label+'<\\/button>'));
 }
 assert.equal(e.e.startHereLesson.tagName,'DETAILS');assert.equal(e.e.startHereLesson.open,false);
 // The activity divider moves to the first specialist tool; first-use entry is Learning, which stays on the rail.
 assert.match(text,/<button id="foundryToggle" class="[^"]*\bide-activity-first-extra\b/);
 assert.doesNotMatch(text,/id="creationToggle"[^>]*ide-activity-first-extra/);
 assert.ok(text.indexOf('id="foundryToggle"')<text.indexOf('id="learningToggle"'));
 assert.equal(e.builds.length,0);assert.equal(e.instances.length,0);
});

test('Learning lists three views and Back to lessons is a real button beside the Start here choices',async()=>{
 const e=await ready(false),text=html();
 assert.match(text,/role="tablist" aria-label="Learning mode"><button id="learningTabStart"[\s\S]*?id="learningTabGuided"[\s\S]*?id="learningTabChallenge"/);
 assert.equal(e.e.learningStartBack.tagName,'BUTTON');assert.equal(e.e.learningStartBack.getAttribute('type'),'button');
 assert.match(text,/<button id="learningStartBack" type="button">Back to lessons<\/button>/);
});

for(const compact of [false,true])test(`entry ${compact?'compact':'wide'}: open/close/reopen and Escape preserve dirty source and focus`,async()=>{
 const e=await ready(false);e.value(`modernWorkbench.setCompact(${compact})`);edit(e,'; keep my unsaved experiment');e.e.source.setSelectionRange(2,12);
 await openLearning(e);const before=checkpoint(e);
 selectStart(e);assert.equal(e.document.activeElement?.id,'learningTitle','choosing the tab does not steal focus into the view');
 unchanged(e,before);
 e.e.learningClose.click();assert.equal(e.e.creationGuide.hidden,true);assert.equal(e.e.learningPanel.hidden,true);assert.equal(e.document.activeElement?.id,'learningToggle');
 // Learning remembers the learner's view; reopening shows Start here again without an extra click.
 e.e.learningToggle.click();assert.equal(e.e.creationGuide.hidden,false);
 const escape=e.e.workbenchScreen.fire('keydown',{key:'Escape'});assert.equal(escape.prevented,true);
 assert.equal(e.e.creationGuide.hidden,true);assert.equal(e.e.learningToggle.getAttribute('aria-expanded'),'false');
 // Reopening Learning re-reads its saved progress (existing behaviour); nothing may be written.
 assert.equal(e.document.activeElement?.id,'learningToggle');unchanged(e,before,{storage:true});assert.deepEqual([...e.storage],before.storage,'no localStorage write');
 // Interrupted/repeated native input must not revive a closed entry.
 for(const id of controls)e.e[id].click();await flush();unchanged(e,before,{storage:true});assert.deepEqual([...e.storage],before.storage,'no localStorage write');
 assert.equal(e.e.foundryPanel.hidden,true);assert.equal(e.e.gameLibraryPanel.hidden,true);
});

test('Escape inside the Learning panel closes it from Start here, with focus back on its rail button',async()=>{
 const e=await ready(false);await openEntry(e);
 const escape=e.e.learningPanel.fire('keydown',{key:'Escape'});assert.equal(escape.prevented,true);
 assert.equal(e.e.learningPanel.hidden,true);assert.equal(e.e.creationGuide.hidden,true);assert.equal(e.document.activeElement?.id,'learningToggle');
});

test('Back to lessons returns to the lesson view the learner came from; the tab strip is arrow-key navigable',async()=>{
 const e=await ready(false);await openLearning(e);
 assert.equal(e.e.learningTabGuided.getAttribute('aria-selected'),'true');assert.equal(e.e.creationGuide.hidden,true);
 selectStart(e);e.e.learningStartBack.click();
 assert.equal(e.e.creationGuide.hidden,true);assert.equal(e.e.learningTabGuided.getAttribute('aria-selected'),'true');assert.equal(e.e.learningGuidedPane.hidden,false);
 assert.equal(e.document.activeElement?.id,'learningTabGuided');
 e.e.learningTabChallenge.click();assert.equal(e.e.learningChallengePane.hidden,false);
 selectStart(e);e.e.learningStartBack.click();
 assert.equal(e.e.learningTabChallenge.getAttribute('aria-selected'),'true');assert.equal(e.e.learningChallengePane.hidden,false);assert.equal(e.document.activeElement?.id,'learningTabChallenge');
 e.e.learningTabGuided.click();
 // Left from the first lesson tab reaches Start here; Right returns. Home/End reach the ends.
 e.e.learningTabGuided.fire('keydown',{key:'ArrowLeft'});assert.equal(e.e.creationGuide.hidden,false);assert.equal(e.document.activeElement?.id,'learningTabStart');
 e.e.learningTabStart.fire('keydown',{key:'ArrowRight'});assert.equal(e.e.creationGuide.hidden,true);assert.equal(e.document.activeElement?.id,'learningTabGuided');
 e.e.learningTabGuided.fire('keydown',{key:'End'});assert.equal(e.e.learningTabChallenge.getAttribute('aria-selected'),'true');
 e.e.learningTabChallenge.fire('keydown',{key:'Home'});assert.equal(e.e.learningTabStart.getAttribute('aria-selected'),'true');assert.equal(e.e.creationGuide.hidden,false);
 // The lesson dock and help footer belong to lessons: they do not sit under Start here.
 assert.equal(e.e.learningDock.hidden,true);assert.equal(e.e.learningFoot.hidden,true);assert.equal(e.e.learningPanel.getAttribute('data-lw-mode'),'start');
 e.e.learningTabGuided.click();assert.equal(e.e.learningDock.hidden,false);assert.equal(e.e.learningFoot.hidden,false);
});

test('picking a lesson from the picker leaves Start here for the lesson view',async()=>{
 const e=await ready(false);await openEntry(e);
 e.e.learningPicker.click();assert.equal(e.e.learningBrowse.hidden,false);
 e.e.learningSelect.value=e.e.learningSelect.value;e.e.learningSelect.fire('change');
 assert.equal(e.e.creationGuide.hidden,true);assert.equal(e.e.learningTabGuided.getAttribute('aria-selected'),'true');
});

test('repeated tab clicks toggle only the view and never open a destination',async()=>{
 const e=await ready(false);await openLearning(e);const before=checkpoint(e);
 for(let i=0;i<6;i++){e.e[i%2?'learningTabGuided':'learningTabStart'].click();assert.equal(e.e.creationGuide.hidden,i%2===1);}
 assert.equal(e.e.creationGuide.hidden,true);assert.equal(e.e.foundryPanel.hidden,true);assert.equal(e.e.gameLibraryPanel.hidden,true);unchanged(e,before);
});

test('the Learning rail button closes Start here with Learning and reopens it on the same view',async()=>{
 const e=await ready(false);await openEntry(e);
 e.e.learningToggle.click();assert.equal(e.e.learningPanel.hidden,true);assert.equal(e.e.creationGuide.hidden,true);
 e.e.learningToggle.click();assert.equal(e.e.learningPanel.hidden,false);assert.equal(e.e.creationGuide.hidden,false);assert.equal(e.e.startHereLesson.open,false);
});

test('opening the entry releases captured keys without stopping or pausing the live machine',async()=>{
 const e=await ready(false),live=await start(e);e.e.focusBtn.click();e.document.fire('keydown',{code:'ArrowLeft'});
 assert.equal(e.value('keyboard'),true);assert.equal(e.value('held.size'),1);const before=checkpoint(e);
 await openEntry(e);assert.equal(e.value('keyboard'),false);assert.equal(e.value('held.size'),0);assert.deepEqual(live.keys.at(-1),['ArrowLeft',false]);
 assert.equal(live.stops,0);assert.equal(live.status.state,'running');assert.equal(e.document.activeElement?.id,'learningTitle');
 unchanged(e,before,{storage:true});assert.deepEqual([...e.storage],before.storage,'no localStorage write');
});

test('command palette exposes the same opt-in entry instead of a hidden legacy action',async()=>{
 // The titlebar toggle opens Quick Open (files) first; switch to Commands mode, which lists the entry.
 const e=await ready(false),before=checkpoint(e);e.e.ideCommandsToggle.click();
 assert.equal(e.e.ideModeFiles.getAttribute('aria-pressed'),'true');e.e.ideModeCommands.click();
 assert.equal(e.e.ideModeCommands.getAttribute('aria-pressed'),'true');
 const commands=e.e.ideCommandList.children.filter(button=>button.textContent==='Open Start here');assert.equal(commands.length,1);
 commands[0].click();assert.equal(e.e.ideCommands.hidden,true);await until(()=>!e.e.creationGuide.hidden);
 assert.equal(e.e.learningPanel.hidden,false);assert.equal(e.e.learningTabStart.getAttribute('aria-selected'),'true');assert.equal(e.e.startHereLesson.open,false);
 assert.equal(e.document.activeElement?.id,'startHereDraw');unchanged(e,before,{storage:true});assert.deepEqual([...e.storage],before.storage);
});

for(const choice of controls)test(choice+' preserves a running adapter, dirty source, caret and build evidence',async()=>{
 const proofs=[];const runner=(...args)=>{proofs.push(args);throw Error('Entry must not run a proof');};
 const e=await ready(false,{nesReady:true,foundryProofRunner:runner,worldNativeProofRunner:runner,coordinateProofRunner:runner});
 edit(e,'; dirty source kept while opening a route');const live=await start(e);e.e.source.setSelectionRange(1,9);
 await openLearning(e);const before=checkpoint(e);let starts=0;e.document.addEventListener('second-life:library-remix-start',()=>starts++);
 selectStart(e);unchanged(e,before);e.e[choice].click();await flush();
 if(choice==='startHereRemix')await until(()=>!e.e.gameLibraryPanel.hidden);
 assert.equal(e.e.creationGuide.hidden,true);assert.equal(e.e.learningPanel.hidden,true,'a handoff leaves Learning');assert.equal(live.stops,0);assert.equal(live.status.state,'running');
 assert.equal(starts,0,'browsing must not start a copied-source lesson');assert.equal(proofs.length,0);
 unchanged(e,before,{network:choice==='startHereRemix'});
 if(choice==='startHereDraw'){
  assert.equal(e.e.foundryPanel.hidden,false);assert.equal(e.e.gameLibraryPanel.hidden,true);assert.equal(e.document.activeElement?.id,'worldMode');
 }else{
  assert.equal(e.e.gameLibraryPanel.hidden,false);assert.equal(e.e.foundryPanel.hidden,true);assert.equal(e.e.libraryTitle.textContent,'SNEK');
  assert.ok(e.requests.length>before.requests,'Library selection reads its pinned local source');
  for(const request of e.requests.slice(before.requests)){const url=localURL(request.url);assert.equal(url.origin,'http://local');assert.equal(url.pathname,'/examples/library/nes-snek/main.asm','only pinned local source reads');}
  await finishLibrary(e);unchanged(e,before,{network:true});
 }
 const settled=checkpoint(e);for(const id of controls){e.e[id].click();e.e[id].click();}await flush();
 unchanged(e,settled);assert.equal(live.stops,0);assert.equal(starts,0);assert.equal(proofs.length,0);
});

test('Draw routes to existing Create without resetting a previously edited map or sprite',async()=>{
 const e=await ready(false);e.e.foundryToggle.click();e.e.worldMode.value='world';e.e.worldMode.fire('change');
 e.e.foundryPaint.value='2';e.e.foundryPaint.fire('change');e.e.foundryGrid.querySelectorAll('button')[0].click();
 e.e.worldPaint.value='1';e.e.worldPaint.fire('change');e.e.worldGrid.querySelectorAll('button')[30].click();
 const drawing=e.value('JSON.stringify(spriteFoundry.snapshot())');e.e.foundryClose.click();await openEntry(e);
 const before=checkpoint(e);e.e.startHereDraw.click();
 assert.equal(e.value('JSON.stringify(spriteFoundry.snapshot())'),drawing);unchanged(e,before);
 assert.equal(e.document.activeElement?.id,'worldMode');e.e.foundryClose.click();assert.equal(e.document.activeElement?.id,'foundryToggle');
});

for(const close of ['button','Escape'])test('Remix return focus stays on visible Library trigger after '+close,async()=>{
 const e=await ready(false,{nesReady:true});await openEntry(e);e.e.startHereRemix.click();await finishLibrary(e);
 if(close==='button')e.e.libraryClose.click();else e.e.workbenchScreen.fire('keydown',{key:'Escape'});
 assert.equal(e.e.gameLibraryPanel.hidden,true);assert.equal(e.e.creationGuide.hidden,true);assert.equal(e.document.activeElement?.id,'libraryOpen');
});

test('Remix clears stale Library filters and selects SNEK without copying or switching machines',async()=>{
 const e=await ready(false,{nesReady:true});e.e.libraryOpen.click();await until(()=>!e.e.gameLibraryPanel.hidden);e.e.librarySearch.value='nothing here';e.e.librarySearch.fire('input');
 e.e.libraryMachine.value='dos';e.e.libraryKind.value='example';e.e.libraryOriginFilter.value='original';e.e.libraryClose.click();
 await openEntry(e);const before=checkpoint(e);e.e.startHereRemix.click();
 assert.equal(e.e.librarySearch.value,'');for(const id of ['libraryMachine','libraryKind','libraryOriginFilter'])assert.equal(e.e[id].value,'all');
 assert.equal(e.e.libraryTitle.textContent,'SNEK');await finishLibrary(e);unchanged(e,before,{network:true});
 assert.equal(e.value('controller.current'),'gameboy');assert.equal(e.e.remixGuide.hidden,true);
});

test('the new Remix route retains the existing dirty-source copy guard',async()=>{
 const e=await ready(false,{nesReady:true});edit(e,'; do not replace my unsaved source');await openEntry(e);e.e.startHereRemix.click();await finishLibrary(e);
 const before=checkpoint(e);e.e.libraryRemixCopy.click();await flush();
 assert.match(e.e.libraryStatus.textContent,/Save the unsaved/);assert.equal(e.e.gameLibraryPanel.hidden,false);assert.equal(e.e.remixGuide.hidden,true);unchanged(e,before,{storage:true});
});

test('failed local Library source read cannot copy, switch machines or reopen the entry',async()=>{
 const e=await ready(false,{nesReady:true});await openEntry(e);const before=checkpoint(e);e.e.startHereRemix.click();
 await until(()=>e.requests.length>before.requests);
 for(const request of e.requests.slice(before.requests))request.resolve({ok:false,status:404});await flush();
 assert.equal(e.e.creationGuide.hidden,true);assert.equal(e.e.learningPanel.hidden,true);assert.equal(e.e.gameLibraryPanel.hidden,false);assert.equal(e.e.libraryCopy.disabled,true);assert.equal(e.e.libraryRemixCopy.disabled,true);
 assert.match(e.e.libraryStatus.textContent,/unavailable/i);unchanged(e,before,{network:true});
 e.e.libraryClose.click();assert.equal(e.document.activeElement?.id,'libraryOpen');
});

for(const [button,panel] of [['foundryToggle','foundryPanel'],['libraryOpen','gameLibraryPanel'],['kiroToggle','kiroPanel']])test('entry and '+button+' remain mutually exclusive in both directions',async()=>{
 const e=await ready(false);await openEntry(e);const before=project(e);e.e[button].click();await flush();
 // Library loads on first intent (room.js createLazyPanel).
 await until(()=>!e.e[panel].hidden);
 assert.equal(e.e.creationGuide.hidden,true);assert.equal(e.e.learningPanel.hidden,true);assert.equal(e.e[panel].hidden,false);assert.equal(e.e.learningToggle.getAttribute('aria-expanded'),'false');
 await openEntry(e);assert.equal(e.e[panel].hidden,true);assert.equal(e.e.creationGuide.hidden,false);assert.equal(e.e.learningToggle.getAttribute('aria-expanded'),'true');assert.equal(project(e),before);assert.equal(e.builds.length,0);
});

test('entry and an explicitly started remix guide coordinate without copying a second time',async()=>{
 const e=await ready(false,{nesReady:true});await openEntry(e);e.e.startHereRemix.click();await finishLibrary(e);e.e.libraryRemixCopy.click();await until(()=>!e.e.remixGuide.hidden);
 const before=project(e);await openEntry(e);assert.equal(e.e.remixGuide.hidden,true);e.e.remixToggle.click();
 assert.equal(e.e.creationGuide.hidden,true);assert.equal(e.e.learningPanel.hidden,true);assert.equal(e.e.remixGuide.hidden,false);assert.equal(project(e),before);assert.equal(e.builds.length,0);
});

for(const choice of controls)test(choice+' does not auto-switch away from an unavailable machine',async()=>{
 const e=await ready(false,{c64Ready:false});e.machine('c64').click();await flush();assert.equal(e.value('controller.current'),'c64');
 await openEntry(e);const before=checkpoint(e);assert.equal(e.e[choice].disabled,false);e.e[choice].click();await flush();unchanged(e,before,{network:choice==='startHereRemix'});
 assert.equal(e.value('controller.current'),'c64');assert.equal(e.e.switchDialog.open,false);
});

for(const action of ['source','files','find','run','output'])test('compact '+action+' navigation leaves entry without source replacement',async()=>{
 const e=await ready(false);e.value('modernWorkbench.setCompact(true)');await openEntry(e);const before=project(e);
 if(action==='source')e.value('modernWorkbench.openSource()');else e.e[{files:'ideFilesToggle',find:'ideFindToggle',run:'ideRunToggle',output:'ideOutputToggle'}[action]].click();
 assert.equal(e.e.creationGuide.hidden,true);assert.equal(e.e.learningPanel.hidden,true);assert.equal(e.e.learningToggle.getAttribute('aria-expanded'),'false');assert.equal(project(e),before);assert.equal(e.builds.length,0);
});

test('native round-trip lesson is still explicitly available without auto-loading a sample',async()=>{
 const e=await ready(false),before=checkpoint(e);
 await openEntryProgrammatic(e,'firstCreationGuide.setOpen(true)');
 assert.equal(e.e.learningPanel.hidden,false);assert.equal(e.e.creationGuide.hidden,false);assert.equal(e.e.startHereLesson.open,true);assert.equal(e.document.activeElement?.id,'creationAction');
 unchanged(e,before,{storage:true});assert.deepEqual([...e.storage],before.storage);
 e.e.learningClose.click();assert.equal(e.e.creationGuide.hidden,true);
 // Start here opened as an entry (not the lesson) keeps the source lesson collapsed.
 await openEntryProgrammatic(e,'firstCreationGuide.setOpen(true,{startHere:true})');assert.equal(e.e.startHereLesson.open,false);assert.equal(e.document.activeElement?.id,'startHereDraw');
 // The Learning drawer opens the same view in place: Learning stays open and no second window appears.
 e.e.learningTabGuided.click();e.e.learningNativeGuide.click();
 assert.equal(e.e.learningPanel.hidden,false);assert.equal(e.e.creationGuide.hidden,false);assert.equal(e.e.startHereLesson.open,true);assert.equal(e.document.activeElement?.id,'creationAction');
 assert.equal(project(e),before.project);assert.equal(e.requests.length,before.requests);assert.equal(e.builds.length,0);
});

test('entry alone earns no native-lesson evidence; explicit lesson opt-in enables and preserves progress',async()=>{
 const e=environment();respond(e.requests[0],fs.readFileSync(path.join(__dirname,'../src/examples/ghost-garden.asm'),'utf8'));await flush();
 await openEntry(e);assert.match(e.e.creationProgress.textContent,/Step 2 of 8/);
 const ignored=await start(e);ignored.frame({width:160,height:144});await flush();assert.match(e.e.creationProgress.textContent,/Step 2 of 8/,'entry browsing must not activate native lesson evidence');
 e.e.startHereLesson.open=true;e.e.startHereLesson.fire('toggle');assert.match(e.e.creationProgress.textContent,/Step 2 of 8/,'opening the lesson must not retroactively credit an old run');
 e.e.stopBtn.click();await flush();const credited=await start(e);credited.frame({width:160,height:144});await flush();assert.match(e.e.creationProgress.textContent,/Step 3 of 8/);
 const before=checkpoint(e);e.e.learningClose.click();await openEntry(e);assert.equal(e.e.startHereLesson.open,true,'the learner’s own opt-in is not reset by leaving and returning');assert.match(e.e.creationProgress.textContent,/Step 3 of 8/,'closing and reopening preserves opted-in progress');unchanged(e,before,{storage:true});
});

test('open native lesson details allow captured play keys, while an open dialog blocks them',async()=>{
 const e=await ready(false),live=await start(e);await openEntryProgrammatic(e,'firstCreationGuide.setOpen(true)');assert.equal(e.e.startHereLesson.open,true);
 assert.equal(e.document.querySelector('dialog[open]')??null,null,'DETAILS.open must not be mistaken for an open DIALOG');
 e.e.focusBtn.click();assert.equal(e.value('keyboard'),true);assert.equal(e.document.fire('keydown',{code:'ArrowLeft'}).prevented,true);assert.deepEqual(live.keys.at(-1),['ArrowLeft',true]);e.document.fire('keyup',{code:'ArrowLeft'});
 // Isolate the modal guard from the separate focusin release behavior by
 // setting the fixture's native-dialog open state without a synthetic focus.
 e.e.roomControlsDialog.open=true;assert.equal(e.document.querySelector('dialog[open]'),e.e.roomControlsDialog);const calls=live.keys.length;
 assert.equal(e.document.fire('keydown',{code:'Space'}).prevented,false);assert.equal(live.keys.length,calls);
 e.e.roomControlsDialog.open=false;assert.equal(e.document.fire('keydown',{code:'Space'}).prevented,true);assert.deepEqual(live.keys.at(-1),['Space',true]);
});

for(const expanded of [false,true])test('compact transition focuses a visible '+(expanded?'legacy action':'entry choice'),async()=>{
 const e=await ready(false);await openEntry(e);e.e.startHereLesson.open=expanded;
 // The legacy fixture retains only Library descendants. Add the real ancestry
 // needed for this focus test without changing the shared room harness.
 e.e.ideWorkspace.append(e.e.source);e.e.source.focus();e.value('modernWorkbench.setCompact(true)');
 assert.equal(e.document.activeElement?.id,expanded?'creationAction':'startHereDraw');
 assert.equal(e.e.creationGuide.hidden,false);assert.equal(e.e.startHereLesson.open,expanded);
});

test('opening a busy entry falls back from native-disabled choice to the visible Start here tab',async()=>{
 const e=await ready(false);e.value('projectLoadBusy=true');
 // Native HTMLElement.focus() does not focus a disabled button. Model that
 // one behavior locally; do not weaken or modify the shared DOM fixture.
 const focus=e.e.startHereDraw.focus.bind(e.e.startHereDraw);e.e.startHereDraw.focus=()=>{if(!e.e.startHereDraw.disabled)focus();};
 await openEntryProgrammatic(e,'firstCreationGuide.setOpen(true,{startHere:true})');assert.equal(e.e.startHereDraw.disabled,true);assert.equal(e.document.activeElement?.id,'learningTabStart');
 e.e.ideWorkspace.append(e.e.source);e.e.source.focus();e.value('modernWorkbench.setCompact(true)');assert.equal(e.document.activeElement?.id,'learningTabStart');
});

test('entry interrupts Library source verification and rejects its delayed completion',async()=>{
 const e=await ready(false,{nesReady:true});await openEntry(e);e.e.startHereRemix.click();await until(()=>e.requests.length>1);const pending=e.requests.slice(1),before=project(e);
 await openEntry(e);for(const request of pending)respond(request,localSource(request.url));await flush();
 assert.equal(e.e.creationGuide.hidden,false);assert.equal(e.e.gameLibraryPanel.hidden,true);assert.equal(e.e.libraryCopy.disabled,true);assert.equal(e.e.librarySource.value,'');assert.equal(project(e),before);assert.equal(e.builds.length,0);
});

test('entry interrupts an authoritative Library copy without replacement or guided start',async()=>{
 const pending=gate();let hold=false,reads=0;
 const e=await ready(false,{nesReady:true,projectStorageFactory:actual=>options=>{const store=actual(options);return {...store,read:async()=>{if(hold){reads++;await pending.promise;}return store.read();}};}});
 await openEntry(e);e.e.startHereRemix.click();await finishLibrary(e);let starts=0;e.document.addEventListener('second-life:library-remix-start',()=>starts++);
 const before=project(e);hold=true;e.e.libraryRemixCopy.click();await until(()=>reads===1);await openEntry(e);pending.resolve();await flush();
 assert.equal(project(e),before);assert.equal(starts,0);assert.equal(e.e.remixGuide.hidden,true);assert.equal(e.e.creationGuide.hidden,false);assert.equal(e.builds.length,0);
});

test('actual pending build disables both choices and stale clicks cannot navigate',async()=>{
 const e=await ready(false);await openEntry(e);e.e.startBtn.click();await until(()=>e.builds.length===1);
 const before=checkpoint(e);for(const id of controls){assert.equal(e.e[id].disabled,true);e.e[id].click();}
 assert.equal(e.e.creationGuide.hidden,false);assert.equal(e.e.foundryPanel.hidden,true);assert.equal(e.e.gameLibraryPanel.hidden,true);unchanged(e,before);
 e.e.stopBtn.click();await flush();for(const id of controls)assert.equal(e.e[id].disabled,false);
 const cancelled=checkpoint(e);e.builds[0].resolve({program:new Uint8Array([1,2]),diagnostics:[]});await flush();unchanged(e,cancelled);
 e.e.startHereDraw.click();assert.equal(e.e.foundryPanel.hidden,false);
});

for(const flag of ['stopping','diskBusy','diskGuard','projectLoadBusy','projectRecoveryBusy'])test(flag+' gates choices at render time and at click time',async()=>{
 const e=await ready(false);await openEntry(e);const before=checkpoint(e);
 // No refresh before the first dispatch: action-time state, not a stale disabled
 // property alone, must protect a newly started operation.
 e.value(flag+'=true');for(const id of controls)e.e[id].click();
 assert.equal(e.e.creationGuide.hidden,false);assert.equal(e.e.foundryPanel.hidden,true);assert.equal(e.e.gameLibraryPanel.hidden,true);unchanged(e,before);
 e.value('firstCreationGuide.refresh()');for(const id of controls)assert.equal(e.e[id].disabled,true);
 e.value(flag+'=false;firstCreationGuide.refresh()');for(const id of controls)assert.equal(e.e[id].disabled,false);
 e.e.startHereDraw.click();assert.equal(e.e.foundryPanel.hidden,false);
});

test('pending machine confirmation blocks routes and Cancel restores entry choices',async()=>{
 const e=await ready();await openEntry(e);e.machine('dos').click();assert.equal(e.e.switchDialog.open,true);
 const before=checkpoint(e);for(const id of controls){assert.equal(e.e[id].disabled,true);e.e[id].click();}
 assert.equal(e.e.creationGuide.hidden,false);assert.equal(e.e.gameLibraryPanel.hidden,true);assert.equal(e.e.foundryPanel.hidden,true);unchanged(e,before);
 e.e.cancelSwitch.click();await flush();assert.equal(e.value('controller.current'),'gameboy');for(const id of controls)assert.equal(e.e[id].disabled,false);
});

test('pending authoritative source save blocks both routes until the save settles',async()=>{
 const pending=gate();let entered=0;
 const e=await ready(false,{projectStorageFactory:actual=>options=>{const store=actual(options);return {...store,save:async value=>{entered++;await pending.promise;return store.save(value);}};}});
 edit(e,'; save this first');await openEntry(e);e.e.saveBtn.click();await until(()=>entered===1);
 assert.equal(e.value('controller.saving'),true);const before=checkpoint(e);
 for(const id of controls){assert.equal(e.e[id].disabled,true);e.e[id].click();}
 assert.equal(e.e.creationGuide.hidden,false);assert.equal(e.e.foundryPanel.hidden,true);assert.equal(e.e.gameLibraryPanel.hidden,true);unchanged(e,before);
 pending.resolve();await until(()=>!e.value('controller.saving'));for(const id of controls)assert.equal(e.e[id].disabled,false);
 e.e.startHereDraw.click();assert.equal(e.e.foundryPanel.hidden,false);
});

// ---- Learning is the code monitor's default support panel ----
// The fixture has no 3D room surfaces, so these drive the real trigger: the first focus inside the IDE.
const focusIde=(e,target=e.e.source)=>{target.focus();return e.e.workbenchScreen.fire('focusin',{target});};
test('first focus of the IDE shows Learning once, without side effects or stolen focus; Start here proof stays closed',async()=>{
 const e=await ready(false);assert.equal(e.e.learningPanel.hidden,true,'Learning is not forced open before the IDE is used');
 edit(e,'; unsaved');e.e.source.setSelectionRange(2,5);const before=checkpoint(e);
 focusIde(e);await until(()=>!e.e.learningPanel.hidden);
 assert.equal(e.e.learningToggle.getAttribute('aria-expanded'),'true');assert.equal(e.e.learningTabGuided.getAttribute('aria-selected'),'true');
 assert.equal(e.e.creationGuide.hidden,true,'Start here proof is not opened automatically');assert.equal(e.e.startHereLesson.open,false);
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
 assert.equal(e.e.learningTabGuided.getAttribute('aria-selected'),'true');assert.equal(e.document.activeElement?.id,'learningTitle');assert.equal(e.e.creationGuide.hidden,true);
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
