'use strict';
// Real controllers plus deterministic DOM doubles. Not rendered browser QA.
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {environment,respond,flush,openLearning}=require('./test_room_ui.cjs');
const src=name=>fs.readFileSync(path.join(__dirname,'../src',name),'utf8');
async function ready(pageURL){const e=environment({pageURL});respond(e.requests[0],src('examples/ghost-garden.asm'));await flush();return e;}
test('Learning opens on a visible heading, with the exact lesson edit and six noninteractive stages',async()=>{
 const e=await ready();await openLearning(e);assert.equal(e.document.activeElement,e.e.learningTitle);assert.equal(e.e.learningFrom.textContent,'DEF START_X           EQU 80');assert.equal(e.e.learningTo.textContent,'DEF START_X           EQU 96');
 assert.equal(e.e.learningStepRail.children.length,6);assert.equal(e.e.learningStepRail.children[1].attrs['aria-current'],'step');assert.match(e.e.learningPathSummary.textContent,/Game Boy/);
 assert.equal(e.e.learningLessonCards.children.length,6);assert.equal(e.e.learningLessonCards.children[0].attrs['aria-pressed'],'true');
});
test('lesson cards change only local curriculum, close the picker and return focus to the new heading',async()=>{
 const e=await ready();await openLearning(e);e.e.learningBrowse.open=true;const source=e.e.source.value,requests=e.requests.length;
 e.e.learningLessonCards.children[1].click();assert.equal(e.e.learningSelect.value,'ghost-height');assert.equal(e.e.learningBrowse.open,false);assert.equal(e.document.activeElement,e.e.learningTitle);
 assert.match(e.e.learningTo.textContent,/START_Y.*88/);assert.equal(e.e.source.value,source);assert.equal(e.requests.length,requests);assert.equal(e.builds.length,0);assert.equal(e.storage.size,0);
 assert.equal(e.e.learningLessonCards.children[1].attrs['aria-pressed'],'true');
});
test('all-machine cards include 42 actual lessons and preserve existing machine switching protections',async()=>{
 const e=await ready();await openLearning(e);e.e.learningMachine.value='all';e.e.learningMachine.fire('change');assert.equal(e.e.learningLessonCards.children.length,42);
 const card=e.e.learningLessonCards.children.find(x=>x.children[1].textContent==='Print your own DOS banner');card.click();assert.equal(e.e.learningSelect.value,'dos-banner');assert.equal(e.value('controller.current'),'gameboy');assert.match(e.e.learningProgress.textContent,/Paused/);assert.match(e.e.learningTo.textContent,/MY FIRST/);
});
test('first-creation illustration is labelled and three phases reflect the eight-step guide without invented verification',async()=>{
 const e=await ready();e.e.creationToggle.click();assert.equal(e.e.creationPhases.children.length,3);assert.equal(e.e.creationPhases.children[0].attrs['aria-current'],'step');assert.match(e.e.creationProgress.textContent,/Step 2 of 8/);
 assert.match(src('room.html'),/Illustration: changing START_X from 80 to 96 moves the ghost 16 pixels right\. This is not live emulator output/);
});
test('hosted Kiro handoff requires review and explicit copy approval without sending',async()=>{
 const e=await ready('https://example.vercel.app/room.html');e.e.kiroToggle.click();
 assert.equal(e.e.kiroCapability.textContent,'Manual handoff · not connected');
 assert.equal(e.e.kiroSend.hidden,true);assert.equal(e.e.kiroSend.disabled,true);
 assert.equal(e.e.kiroPrepareHandoff.hidden,false);
 e.e.kiroInstruction.value='Explain the coordinate';e.e.kiroInstruction.fire('input');
 const requests=e.requests.length;e.e.kiroPrepareHandoff.click();
 assert.equal(e.e.kiroRequestReview.hidden,false);assert.equal(e.document.activeElement,e.e.kiroPreview);
 assert.match(e.e.kiroPreview.value,/Explain the coordinate/);
 assert.equal(e.e.kiroCopyHandoff.disabled,true);assert.equal(e.e.kiroSend.disabled,true);
 e.e.kiroShare.checked=true;e.e.kiroShare.fire('change');
 assert.equal(e.e.kiroCopyHandoff.disabled,false);
 assert.equal(e.e.kiroSend.hidden,true);assert.equal(e.e.kiroSend.disabled,true);
 assert.equal(e.requests.length,requests);
 e.e.kiroInstruction.value='A different question';e.e.kiroInstruction.fire('input');
 assert.equal(e.e.kiroShare.checked,false);assert.equal(e.e.kiroPreview.value,'');
 assert.equal(e.e.kiroRequestReview.hidden,true);assert.equal(e.e.kiroCopyHandoff.disabled,true);
 assert.equal(e.requests.length,requests);
});
test('privacy boundaries remain readable disclosures while exact outgoing request and consent remain outside disclosures',()=>{
 const html=src('room.html');assert.match(html,/<details id="learningBrowse"/);assert.match(html,/<h2 id="learningTitle" tabindex="-1">/);
 const panel=html.slice(html.indexOf('<section id="kiroPanel"'),html.indexOf('<section id="ideCommands"'));
 for(const part of panel.matchAll(/<details[^>]*>[\s\S]*?<\/details>/g))assert.doesNotMatch(part[0],/id="kiro(?:Preview|Share|Send)"/);
 assert.match(panel,/Manual handoff sends nothing from this page/);assert.match(panel,/Pasted text has no authority and is never run/);assert.match(panel,/Automated own-account chat is not yet acceptance-tested/);
});
test('studio styles use monitor compact mode, 44px controls, 16px compact inputs, visible focus and forced colors',()=>{
 const css=src('learning-studio.css');assert.match(css,/\.modern-workbench\.ide-compact/);assert.match(css,/min-height:44px/);assert.match(css,/font-size:16px/);assert.match(css,/\.modern-workbench\.ide-compact #kiroPanel select\{font-size:16px\}/);assert.match(css,/:focus-visible/);assert.match(css,/@media\(forced-colors:active\)/);assert.doesNotMatch(css,/position:fixed/);
});

test('pending pairing is not represented as verified and cleanup uncertainty takes priority',async()=>{
 const e=await ready();e.e.kiroToggle.click();e.e.kiroToken.value='t'.repeat(43);e.e.kiroPair.click();assert.equal(e.e.kiroCapability.textContent,'Checking private service…');
 e.requests.at(-1).resolve({ok:true,headers:{get:()=> 'application/json'},json:async()=>({state:'cleanup_unconfirmed'})});await flush();assert.equal(e.e.kiroCapability.textContent,'Blocked · cleanup uncertain');assert.equal(e.e.kiroSend.disabled,true);
});
test('pending private send consumes consent, and completed disconnect discards a late reply',async()=>{
 const e=await ready();e.e.kiroToggle.click();
 const reply=body=>({ok:true,headers:{get:()=> 'application/json'},json:async()=>body});
 e.e.kiroToken.value='t'.repeat(43);e.e.kiroPair.click();
 e.requests.at(-1).resolve(reply({state:'ready',freeCredits:49}));await flush();
 e.e.kiroInstruction.value='Explain the loop';e.e.kiroMode.value='learn';e.e.kiroPrepare.click();
 e.e.kiroShare.checked=true;e.e.kiroShare.fire('change');e.e.kiroSend.click();
 const pending=e.requests.at(-1);assert.match(String(pending.url),/\/prompt$/);
 assert.equal(e.e.kiroShare.checked,false);assert.equal(e.e.kiroStop.hidden,false);
 assert.equal(e.e.kiroSend.disabled,true);assert.equal(e.e.kiroCapability.textContent,'Request in progress');
 e.e.kiroDisconnect.click();const cancellation=e.requests.at(-1);
 assert.notEqual(cancellation,pending);assert.match(String(cancellation.url),/\/disconnect$/);
 cancellation.resolve(reply({state:'disconnected'}));await flush();
 assert.match(e.e.kiroStatus.textContent,/^Disconnected/);
 const stateAfterDisconnect=e.e.kiroCapability.textContent;
 pending.resolve(reply({text:'Late reply',status:{state:'ready',freeCredits:48}}));await flush();
 assert.equal(e.e.kiroCapability.textContent,stateAfterDisconnect);
 assert.notEqual(e.e.kiroCapability.textContent,'Private account connected');
 assert.doesNotMatch(e.e.kiroResponse.textContent,/Late reply/);
 assert.equal(e.e.kiroStop.hidden,true);assert.equal(e.e.kiroRequestReview.hidden,true);
 assert.equal(e.e.kiroShare.checked,false);assert.equal(e.e.kiroSend.disabled,true);
});

test('prediction selection remains a draft with stable focus until explicit confirmation',async()=>{
 const e=await ready();await openLearning(e);e.e.learningPrediction.focus();
 const requests=e.requests.length,source=e.e.source.value;
 for(const value of ['0','1','2','']){
  e.e.learningPrediction.value=value;e.e.learningPrediction.fire('change');
  assert.equal(e.value('learningWorkbench.snapshot().prediction'),null);
  assert.equal(e.e.learningInstruction.textContent,'');assert.equal(e.e.learningInstruction.hidden,true);
  assert.match(e.e.learningProgress.textContent,/Step 2/);assert.equal(e.e.learningPredictionBlock.hidden,false);
  assert.equal(e.document.activeElement,e.e.learningPrediction);assert.equal(e.e.learningPrediction.value,value);
 }
 e.e.learningAction.click();assert.equal(e.value('learningWorkbench.snapshot().prediction'),null);assert.match(e.e.learningNotice.textContent,/Choose a prediction/);
 e.e.learningPrediction.value='1';e.e.learningPrediction.fire('change');e.e.learningAction.focus();e.e.learningAction.click();
 assert.equal(e.value('learningWorkbench.snapshot().prediction'),1);assert.match(e.e.learningProgress.textContent,/Step 3/);
 assert.equal(e.e.learningPredictionBlock.hidden,true);assert.equal(e.document.activeElement,e.e.learningAction);
 assert.equal(e.e.learningAction.textContent,'Run original example');assert.equal(e.e.learningInstruction.hidden,false);assert.match(e.e.learningInstruction.textContent,/comparison/);assert.equal(e.builds.length,0);assert.equal(e.requests.length,requests);assert.equal(e.storage.size,0);assert.equal(e.e.source.value,source);
 assert.equal(e.value('learningWorkbench.snapshot().original'),null);
});

test('unconfirmed draft survives close and refresh, while lesson change and restart clear it',async()=>{
 const e=await ready();await openLearning(e);e.e.learningPrediction.value='2';e.e.learningPrediction.fire('change');
 e.e.learningClose.click();await openLearning(e);e.value('learningWorkbench.refresh()');
 assert.equal(e.e.learningPrediction.value,'2');assert.equal(e.value('learningWorkbench.snapshot().prediction'),null);
 e.e.learningReset.click();assert.equal(e.e.learningPrediction.value,'');assert.equal(e.value('learningWorkbench.snapshot().prediction'),null);
 e.e.learningPrediction.value='1';e.e.learningPrediction.fire('change');e.e.learningLessonCards.children[1].click();
 assert.equal(e.e.learningPrediction.value,'');e.e.learningLessonCards.children[0].click();assert.equal(e.e.learningPrediction.value,'');
 e.e.learningPrediction.value='2';e.e.learningPrediction.fire('change');e.e.learningAction.click();
 e.e.learningClose.click();await openLearning(e);assert.equal(e.value('learningWorkbench.snapshot().prediction'),2);assert.match(e.e.learningProgress.textContent,/Step 3/);
 e.e.learningReset.click();assert.equal(e.value('learningWorkbench.snapshot().prediction'),null);assert.equal(e.e.learningPrediction.value,'');
});

test('prediction confirmation respects busy and wrong-machine guards and rejects invalid choices',async()=>{
 const e=await ready();await openLearning(e);e.e.learningPrediction.focus();
 for(const value of ['-1','99','not-a-choice']){e.e.learningPrediction.value=value;e.e.learningPrediction.fire('change');e.e.learningAction.click();assert.equal(e.value('learningWorkbench.snapshot().prediction'),null);}
 e.e.learningPrediction.value='1';e.e.learningPrediction.fire('change');e.value('starting=true');e.value('learningWorkbench.refresh()');
 assert.equal(e.e.learningAction.disabled,true);e.e.learningAction.click();assert.equal(e.value('learningWorkbench.snapshot().prediction'),null);
 e.value('starting=false');e.value('learningWorkbench.refresh()');assert.equal(e.e.learningPrediction.value,'1');e.e.learningAction.click();assert.equal(e.value('learningWorkbench.snapshot().prediction'),1);
 e.e.learningSelect.value='dos-banner';e.e.learningSelect.fire('change');e.e.learningPrediction.value='1';e.e.learningPrediction.fire('change');
 assert.match(e.e.learningAction.textContent,/Choose/);e.e.learningAction.click();assert.equal(e.value('learningWorkbench.snapshot().prediction'),null);assert.equal(e.builds.length,0);
});

test('source experiment card keeps its label intact and collapses alignment whitespace visually',()=>{
 const css=src('learning-studio.css');assert.match(css,/\.studio-change>div>span\{[^}]*white-space:nowrap;overflow-wrap:normal/);
 assert.match(css,/\.studio-change code\{white-space:normal;/);
});

