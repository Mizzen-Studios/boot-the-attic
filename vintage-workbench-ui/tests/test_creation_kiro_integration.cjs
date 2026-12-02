'use strict';
// Runs the actual room + both optional panels with DOM/runtime/network doubles.
// No live Kiro, authentication, browser, GPU, mobile or download acceptance claim.
// The Game Boy source project is chosen from the existing Learning lesson picker; "guide" below means that selected
// project's inline #creationGuide inside the single Learning panel.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {environment,respond,flush,edit,until} = require('./test_room_ui.cjs');
const source = fs.readFileSync(path.join(__dirname,'../src/examples/ghost-garden.asm'),'utf8');
async function ready() {const e=environment();respond(e.requests[0],source);await flush();return e;}
// Learning loads on first intent, so opening it is asynchronous.
async function showLearning(e) {
 if(e.e.learningPanel.hidden){e.e.learningToggle.focus();e.e.learningToggle.click();await until(()=>!e.e.learningPanel.hidden);await flush();}
}
// Open the picker and choose a rendered project card. Cards are [0] Draw, [1] Remix, [2] Game Boy; the title in the
// card's strong child is preferred, the index is only a fallback.
async function chooseProject(e,title,index) {
 await showLearning(e);
 e.e.learningPicker.click();
 const cards=e.e.learningProjectCards.children,card=cards.find(item=>item.children.some(child=>child.textContent===title))||cards[index];
 assert.ok(card,'project card rendered: '+title);
 card.click();
}
const showGuide=e=>chooseProject(e,'Explore Game Boy source',2);
function showKiro(e) {e.e.kiroToggle.focus();e.e.kiroToggle.click();}
function onlyPanel(e,expected) {
 assert.equal(e.e.creationGuide.hidden,expected!=='guide');
 assert.equal(e.e.learningPanel.hidden,expected!=='guide');
 assert.equal(e.e.kiroPanel.hidden,expected!=='kiro');
 assert.equal(e.e.workbenchScreen.classList.contains('learning-open'),expected==='guide');
 assert.equal(e.e.workbenchScreen.classList.contains('creation-guide-open'),false,'the Game Boy project no longer owns a workbench layout state');
 assert.equal(e.e.workbenchScreen.classList.contains('kiro-open'),expected==='kiro');
 assert.equal(e.e.learningToggle.attrs['aria-expanded'],String(expected==='guide'));
 assert.equal(e.e.kiroToggle.attrs['aria-expanded'] || 'false',String(expected==='kiro'));
}
function reply(e,data) {e.requests.at(-1).resolve({ok:true,status:200,headers:{get:()=> 'application/json'},json:async()=>data});}
async function pendingProposal(e) {
 showKiro(e);e.e.kiroToken.value='t'.repeat(43);e.e.kiroPair.click();reply(e,{state:'disconnected'});await flush();
 e.e.kiroConnect.click();reply(e,{state:'ready',freeCredits:49});await flush();
 e.e.kiroInstruction.value='Move the ghost';e.e.kiroInstruction.fire('input');e.e.kiroPrepare.click();
 e.e.kiroShare.checked=true;e.e.kiroSend.click();return e.requests.at(-1);
}
function proposal(e,text) {return {text:JSON.stringify({format:'second-life-source-v1',machineId:e.value('controller.current'),summary:'Local fixture',source:text}),status:{state:'ready',freeCredits:48}};}
test('repeated guide and Kiro switches keep one panel and preserve focus, source and account-free state',async()=>{
 const e=await ready(),requests=e.requests.length;
 for(let i=0;i<12;i++) {
  await showGuide(e);onlyPanel(e,'guide');assert.equal(e.document.activeElement,e.e.learningProjectTitle);
  showKiro(e);onlyPanel(e,'kiro');assert.equal(e.document.activeElement,e.e.kiroInstruction);
  await showGuide(e);onlyPanel(e,'guide');assert.equal(e.document.activeElement,e.e.learningProjectTitle);
  e.e.learningClose.click();onlyPanel(e,null);assert.equal(e.document.activeElement,e.e.learningToggle);
 }
 assert.equal(e.e.source.value,source);assert.equal(e.requests.length,requests);assert.equal(e.builds.length,0);assert.equal(e.storage.size,0);
});
test('Kiro programmatic close preserves focus while its Code and skip controls return to source',async()=>{
 const e=await ready();showKiro(e);e.e.learningToggle.focus();e.value('kiroWorkbench.setOpen(false)');
 assert.equal(e.document.activeElement,e.e.learningToggle);onlyPanel(e,null);
 showKiro(e);e.e.kiroToggle.click();assert.equal(e.document.activeElement,e.e.source);onlyPanel(e,null);
 await showGuide(e);showKiro(e);e.e.skipEditor.click();assert.equal(e.document.activeElement,e.e.source);onlyPanel(e,null);
});
test('switching panels retains lesson progress and runtime but releases captured play keys',async()=>{
 const e=await ready();await showGuide(e);e.e.creationAction.click();await until(()=>e.builds.length===1);
 e.builds[0].resolve({program:new Uint8Array(32768),diagnostics:[]});await until(()=>!e.value('starting'));
 const a=e.instances.at(-1);a.frame({width:160,height:144});assert.match(e.e.creationProgress.textContent,/Step 3/);
 e.e.focusBtn.click();e.document.fire('keydown',{code:'ArrowRight'});assert.equal(e.value('keyboard'),true);
 const count=e.requests.length,stops=a.stops;showKiro(e);assert.equal(e.value('keyboard'),false);assert.deepEqual(a.keys.at(-1),['ArrowRight',false]);
 await showGuide(e);onlyPanel(e,'guide');assert.match(e.e.creationProgress.textContent,/Step 3/);
 assert.equal(e.requests.length,count);assert.equal(e.builds.length,1);assert.equal(a.stops,stops);assert.equal(e.e.source.value,source);
});
test('late fake Kiro response stays behind the guide and cannot apply over a newer lesson edit',async()=>{
 const e=await ready();await pendingProposal(e);await showGuide(e);const count=e.requests.length;
 edit(e,source.replace(/DEF START_X\s+EQU 80/,'DEF START_X EQU 96'));
 reply(e,proposal(e,'stale model fixture'));await flush();onlyPanel(e,'guide');
 assert.equal(e.e.kiroApply.disabled,true);e.e.kiroApprove.checked=true;e.e.kiroApply.click();
 assert.match(e.e.source.value,/DEF START_X EQU 96/);assert.equal(e.requests.length,count);assert.equal(e.builds.length,0);
 showKiro(e);onlyPanel(e,'kiro');assert.equal(e.e.kiroApply.disabled,true);
});
test('approved source application refreshes hidden lesson state and undo restores the original source',async()=>{
 const e=await ready();await showGuide(e);showKiro(e);e.e.kiroToggle.click();await pendingProposal(e);
 reply(e,proposal(e,'different approved fixture'));await flush();e.e.kiroApprove.checked=true;e.e.kiroApply.click();await flush();
 assert.equal(e.e.source.value,'different approved fixture');await showGuide(e);onlyPanel(e,'guide');assert.match(e.e.creationProgress.textContent,/Step 1/);
 showKiro(e);e.e.kiroUndo.click();assert.equal(e.e.source.value,source);await showGuide(e);assert.match(e.e.creationProgress.textContent,/Step 2/);
 assert.equal(e.builds.length,0);assert.equal(e.storage.size,0);
});
test('Atari selection keeps guide paused across panel switches and uses the seven-target source proposal contract',async()=>{
 const e=await ready();e.machine('atari').click();respond(e.requests.at(-1),'.segment "CODE"\nloop: jmp loop');await flush();
 const atari=e.e.source.value;await showGuide(e);assert.match(e.e.creationProgress.textContent,/Paused/);showKiro(e);
 e.e.kiroInstruction.value='Explain this Atari 800 bitmap';e.e.kiroIncludeSource.checked=true;e.e.kiroPrepare.click();
 assert.match(e.e.kiroPreview.value,/atari/);assert.match(e.e.kiroPreview.value,/loop: jmp loop/);
 await showGuide(e);onlyPanel(e,'guide');assert.match(e.e.creationProgress.textContent,/Paused/);assert.equal(e.e.source.value,atari);assert.equal(e.value('controller.current'),'atari');
});
test('Learning chooser shows the three projects: only an explicit selection starts one, Back reopens the picker, Close ends the support window',async()=>{
 const e=await ready();await showLearning(e);
 // Opening Learning is not a choice to start any project.
 assert.equal(e.e.learningProjectView.hidden,true);assert.equal(e.e.creationGuide.hidden,true);
 const requests=e.requests.length;
 // Draw and Remix only show their view; their handoff needs the explicit action and nothing is copied.
 for(const [title,index] of [['Draw a game',0],['Remix SNEK',1]]) {
  await chooseProject(e,title,index);
  assert.equal(e.e.learningProjectView.hidden,false);assert.equal(e.e.creationGuide.hidden,true);
  assert.equal(e.e.learningProjectTitle.textContent,title);assert.ok(e.e.learningProjectAction.textContent.length>0);
  assert.equal(e.e.source.value,source);assert.equal(e.requests.length,requests);assert.equal(e.builds.length,0);
 }
 await showGuide(e);onlyPanel(e,'guide');
 assert.equal(e.e.learningProjectView.hidden,false);assert.equal(e.e.learningProjectTitle.textContent,'Explore Game Boy source');
 e.e.learningStartBack.click();assert.equal(e.e.learningPanel.hidden,false);assert.equal(e.e.learningBrowse.hidden,false);
 await showGuide(e);onlyPanel(e,'guide');
 e.e.learningClose.click();onlyPanel(e,null);assert.equal(e.document.activeElement,e.e.learningToggle);
 assert.equal(e.e.source.value,source);assert.equal(e.builds.length,0);assert.equal(e.storage.size,0);assert.equal(e.requests.length,requests);
});
