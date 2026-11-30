const test=require('node:test'),assert=require('node:assert/strict');
const {environment,respond,flush}=require('./test_room_ui.cjs');
async function ready(){const e=environment();respond(e.requests[0],'original source');await flush();return e;}
test('actual room callbacks preserve two floating supports alongside one docked support',async()=>{
 const e=await ready();e.e.foundryPanel.setAttribute('data-window-floating','true');e.e.kiroPanel.setAttribute('data-window-floating','true');
 e.e.foundryToggle.click();e.e.kiroToggle.click();e.e.learningToggle.click();await flush();
 assert(!e.e.foundryPanel.hidden);assert(!e.e.kiroPanel.hidden);assert(!e.e.learningPanel.hidden);
 e.e.creationToggle.click();await flush();assert(e.e.learningPanel.hidden);assert(!e.e.foundryPanel.hidden);assert(!e.e.kiroPanel.hidden);assert(!e.e.creationGuide.hidden);
 assert.equal(e.e.source.value,'original source');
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
