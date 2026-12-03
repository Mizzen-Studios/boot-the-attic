'use strict';
// Real controllers plus deterministic DOM doubles. Not rendered browser QA.
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {environment,respond,flush,openLearning}=require('./test_room_ui.cjs');
const src=name=>fs.readFileSync(path.join(__dirname,'../src',name),'utf8');
async function ready(pageURL){const e=environment({pageURL});respond(e.requests[0],src('examples/ghost-garden.asm'));await flush();return e;}
// The one lesson list is a native select. Choosing an entry only selects it (the change event is synchronous).
const select=(e,id)=>{e.e.learningSelect.value=id;e.e.learningSelect.fire('change');};
const optionIds=e=>Array.from(e.e.learningSelect.children).map(option=>option.value);
// Footer drawers (Hint, Concept, Reset, Ask Kiro) are real controls. Reset holds the legacy load and Clear.
function openDrawer(e,toggle){if(e.e[toggle].attrs['aria-expanded']!=='true')e.e[toggle].click();assert.equal(e.e[toggle].attrs['aria-expanded'],'true');assert.equal(e.e.learningDrawer.hidden,false);}
function closeDrawer(e){if(!e.e.learningDrawer.hidden)e.e.learningDrawerClose.click();assert.equal(e.e.learningDrawer.hidden,true);}
// The shelf decides the computer. A switch is a real shelf action, answered by the sample request, and Learning follows it.
async function switchComputer(e,id,text='; placeholder sample\n'){
 const before=e.requests.length;e.machine(id).click();await flush();
 if(e.requests.length>before){respond(e.requests.at(-1),text);await flush();}
 if(e.e.learningPanel.hidden)await openLearning(e);
}
// Cold load starts a compatible fresh lesson at Load even when the main file already matches.
// Real prediction tests take the guarded legacy path: Reset drawer → "Load into build entry", answered by the sample request.
async function loadLegacy(e){openDrawer(e,'learningResetToggle');e.e.learningLoad.click();respond(e.requests.at(-1),src('examples/ghost-garden.asm'));await flush();if(!e.e.learningPanel.hidden)closeDrawer(e);}
test('Learning opens on a visible heading, with the exact lesson edit and six decorative carousel dots that only mark earned progress',async()=>{
 const e=await ready();await openLearning(e);assert.equal(e.document.activeElement,e.e.learningTitle);assert.equal(e.e.learningFrom.textContent,'DEF START_X           EQU 80');assert.equal(e.e.learningTo.textContent,'DEF START_X           EQU 96');
 assert.deepEqual(e.e.learningDots.children.map(dot=>dot.attrs['data-state']),['current','upcoming','upcoming','upcoming','upcoming','upcoming']);
 assert.match(e.e.learningProgress.textContent,/Step 1 of 6 · Open the example/);assert.equal(e.e.learningSlideTitle.textContent,'Step 1 of 6 · Load');
 await loadLegacy(e);
 const dots=e.e.learningDots.children;assert.equal(dots.length,6);
 assert.deepEqual(dots.map(dot=>dot.attrs['data-state']),['done','current','upcoming','upcoming','upcoming','upcoming']);
 assert.equal(e.e.learningSlideTitle.textContent,'Step 2 of 6 · Predict');
 assert.equal(e.e.learningGuidedPane.hidden,false);assert.equal(e.e.learningChallengePane.hidden,true);assert.equal(e.e.learningDrawer.hidden,true);assert.equal(e.e.learningRecovery.hidden,true);
 // One native select holds the shelf computer's lessons: its project lessons, then its six challenges.
 assert.match(e.e.learningPathSummary.textContent,/Game Boy/);assert.equal(e.e.learningSelect.attrs['aria-label'],'Lesson');
 const ids=optionIds(e),natives=ids.filter(id=>!/^project-/.test(id));assert.equal(natives.length,6);assert.equal(e.e.learningSelect.value,natives[0]);assert.ok(ids.includes('project-gameboy-source'));assert.ok(!ids.includes('project-remix'),'the NES remix is not offered on the Game Boy shelf');
 assert.equal(e.builds.length,0);assert.equal(e.storage.size,0);
});
test('the lesson select is the one picker: choosing keeps focus on it, changes only local curriculum and refuses another computer',async()=>{
 const e=await ready();await openLearning(e);const source=e.e.source.value,requests=e.requests.length;
 e.e.learningSelect.focus();select(e,'ghost-height');assert.equal(e.e.learningSelect.value,'ghost-height');assert.equal(e.document.activeElement,e.e.learningSelect);
 assert.match(e.e.learningTo.textContent,/START_Y.*88/);assert.equal(e.e.source.value,source);assert.equal(e.requests.length,requests);assert.equal(e.builds.length,0);assert.equal(e.storage.size,0);
 assert.equal(e.e.learningNotice.textContent,'');assert.equal(e.e.learningPillTitle.textContent,e.e.learningTitle.textContent);
 // No modal browser exists, so the panel stays on the guided lesson and the select keeps its value.
 assert.equal(e.e.learningGuidedPane.hidden,false);
 select(e,'dos-banner');assert.equal(e.e.learningSelect.value,'ghost-height');assert.equal(e.value('controller.current'),'gameboy');assert.equal(e.e.source.value,source);
 e.e.learningClose.click();assert.equal(e.e.learningPanel.hidden,true);await openLearning(e);assert.equal(e.e.learningSelect.value,'ghost-height');
 assert.equal(e.e.source.value,source);assert.equal(e.requests.length,requests);assert.equal(e.builds.length,0);assert.equal(e.storage.size,0);
});
test('Reset, hint and help drawers are exclusive overlays that restore focus to their trigger',async()=>{
 const e=await ready();await openLearning(e);await loadLegacy(e);const requests=e.requests.length,source=e.e.source.value;
 // Reset replaces the removed More menu: the legacy load and Clear sit here, beside the lesson reset.
 e.e.learningResetToggle.click();assert.equal(e.e.learningDrawer.hidden,false);assert.equal(e.e.learningDrawerReset.hidden,false);assert.equal(e.e.learningResetToggle.attrs['aria-expanded'],'true');assert.equal(e.document.activeElement,e.e.learningDrawerTitle);assert.equal(e.e.learningDrawerTitle.textContent,'Reset lesson checks');
 assert.equal(e.e.learningDrawerHint.hidden,true);assert.equal(e.e.learningLoad.hidden,false);assert.equal(e.e.learningClearProgress.hidden,true);
 e.e.learningDrawerClose.click();assert.equal(e.e.learningDrawer.hidden,true);assert.equal(e.document.activeElement,e.e.learningResetToggle);assert.equal(e.e.learningResetToggle.attrs['aria-expanded'],'false');
 e.e.learningHintToggle.click();assert.equal(e.e.learningDrawer.hidden,false);assert.equal(e.e.learningDrawerHint.hidden,false);assert.equal(e.e.learningDrawerConcept.hidden,true);assert.equal(e.e.learningDrawerReset.hidden,true);assert.equal(e.e.learningDrawerTitle.textContent,'Hint');assert.equal(e.document.activeElement,e.e.learningDrawerTitle);assert.equal(e.e.learningHintToggle.attrs['aria-expanded'],'true');
 e.e.learningConceptToggle.click();assert.equal(e.e.learningDrawerHint.hidden,true);assert.equal(e.e.learningDrawerConcept.hidden,false);assert.equal(e.e.learningDrawerTitle.textContent,'Concept');assert.equal(e.e.learningHintToggle.attrs['aria-expanded'],'false');
 e.e.learningResetToggle.click();assert.equal(e.e.learningDrawerConcept.hidden,true);assert.equal(e.e.learningDrawerReset.hidden,false);assert.equal(e.e.learningConceptToggle.attrs['aria-expanded'],'false');
 e.e.learningDrawerClose.click();assert.equal(e.e.learningDrawer.hidden,true);assert.equal(e.document.activeElement,e.e.learningResetToggle);
 e.e.learningKiroToggle.click();assert.equal(e.e.learningDrawerKiro.hidden,false);assert.equal(e.e.learningKiroScope.textContent,'Scope: slide 2, Predict.');e.e.learningKiroToggle.click();assert.equal(e.e.learningDrawer.hidden,true);assert.equal(e.document.activeElement,e.e.learningKiroToggle);
 // Escape closes an open drawer first and keeps Learning open.
 e.e.learningHintToggle.click();e.e.learningPanel.fire('keydown',{key:'Escape',stopPropagation(){}});assert.equal(e.e.learningDrawer.hidden,true);assert.equal(e.e.learningPanel.hidden,false);assert.equal(e.document.activeElement,e.e.learningHintToggle);
 assert.equal(e.requests.length,requests);assert.equal(e.e.source.value,source);assert.equal(e.builds.length,0);assert.equal(e.storage.size,0);
});
test('the shelf remaps the list: a DOS shelf offers the DOS lessons, and a Game Boy lesson is then refused',async()=>{
 const e=await ready();await openLearning(e);const gameboyIds=optionIds(e);
 // The Game Boy list opens on ghost-position, the Move goal, so the first visit to DOS carries that goal to dos-position (not the first DOS lesson).
 assert.equal(e.e.learningSelect.value,'ghost-position');
 await switchComputer(e,'dos');
 assert.equal(e.value('controller.current'),'dos');assert.equal(e.e.learningSelect.value,'dos-position');assert.ok(optionIds(e).includes('dos-position'));assert.ok(optionIds(e).includes('dos-banner'));assert.ok(!optionIds(e).some(id=>gameboyIds.includes(id)&&!/^project-/.test(id)),'no Game Boy challenge is offered');
 assert.doesNotMatch(e.e.learningProgress.textContent,/Paused/);
 // The banner text belongs to dos-banner, so it is chosen explicitly from the DOS list.
 select(e,'dos-banner');assert.equal(e.e.learningSelect.value,'dos-banner');assert.match(e.e.learningTo.textContent,/MY FIRST/);assert.doesNotMatch(e.e.learningProgress.textContent,/Paused/);
 select(e,'ghost-position');assert.equal(e.e.learningSelect.value,'dos-banner');assert.equal(e.value('controller.current'),'dos');
 assert.equal(e.builds.length,0);assert.equal(e.storage.size,0);
});
test('slide navigation only changes the view: unreached slides stay read-only and add no progress',async()=>{
 const e=await ready();await openLearning(e);await loadLegacy(e);const source=e.e.source.value,requests=e.requests.length;
 e.e.learningPrev.click();assert.equal(e.e.learningSlide0.hidden,false);assert.equal(e.e.learningSlide1.hidden,true);assert.equal(e.e.learningSlideTitle.textContent,'Step 1 of 6 · Load');assert.equal(e.e.learningSlideState.textContent,'Checked');
 assert.equal(e.e.learningPrev.disabled,true);assert.equal(e.document.activeElement,e.e.learningNext);assert.match(e.e.learningProgress.textContent,/Step 2 of 6/);
 for(let n=0;n<4;n++)e.e.learningNext.click();assert.equal(e.e.learningSlide4.hidden,false);assert.equal(e.e.learningSlideTitle.textContent,'Step 5 of 6 · Rebuild');assert.equal(e.e.learningSlideState.textContent,'Not reached yet');
 assert.equal(e.e.learningDots.children[4].attrs['data-state'],'upcoming');assert.equal(e.e.learningDots.children[1].attrs['data-state'],'current');
 assert.equal(e.e.learningAction.disabled,true);e.e.learningAction.click();assert.equal(e.value('learningWorkbench.snapshot().prediction'),null);assert.match(e.e.learningProgress.textContent,/Step 2 of 6/);
 assert.equal(e.e.learningInstruction.hidden,false);assert.match(e.e.learningInstruction.textContent,/Not reached yet\. Finish Predict first\./);
 e.e.learningNext.click();assert.equal(e.e.learningNext.disabled,true);assert.equal(e.e.learningSlideTitle.textContent,'Step 6 of 6 · Reflect');assert.equal(e.e.learningSlide5.hidden,false);
 for(let n=0;n<4;n++)e.e.learningPrev.click();assert.equal(e.e.learningSlide1.hidden,false);assert.equal(e.e.learningPrev.disabled,false);assert.equal(e.e.learningNext.disabled,false);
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
 const e=await ready();await openLearning(e);await switchComputer(e,'dos');
 e.e.learningTabChallenge.click();assert.equal(e.e.learningChallengeEmpty.hidden,false);assert.equal(e.value('controller.current'),'dos');
 e.e.learningBackToGuided.click();assert.equal(e.e.learningGuidedPane.hidden,false);assert.equal(e.e.learningChallengePane.hidden,true);assert.equal(e.document.activeElement,e.e.learningTabGuided);
 assert.equal(e.builds.length,0);
});
test('first-creation expected-result figure is labelled and three phases reflect the eight-step guide without invented verification',async()=>{
 const e=await ready();await openLearning(e);select(e,'project-gameboy-source');await flush();assert.equal(e.e.learningProjectTitle.textContent,'Explore Game Boy source');assert.equal(e.e.creationPhases.children.length,3);assert.equal(e.e.creationPhases.children[0].attrs['aria-current'],'step');assert.match(e.e.creationProgress.textContent,/Step 2 of 8/);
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
 const html=src('room.html');assert.doesNotMatch(html,/id="learningBrowse"/);assert.doesNotMatch(html,/id="learningOverflow"/);assert.doesNotMatch(html,/id="learningMore"/);assert.doesNotMatch(html,/id="learningPicker"/);assert.doesNotMatch(html,/<details id="learningBrowse"/);assert.doesNotMatch(html,/id="learningStepRail"/);assert.match(html,/<h2\b(?=[^>]*\bid="learningTitle")(?=[^>]*\btabindex="-1")[^>]*>/);
 assert.match(html,/<select id="learningSelect" aria-label="Lesson"/);assert.equal((html.match(/<select id="learningSelect"/g)||[]).length,1);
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
 assert.equal(e.e.learningSlide1.hidden,true);assert.equal(e.e.learningSlide2.hidden,false);assert.equal(e.e.learningPrediction.disabled,true);assert.equal(e.e.learningDots.children[2].attrs['data-state'],'current');assert.match(e.e.learningNotice.textContent,/Prediction recorded/);assert.equal(e.document.activeElement,e.e.learningAction);
 assert.equal(e.e.learningAction.textContent,'Run original example');
 // Confirmation now shows the Game Boy ghost-position runBaseline context (learning-catalog.mjs): the expected start only, not the rebuilt result.
 assert.equal(e.e.learningInstruction.hidden,false);assert.match(e.e.learningInstruction.textContent,/Baseline: the original source should put the ghost at screen \(72, 56\)\./);assert.doesNotMatch(e.e.learningInstruction.textContent,/\b88\b|16 pixels|\bright\b/i);
 assert.equal(e.builds.length,0);assert.equal(e.requests.length,requests);assert.equal(e.storage.size,0);assert.equal(e.e.source.value,source);
 assert.equal(e.value('learningWorkbench.snapshot().original'),null);
});

test('unconfirmed draft survives close and refresh, while lesson change and restart clear it',async()=>{
 const e=await ready();await openLearning(e);await loadLegacy(e);e.e.learningPrediction.value='2';e.e.learningPrediction.fire('change');
 e.e.learningClose.click();await openLearning(e);e.value('learningWorkbench.refresh()');
 assert.equal(e.e.learningPrediction.value,'2');assert.equal(e.value('learningWorkbench.snapshot().prediction'),null);
 e.e.learningResetToggle.click();assert.equal(e.e.learningDrawerReset.hidden,false);e.e.learningReset.click();assert.equal(e.e.learningDrawer.hidden,true);assert.equal(e.document.activeElement,e.e.learningResetToggle);assert.equal(e.e.learningPrediction.value,'');assert.equal(e.value('learningWorkbench.snapshot().prediction'),null);
 e.e.learningPrediction.value='1';e.e.learningPrediction.fire('change');select(e,'ghost-height');
 assert.equal(e.e.learningPrediction.value,'');select(e,'ghost-position');assert.equal(e.e.learningPrediction.value,'');
 await loadLegacy(e);
 e.e.learningPrediction.value='2';e.e.learningPrediction.fire('change');e.e.learningAction.click();
 e.e.learningClose.click();await openLearning(e);assert.equal(e.value('learningWorkbench.snapshot().prediction'),2);assert.match(e.e.learningProgress.textContent,/Step 3/);
 e.e.learningResetToggle.click();e.e.learningReset.click();assert.equal(e.value('learningWorkbench.snapshot().prediction'),null);assert.equal(e.e.learningPrediction.value,'');
});

test('prediction confirmation respects busy guards, rejects invalid choices and never records for another computer’s lesson',async()=>{
 const e=await ready();await openLearning(e);await loadLegacy(e);e.e.learningPrediction.focus();
 for(const value of ['-1','99','not-a-choice']){e.e.learningPrediction.value=value;e.e.learningPrediction.fire('change');e.e.learningAction.click();assert.equal(e.value('learningWorkbench.snapshot().prediction'),null);}
 e.e.learningPrediction.value='1';e.e.learningPrediction.fire('change');e.value('starting=true');e.value('learningWorkbench.refresh()');
 assert.equal(e.e.learningAction.disabled,true);e.e.learningAction.click();assert.equal(e.value('learningWorkbench.snapshot().prediction'),null);
 e.value('starting=false');e.value('learningWorkbench.refresh()');assert.equal(e.e.learningPrediction.value,'1');e.e.learningAction.click();assert.equal(e.value('learningWorkbench.snapshot().prediction'),1);
 // A lesson of another computer cannot be chosen from the list: the select snaps back and the recorded prediction is untouched.
 select(e,'dos-banner');assert.equal(e.e.learningSelect.value,'ghost-position');assert.equal(e.value('learningWorkbench.snapshot().prediction'),1);assert.equal(e.value('controller.current'),'gameboy');assert.doesNotMatch(e.e.learningProgress.textContent,/Paused/);
 // On the DOS shelf its own Move lesson (the carried goal) starts with no prediction, and the Game Boy answer is not carried over.
 await switchComputer(e,'dos');assert.equal(e.e.learningSelect.value,'dos-position');assert.equal(e.value('learningWorkbench.snapshot().prediction'),null);assert.equal(e.builds.length,0);
});

test('Learning panel markup carries no illustration or not-measured disclaimers; expected diagrams are plainly labelled',()=>{
 const html=src('room.html'),panel=html.slice(html.indexOf('<section id="learningPanel"'),html.indexOf('<section id="remixGuide"'));
 assert.ok(panel.length>1000);
 assert.doesNotMatch(panel,/not live OAM|emulator output|Illustration|NOT MEASURED|Not measured|not an automatic pixel check|not a grade|no grades/i);
 assert.doesNotMatch(panel,/<figcaption>/);
 assert.match(panel,/aria-label="Expected result"/);assert.match(panel,/Sample start: the ghost starts/);assert.match(panel,/Starting position:/);
 assert.match(panel,/I saw the change/);
});
test('source experiment card keeps its label intact and collapses alignment whitespace visually',()=>{
 const css=src('learning-studio.css');assert.match(css,/\.studio-change>div>span\{[^}]*white-space:nowrap;overflow-wrap:normal/);
 assert.match(css,/\.studio-change code\{white-space:normal;/);
});

// ---- Guided ghost position plot ----
const loadWorkbenchModule=()=>import(require('node:url').pathToFileURL(path.join(__dirname,'../src/learning-workbench.mjs')).href);
const lessonFor=id=>({id,machineId:'gameboy'});
const held=(lessonId,hash,screenX,screenY,fileId='file-1')=>({lessonId,fileId,epoch:1,binarySha256:hash,oamX:screenX+8,oamY:screenY+16,screenX,screenY});
const measure=(m,lessonId,original,edited,extra={})=>m.measuredPositions({lesson:lessonFor(lessonId),fileId:'file-1',originalHash:'orig',editedHash:'edit',currentEdited:true,positions:{original,edited},...extra});
test('plot markup uses a 160 x 144 top-left axis and keeps no diagonal or answer-bearing hardcoded drawing',()=>{
 const html=src('room.html');
 for(const n of [1,2,4]){
  const start=html.indexOf(`<figure id="learningGhost${n}"`),figure=html.slice(start,html.indexOf('</figure>',start));assert.ok(start>=0&&figure.length>200);
  assert.match(figure,/<rect x="0" y="0" width="160" height="144"/);assert.match(figure,/>x 160</);assert.match(figure,/>y 144</);
  assert.match(figure,new RegExp(`id="learningGhost${n}Now"[^>]*translate\\(72 56\\)`));
  assert.match(figure,new RegExp(`id="learningGhost${n}Caption"[^>]*>Starting position: x 72, y 56\\.<`));
  assert.doesNotMatch(figure,/after edit\?|lw-ghost-maybe|M40 22C64|translate\(104 38\)|translate\(16 12\)|\b88\b|16 pixels/i);
 }
 assert.match(html,/<details id="learningMeasuredRun"[^>]*hidden><summary>Raw OAM values<\/summary>/);assert.match(html,/<details id="learningMeasuredRebuild"[^>]*hidden><summary>Raw OAM values<\/summary>/);
});
test('before any measurement every plot shows only the start position, with no direction or target',async()=>{
 const m=await loadWorkbenchModule(),plots=m.positionPlots(),all=[plots.start,plots.run,plots.rebuild];
 for(const plot of all){assert.deepEqual(plot.now,{x:72,y:56});assert.equal(plot.before,null);assert.equal(plot.measured,false);assert.equal(plot.caption,'Starting position: x 72, y 56.');}
 assert.equal(m.rawPositionText({}),'');
});
test('X lesson: measured 72,56 to 88,56 plots before and after with direction, delta and separate raw OAM',async()=>{
 const m=await loadWorkbenchModule(),seen=measure(m,'ghost-position',held('ghost-position','orig',72,56),held('ghost-position','edit',88,56));
 assert.ok(seen.original&&seen.edited);
 const plots=m.positionPlots(seen);
 assert.deepEqual(plots.run,{before:null,now:{x:72,y:56},measured:true,caption:'Original run: x 72, y 56.'});
 assert.deepEqual(plots.rebuild.before,{x:72,y:56});assert.deepEqual(plots.rebuild.now,{x:88,y:56});assert.equal(plots.rebuild.measured,true);
 assert.equal(plots.rebuild.caption,'Right 16 px · (72, 56) → (88, 56) · Δx +16, Δy 0');
 assert.doesNotMatch(plots.rebuild.caption,/OAM/);
 assert.equal(m.rawPositionText(seen),'Original run: OAM X 80, Y 72\nChanged run: OAM X 96, Y 72\nScreen X = OAM X − 8; screen Y = OAM Y − 16.');
});
test('Y lesson: measured 72,56 to 72,72 is downward and not diagonal',async()=>{
 const m=await loadWorkbenchModule(),seen=measure(m,'ghost-height',held('ghost-height','orig',72,56),held('ghost-height','edit',72,72));
 const plot=m.positionPlots(seen).rebuild;
 assert.deepEqual(plot.before,{x:72,y:56});assert.deepEqual(plot.now,{x:72,y:72});
 assert.equal(plot.caption,'Down 16 px · (72, 56) → (72, 72) · Δx 0, Δy +16');
 assert.match(m.rawPositionText(seen),/Changed run: OAM X 80, Y 88/);
});
test('other measured offsets are reported as measured, including left, up, diagonal and no movement',async()=>{
 const m=await loadWorkbenchModule(),plot=(x,y,lesson='ghost-position')=>m.positionPlots(measure(m,lesson,held(lesson,'orig',72,56),held(lesson,'edit',x,y))).rebuild;
 assert.equal(plot(64,40).caption,'Left 8, up 16 px · (72, 56) → (64, 40) · Δx -8, Δy -16');
 assert.equal(plot(100,60).caption,'Right 28, down 4 px · (72, 56) → (100, 60) · Δx +28, Δy +4');
 const still=plot(72,56);assert.equal(still.before,null);assert.deepEqual(still.now,{x:72,y:56});assert.equal(still.measured,true);
 assert.equal(still.caption,'No movement · (72, 56) → (72, 56) · Δx 0, Δy 0');
 assert.deepEqual(plot(0,0).now,{x:0,y:0});assert.deepEqual(plot(152,136).now,{x:152,y:136});
});
test('an original-only or changed-only reading never claims a before/after move',async()=>{
 const m=await loadWorkbenchModule(),o=held('ghost-position','orig',72,56),e=held('ghost-position','edit',88,56);
 const onlyOriginal=m.positionPlots(measure(m,'ghost-position',o,null)).rebuild;
 assert.deepEqual(onlyOriginal,{before:null,now:{x:72,y:56},measured:true,caption:'Original run: x 72, y 56.'});
 const onlyEdited=m.positionPlots(measure(m,'ghost-position',null,e)).rebuild;
 assert.equal(onlyEdited.before,null);assert.equal(onlyEdited.caption,'Changed run: x 88, y 56.');assert.doesNotMatch(onlyEdited.caption,/Right|Δ/);
});
test('stale, foreign or incomplete readings cannot display as measured',async()=>{
 const m=await loadWorkbenchModule(),L='ghost-position',o=held(L,'orig',72,56),e=held(L,'edit',88,56),none={original:null,edited:null};
 // Build changed since the reading (hash mismatch) hides that reading only.
 assert.deepEqual(measure(m,L,o,e,{editedHash:'newer'}),{original:o,edited:null});
 assert.deepEqual(measure(m,L,o,e,{originalHash:'newer'}),{original:null,edited:e});
 assert.deepEqual(measure(m,L,o,e,{originalHash:undefined,editedHash:''}),none);
 // Edited source no longer matches the current build.
 assert.deepEqual(measure(m,L,o,e,{currentEdited:false}),{original:o,edited:null});
 // Different linked file, different lesson, wrong machine, missing file identity.
 assert.deepEqual(measure(m,L,o,e,{fileId:'file-2'}),none);
 assert.deepEqual(measure(m,L,o,e,{fileId:''}),none);assert.deepEqual(measure(m,L,o,e,{fileId:undefined}),none);
 assert.deepEqual(measure(m,'ghost-height',o,e),none);
 assert.deepEqual(measure(m,L,o,e,{wrongMachine:true}),none);
 assert.deepEqual(measure(m,'gameboy-files',held('gameboy-files','orig',72,56),held('gameboy-files','edit',88,56)),none);
 assert.deepEqual(m.measuredPositions({lesson:lessonFor(L),fileId:'file-1',originalHash:'orig',editedHash:'edit',currentEdited:true}),none);
 // Identical bytes: the edit changed nothing in the cartridge, so no changed run exists.
 assert.deepEqual(measure(m,L,o,held(L,'orig',72,56),{editedHash:'orig'}),{original:o,edited:null});
 // Impossible or inconsistent readings are dropped, never plotted.
 for(const bad of [{...e,oamX:7,screenX:-1},{...e,oamX:161,screenX:153},{...e,oamY:15,screenY:-1},{...e,oamY:153,screenY:137},{...e,screenX:90},{...e,screenY:1},{...e,oamX:96.5,screenX:88.5},{...e,oamX:'96'},{...e,oamY:NaN}])
  assert.deepEqual(measure(m,L,o,bad),{original:o,edited:null});
 assert.deepEqual(measure(m,L,{...o,oamX:null},e),{original:null,edited:e});
 // The plot and raw text helpers also refuse a reading handed to them directly.
 assert.equal(m.positionPlots({original:{...o,screenX:3},edited:null}).run.measured,false);
 assert.equal(m.rawPositionText({original:{...o,oamY:0}}),'');
});
test('learning panel draws the start plot for position lessons and no measured caption without readings',async()=>{
 const e=await ready();await openLearning(e);await loadLegacy(e);
 for(const n of [1,2,4]){
  assert.equal(e.document.getElementById(`learningGhost${n}`).hidden,false);
  assert.equal(e.document.getElementById(`learningGhost${n}Caption`).textContent,'Starting position: x 72, y 56.');
  assert.equal(e.document.getElementById(`learningGhost${n}Now`).attrs['data-measured'],'false');
  assert.equal(e.document.getElementById(`learningGhost${n}Now`).attrs.transform,'translate(72 56)');
  assert.equal(e.document.getElementById(`learningGhost${n}Before`).hidden,true);
 }
 assert.equal(e.e.learningMeasuredRun.hidden,true);assert.equal(e.e.learningMeasuredRebuild.hidden,true);
 assert.equal(e.e.learningMeasuredRebuildText.textContent,'');
 // The Rebuild plot is a sample start, not an expected result, until a reading exists.
 assert.equal(e.e.learningStartup4.hidden,false);assert.equal(e.e.learningStartup4.attrs['aria-label'],'Sample start');assert.equal(e.e.learningStartup4Label.textContent,'SAMPLE START');
 // Other Game Boy lessons never get the position plot.
 e.e.learningSelect.value='gameboy-files';e.e.learningSelect.fire('change');
 assert.equal(e.e.learningStartup4.hidden,true);for(const n of [1,2,4])assert.equal(e.document.getElementById(`learningGhost${n}`).hidden,true);
 e.e.learningSelect.value='ghost-height';e.e.learningSelect.fire('change');
 assert.equal(e.e.learningStartup4.hidden,false);assert.equal(e.e.learningStartup4.attrs['aria-label'],'Sample start');
});
test('Rebuild plot and raw OAM sit outside the Expected result group, which keeps only the code block',()=>{
 const html=src('room.html'),slide=html.slice(html.indexOf('<section id="learningSlide4"'),html.indexOf('<section id="learningSlide5"'));
 const startup=slide.indexOf('<div id="learningStartup4"'),expected=slide.indexOf('<div id="learningExpected"');
 assert.ok(startup>=0&&expected>startup);
 const startupGroup=slide.slice(startup,expected),expectedGroup=slide.slice(expected);
 assert.match(startupGroup,/aria-label="Sample start"/);assert.match(startupGroup,/id="learningGhost4"/);assert.match(startupGroup,/id="learningMeasuredRebuild"/);
 // The shared CSS class "lw-expected" is allowed; exclude only the Expected result label, id and copy.
 assert.doesNotMatch(startupGroup,/aria-label="Expected result"|id="learningExpected\w*"|>\s*Expected\b|\bExpected result\b/i);
 assert.match(expectedGroup,/aria-label="Expected result"/);assert.match(expectedGroup,/id="learningExpectedFrom"/);assert.match(expectedGroup,/id="learningExpectedTo"/);
 assert.doesNotMatch(expectedGroup.slice(0,expectedGroup.indexOf('id="learningBuildError"')),/learningGhost4|learningMeasuredRebuild/);
 const code=src('learning-workbench.mjs');assert.match(code,/'Measured startup':'Sample start'/);assert.match(code,/GUIDED_GHOST_SCOPE_LESSONS\.has\(lesson\.id\)/);
});

