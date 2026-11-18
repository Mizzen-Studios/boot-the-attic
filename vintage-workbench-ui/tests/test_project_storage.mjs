// Actual production project persistence, deterministic IDB protocol tests.
import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {createProject,parseProject,serializeProject} from '../src/project-state.js';
import {createProjectStorage,PROJECT_STORAGE_KEY as KEY} from '../src/project-storage.mjs';
const require=createRequire(import.meta.url);
const {environment,respond,flush,until}=require('./test_room_ui.cjs');
const {ProtocolIDB,legacyStorage,tick}=require('./fixtures/document-idb.cjs');
const project=(source,name='Garden')=>({...createProject('gameboy',source),name});
const setup=(raw=null)=>{const indexedDB=new ProtocolIDB(),storage=legacyStorage(raw===null?{}:{[KEY]:raw}),a=createProjectStorage({storage,indexedDB}),b=createProjectStorage({storage:legacyStorage(raw===null?{}:{[KEY]:raw}),indexedDB});return {indexedDB,storage,a,b};};
const saved=x=>x.indexedDB.document(KEY)?.value;
test('stale saves preserve newer source and listing never advances baseline',async()=>{
 const x=setup(),original=await x.a.save(project('original'));x.b.rememberLoaded(original);await x.a.save(project('newer A'));assert.equal((await x.b.read())[0].source,'newer A');
 await assert.rejects(x.b.save(project('stale B')),/changed in another tab/);await assert.rejects(x.b.save(project('retry B')),/changed in another tab/);assert.equal(saved(x)[0].source,'newer A');
 x.b.rememberLoaded((await x.b.read())[0]);await x.b.save(project('B after explicit reload'));assert.equal(saved(x)[0].source,'B after explicit reload');
});
test('same-name collision refuses but identical content and distinct names are safe',async()=>{
 const x=setup();await x.a.save(project('original'));await assert.rejects(x.b.save(project('different')),/name already belongs/);await x.b.save(project('original'));await x.b.save(project('explicit edit'));await x.a.save(project('copy','Garden backup'));assert.deepEqual(saved(x).map(p=>p.source),['explicit edit','copy']);
});
test('different projects merge across connections even with permanently stale legacy caches',async()=>{
 const x=setup();await Promise.all([x.a.save(project('A','A')),x.b.save(project('B','B'))]);assert.deepEqual((await x.a.read()).map(p=>p.name),['A','B']);assert.equal(x.storage.getItem(KEY),null);
});
test('competing first saves and stale same-slot edits allow only one differing winner',async()=>{
 const x=setup(),first=await Promise.allSettled([x.a.save(project('A')),x.b.save(project('B'))]);assert.deepEqual(first.map(r=>r.status),['fulfilled','rejected']);x.b.rememberLoaded((await x.b.read())[0]);
 const edits=await Promise.allSettled([x.a.save(project('A edited')),x.b.save(project('B edited'))]);assert.deepEqual(edits.map(r=>r.status),['fulfilled','rejected']);assert.equal(saved(x)[0].source,'A edited');
});
test('save captures baseline and desired snapshot before waiting for transaction',async()=>{
 const x=setup(),original=await x.a.save(project('original'));x.b.rememberLoaded(original);let tx,notify;const ready=new Promise(r=>notify=r);x.indexedDB.beforeCommit=t=>{tx=t;notify();return false;};const update=x.a.save(project('newer'));await ready;
 const input=project('pending old edit'),pending=x.b.save(input),rejected=assert.rejects(pending,/changed in another tab/);input.source='late mutation';x.b.rememberLoaded(project('newer'));tx.commit();await update;await rejected;assert.equal(saved(x)[0].source,'newer');
});
test('failed save after request success cannot promote content baseline',async()=>{
 const x=setup();const original=await x.a.save(project('original'));x.b.rememberLoaded(original);x.indexedDB.failure={stage:'commit',name:'AbortError'};await assert.rejects(x.b.save(project('unsaved B')),/interrupted/);await x.a.save(project('newer A'));await assert.rejects(x.b.save(project('retry B')),/changed in another tab/);assert.equal(saved(x)[0].source,'newer A');
});
test('all workspace files conflict while active-file selection alone does not',async()=>{
 const x=setup(),initial=parseProject(JSON.stringify({...project('main'),version:2,files:[{id:'main',path:'main.asm',source:'main'},{id:'dep',path:'dep.inc',source:'db 1'}],entryFileId:'main',activeFileId:'main'}));const original=await x.a.save(initial);x.b.rememberLoaded(original);
 const changed={...initial,files:initial.files.map(f=>f.id==='dep'?{...f,source:'db 2'}:f)};await x.a.save(changed);await assert.rejects(x.b.save({...initial,input:'B'}),/changed in another tab/);await x.b.save({...changed,activeFileId:'dep',source:'db 2'});assert.equal(saved(x)[0].files[1].source,'db 2');
});
test('v1/v2 legacy documents migrate once and exact recovery bytes remain untouched',async()=>{
 const p2=parseProject(JSON.stringify({...project('main','Workspace'),version:2,files:[{id:'main',path:'main.asm',source:'main'}],entryFileId:'main',activeFileId:'main'})),raw=JSON.stringify([project('original'),p2],null,2),x=setup(raw);const migrated=await x.a.read();assert.deepEqual(migrated,[project('original'),p2]);assert.equal(x.a.getRecoveryInfo().legacyBackupRetained,true);assert.equal(x.storage.getItem(KEY),raw);assert.equal(x.indexedDB.document(KEY).legacyRaw,raw);x.a.rememberLoaded(migrated[0]);await x.a.save(project('changed'));assert.equal(x.storage.getItem(KEY),raw);
});
test('corrupt, duplicate and oversized legacy documents cannot be silently replaced',async()=>{
 for(const raw of ['not json','{}',JSON.stringify([project('one'),project('two')]),'x'.repeat(8*1024*1024+1)]){const x=setup(raw);await assert.rejects(x.a.save(project('new')));assert.equal(x.storage.getItem(KEY),raw);assert.equal(x.indexedDB.document(KEY),undefined);}
});
test('quota failure preserves projects and baselines; explicit retry remains safe',async()=>{
 const x=setup();await x.a.save(project('original'));x.indexedDB.failure={stage:'request',name:'QuotaExceededError'};await assert.rejects(x.a.save(project('unsaved')),/full/);assert.equal(saved(x)[0].source,'original');await x.a.save(project('retry'));assert.equal(saved(x)[0].source,'retry');
});
test('mutation capture preserves original source despite caller edits',async()=>{
 const x=setup(),input=project('original');const pending=x.a.save(input);input.source='late mutation';await pending;assert.equal(saved(x)[0].source,'original');assert.deepEqual(parseProject(serializeProject(saved(x)[0])),saved(x)[0]);
});
test('recovery acknowledgment never grants a project overwrite baseline',async()=>{
 const raw=JSON.stringify([project('original')]),x=setup(raw);await x.a.read();x.storage.setItem(KEY,JSON.stringify([project('old tab edit')]));const recovery=await x.a.readRecovery();await x.a.acceptLegacy(recovery);await assert.rejects(x.a.save(project('unloaded edit')),/changed in another tab/);assert.equal(saved(x)[0].source,'original');assert.equal(x.indexedDB.document(KEY).legacyRaw,raw);
});
async function room(){const e=environment();respond(e.requests[0],'original');await flush();e.value("controller.edit({name:'Garden'})");e.e.saveBtn.click();await flush();return e;}
async function otherTab(e,source){const other=createProjectStorage({storage:legacyStorage(e.storage),indexedDB:e.indexedDB});const current=(await other.read())[0];other.rememberLoaded(current);await other.save({...current,source});}
test('room refuses stale replacement, keeps edits dirty, and rename saves a separate copy',async()=>{
  const e=await room();await otherTab(e,'newer other-tab work');e.value("controller.edit({source:'my pending work'})");
  e.e.saveBtn.click();await flush();assert.equal(e.authority(KEY)[0].source,'newer other-tab work');
  assert.equal(e.value('controller.dirty'),true);assert.equal(e.e.source.value,'my pending work');assert.match(e.e.status.textContent,/changed in another tab/);
  e.e.projectName.value='Garden copy';e.e.saveBtn.click();await flush();assert.equal(e.value('controller.dirty'),false);
  assert.deepEqual(e.authority(KEY).map(p=>p.source),['newer other-tab work','my pending work']);
});
test('opening Project disks after a conflict does not authorize replacement until Load',async()=>{
  const e=await room();await otherTab(e,'newer');e.e.disksOpen.click();await flush();e.e.diskDialog.close();
  e.value("controller.edit({source:'stale'})");e.e.saveBtn.click();await flush();assert.match(e.e.status.textContent,/changed in another tab/);
  e.e.disksOpen.click();await flush();e.e.diskList.children[0].children[1].click();await flush();e.value("controller.edit({source:'edit after load'})");
  e.e.saveBtn.click();await flush();assert.equal(e.authority(KEY)[0].source,'edit after load');assert.equal(e.value('controller.dirty'),false);
});
test('storage events update saved labels without replacing source or granting overwrite',async()=>{
  const e=await room();assert.match(e.e.ideSaveState.textContent,/Saved in this browser/);
  await otherTab(e,'other-tab edit');e.window.fire('storage',{key:KEY});await flush();assert.equal(e.e.source.value,'original');assert.match(e.e.ideSaveState.textContent,/not saved/);
  e.value("controller.edit({source:'my edit'})");e.e.saveBtn.click();await flush();assert.match(e.e.status.textContent,/changed in another tab/);
  e.storage.clear();e.window.fire('storage',{key:null});assert.equal(e.e.source.value,'my edit');
});

// Accessing window.localStorage itself may throw, before getItem/setItem exist.
// Browsers can do this when persistence is blocked by privacy/site settings.
test('denied localStorage getter leaves editing, export and native builds usable',async()=>{
  const e=environment({storageAccessError:'Storage access blocked by browser settings'});
  respond(e.requests[0],'original source');await flush();
  assert.equal(e.e.source.value,'original source');
  assert.equal(e.e.startBtn.disabled,false);
  e.value("controller.edit({name:'Unsaved garden',source:'keep my source'})");
  e.e.saveBtn.click();await flush();
  assert.equal(e.value('controller.dirty'),true);
  assert.equal(e.e.source.value,'keep my source');
  assert.match(e.e.status.textContent,/storage is unavailable|refused access/);
  assert.equal(e.storage.size,0);
  e.e.disksOpen.click();await flush();assert.match(e.e.diskError.textContent,/storage is unavailable|refused access/);
  e.e.diskDialog.close();
  e.e.exportBtn.click();
  assert.equal(e.document.downloads.at(-1).parentNode,null);assert.match(e.document.downloads.at(-1).download,/\.json$/);
  e.e.startBtn.click();e.builds[0].resolve({program:new Uint8Array([1,2,3]),diagnostics:[]});
  await until(()=>!e.value('starting'));
  assert.equal(e.instances[0].status.state,'running');
  assert.equal(e.e.source.value,'keep my source');
  assert.equal(e.value('controller.dirty'),true);
});
