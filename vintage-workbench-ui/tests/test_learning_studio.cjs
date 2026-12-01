'use strict';
// Real controllers plus deterministic DOM doubles. Not rendered browser QA.
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {environment,respond,flush,openLearning}=require('./test_room_ui.cjs');
const src=name=>fs.readFileSync(path.join(__dirname,'../src',name),'utf8');
async function ready(pageURL){const e=environment({pageURL});respond(e.requests[0],src('examples/ghost-garden.asm'));await flush();return e;}
// The lesson picker is a dialog overlay opened from the header pill. Cards live inside it.
const pick=(e,index)=>{e.e.learningPicker.click();e.e.learningLessonCards.children[index].click();};
// Cold load starts a compatible fresh lesson at Load even when the main file already matches.
// Real prediction tests take the guarded legacy path: "Load into build entry", answered by the sample request.
async function loadLegacy(e){e.e.learningLoad.click();respond(e.requests.at(-1),src('examples/ghost-garden.asm'));await flush();}
test('Learning opens on a visible heading, with the exact lesson edit and six carousel dots that only mark earned progress',async()=>{
 const e=await ready();await openLearning(e);assert.equal(e.document.activeElement,e.e.learningTitle);assert.equal(e.e.learningFrom.textContent,'DEF START_X           EQU 80');assert.equal(e.e.learningTo.textContent,'DEF START_X           EQU 96');
 assert.deepEqual(e.e.learningDots.children.map(dot=>dot.attrs['data-state']),['current','upcoming','upcoming','upcoming','upcoming','upcoming']);
 assert.match(e.e.learningProgress.textContent,/Step 1 of 6 · Open the example/);
 await loadLegacy(e);
 const dots=e.e.learningDots.children;assert.equal(dots.length,6);
 assert.equal(dots[1].attrs['aria-current'],'true');assert.notEqual(dots[0].attrs['aria-current'],'true');
 assert.deepEqual(dots.map(dot=>dot.attrs['data-state']),['done','current','upcoming','upcoming','upcoming','upcoming']);
 assert.match(dots[1].attrs['aria-label'],/Slide 2 of 6, Predict\. Current step\. Viewing\./);assert.match(dots[2].attrs['aria-label'],/Slide 3 of 6, Run\. Not reached yet\./);
 assert.equal(e.e.learningGuidedPane.hidden,false);assert.equal(e.e.learningChallengePane.hidden,true);assert.equal(e.e.learningBrowse.hidden,true);assert.equal(e.e.learningOverflow.hidden,true);assert.equal(e.e.learningDrawer.hidden,true);
 assert.match(e.e.learningPathSummary.textContent,/Game Boy/);assert.match(e.e.learningPicker.attrs['aria-label'],/^Choose lesson\. Current: .*Game Boy/);
 assert.equal(e.e.learningLessonCards.children.length,6);assert.equal(e.e.learningLessonCards.children[0].attrs['aria-pressed'],'true');
 assert.equal(e.builds.length,0);assert.equal(e.storage.size,0);
});
test('picker opens as a dialog overlay, closes from its button and returns focus to the header pill',async()=>{
 const e=await ready();await openLearning(e);const source=e.e.source.value,requests=e.requests.length;
 e.e.learningPicker.click();assert.equal(e.e.learningBrowse.hidden,false);assert.equal(e.e.learningPicker.attrs['aria-expanded'],'true');assert.equal(e.document.activeElement,e.e.learningBrowseTitle);
 e.e.learningBrowseClose.click();assert.equal(e.e.learningBrowse.hidden,true);assert.equal(e.e.learningPicker.attrs['aria-expanded'],'false');assert.equal(e.document.activeElement,e.e.learningPicker);
 e.e.learningPicker.click();assert.equal(e.e.learningBrowse.hidden,false);e.e.learningPicker.click();assert.equal(e.e.learningBrowse.hidden,true);assert.equal(e.document.activeElement,e.e.learningPicker);
 e.e.learningPicker.click();e.e.learningClose.click();assert.equal(e.e.learningPanel.hidden,true);await openLearning(e);assert.equal(e.e.learningBrowse.hidden,true);
 assert.equal(e.e.source.value,source);assert.equal(e.requests.length,requests);assert.equal(e.builds.length,0);assert.equal(e.storage.size,0);
});
test('more options and help drawers are exclusive overlays that restore focus to their trigger',async()=>{
 const e=await ready();await openLearning(e);await loadLegacy(e);const requests=e.requests.length,source=e.e.source.value;
 e.e.learningMore.click();assert.equal(e.e.learningOverflow.hidden,false);assert.equal(e.e.learningMore.attrs['aria-expanded'],'true');assert.equal(e.document.activeElement,e.e.learningOverflowTitle);assert.equal(e.e.learningBrowse.hidden,true);
 e.e.learningOverflowClose.click();assert.equal(e.e.learningOverflow.hidden,true);assert.equal(e.document.activeElement,e.e.learningMore);
 e.e.learningHintToggle.click();assert.equal(e.e.learningDrawer.hidden,false);assert.equal(e.e.learningDrawerHint.hidden,false);assert.equal(e.e.learningDrawerConcept.hidden,true);assert.equal(e.e.learningDrawerTitle.textContent,'Hint');assert.equal(e.document.activeElement,e.e.learningDrawerTitle);assert.equal(e.e.learningHintToggle.attrs['aria-expanded'],'true');
 e.e.learningConceptToggle.click();assert.equal(e.e.learningDrawerHint.hidden,true);assert.equal(e.e.learningDrawerConcept.hidden,false);assert.equal(e.e.learningDrawerTitle.textContent,'Concept');assert.equal(e.e.learningHintToggle.attrs['aria-expanded'],'false');
 e.e.learningDrawerClose.click();assert.equal(e.e.learningDrawer.hidden,true);assert.equal(e.document.activeElement,e.e.learningConceptToggle);
 e.e.learningKiroToggle.click();assert.equal(e.e.learningDrawerKiro.hidden,false);assert.equal(e.e.learningKiroScope.textContent,'Scope: slide 2, Predict.');e.e.learningKiroToggle.click();assert.equal(e.e.learningDrawer.hidden,true);assert.equal(e.document.activeElement,e.e.learningKiroToggle);
 assert.equal(e.requests.length,requests);assert.equal(e.e.source.value,source);assert.equal(e.builds.length,0);assert.equal(e.storage.size,0);
});
test('lesson cards change only local curriculum, close the picker and return focus to the picker trigger',async()=>{
 const e=await ready();await openLearning(e);e.e.learningPicker.click();const source=e.e.source.value,requests=e.requests.length;
 e.e.learningLessonCards.children[1].click();assert.equal(e.e.learningSelect.value,'ghost-height');assert.equal(e.e.learningBrowse.hidden,true);assert.equal(e.e.learningPicker.attrs['aria-expanded'],'false');assert.equal(e.document.activeElement,e.e.learningPicker);
 assert.match(e.e.learningTo.textContent,/START_Y.*88/);assert.equal(e.e.source.value,source);assert.equal(e.requests.length,requests);assert.equal(e.builds.length,0);assert.equal(e.storage.size,0);
 assert.match(e.e.learningNotice.textContent,/^Lesson selected\.$/);
 assert.equal(e.e.learningLessonCards.children[1].attrs['aria-pressed'],'true');
});
test('all-machine cards include 42 actual lessons and preserve existing machine switching protections',async()=>{
 const e=await ready();await openLearning(e);e.e.learningPicker.click();e.e.learningMachine.value='all';e.e.learningMachine.fire('change');assert.equal(e.e.learningLessonCards.children.length,42);
 const card=e.e.learningLessonCards.children.find(x=>x.children[1].textContent==='Print your own DOS banner');card.click();assert.equal(e.e.learningBrowse.hidden,true);assert.equal(e.e.learningSelect.value,'dos-banner');assert.equal(e.value('controller.current'),'gameboy');assert.match(e.e.learningProgress.textContent,/Paused/);assert.match(e.e.learningTo.textContent,/MY FIRST/);
 assert.match(e.e.learningAction.textContent,/^Choose /);
});
test('slide navigation only changes the view: unreached slides stay read-only and add no progress',async()=>{
 const e=await ready();await openLearning(e);await loadLegacy(e);const source=e.e.source.value,requests=e.requests.length;
 e.e.learningPrev.click();assert.equal(e.e.learningSlide0.hidden,false);assert.equal(e.e.learningSlide1.hidden,true);assert.equal(e.e.learningSlideTitle.textContent,'1 of 6 · Load');assert.equal(e.e.learningSlideState.textContent,'Checked');
 assert.equal(e.e.learningPrev.disabled,true);assert.equal(e.document.activeElement,e.e.learningNext);assert.match(e.e.learningProgress.textContent,/Step 2 of 6/);
 e.e.learningDots.children[4].click();assert.equal(e.e.learningSlide4.hidden,false);assert.equal(e.e.learningSlideTitle.textContent,'5 of 6 · Rebuild');assert.equal(e.e.learningSlideState.textContent,'Not reached yet');
 assert.equal(e.e.learningDots.children[4].attrs['aria-current'],'true');assert.notEqual(e.e.learningDots.children[1].attrs['aria-current'],'true');assert.match(e.e.learningDots.children[4].attrs['aria-label'],/Not reached yet\. Viewing\./);
 assert.equal(e.e.learningAction.disabled,true);e.e.learningAction.click();assert.equal(e.value('learningWorkbench.snapshot().prediction'),null);assert.match(e.e.learningProgress.textContent,/Step 2 of 6/);
 assert.equal(e.e.learningInstruction.hidden,false);assert.match(e.e.learningInstruction.textContent,/Not reached yet\. Finish Predict first\./);
 e.e.learningDots.children[5].click();assert.equal(e.e.learningNext.disabled,true);assert.equal(e.e.learningSlideTitle.textContent,'6 of 6 · Reflect');assert.equal(e.e.learningSlide5.hidden,false);
 e.e.learningDots.children[1].click();assert.equal(e.e.learningSlide1.hidden,false);assert.equal(e.e.learningPrev.disabled,false);assert.equal(e.e.learningNext.disabled,false);
 assert.equal(e.e.source.value,source);assert.equal(e.requests.length,requests);assert.equal(e.builds.length,0);assert.equal(e.storage.size,0);
});
test('Guided and Challenge modes swap panes without touching source, machine or builds',async()=>{
 const e=await ready();await openLearning(e);const source=e.e.source.value,requests=e.requests.length;
 assert.equal(e.e.learningTabGuided.attrs['aria-selected'],'true');assert.equal(e.e.learningTabChallenge.attrs['aria-selected'],'false');assert.equal(e.e.learningGuidedDock.hidden,false);
 e.e.learningTabChallenge.click();assert.equal(e.e.learningGuidedPane.hidden,true);assert.equal(e.e.learningChallengePane.hidden,false);assert.equal(e.e.learningGuidedDock.hidden,true);
 assert.equal(e.e.learningTabChallenge.attrs['aria-selected'],'true');assert.equal(e.e.learningTabGuided.attrs['aria-selected'],'false');assert.equal(e.e.learningTabChallenge.tabIndex,0);assert.equal(e.e.learningTabGuided.tabIndex,-1);
 assert.equal(e.e.learningChallengeEmpty.hidden,true);
 e.e.learningTabGuided.click();assert.equal(e.e.learningGuidedPane.hidden,false);assert.equal(e.e.learningChallengePane.hidden,true);assert.equal(e.e.learningGuidedDock.hidden,false);assert.equal(e.e.learningTabGuided.tabIndex,0);
 assert.equal(e.e.source.value,source);assert.equal(e.requests.length,requests);assert.equal(e.builds.length,0);assert.equal(e.storage.size,0);assert.equal(e.value('controller.current'),'gameboy');
});
test('Challenge mode on a lesson for another computer shows an empty state and returns to guided with focus on its tab',async()=>{
 const e=await ready();await openLearning(e);e.e.learningSelect.value='dos-banner';e.e.learningSelect.fire('change');
 e.e.learningTabChallenge.click();assert.equal(e.e.learningChallengeEmpty.hidden,false);assert.equal(e.value('controller.current'),'gameboy');
 e.e.learningBackToGuided.click();assert.equal(e.e.learningGuidedPane.hidden,false);assert.equal(e.e.learningChallengePane.hidden,true);assert.equal(e.document.activeElement,e.e.learningTabGuided);
 assert.equal(e.builds.length,0);
});
test('first-creation expected-result figure is labelled and three phases reflect the eight-step guide without invented verification',async()=>{
 const e=await ready();e.e.creationToggle.click();assert.equal(e.e.creationPhases.children.length,3);assert.equal(e.e.creationPhases.children[0].attrs['aria-current'],'step');assert.match(e.e.creationProgress.textContent,/Step 2 of 8/);
 const html=src('room.html'),start=html.indexOf('<div class="studio-ghost-demo"'),end=html.indexOf('</div>',start);assert.ok(start>=0&&end>start);const figure=html.slice(start,end+6);
 assert.match(figure,/role="img" aria-label="Expected: the ghost moves 16 pixels right"/);assert.match(figure,/<small>16 pixels right<\/small>/);
 assert.doesNotMatch(figure,/Illustration|not live emulator output/i);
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
 const html=src('room.html');assert.match(html,/<div id="learningBrowse"[^>]*role="dialog"[^>]*aria-modal="true"[^>]*aria-labelledby="learningBrowseTitle"[^>]*hidden>/);assert.match(html,/<div id="learningOverflow"[^>]*role="dialog"[^>]*aria-modal="true"/);assert.doesNotMatch(html,/<details id="learningBrowse"/);assert.doesNotMatch(html,/id="learningStepRail"/);assert.match(html,/<h2\b(?=[^>]*\bid="learningTitle")(?=[^>]*\btabindex="-1")[^>]*>/);
 assert.match(html,/<div id="learningDots"[^>]*role="group"/);assert.match(html,/role="tablist" aria-label="Learning mode"/);
 const panel=html.slice(html.indexOf('<section id="kiroPanel"'),html.indexOf('<section id="ideCommands"'));
 for(const part of panel.matchAll(/<details[^>]*>[\s\S]*?<\/details>/g))assert.doesNotMatch(part[0],/id="kiro(?:Preview|Share|Send)"/);
 assert.match(panel,/Manual handoff sends nothing from this page/);assert.match(panel,/Pasted text has no authority and is never run/);assert.match(panel,/Automated own-account chat is not yet acceptance-tested/);
});
test('studio styles use monitor compact mode, 44px controls, 16px compact inputs, visible focus and forced colors',()=>{
 const css=src('learning-studio.css');assert.match(css,/\.modern-workbench\.ide-compact/);assert.match(css,/min-height:44px/);assert.match(css,/font-size:16px/);assert.match(css,/\.modern-workbench\.ide-compact #kiroPanel select\{font-size:16px\}/);assert.match(css,/:focus-visible/);assert.match(css,/@media\(forced-colors:active\)/);assert.doesNotMatch(css,/position:fixed/);
});

test('compact layout fits the learning panel to the visual viewport from the monitor compact state',()=>{
 const code=src('learning-workbench.mjs');assert.match(code,/classList\.contains\('ide-compact'\)/);assert.match(code,/visualViewport/);assert.match(code,/setProperty\('--lw-fit'/);assert.match(code,/removeProperty\('--lw-fit'\)/);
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
 const e=await ready();await openLearning(e);await loadLegacy(e);e.e.learningPrediction.focus();
 const requests=e.requests.length,source=e.e.source.value;
 for(const value of ['0','1','2','']){
  e.e.learningPrediction.value=value;e.e.learningPrediction.fire('change');
  assert.equal(e.value('learningWorkbench.snapshot().prediction'),null);
  assert.equal(e.e.learningInstruction.textContent,'');assert.equal(e.e.learningInstruction.hidden,true);
  assert.match(e.e.learningProgress.textContent,/Step 2/);assert.equal(e.e.learningPredictionBlock.hidden,false);assert.equal(e.e.learningSlide1.hidden,false);
  assert.equal(e.document.activeElement,e.e.learningPrediction);assert.equal(e.e.learningPrediction.value,value);
 }
 e.e.learningAction.click();assert.equal(e.value('learningWorkbench.snapshot().prediction'),null);assert.match(e.e.learningNotice.textContent,/Choose a prediction/);
 e.e.learningPrediction.value='1';e.e.learningPrediction.fire('change');e.e.learningAction.focus();e.e.learningAction.click();
 assert.equal(e.value('learningWorkbench.snapshot().prediction'),1);assert.match(e.e.learningProgress.textContent,/Step 3/);
 assert.equal(e.e.learningSlide1.hidden,true);assert.equal(e.e.learningSlide2.hidden,false);assert.equal(e.e.learningPrediction.disabled,true);assert.equal(e.e.learningDots.children[2].attrs['aria-current'],'true');assert.match(e.e.learningNotice.textContent,/Prediction recorded/);assert.equal(e.document.activeElement,e.e.learningAction);
 assert.equal(e.e.learningAction.textContent,'Run original example');assert.equal(e.e.learningInstruction.hidden,true);assert.equal(e.builds.length,0);assert.equal(e.requests.length,requests);assert.equal(e.storage.size,0);assert.equal(e.e.source.value,source);
 assert.equal(e.value('learningWorkbench.snapshot().original'),null);
});

test('unconfirmed draft survives close and refresh, while lesson change and restart clear it',async()=>{
 const e=await ready();await openLearning(e);await loadLegacy(e);e.e.learningPrediction.value='2';e.e.learningPrediction.fire('change');
 e.e.learningClose.click();await openLearning(e);e.value('learningWorkbench.refresh()');
 assert.equal(e.e.learningPrediction.value,'2');assert.equal(e.value('learningWorkbench.snapshot().prediction'),null);
 e.e.learningResetToggle.click();assert.equal(e.e.learningDrawerReset.hidden,false);e.e.learningReset.click();assert.equal(e.e.learningDrawer.hidden,true);assert.equal(e.document.activeElement,e.e.learningResetToggle);assert.equal(e.e.learningPrediction.value,'');assert.equal(e.value('learningWorkbench.snapshot().prediction'),null);
 e.e.learningPrediction.value='1';e.e.learningPrediction.fire('change');pick(e,1);
 assert.equal(e.e.learningPrediction.value,'');pick(e,0);assert.equal(e.e.learningPrediction.value,'');
 await loadLegacy(e);
 e.e.learningPrediction.value='2';e.e.learningPrediction.fire('change');e.e.learningAction.click();
 e.e.learningClose.click();await openLearning(e);assert.equal(e.value('learningWorkbench.snapshot().prediction'),2);assert.match(e.e.learningProgress.textContent,/Step 3/);
 e.e.learningResetToggle.click();e.e.learningReset.click();assert.equal(e.value('learningWorkbench.snapshot().prediction'),null);assert.equal(e.e.learningPrediction.value,'');
});

test('prediction confirmation respects busy and wrong-machine guards and rejects invalid choices',async()=>{
 const e=await ready();await openLearning(e);await loadLegacy(e);e.e.learningPrediction.focus();
 for(const value of ['-1','99','not-a-choice']){e.e.learningPrediction.value=value;e.e.learningPrediction.fire('change');e.e.learningAction.click();assert.equal(e.value('learningWorkbench.snapshot().prediction'),null);}
 e.e.learningPrediction.value='1';e.e.learningPrediction.fire('change');e.value('starting=true');e.value('learningWorkbench.refresh()');
 assert.equal(e.e.learningAction.disabled,true);e.e.learningAction.click();assert.equal(e.value('learningWorkbench.snapshot().prediction'),null);
 e.value('starting=false');e.value('learningWorkbench.refresh()');assert.equal(e.e.learningPrediction.value,'1');e.e.learningAction.click();assert.equal(e.value('learningWorkbench.snapshot().prediction'),1);
 e.e.learningSelect.value='dos-banner';e.e.learningSelect.fire('change');e.e.learningPrediction.value='1';e.e.learningPrediction.fire('change');
 assert.match(e.e.learningAction.textContent,/Choose/);e.e.learningAction.click();assert.equal(e.value('learningWorkbench.snapshot().prediction'),null);assert.equal(e.builds.length,0);
});

test('Learning panel markup carries no illustration or not-measured disclaimers; expected diagrams are plainly labelled',()=>{
 const html=src('room.html'),panel=html.slice(html.indexOf('<section id="learningPanel"'),html.indexOf('<section id="remixGuide"'));
 assert.ok(panel.length>1000);
 assert.doesNotMatch(panel,/not live OAM|emulator output|Illustration|NOT MEASURED|Not measured|not an automatic pixel check|not a grade|no grades/i);
 assert.doesNotMatch(panel,/<figcaption>/);
 assert.match(panel,/aria-label="Expected result"/);assert.match(panel,/Expected: before the edit/);assert.match(panel,/Starting position:/);
 assert.match(panel,/I saw the change/);
});
test('source experiment card keeps its label intact and collapses alignment whitespace visually',()=>{
 const css=src('learning-studio.css');assert.match(css,/\.studio-change>div>span\{[^}]*white-space:nowrap;overflow-wrap:normal/);
 assert.match(css,/\.studio-change code\{white-space:normal;/);
});

