'use strict';
// Actual room/workbench handlers, deterministic DOM and emulator doubles.
// Rendered browser checks are separate in test_first_success_browser.cjs.
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {ready,flush,edit,until}=require('./test_room_ui.cjs');
async function finishBuild(e){await flush();e.builds.at(-1).resolve({program:new Uint8Array([1,2,3]),diagnostics:[]});await until(()=>!e.value('starting'));return e.instances.at(-1);}
for(const mode of ['3d','initial-fallback','context-loss'])test(`${mode}: header builds once, preserves editing and opens the machine only on request`,async()=>{
 const e=await ready(false,mode==='initial-fallback'?{sceneFailure:'WebGL unavailable'}:{});
 if(mode==='context-loss')e.failScene(Error('WebGL context lost'));
 e.value('roomSurfaces={focused:"laptop",opens:0,refresh(){},releaseControls(){},focus(which){this.focused=which;this.opens++;}}');
 const source=e.e.source.value;e.e.source.setSelectionRange(3,8);e.e.source.scrollTop=240;e.e.source.focus();
 assert.equal(e.e.ideRunPanel.hidden,true);assert.equal(e.e.idePrimaryAction.textContent,'Build & run');assert.equal(e.e.idePrimaryAction.disabled,false);
 e.e.idePrimaryAction.click();e.e.idePrimaryAction.click();await flush();assert.equal(e.builds.length,1);assert.equal(e.e.idePrimaryAction.disabled,true);assert.equal(e.e.idePrimaryAction.textContent,'Preparing…');
 // An edit while a build runs remains authoritative and does not get replaced.
 edit(e,source+'\n; keep this edit');await finishBuild(e);
 assert.equal(e.e.idePrimaryAction.textContent,'View running screen');assert.equal(e.e.idePrimaryAction.disabled,false);
 assert.equal(e.value('roomSurfaces.focused'),'laptop');assert.equal(e.value('roomSurfaces.opens'),0);assert.equal(e.value('keyboard'),false);
 assert.equal(e.document.activeElement,e.e.source);assert.equal(e.e.source.selectionStart,3);assert.equal(e.e.source.selectionEnd,8);assert.equal(e.e.source.scrollTop,240);assert.equal(e.e.source.value,source+'\n; keep this edit');
 assert.match(e.e.ideRuntimeState.textContent,/previous source/);
 e.e.idePrimaryAction.click();assert.equal(e.value('roomSurfaces.focused'),'machine');assert.equal(e.value('roomSurfaces.opens'),1);assert.equal(e.value('keyboard'),false);assert.equal(e.builds.length,1);
});
test('completion preserves open Learning and does not invent first-frame or observation proof',async()=>{
 const e=await ready(false);e.e.learningToggle.click();await flush();assert.equal(e.e.learningPanel.hidden,false,'Learning opened');e.e.learningPrediction.focus();e.e.idePrimaryAction.click();await finishBuild(e);
 assert.equal(e.e.learningPanel.hidden,false);assert.equal(e.document.activeElement,e.e.learningPrediction);assert.equal(e.e.learningCompletion.hidden,true);assert.equal(e.e.learningObserved.checked,false);assert.equal(e.storage.size,0);
 assert.equal(e.e.idePrimaryAction.textContent,'View running screen');
});
test('paused, stopped, failed, cancelled and unsupported states never offer a stale running screen',async()=>{
 const e=await ready(false);e.e.idePrimaryAction.click();await finishBuild(e);
 e.e.pauseBtn.click();assert.equal(e.e.idePrimaryAction.textContent,'View paused screen');
 e.e.stopBtn.click();await flush();assert.equal(e.e.idePrimaryAction.textContent,'Build & run');
 e.e.idePrimaryAction.click();await flush();e.builds.at(-1).reject(Error('line 1: invalid opcode'));await until(()=>!e.value('starting'));
 assert.equal(e.e.idePrimaryAction.textContent,'Build & run');assert.equal(e.e.ideOutput.hidden,false);assert.match(e.e.diagnostics.textContent,/invalid opcode/);
 e.e.idePrimaryAction.click();await flush();e.e.stopBtn.click();await flush();assert.equal(e.e.idePrimaryAction.textContent,'Build & run');assert.equal(e.e.idePrimaryAction.disabled,false);
 e.machine('c64').click();await flush();assert.equal(e.e.idePrimaryAction.textContent,'Not in this build');assert.equal(e.e.idePrimaryAction.disabled,true);assert.match(e.e.screenRole.textContent,/NOT IN THIS BUILD/);
 const count=e.builds.length;e.e.idePrimaryAction.click();assert.equal(e.builds.length,count);
});
test('primary action is a named native header button with runtime context and compact styling',()=>{
 const html=fs.readFileSync(path.join(__dirname,'../src/room.html'),'utf8');
 const header=html.match(/<header class="surface-chrome ide-titlebar">[\s\S]*?<\/header>/)[0];
 assert.match(header,/<button id="idePrimaryAction" class="primary" aria-describedby="ideRuntimeState"/);
 assert.match(header,/Build &amp; run<\/button>/);assert.match(header,/id="ideCommandsToggle" aria-label="Search files and commands"/);assert.equal((html.match(/id="idePrimaryAction"/g)||[]).length,1);
 const css=fs.readFileSync(path.join(__dirname,'../src/clean-workbench.css'),'utf8');assert.match(css,/ide-titlebar #idePrimaryAction\{min-width:0;min-height:44px/);assert.match(css,/@media\(forced-colors:active\).*#idePrimaryAction/);assert.match(css,/ide-titlebar\{[^}]*position:sticky;top:0;z-index:5/);assert.match(css,/ide-compact\{scroll-padding-top:56px\}/);
});
