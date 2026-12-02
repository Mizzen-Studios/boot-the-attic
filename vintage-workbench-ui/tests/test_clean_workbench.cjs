'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {ready,flush}=require('./test_room_ui.cjs');
const read=name=>fs.readFileSync(path.join(__dirname,'../src',name),'utf8');
const GAMEBOY_PROJECT='Explore Game Boy source';
// Project lessons live in Learning's existing chooser. Open Learning if closed, wait for the lazy module, open the picker,
// then choose the rendered learningProjectCards child whose <strong> holds the title.
async function chooseProject(e,title){
 if(e.e.learningPanel.hidden){e.e.learningToggle.click();await flush();}
 assert.equal(e.e.learningPanel.hidden,false);
 if(e.e.learningBrowse.hidden)e.e.learningPicker.click();
 assert.equal(e.e.learningBrowse.hidden,false);
 const card=e.e.learningProjectCards.children.find(child=>child.children.some(part=>part.tagName==='STRONG'&&part.textContent===title));
 assert.ok(card,'rendered project card '+title);card.click();
 assert.equal(e.e.learningProjectView.hidden,false);
}
test('no Code/Focus button or action rail remains; real room alternatives sit in a named native dialog',()=>{
 const html=read('room.html');assert.ok(!/id="(?:ideSourceJump|ideGroupSwitch)"/.test(html));assert.ok(!html.includes('class="view-tools"'));const dialog=html.match(/<dialog id="roomControlsDialog"[\s\S]*?<\/dialog>/)[0];for(const id of ['editorOpen','playOpen','physicalOpen','gameboyTools','readableView','deskReturn','viewBtn','disksOpen','roomDetails','lampEffect','licencesLink'])assert.ok(dialog.includes('id="'+id+'"'),id);assert.match(dialog,/aria-labelledby="roomControlsTitle"/);assert.match(html,/id="skipRoomControls"/);
});
test('Room opens, releases input, and Close or Escape restores visible discovery without changing source',async()=>{
 const e=await ready(false),source=e.e.source.value;e.e.roomControlsOpen.click();assert.equal(e.e.roomControlsDialog.open,true);assert.equal(e.e.roomControlsOpen.attrs['aria-expanded'],'true');assert.equal(e.document.activeElement,e.e.roomControlsClose);e.e.roomControlsClose.click();assert.equal(e.e.roomControlsDialog.open,false);assert.equal(e.document.activeElement,e.e.roomControlsOpen);e.e.skipRoomControls.fire('click');e.e.roomControlsDialog.fire('cancel',{stopPropagation(){}});assert.equal(e.e.roomControlsDialog.open,false);assert.equal(e.e.source.value,source);assert.equal(e.document.activeElement,e.e.roomControlsOpen);
});
test('Room actions close their modal before opening projects or focusing machine selection',async()=>{
 const e=await ready(false);e.e.roomControlsOpen.click();e.e.disksOpen.click();assert.equal(e.e.roomControlsDialog.open,false);assert.equal(e.e.diskDialog.open,true);e.e.diskDialog.close();e.e.roomControlsOpen.click();e.e.roomMachines.click();assert.equal(e.e.roomControlsDialog.open,false);assert.equal(e.document.activeElement,e.e.machineSelector);e.e.skipMachines.fire('click');assert.equal(e.document.activeElement,e.e.machineSelector);
});
test('Room decoration actions remain in-menu and operate actual scene state',async()=>{
 const e=await ready(false);const calls=[];e.scene.triggerDecoration=id=>{calls.push(id);e.emitDecoration({id,active:false,message:'Room lights off.'});};e.e.roomControlsOpen.click();e.e.lampEffect.click();assert.equal(e.e.roomControlsDialog.open,true);assert.deepEqual(calls,['lamp']);assert.equal(e.e.lampEffect.attrs['aria-pressed'],'false');assert.equal(e.e.source.value,'example source');
});
test('Room closes to the visible full-window control instead of the hidden canvas opener',async()=>{
 const e=await ready(false);e.document.body.classList.add('ide-full-window');e.e.roomControlsOpen.click();e.e.roomControlsClose.click();assert.equal(e.document.activeElement,e.e.ideFullscreen);
});
test('Question-mark help applies only to room focus, never editor typing or composition',async()=>{
 const e=await ready(false);e.document.fire('keydown',{key:'?',target:e.e.source});assert.equal(e.e.roomControlsDialog.open,false);e.document.fire('keydown',{key:'?',target:e.e.viewport,isComposing:true});assert.equal(e.e.roomControlsDialog.open,false);e.value('keyboard=true');e.document.fire('keydown',{key:'?',target:e.e.viewport});assert.equal(e.e.roomControlsDialog.open,false);e.value('keyboard=false');e.document.fire('keydown',{key:'?',target:e.e.viewport});assert.equal(e.e.roomControlsDialog.open,true);
});
test('split icon names real Split/Unsplit state and compact stacks have no hidden Focus-only editor',async()=>{
 const e=await ready(false);assert.equal(e.e.ideSplit.attrs['aria-label'],'Split editor');e.e.ideSplit.click();assert.equal(e.e.ideSplit.attrs['aria-label'],'Unsplit editors');assert.equal(e.e.ideSplitLabel.textContent,'Unsplit editors');assert.equal(e.e.ideSecondaryGroup.hidden,false);e.e.ideSplit.click();assert.equal(e.e.ideSplit.attrs['aria-label'],'Split editor');assert.equal(e.e.ideSecondaryGroup.hidden,true);const css=read('workspace-workbench.css')+read('clean-workbench.css');assert.ok(!/secondary-active[^}]*#idePrimaryGroup\{display:none/.test(css));assert.match(css,/ide-compact\.has-secondary \.ide-editor-groups\{display:flex;flex-direction:column/);assert.match(css,/\.ide-primary-label/);
});
test('command picker retains room/full-window navigation after redundant canvas buttons are removed',async()=>{
 const e=await ready(false);e.e.ideCommandsToggle.click();e.e.ideModeCommands.click();e.e.ideCommandQuery.value='room controls';e.e.ideCommandQuery.fire('input');assert.equal(e.e.ideCommandList.children.length,1);e.e.ideCommandList.children[0].click();assert.equal(e.e.roomControlsDialog.open,true);e.e.roomControlsClose.click();e.e.ideCommandsToggle.click();e.e.ideModeCommands.click();e.e.ideCommandQuery.value='restore editor window';e.e.ideCommandQuery.fire('input');assert.equal(e.e.ideCommandList.children.length,1);const html=read('room.html');assert.match(html,/id="ideFullscreen"[^>]*aria-label="Full workspace"/);assert.match(read('clean-workbench.css'),/body\.immersive-room\.ide-full-window #workbenchScreen\{position:fixed!important;inset:0!important/);
});
test('scene failure retains Room menu, real editor/project save and native machine selector',async()=>{
 const e=await ready(false,{sceneFailure:'WebGL blocked'});assert.equal(e.e.webglFallback.hidden,false);e.e.roomControlsOpen.click();e.e.roomMachines.click();assert.equal(e.document.activeElement,e.e.machineSelector);e.e.saveBtn.click();await flush();assert.match(e.e.ideSaveState.textContent,/Saved/);assert.equal(e.e.source.value,'example source');
});
test('narrowing full-window Search or Run preserves the focused visible sidebar instead of stranding its input',async()=>{
 const e=await ready(false);e.e.ideExplorer.append(e.e.ideFindText,e.e.ideEntryFile);e.e.ideFindToggle.click();e.value('modernWorkbench.setCompact(true)');assert.equal(e.e.workbenchScreen.classList.contains('files-peek'),true);assert.equal(e.document.activeElement,e.e.ideFindText);e.value('modernWorkbench.setCompact(false)');e.e.ideRunToggle.click();e.value('modernWorkbench.setCompact(true)');assert.equal(e.e.workbenchScreen.classList.contains('files-peek'),true);assert.equal(e.document.activeElement,e.e.ideEntryFile);
});
test('narrowing a focused Search or Run sidebar dismisses previously docked support before compact stacking',async()=>{
 // The Game Boy lesson is a project in Learning's existing chooser: open Learning, open the picker, then choose its rendered card.
 const openers={
  kiroToggle:async e=>{e.e.kiroToggle.click();assert.equal(e.e.kiroPanel.hidden,false);},
  learningGuided:async e=>{e.e.learningToggle.click();await flush();assert.equal(e.e.learningPanel.hidden,false);assert.equal(e.e.creationGuide.hidden,true);},
  learningProject:async e=>{await chooseProject(e,GAMEBOY_PROJECT);assert.equal(e.e.learningPanel.hidden,false);assert.equal(e.e.creationGuide.hidden,false);},
 };
 for(const support of Object.keys(openers))for(const pane of ['ideFindToggle','ideRunToggle']){const e=await ready(false);e.e.ideExplorer.append(e.e.ideFindText,e.e.ideEntryFile);e.value('modernWorkbench.setCompact(false)');await openers[support](e);e.e[pane].click();e.value('modernWorkbench.setCompact(true)');assert.equal(e.e.workbenchScreen.classList.contains('files-peek'),true);assert.equal(e.e.kiroPanel.hidden,true);assert.equal(e.e.learningPanel.hidden,true);assert.equal(e.e.creationGuide.hidden,true);assert.equal(e.document.activeElement,pane==='ideFindToggle'?e.e.ideFindText:e.e.ideEntryFile);}
 assert.match(read('clean-workbench.css'),/ide-compact\.has-secondary \.ide-editor-stack\{height:240px;flex:1;min-width:0\}/);
});
