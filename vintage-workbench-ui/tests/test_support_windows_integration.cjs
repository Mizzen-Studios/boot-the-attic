const test=require('node:test'),assert=require('node:assert/strict');
const {environment,respond,flush}=require('./test_room_ui.cjs');
async function ready(options){const e=environment(options);respond(e.requests[0],'original source');await flush();return e;}
const selected=(e,id)=>e.e[id].getAttribute('aria-selected')==='true';
// Project lessons are chosen in the one native #learningSelect, which lists only the computer on the shelf: its project
// lessons first, then its native lessons. Remix SNEK is a NES lesson, so choosing it first puts the NES on the shelf
// through the actual machine button. Learning itself never switches the computer.
const PROJECTS={draw:{id:'project-draw',machine:'gameboy'},remix:{id:'project-remix',machine:'nes'},gameboy:{id:'project-gameboy-source',machine:'gameboy'}};
const REMOVED_CONTROLS=['learningPicker','learningBrowse','learningBrowseClose','learningProjectCards','learningLessonCards','learningStartBack','creationToggle','creationClose','learningTabStart','startHereLesson'];
const optionValues=e=>e.e.learningSelect.children.map(option=>option.value);
async function openLearning(e){if(e.e.learningPanel.hidden){e.e.learningToggle.click();await flush();}assert(!e.e.learningPanel.hidden);}
async function shelf(e,machine){
 if(e.value('controller.current')===machine)return;
 // Close Learning first so it re-reads the shelf when it opens again.
 if(!e.e.learningPanel.hidden){e.e.learningClose.click();await flush();}
 e.machine(machine).click();if(e.e.switchDialog.open)e.e.discardSwitch.click();await flush();
 assert.equal(e.value('controller.current'),machine,'the physical shelf holds '+machine);
}
async function chooseLesson(e,id){
 assert(optionValues(e).includes(id),id+' is offered for the computer on the shelf');
 e.e.learningSelect.value=id;e.e.learningSelect.fire('change');await flush();
}
async function chooseProject(e,key){
 const {id,machine}=PROJECTS[key];
 await shelf(e,machine);await openLearning(e);
 await chooseLesson(e,id);
 assert(!e.e.learningProjectView.hidden,key+' shows the shared project view');
 return id;
}
test('actual room callbacks preserve two floating supports alongside one docked support',async()=>{
 const e=await ready();e.e.foundryPanel.setAttribute('data-window-floating','true');e.e.kiroPanel.setAttribute('data-window-floating','true');
 e.e.foundryToggle.click();e.e.kiroToggle.click();e.e.learningToggle.click();await flush();
 assert(!e.e.foundryPanel.hidden);assert(!e.e.kiroPanel.hidden);assert(!e.e.learningPanel.hidden);
 // Project lessons are not separate support windows or tabs: the ordinary Learning pane opens with no project shown.
 assert(e.e.creationGuide.hidden);assert(e.e.learningProjectView.hidden);
 for(const id of REMOVED_CONTROLS)assert(!(id in e.e),id+' no longer exists');
 // One native select, named for assistive technology, replaces the picker, chooser dialog and cards.
 assert.equal(e.e.learningSelect.tagName,'SELECT');assert.equal(e.e.learningSelect.getAttribute('aria-label'),'Lesson');assert.equal(e.e.learningSelect.getAttribute('aria-describedby'),'learningPathSummary');
 assert(selected(e,'learningTabGuided'));assert(!e.e.learningGuidedPane.hidden);
 assert(!e.e.foundryPanel.hidden);assert(!e.e.kiroPanel.hidden);
 assert.equal(e.e.source.value,'original source');
});
test('project lessons open only from explicit select choice; choosing a native lesson leaves the project',async()=>{
 const e=await ready();
 await openLearning(e);
 assert(e.e.creationGuide.hidden);assert(e.e.learningProjectView.hidden);assert(selected(e,'learningTabGuided'));
 // The Game Boy shelf lists its own project lessons, then only Game Boy native lessons. Nothing belongs to another computer.
 const values=optionValues(e),native=values.find(id=>!id.startsWith('project-'));
 assert.deepEqual(values.slice(0,2),['project-draw','project-gameboy-source']);
 assert(native,'native Game Boy lessons follow the project lessons');
 assert(!values.includes('project-remix'),'Remix SNEK is a NES lesson');
 assert(!values.includes('nes-position')&&!values.includes('atari2600-position'),'no other computer\'s lessons');
 // Draw needs the explicit project action. Selecting it neither starts it nor copies source.
 await chooseProject(e,'draw');
 assert(e.e.creationGuide.hidden,'draw is not the Game Boy source lesson');
 assert(e.e.learningProjectAction,'draw has an explicit action');assert(!e.e.learningProjectAction.disabled);
 assert.equal(e.e.source.value,'original source');
 await chooseLesson(e,native);
 assert(e.e.learningProjectView.hidden,'a native lesson leaves the project view');assert(!e.e.learningPanel.hidden);
 // Game Boy shows the inline guide only after the explicit selection, with its own explicit action.
 await chooseProject(e,'gameboy');
 assert(!e.e.creationGuide.hidden);assert(e.e.creationAction);assert.equal(e.e.source.value,'original source');
 await chooseLesson(e,native);
 assert(!e.e.learningPanel.hidden);assert(e.e.creationGuide.hidden);assert(e.e.learningProjectView.hidden);
 e.e.learningTabGuided.click();await flush();
 assert(!e.e.learningPanel.hidden);assert(e.e.creationGuide.hidden);assert(e.e.learningProjectView.hidden);
 assert(selected(e,'learningTabGuided'));assert(!e.e.learningGuidedPane.hidden);
 assert.equal(e.e.source.value,'original source');
});
test('Remix SNEK is offered only for the NES on the shelf and needs its explicit action',async()=>{
 const e=await ready({nesReady:true});
 await chooseProject(e,'remix');
 const values=optionValues(e);
 assert.deepEqual(values.slice(0,2),['project-draw','project-remix']);
 assert(!values.includes('project-gameboy-source'),'the Game Boy source lesson is not offered for the NES');
 assert(!values.includes('ghost-position'),'no other computer\'s lessons');
 const before=e.e.source.value;
 assert(e.e.creationGuide.hidden,'remix is not the Game Boy source lesson');
 assert(e.e.learningProjectAction,'remix has an explicit action');assert(!e.e.learningProjectAction.disabled);
 assert.equal(e.e.source.value,before);
 await chooseLesson(e,values.find(id=>!id.startsWith('project-')));
 assert(e.e.learningProjectView.hidden);assert(!e.e.learningPanel.hidden);
 assert.equal(e.e.source.value,before);
});
test('Draw and Remix actions are explicit and never copy source into the editor',async()=>{
 for(const key of ['draw','remix']){
  const e=await ready(PROJECTS[key].machine==='nes'?{nesReady:true}:undefined);
  await chooseProject(e,key);
  const before=e.e.source.value;
  e.e.learningProjectAction.click();await flush();
  assert.equal(e.e.source.value,before);assert(e.e.creationGuide.hidden);
 }
});
test('learningClose closes the whole support window, including a visible Game Boy project lesson',async()=>{
 const e=await ready();e.e.kiroPanel.setAttribute('data-window-floating','true');
 e.e.kiroToggle.click();await chooseProject(e,'gameboy');assert(!e.e.creationGuide.hidden);
 e.e.learningClose.click();await flush();
 assert(e.e.learningPanel.hidden);assert(e.e.creationGuide.hidden);assert(!e.e.kiroPanel.hidden);
 assert.equal(e.e.source.value,'original source');
});
test('touch and keyboard reach the Learning tabs and a project lesson, and leave without a pointer',async()=>{
 const e=await ready();
 // A touch first fires pointerdown, which loads the lazy Learning module; the tap's click then opens it.
 e.e.learningToggle.fire('pointerdown');await flush();assert(e.e.learningPanel.hidden);
 e.e.learningToggle.click();await flush();assert(!e.e.learningPanel.hidden);
 // Arrow keys move through the Learning mode tablist and focus the newly selected tab.
 e.e.learningTabGuided.fire('keydown',{key:'ArrowRight'});await flush();
 assert(selected(e,'learningTabChallenge'));assert(!selected(e,'learningTabGuided'));assert.equal(e.document.activeElement,e.e.learningTabChallenge);
 e.e.learningTabChallenge.fire('keydown',{key:'ArrowLeft'});await flush();
 assert(selected(e,'learningTabGuided'));assert.equal(e.document.activeElement,e.e.learningTabGuided);
 // Project lessons open from the native lesson select, never from a tab.
 assert(e.e.creationGuide.hidden);
 await chooseProject(e,'gameboy');assert(!e.e.creationGuide.hidden);
 // Escape inside the Learning window closes the whole window from the project lesson.
 const escape=e.e.learningPanel.fire('keydown',{key:'Escape',target:e.e.creationAction});await flush();
 assert(escape.prevented);assert(e.e.learningPanel.hidden);assert(e.e.creationGuide.hidden);
 assert.equal(e.e.source.value,'original source');
});
test('the first real focus inside the IDE offers Learning once, and a deliberate close ends the offer',async()=>{
 const e=await ready();
 assert(e.e.learningPanel.hidden);
 e.e.workbenchScreen.fire('focusin',{target:e.e.source});await flush();
 assert(!e.e.learningPanel.hidden);assert(e.e.creationGuide.hidden);assert(e.e.learningProjectView.hidden);assert(selected(e,'learningTabGuided'));
 e.e.learningClose.click();await flush();assert(e.e.learningPanel.hidden);
 e.e.workbenchScreen.fire('focusin',{target:e.e.source});await flush();
 assert(e.e.learningPanel.hidden);assert(e.e.creationGuide.hidden);
 assert.equal(e.e.source.value,'original source');
});
test('choosing another support panel first ends the Learning offer',async()=>{
 const e=await ready();
 e.e.foundryToggle.click();await flush();assert(!e.e.foundryPanel.hidden);
 e.e.workbenchScreen.fire('focusin',{target:e.e.source});await flush();
 assert(e.e.learningPanel.hidden);assert(!e.e.foundryPanel.hidden);
});
test('actual controllers dock one pane and compact to the focused pane without editing source',async()=>{
 const e=await ready();e.e.foundryPanel.setAttribute('data-window-floating','true');e.e.kiroPanel.setAttribute('data-window-floating','true');
 e.e.foundryToggle.click();e.e.learningToggle.click();await flush();e.e.kiroToggle.click();await flush();
 e.e.kiroPanel.setAttribute('data-window-floating','false');e.value("supportWindows.opening('kiroPanel')");
 await flush();
 assert(e.e.learningPanel.hidden);assert(!e.e.foundryPanel.hidden);assert(!e.e.kiroPanel.hidden);
 e.e.kiroInstruction.focus();e.e.workbenchScreen.classList.add('ide-compact');e.value('supportWindows.compactChanged()');
 assert(e.e.foundryPanel.hidden);assert(!e.e.kiroPanel.hidden);assert.equal(e.e.source.value,'original source');
});
test('Escape in one actual floating pane preserves the other pane and its draft',async()=>{
 const e=await ready();e.e.foundryPanel.setAttribute('data-window-floating','true');e.e.kiroPanel.setAttribute('data-window-floating','true');
 e.e.foundryToggle.click();e.e.kiroToggle.click();e.e.kiroInstruction.value='keep my draft';
 e.e.workbenchScreen.fire('keydown',{key:'Escape',target:e.e.kiroInstruction});
 assert(e.e.kiroPanel.hidden);assert(!e.e.foundryPanel.hidden);assert.equal(e.e.kiroInstruction.value,'keep my draft');
});
