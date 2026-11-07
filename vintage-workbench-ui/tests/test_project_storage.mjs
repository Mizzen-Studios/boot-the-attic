// Actual persistence/controller sources with deterministic storage and DOM
// doubles. This is cross-tab contract evidence, not real-browser acceptance.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createRequire} from 'node:module';
const require=createRequire(import.meta.url);
const {environment,respond,flush,until}=require('./test_room_ui.cjs');
const source=async name=>readFile(new URL('../src/'+name,import.meta.url),'utf8');
const data=text=>'data:text/javascript;base64,'+Buffer.from(text).toString('base64');
const stateURL=data(await source('project-state.js'));
const {createProject,parseProject,serializeProject}=await import(stateURL);
const {createProjectStorage,PROJECT_STORAGE_KEY:KEY}=await import(data((await source('project-storage.mjs')).replace("'./project-state.js'",JSON.stringify(stateURL))));
const project=(source,name='Garden')=>({...createProject('gameboy',source),name});
function storage(){const map=new Map();return {map,getItem:key=>map.get(key)??null,setItem:(key,value)=>map.set(key,value)};}
function locks(){
  let queue=Promise.resolve();const calls=[];
  return {calls,request(name,options,work){calls.push({name,options});const result=queue.then(work);queue=result.catch(()=>{});return result;}};
}
const saved=(store)=>JSON.parse(store.getItem(KEY));

test('stale saves preserve newer source and listing never advances the baseline',async()=>{
  const disk=storage(),lock=locks(),a=createProjectStorage({storage:disk,locks:lock}),b=createProjectStorage({storage:disk,locks:lock});
  const original=await a.save(project('original'));b.rememberLoaded(original);
  await a.save(project('newer A'));
  assert.equal(b.read()[0].source,'newer A');
  await assert.rejects(b.save(project('stale B')),/changed in another tab/);
  assert.equal(saved(disk)[0].source,'newer A');
  // A failed save must not quietly authorize a retry to overwrite the conflict.
  await assert.rejects(b.save(project('retry B')),/changed in another tab/);
  b.rememberLoaded(b.read()[0]);await b.save(project('B after explicit reload'));
  assert.equal(saved(disk)[0].source,'B after explicit reload');
});
test('same-name collision is refused but identical content and new names are safe',async()=>{
  const disk=storage(),a=createProjectStorage({storage:disk,locks:null}),b=createProjectStorage({storage:disk,locks:null});
  await a.save(project('original'));const before=disk.getItem(KEY);
  await assert.rejects(b.save(project('different')),/name already belongs/);
  assert.equal(disk.getItem(KEY),before);
  await b.save(project('original'));await b.save(project('explicit same-content edit'));
  await a.save(project('my independent copy','Garden backup'));
  assert.deepEqual(saved(disk).map(p=>p.source),['explicit same-content edit','my independent copy']);
});
test('concurrent saves hold the same exclusive lock and do not lose unrelated projects',async()=>{
  const disk=storage(),lock=locks(),a=createProjectStorage({storage:disk,locks:lock}),b=createProjectStorage({storage:disk,locks:lock});
  await Promise.all([a.save(project('A','A')),b.save(project('B','B'))]);
  assert.deepEqual(saved(disk).map(p=>p.name),['A','B']);
  assert.deepEqual(lock.calls.map(call=>call.name),[KEY,KEY]);
  assert.ok(lock.calls.every(call=>call.options.mode==='exclusive'));
});
test('competing first saves and competing edits allow only one differing winner',async()=>{
  const disk=storage(),lock=locks(),a=createProjectStorage({storage:disk,locks:lock}),b=createProjectStorage({storage:disk,locks:lock});
  const first=await Promise.allSettled([a.save(project('A')),b.save(project('B'))]);
  assert.deepEqual(first.map(p=>p.status),['fulfilled','rejected']);
  b.rememberLoaded(b.read()[0]);
  const edits=await Promise.allSettled([a.save(project('A edited')),b.save(project('B edited'))]);
  assert.deepEqual(edits.map(p=>p.status),['fulfilled','rejected']);
  assert.equal(saved(disk)[0].source,'A edited');
});
test('pending save captures its baseline before waiting; later load cannot authorize it',async()=>{
  const disk=storage(),a=createProjectStorage({storage:disk,locks:null});await a.save(project('original'));
  let commit;const b=createProjectStorage({storage:disk,locks:{request(_name,_options,fn){commit=fn;return new Promise(()=>{});}}});
  b.rememberLoaded(b.read()[0]);void b.save(project('pending old edit'));
  await a.save(project('newer'));b.rememberLoaded(b.read()[0]);
  assert.throws(commit,/changed in another tab/);assert.equal(saved(disk)[0].source,'newer');
});
test('all workspace files participate in conflicts but switching active tabs does not',async()=>{
  const disk=storage(),a=createProjectStorage({storage:disk,locks:null}),b=createProjectStorage({storage:disk,locks:null});
  const initial=parseProject(JSON.stringify({...project('main'),version:2,files:[{id:'main',path:'main.asm',source:'main'},{id:'dep',path:'dep.inc',source:'db 1'}],entryFileId:'main',activeFileId:'main'}));
  const first=await a.save(initial);b.rememberLoaded(first);
  const changed={...initial,files:initial.files.map(f=>f.id==='dep'?{...f,source:'db 2'}:f)};
  await a.save(changed);await assert.rejects(b.save({...initial,input:'B'}),/changed in another tab/);
  await b.save({...changed,activeFileId:'dep',source:'db 2'});
  assert.equal(saved(disk)[0].files[1].source,'db 2');
});
test('deleted, corrupt and duplicate stored records are not silently replaced',async()=>{
  const disk=storage(),a=createProjectStorage({storage:disk,locks:null});await a.save(project('original'));
  disk.map.delete(KEY);await assert.rejects(a.save(project('new edit')),/changed in another tab/);
  assert.equal(disk.getItem(KEY),null);
  for(const raw of ['not json','{}',JSON.stringify([project('one'),project('two')])]){
    disk.setItem(KEY,raw);await assert.rejects(a.save(project('new edit')));assert.equal(disk.getItem(KEY),raw);
  }
});
test('storage exceptions and failed verification retain expected baseline',async()=>{
  const disk=storage(),a=createProjectStorage({storage:disk,locks:null});await a.save(project('original'));
  const write=disk.setItem;disk.setItem=()=>{throw new Error('Quota full');};
  await assert.rejects(a.save(project('unsaved')),/Quota full/);assert.equal(saved(disk)[0].source,'original');
  disk.setItem=()=>{};await assert.rejects(a.save(project('unsaved')),/could not be verified/);
  disk.setItem=write;await a.save(project('retry'));assert.equal(saved(disk)[0].source,'retry');
});
test('locked save snapshots input before asynchronous work and retains v1 disk format',async()=>{
  const disk=storage(),a=createProjectStorage({storage:disk,locks:locks()}),input=project('original');
  const result=a.save(input);input.source='late mutation';await result;
  assert.equal(saved(disk)[0].source,'original');assert.equal(saved(disk)[0].version,1);
  assert.deepEqual(parseProject(serializeProject(saved(disk)[0])),saved(disk)[0]);
});

async function room(){const e=environment();respond(e.requests[0],'original');await flush();e.value("controller.edit({name:'Garden'})");e.e.saveBtn.click();await flush();return e;}
function otherTab(e,source){const records=JSON.parse(e.storage.get(KEY));records[0].source=source;e.storage.set(KEY,JSON.stringify(records));}
test('room refuses stale replacement, keeps edits dirty, and rename saves a separate copy',async()=>{
  const e=await room();otherTab(e,'newer other-tab work');e.value("controller.edit({source:'my pending work'})");
  e.e.saveBtn.click();await flush();assert.equal(JSON.parse(e.storage.get(KEY))[0].source,'newer other-tab work');
  assert.equal(e.value('controller.dirty'),true);assert.equal(e.e.source.value,'my pending work');assert.match(e.e.status.textContent,/changed in another tab/);
  e.e.projectName.value='Garden copy';e.e.saveBtn.click();await flush();assert.equal(e.value('controller.dirty'),false);
  assert.deepEqual(JSON.parse(e.storage.get(KEY)).map(p=>p.source),['newer other-tab work','my pending work']);
});
test('opening Project disks after a conflict does not authorize replacement until Load',async()=>{
  const e=await room();otherTab(e,'newer');e.e.disksOpen.click();e.e.diskDialog.close();
  e.value("controller.edit({source:'stale'})");e.e.saveBtn.click();await flush();assert.match(e.e.status.textContent,/changed in another tab/);
  e.e.disksOpen.click();e.e.diskList.children[0].children[1].click();e.value("controller.edit({source:'edit after load'})");
  e.e.saveBtn.click();await flush();assert.equal(JSON.parse(e.storage.get(KEY))[0].source,'edit after load');assert.equal(e.value('controller.dirty'),false);
});
test('storage events update saved labels without replacing source or granting overwrite',async()=>{
  const e=await room();assert.match(e.e.ideSaveState.textContent,/Saved in this browser/);
  otherTab(e,'other-tab edit');e.window.fire('storage',{key:KEY});assert.equal(e.e.source.value,'original');assert.match(e.e.ideSaveState.textContent,/not saved/);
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
  assert.match(e.e.status.textContent,/Storage access blocked/);
  assert.equal(e.storage.size,0);
  e.e.disksOpen.click();assert.match(e.e.diskError.textContent,/Storage access blocked/);
  e.e.diskDialog.close();
  e.e.exportBtn.click();
  assert.match(e.document.body.children.at(-1).download,/\.json$/);
  e.e.startBtn.click();e.builds[0].resolve({program:new Uint8Array([1,2,3]),diagnostics:[]});
  await until(()=>!e.value('starting'));
  assert.equal(e.instances[0].status.state,'running');
  assert.equal(e.e.source.value,'keep my source');
  assert.equal(e.value('controller.dirty'),true);
});
