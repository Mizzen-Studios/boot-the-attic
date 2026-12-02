'use strict';
// Actual UI/model/storage modules with a deterministic IndexedDB protocol double.
// Deferred returned snapshots model late UI results, not browser isolation.
// Native disk stores are doubles; getter-denial coverage is only the new
// document persistence route, not an actual full-app/native-store boot claim.
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {environment,respond,flush,edit,until}=require('./test_room_ui.cjs');
const LEARNING='second-life.learning.v1',PROJECTS='second-life.project-disks.v1';
const source=fs.readFileSync(path.join(__dirname,'../src/examples/ghost-garden.asm'),'utf8'),variant=source.replace('DEF START_X           EQU 80','DEF START_X           EQU 96');
const deferred=()=>{let resolve;const promise=new Promise(r=>resolve=r);return {promise,resolve};};
function reads(){
 const control={hold:0,pending:[],count:0,store:null};
 control.factory=actual=>options=>{const store=actual(options);control.store=store;return {...store,async read(){control.count++;const snapshot=await store.read();if(!control.hold)return snapshot;control.hold--;const gate=deferred();control.pending.push({snapshot,release:()=>gate.resolve(snapshot)});return gate.promise;}};};return control;
}
async function ready(options){const e=environment(options);respond(e.requests[0],source);await flush();return e;}
async function complete(e){
 e.e.learningToggle.click();await until(()=>e.value('learningWorkbench.snapshot()')!==undefined&&e.e.learningPanel.hidden===false);await flush();
 // First open picks a default lesson; this fixture's source belongs to ghost-position.
 e.e.learningSelect.value='ghost-position';e.e.learningSelect.fire('change');assert.equal(e.value('learningWorkbench.snapshot().lesson.id'),'ghost-position');
 e.e.learningLoad.click();respond(e.requests.at(-1),source);await flush();
 e.e.learningPrediction.value='0';e.e.learningPrediction.fire('change');e.e.learningAction.click();
 for(const n of [1,2]){if(n===2)edit(e,variant);const count=e.builds.length;e.e.learningAction.click();await until(()=>e.builds.length>count);e.builds.at(-1).resolve({program:new Uint8Array(32768).fill(n),diagnostics:[],compilerVersion:'fixture'});await until(()=>!e.value('starting'));e.instances.at(-1).frame({width:160,height:144});await flush();}
 e.e.learningAction.click();e.e.learningObserved.checked=true;e.e.learningObserved.fire('change');e.e.learningAnswer.value='1';e.e.learningAnswer.fire('change');assert.equal(e.e.learningCompletion.hidden,false);
}
async function savedRoom(options){const e=await ready(options);e.value("controller.edit({name:'Garden'})");await e.value('saveProject()');await flush();return e;}
function loadButton(e){return e.e.diskList.children[0].children[1];}

test('a learning read returning after committed Save cannot erase saved marks',async()=>{
 const r=reads(),e=await ready({learningStorageFactory:r.factory});r.hold=1;await complete(e);await until(()=>r.pending.length===1);
 assert.equal(e.e.learningSaved.attrs['aria-busy'],'true');e.e.learningSaveProgress.click();await flush();assert.equal(e.authority(LEARNING).records.length,1);assert.match(e.e.learningSaved.textContent,/Saved in this browser/);
 r.pending[0].release();await flush();assert.match(e.e.learningSaved.textContent,/Saved in this browser/);assert.match(e.e.learningPathSummary.textContent,/1 of 6 complete/);
});

test('a learning read returning after committed Clear cannot resurrect saved marks',async()=>{
 const r=reads(),e=await ready({learningStorageFactory:r.factory});await complete(e);e.e.learningSaveProgress.click();await flush();
 e.e.learningClose.click();r.hold=1;e.e.learningToggle.click();await until(()=>r.pending.length===1);
 e.e.learningClearProgress.click();await flush();assert.equal(e.authority(LEARNING).records.length,0);assert.equal(e.e.learningSaved.hidden,true);assert.equal(e.e.learningSaved.textContent,'');
 r.pending[0].release();await flush();assert.equal(e.e.learningSaved.hidden,true);assert.equal(e.e.learningSaved.textContent,'');assert.match(e.e.learningPathSummary.textContent,/0 of 6 complete/);
});

test('closing or reopening Learning cancels pending unconfirmed Clear and never opens a late confirmation',async()=>{
 const r=reads(),e=await ready({learningStorageFactory:r.factory});e.e.learningToggle.click();await until(()=>e.value('learningWorkbench.snapshot()')!==undefined);await flush();let confirms=0;e.setConfirmHandler(()=>{confirms++;return true;});
 r.hold=1;e.e.learningClearProgress.click();await until(()=>r.pending.length===1);assert.equal(e.e.learningClearProgress.disabled,true);
 e.e.learningSaveProgress.click();e.e.learningClearProgress.click();assert.equal(r.count,2);
 e.e.learningClose.click();e.e.learningToggle.click();r.pending[0].release();await flush();assert.equal(confirms,0);assert.equal(e.authority(LEARNING).records.length,0);assert.equal(e.e.learningClearProgress.disabled,false);assert.match(e.e.learningNotice.textContent,/cancelled before confirmation/);
});

test('a late closed-panel read cannot reopen Learning or steal focus',async()=>{
 const r=reads(),e=await ready({learningStorageFactory:r.factory});r.hold=1;e.e.learningToggle.click();await until(()=>r.pending.length===1);e.e.learningClose.click();const focused=e.document.activeElement;
 r.pending[0].release();await flush();assert.equal(e.e.learningPanel.hidden,true);assert.equal(e.document.activeElement,focused);
});

test('Clear reports a retained migration copy before confirmation and after commit',async()=>{
 const e=await ready();e.storage.set(LEARNING,JSON.stringify({version:1,records:[]}));e.e.learningToggle.click();await until(()=>e.value('learningWorkbench.snapshot()')!==undefined);await flush();const original=e.storage.get(LEARNING);let prompt='';e.setConfirmHandler(text=>{prompt=text;return true;});
 e.e.learningClearProgress.click();await flush();assert.match(prompt,/recovery backup.*will remain/);assert.match(e.e.learningNotice.textContent,/Current saved.*cleared/);assert.equal(e.e.learningRecovery.hidden,false);assert.match(e.e.learningRecoveryText.textContent,/does not erase that backup/);assert.equal(e.storage.get(LEARNING),original);assert.equal(e.authority(LEARNING).records.length,0);
});

test('learning commit abort never claims saved and preserves current source, evidence and export',async()=>{
 const e=await ready();await complete(e);let pending;e.indexedDB.beforeCommit=tx=>{pending=tx;return false;};e.e.learningSaveProgress.click();await until(()=>pending);
 assert.doesNotMatch(e.e.learningNotice.textContent,/Completion saved/);pending.abort();await flush();assert.match(e.e.learningNotice.textContent,/not saved/);assert.equal(e.authority(LEARNING).records.length,0);assert.equal(e.e.source.value,variant);assert.equal(e.e.learningCompletion.hidden,false);
 e.e.learningExportProject.click();assert.equal(e.document.downloads.at(-1).parentNode,null);assert.match(e.document.downloads.at(-1).download,/\.json$/);assert.equal(e.instances.at(-1).status.state,'running');
});

test('project list closes immediately and late reads cannot reopen or populate it',async()=>{
 const r=reads(),e=await savedRoom({projectStorageFactory:r.factory});r.hold=1;e.e.disksOpen.click();assert.equal(e.e.diskDialog.open,true);assert.equal(e.e.diskList.attrs['aria-busy'],'true');await until(()=>r.pending.length===1);
 e.e.diskDialog.close();const focus=e.document.activeElement;r.pending[0].release();await flush();assert.equal(e.e.diskDialog.open,false);assert.equal(e.e.diskList.attrs['aria-busy'],'false');assert.equal(e.document.activeElement,focus);assert.equal(e.e.diskList.children[0].children.length,0);
});

test('reopening a project list supersedes an older snapshot without granting save baseline',async()=>{
 const r=reads(),e=await savedRoom({projectStorageFactory:r.factory});r.hold=1;e.e.disksOpen.click();await until(()=>r.pending.length===1);e.e.diskDialog.close();
 e.value("controller.edit({name:'Second',source:'second source'})");await e.value('saveProject()');e.e.disksOpen.click();await flush();assert.equal(e.e.diskList.children.length,2);
 r.pending[0].release();await flush();assert.equal(e.e.diskList.children.length,2);assert.equal(e.e.diskDialog.open,true);
});

test('late saved-label read cannot roll back a newer committed source snapshot',async()=>{
 const r=reads(),e=await savedRoom({projectStorageFactory:r.factory});r.hold=1;const pending=e.value('readDisks()');await until(()=>r.pending.length===1);
 edit(e,'newer source');await e.value('saveProject()');assert.match(e.e.ideSaveState.textContent,/Saved in this browser/);r.pending[0].release();await pending;await flush();assert.match(e.e.ideSaveState.textContent,/Saved in this browser/);assert.equal(e.authority(PROJECTS)[0].source,'newer source');
});

for(const change of ['close','edit','save'])test(`pending explicit Load cancels on ${change}, rejects duplicates and preserves editing`,async()=>{
 const r=reads(),e=await savedRoom({projectStorageFactory:r.factory});e.e.disksOpen.click();await flush();r.hold=1;const button=loadButton(e),before=r.count;button.click();await until(()=>r.pending.length===1);button.click();await flush();assert.equal(r.count,before+1);assert.equal(button.disabled,true);
 if(change==='close')e.e.diskDialog.close();
 if(change==='edit')edit(e,'new unsaved edit');
 if(change==='save'){edit(e,'new saved edit');await e.value('saveProject()');}
 r.pending[0].release();await flush();assert.equal(e.e.source.value,change==='close'?source:change==='edit'?'new unsaved edit':'new saved edit');assert.equal(e.e.diskDialog.open,change!=='close');assert.equal(e.value('projectLoadBusy'),false);
 if(change==='edit')assert.match(e.e.diskError.textContent,/Load cancelled/);
});

test('Load re-reads the slot instead of using the old listing snapshot',async()=>{
 const e=await savedRoom();e.e.disksOpen.click();await flush();
 const latest={...e.value('controller.project'),source:'new from another tab'};e.ctx.latest=latest;
 await e.value('createProjectStorage({storage:localStorage}).save({...latest,name:"Separate"})');
 // Change the same slot through a genuine explicit baseline on a second connection.
 await e.value('(async()=>{const other=createProjectStorage({storage:localStorage});const prior=(await other.read()).find(p=>p.name==="Garden");other.rememberLoaded(prior);await other.save({...prior,source:"latest Garden"});})()');
 loadButton(e).click();await flush();assert.equal(e.e.source.value,'latest Garden');assert.equal(e.e.diskDialog.open,false);edit(e,'edit after explicit Load');await e.value('saveProject()');assert.equal(e.authority(PROJECTS).find(p=>p.name==='Garden').source,'edit after explicit Load');
});

test('new document persistence defers denied IndexedDB getter, preserving editor/export/runtime wiring with native-disk doubles',async()=>{
 const e=await ready({indexedDBAccessError:'privacy denied'});edit(e,'keep editable source');e.e.saveBtn.click();await flush();assert.match(e.e.status.textContent,/unavailable|refused access/);assert.equal(e.value('controller.dirty'),true);
 e.e.learningToggle.click();await until(()=>e.value('learningWorkbench.snapshot()')!==undefined);await flush();assert.equal(e.e.learningRecovery.hidden,false);assert.match(e.e.learningRecoveryText.textContent,/could not be read/);e.e.learningClose.click();e.e.disksOpen.click();await flush();assert.match(e.e.diskError.textContent,/unavailable|refused access/);e.e.diskDialog.close();
 e.e.exportBtn.click();assert.equal(e.document.downloads.at(-1).parentNode,null);assert.match(e.document.downloads.at(-1).download,/\.json$/);e.e.startBtn.click();e.builds[0].resolve({program:new Uint8Array(32768),diagnostics:[]});await until(()=>!e.value('starting'));assert.equal(e.instances.at(-1).status.state,'running');assert.equal(e.e.source.value,'keep editable source');
});

test('focus refresh reveals current IDB state and old-client recovery warning without replacing source',async()=>{
 const e=await savedRoom();e.e.learningToggle.click();await until(()=>e.value('learningWorkbench.snapshot()')!==undefined);await flush();e.storage.set(PROJECTS,'old-client bytes');e.storage.set(LEARNING,'old-client progress');e.window.fire('focus');await flush();assert.equal(e.e.source.value,source);assert.equal(e.e.learningRecovery.hidden,false);assert.match(e.e.learningRecoveryText.textContent,/Older-version storage changed/);
 e.e.disksOpen.click();await flush();assert.match(e.e.diskError.textContent,/Older-version storage changed/);assert.match(e.e.diskError.textContent,/Saves are blocked/);assert.equal(e.storage.get(PROJECTS),'old-client bytes');
});

for(const domain of ['project','learning'])test(`${domain} recovery export precedes explicit acknowledgment and preserves all payloads`,async()=>{
 const e=await savedRoom();e.e.learningToggle.click();await until(()=>e.value('learningWorkbench.snapshot()')!==undefined);await flush();const key=domain==='project'?PROJECTS:LEARNING,ids=domain==='project'?['projectRecoveryExport','projectRecoveryAccept']:['learningRecoveryExport','learningRecoveryAccept'];
 const original=e.authority(key),raw='old-client bytes to preserve';e.storage.set(key,raw);
 if(domain==='project'){e.e.disksOpen.click();await flush();}else{e.window.fire('focus');await flush();}
 const exp=e.e[ids[0]],accept=e.e[ids[1]];assert.equal(exp.hidden,false);assert.equal(accept.hidden,false);assert.equal(accept.disabled,true);
 let confirms=0;e.setConfirmHandler(text=>{confirms++;assert.match(text,/ignore these older-version edits/);assert.match(text,/nothing is imported or deleted/);return true;});
 accept.click();await flush();assert.equal(confirms,0);
 exp.click();await flush();assert.equal(e.document.downloads.at(-1).parentNode,null);assert.match(e.document.downloads.at(-1).download,/recovery\.json$/);assert.equal(accept.disabled,false);
 accept.click();await flush();assert.equal(confirms,1);assert.deepEqual(e.authority(key),original);assert.equal(e.storage.get(key),raw);assert.equal(accept.hidden,true);assert.equal(e.e.source.value,source);
 const record=e.indexedDB.document(key);assert.equal(record.acceptedLegacyRaw,raw);assert.equal(record.legacyRaw,null);
});

for(const domain of ['project','learning'])test(`${domain} recovery rejects changed bytes after export and again during confirmation`,async()=>{
 const e=await savedRoom();e.e.learningToggle.click();await until(()=>e.value('learningWorkbench.snapshot()')!==undefined);await flush();const key=domain==='project'?PROJECTS:LEARNING,prefix=domain==='project'?'project':'learning';e.storage.set(key,'older 1');
 const open=async()=>{if(domain==='project')e.e.disksOpen.click();else e.window.fire('focus');await flush();};await open();
 const exp=e.e[prefix+'RecoveryExport'],accept=e.e[prefix+'RecoveryAccept'];exp.click();await flush();e.storage.set(key,'older 2');let confirms=0;e.setConfirmHandler(()=>{confirms++;return true;});accept.click();await flush();assert.equal(confirms,0);assert.equal(accept.disabled,true);assert.equal(e.indexedDB.document(key).acceptedLegacyRaw,null);
 exp.click();await flush();e.setConfirmHandler(()=>{confirms++;e.storage.set(key,'older 3');return true;});accept.click();await flush();assert.equal(confirms,1);assert.equal(e.indexedDB.document(key).acceptedLegacyRaw,null);assert.equal(e.storage.get(key),'older 3');
 assert.match(domain==='project'?e.e.diskError.textContent:e.e.learningNotice.textContent,/Recovery was not completed/);
});

test('recovery acknowledgment does not grant a project baseline from browsing or export',async()=>{
 const e=await savedRoom();await e.value('(async()=>{const other=createProjectStorage({storage:localStorage});const prior=(await other.read())[0];other.rememberLoaded(prior);await other.save({...prior,source:"newer saved by other tab"});})()');
 e.storage.set(PROJECTS,'older legacy');e.e.disksOpen.click();await flush();e.e.projectRecoveryExport.click();await flush();e.e.projectRecoveryAccept.click();await flush();e.e.diskDialog.close();edit(e,'my stale edit');await e.value('saveProject()');assert.match(e.e.status.textContent,/changed in another tab/);assert.equal(e.authority(PROJECTS)[0].source,'newer saved by other tab');assert.equal(e.value('controller.dirty'),true);
});

for(const domain of ['project','learning'])test(`${domain} corrupt legacy export is available but acknowledgment cannot initialize over it`,async()=>{
 const e=await ready();const key=domain==='project'?PROJECTS:LEARNING,prefix=domain==='project'?'project':'learning';e.storage.set(key,'{not valid JSON');
 if(domain==='project')e.e.disksOpen.click();else{e.e.learningToggle.click();await until(()=>e.value('learningWorkbench.snapshot()')!==undefined);}await flush();assert.equal(e.e[prefix+'RecoveryExport'].hidden,false);e.e[prefix+'RecoveryExport'].click();await flush();assert.equal(e.document.downloads.at(-1).parentNode,null);assert.match(e.document.downloads.at(-1).download,/recovery\.json$/);assert.equal(e.e[prefix+'RecoveryAccept'].disabled,true);e.e[prefix+'RecoveryAccept'].click();await flush();assert.equal(e.authority(key),undefined);assert.equal(e.storage.get(key),'{not valid JSON');
});

test('safe room capability acquisition uses real unchanged Atari disk constructor under denied getter',async()=>{
 const {createAtari800DiskStore}=await import('../src/emulators/atari800-disk-store.mjs');let seen;
 const e=await ready({indexedDBAccessError:'privacy denied',atariStorageFactory:options=>{seen=options;return createAtari800DiskStore(options);}});
 assert.equal(seen.indexedDB,null);await assert.rejects(e.value('atariDiskStore.list()'),/unavailable|IndexedDB/);
 edit(e,'native source remains editable');e.e.exportBtn.click();assert.equal(e.document.downloads.at(-1).parentNode,null);assert.match(e.document.downloads.at(-1).download,/\.json$/);e.e.startBtn.click();e.builds[0].resolve({program:new Uint8Array(32768),diagnostics:[]});await until(()=>!e.value('starting'));assert.equal(e.instances[0].status.state,'running');assert.equal(e.e.source.value,'native source remains editable');
});

for(const domain of ['project','learning'])test(`${domain} closing during recovery read cancels download and confirmation, without reopening`,async()=>{
 const gate=deferred();let hold=false,pending=false;
 const factory=actual=>options=>{const own=actual(options);return {...own,async readRecovery(){const result=await own.readRecovery();if(hold){pending=true;await gate.promise;}return result;}};};
 const e=await savedRoom({[domain==='project'?'projectStorageFactory':'learningStorageFactory']:factory});e.e.learningToggle.click();await until(()=>e.value('learningWorkbench.snapshot()')!==undefined);await flush();const key=domain==='project'?PROJECTS:LEARNING,prefix=domain==='project'?'project':'learning';e.storage.set(key,'older');
 if(domain==='project')e.e.disksOpen.click();else e.window.fire('focus');await flush();let confirms=0;e.setConfirmHandler(()=>{confirms++;return true;});const downloads=e.document.downloads?.length??0;
 hold=true;e.e[prefix+'RecoveryExport'].click();await until(()=>pending);e.e[prefix+'RecoveryExport'].click();e.e[prefix+'RecoveryAccept'].click();if(domain==='project')e.e.diskDialog.close();else e.e.learningClose.click();gate.resolve();await flush();
 assert.equal(e.document.downloads?.length??0,downloads);assert.equal(confirms,0);assert.equal(domain==='project'?e.e.diskDialog.open:!e.e.learningPanel.hidden,false);assert.equal(e.indexedDB.document(key).acceptedLegacyRaw,null);
});

for(const domain of ['project','learning'])test(`${domain} recovery acknowledgment awaits commit; abort preserves token, payload and recovery bytes`,async()=>{
 const e=await savedRoom();e.e.learningToggle.click();await until(()=>e.value('learningWorkbench.snapshot()')!==undefined);await flush();const key=domain==='project'?PROJECTS:LEARNING,prefix=domain==='project'?'project':'learning';e.storage.set(key,'older');
 if(domain==='project')e.e.disksOpen.click();else e.window.fire('focus');await flush();e.e[prefix+'RecoveryExport'].click();await flush();let pending;
 e.setConfirmHandler(()=>{e.indexedDB.beforeCommit=tx=>{pending=tx;return false;};return true;});e.e[prefix+'RecoveryAccept'].click();await until(()=>pending);const count=e.indexedDB.log.length;
 e.e[prefix+'RecoveryAccept'].click();e.e[prefix+'RecoveryExport'].click();if(domain==='learning'){e.e.learningClearProgress.click();e.e.learningSaveProgress.click();}else e.e.saveBtn.click();await flush();assert.equal(e.indexedDB.log.length,count);
 assert.equal(e.indexedDB.document(key).acceptedLegacyRaw,null);pending.abort();await flush();assert.equal(e.indexedDB.document(key).acceptedLegacyRaw,null);assert.equal(e.storage.get(key),'older');assert.equal(e.e[prefix+'RecoveryAccept'].disabled,false);assert.match(domain==='project'?e.e.diskError.textContent:e.e.learningNotice.textContent,/Recovery was not completed/);assert.equal(e.e.source.value,source);
});
