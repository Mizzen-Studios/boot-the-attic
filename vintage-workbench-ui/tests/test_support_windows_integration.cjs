const test=require('node:test'),assert=require('node:assert/strict');
const {environment,respond,flush}=require('./test_room_ui.cjs');
async function ready(){const e=environment();respond(e.requests[0],'original source');await flush();return e;}
const selected=(e,id)=>e.e[id].getAttribute('aria-selected')==='true';
test('actual room callbacks preserve two floating supports alongside one docked support',async()=>{
 const e=await ready();e.e.foundryPanel.setAttribute('data-window-floating','true');e.e.kiroPanel.setAttribute('data-window-floating','true');
 e.e.foundryToggle.click();e.e.kiroToggle.click();e.e.learningToggle.click();await flush();
 assert(!e.e.foundryPanel.hidden);assert(!e.e.kiroPanel.hidden);assert(!e.e.learningPanel.hidden);
 // Start here is not a separate support window: it is a tab inside the open Learning pane.
 assert(e.e.creationGuide.hidden);assert(!('creationToggle' in e.e));assert(!('creationClose' in e.e));
 // The lazily loaded Learning module is now attached, so its Start here tab can be selected.
 e.e.learningTabStart.click();await flush();
 assert(!e.e.learningPanel.hidden);assert(!e.e.creationGuide.hidden);assert(selected(e,'learningTabStart'));assert(!selected(e,'learningTabGuided'));
 assert(e.e.learningGuidedPane.hidden);
 assert(!e.e.foundryPanel.hidden);assert(!e.e.kiroPanel.hidden);
 assert.equal(e.e.source.value,'original source');
});
test('Start here opens only from the explicit tab; Back and Guided return to lessons inside the same window',async()=>{
 const e=await ready();
 e.e.learningToggle.click();await flush();
 assert(!e.e.learningPanel.hidden);assert(e.e.creationGuide.hidden);assert(selected(e,'learningTabGuided'));
 e.e.learningTabStart.click();await flush();
 assert(!e.e.creationGuide.hidden);assert(selected(e,'learningTabStart'));
 e.e.learningStartBack.click();await flush();
 assert(!e.e.learningPanel.hidden);assert(e.e.creationGuide.hidden);assert(selected(e,'learningTabGuided'));assert(!e.e.learningGuidedPane.hidden);
 e.e.learningTabStart.click();await flush();assert(!e.e.creationGuide.hidden);
 e.e.learningTabGuided.click();await flush();
 assert(!e.e.learningPanel.hidden);assert(e.e.creationGuide.hidden);assert(selected(e,'learningTabGuided'));
 assert.equal(e.e.source.value,'original source');
});
test('learningClose closes the whole support window, including a visible Start here tab',async()=>{
 const e=await ready();e.e.kiroPanel.setAttribute('data-window-floating','true');
 e.e.kiroToggle.click();e.e.learningToggle.click();await flush();
 e.e.learningTabStart.click();await flush();assert(!e.e.creationGuide.hidden);
 e.e.learningClose.click();await flush();
 assert(e.e.learningPanel.hidden);assert(e.e.creationGuide.hidden);assert(!e.e.kiroPanel.hidden);
 assert.equal(e.e.source.value,'original source');
});
test('touch and keyboard reach Start here and leave it without a pointer',async()=>{
 const e=await ready();
 // A touch first fires pointerdown, which loads the lazy Learning module; the tap's click then opens it.
 e.e.learningToggle.fire('pointerdown');await flush();assert(e.e.learningPanel.hidden);
 e.e.learningToggle.click();await flush();assert(!e.e.learningPanel.hidden);
 // Arrow keys move through the tablist; Left from Guided wraps back to Start here and focuses its tab.
 e.e.learningTabGuided.fire('keydown',{key:'ArrowLeft'});await flush();
 assert(selected(e,'learningTabStart'));assert(!e.e.creationGuide.hidden);assert.equal(e.document.activeElement,e.e.learningTabStart);
 e.e.learningTabStart.fire('keydown',{key:'ArrowRight'});await flush();
 assert(selected(e,'learningTabGuided'));assert(e.e.creationGuide.hidden);assert.equal(e.document.activeElement,e.e.learningTabGuided);
 e.e.learningTabGuided.fire('keydown',{key:'Home'});await flush();assert(selected(e,'learningTabStart'));assert(!e.e.creationGuide.hidden);
 // Escape inside the Learning window closes the whole window from the Start here tab.
 const escape=e.e.learningPanel.fire('keydown',{key:'Escape',target:e.e.learningTabStart});await flush();
 assert(escape.prevented);assert(e.e.learningPanel.hidden);assert(e.e.creationGuide.hidden);
 assert.equal(e.e.source.value,'original source');
});
test('the first real focus inside the IDE offers Learning once, and a deliberate close ends the offer',async()=>{
 const e=await ready();
 assert(e.e.learningPanel.hidden);
 e.e.workbenchScreen.fire('focusin',{target:e.e.source});await flush();
 assert(!e.e.learningPanel.hidden);assert(e.e.creationGuide.hidden);assert(selected(e,'learningTabGuided'));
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
