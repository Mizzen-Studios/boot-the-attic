const test=require('node:test'),assert=require('node:assert/strict');
const {environment,respond,flush}=require('./test_room_ui.cjs');
async function ready(){const e=environment();respond(e.requests[0],'original source');await flush();return e;}
const selected=(e,id)=>e.e[id].getAttribute('aria-selected')==='true';
// Project lessons are chosen from the existing Learning chooser. Rendered order is Draw, Remix, Game Boy; the card title
// (in the child's <strong>) is preferred and the index is only a fallback.
const PROJECTS={draw:{index:0,title:/draw/i},remix:{index:1,title:/remix/i},gameboy:{index:2,title:/game\s*boy/i}};
async function openLearning(e){if(e.e.learningPanel.hidden){e.e.learningToggle.click();await flush();}assert(!e.e.learningPanel.hidden);}
async function openPicker(e){await openLearning(e);e.e.learningPicker.click();await flush();assert(!e.e.learningBrowse.hidden,'the chooser is open');}
async function chooseProject(e,key){
 await openPicker(e);
 const {index,title}=PROJECTS[key],cards=e.e.learningProjectCards.children;
 const card=cards.find(child=>title.test(child.querySelector('strong')?.textContent??''))??cards[index];
 assert(card,'rendered project card for '+key);
 (card.querySelector('button')??card).click();await flush();
 assert(!e.e.learningProjectView.hidden,key+' shows the shared project view');
 return card;
}
test('actual room callbacks preserve two floating supports alongside one docked support',async()=>{
 const e=await ready();e.e.foundryPanel.setAttribute('data-window-floating','true');e.e.kiroPanel.setAttribute('data-window-floating','true');
 e.e.foundryToggle.click();e.e.kiroToggle.click();e.e.learningToggle.click();await flush();
 assert(!e.e.foundryPanel.hidden);assert(!e.e.kiroPanel.hidden);assert(!e.e.learningPanel.hidden);
 // Project lessons are not separate support windows or tabs: the ordinary Learning pane opens with no project shown.
 assert(e.e.creationGuide.hidden);assert(e.e.learningProjectView.hidden);
 assert(!('creationToggle' in e.e));assert(!('creationClose' in e.e));assert(!('learningTabStart' in e.e));assert(!('startHereLesson' in e.e));
 assert(selected(e,'learningTabGuided'));assert(!e.e.learningGuidedPane.hidden);
 assert(!e.e.foundryPanel.hidden);assert(!e.e.kiroPanel.hidden);
 assert.equal(e.e.source.value,'original source');
});
test('project lessons open only from explicit chooser selection; Back reopens the same chooser',async()=>{
 const e=await ready();
 await openLearning(e);
 assert(e.e.creationGuide.hidden);assert(e.e.learningProjectView.hidden);assert(selected(e,'learningTabGuided'));
 // Draw and Remix need the explicit project action. Selecting them neither starts it nor copies source.
 for(const key of ['draw','remix']){
  await chooseProject(e,key);
  assert(e.e.creationGuide.hidden,key+' is not the Game Boy source lesson');
  assert(e.e.learningProjectAction,key+' has an explicit action');assert(!e.e.learningProjectAction.disabled);
  assert.equal(e.e.source.value,'original source');
  e.e.learningStartBack.click();await flush();
  assert(!e.e.learningBrowse.hidden,'Back opens the same chooser');
  e.e.learningBrowseClose.click();await flush();
 }
 // Game Boy shows the inline guide only after the explicit selection, with its own explicit action.
 await chooseProject(e,'gameboy');
 assert(!e.e.creationGuide.hidden);assert(e.e.creationAction);assert.equal(e.e.source.value,'original source');
 e.e.learningStartBack.click();await flush();
 assert(!e.e.learningPanel.hidden);assert(!e.e.learningBrowse.hidden,'Back opens the same chooser');
 e.e.learningBrowseClose.click();await flush();
 e.e.learningTabGuided.click();await flush();
 assert(!e.e.learningPanel.hidden);assert(e.e.creationGuide.hidden);assert(e.e.learningProjectView.hidden);
 assert(selected(e,'learningTabGuided'));assert(!e.e.learningGuidedPane.hidden);
 assert.equal(e.e.source.value,'original source');
});
test('Draw and Remix actions are explicit and never copy source into the editor',async()=>{
 for(const key of ['draw','remix']){
  const e=await ready();
  await chooseProject(e,key);
  assert.equal(e.e.source.value,'original source');
  e.e.learningProjectAction.click();await flush();
  assert.equal(e.e.source.value,'original source');assert(e.e.creationGuide.hidden);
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
 // Project lessons open from the chooser, never from a tab.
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
