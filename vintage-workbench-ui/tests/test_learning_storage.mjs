// Actual learning persistence with queued IndexedDB protocol doubles. Browser
// acceptance is separate; legacy per-tab caches intentionally never synchronize.
import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {createLearningStorage,parseLearningProgress,readLearningProgress,saveLearningCompletion,clearLearningProgress,LEARNING_STORAGE_KEY as KEY} from '../src/learning-state.mjs';
import {lessonById,LEARNING_LESSONS} from '../src/learning-catalog.mjs';
const {ProtocolIDB,legacyStorage,tick}=createRequire(import.meta.url)('./fixtures/document-idb.cjs');
const completion=id=>({complete:true,lesson:{...lessonById(id)},edited:{sourceSha256:'a'.repeat(64),binarySha256:'b'.repeat(64)}});
const date=()=>new Date('2026-11-10T12:00:00.000Z');
const setup=(raw=null)=>{const indexedDB=new ProtocolIDB(),storage=legacyStorage(raw===null?{}:{[KEY]:raw}),store=createLearningStorage({indexedDB,storage});return {indexedDB,storage,store};};
const ids=snapshot=>snapshot.progress.records.map(x=>x.id).sort();
test('two stale legacy caches cannot lose concurrent different lesson saves',async()=>{
 const x=setup(),b=createLearningStorage({indexedDB:x.indexedDB,storage:legacyStorage()});await Promise.all([x.store.save(completion('ghost-position'),date()),b.save(completion('nes-palette'),date())]);assert.deepEqual(ids(await b.read()),['ghost-position','nes-palette']);assert.equal(x.storage.getItem(KEY),null);
});
test('captured approved fields survive a queued transaction and caller mutation',async()=>{
 const x=setup();await x.store.read();let held,notify;const ready=new Promise(r=>notify=r);x.indexedDB.beforeCommit=tx=>{held=tx;notify();return false;};const blocker=x.store.read();await ready;
 const progress=completion('ghost-position'),saving=x.store.save(progress,date());progress.lesson.id='nes-palette';progress.edited.binarySha256='c'.repeat(64);progress.complete=false;held.commit();await blocker;const result=await saving;assert.deepEqual(ids(result),['ghost-position']);assert.equal(result.progress.records[0].binarySha256,'b'.repeat(64));
});
test('save before confirmed Clear invalidates token and cannot be erased',async()=>{
 const x=setup();await x.store.save(completion('ghost-position'),date());const before=await x.store.read();const b=createLearningStorage({indexedDB:x.indexedDB,storage:legacyStorage()});await b.read();
 const save=b.save(completion('nes-palette'),date()),clear=x.store.clear(before),refused=assert.rejects(clear,/changed in another tab/);await save;await refused;assert.deepEqual(ids(await x.store.read()),['ghost-position','nes-palette']);
});
test('Clear then later Save cannot resurrect legacy ghost records',async()=>{
 const seed=setup();await seed.store.save(completion('ghost-position'),date());await seed.store.save(completion('ghost-height'),date());const raw=JSON.stringify((await seed.store.read()).progress),x=setup(raw),b=createLearningStorage({indexedDB:x.indexedDB,storage:legacyStorage({[KEY]:raw})});
 const confirmed=await x.store.read();await b.read();const clear=x.store.clear(confirmed),save=b.save(completion('nes-palette'),date());await clear;await save;
 assert.deepEqual(ids(await x.store.read()),['nes-palette']);assert.equal(x.storage.getItem(KEY),raw);assert.equal((await x.store.read()).legacyBackupRetained,true);
 x.store.close();assert.deepEqual(ids(await createLearningStorage({indexedDB:x.indexedDB,storage:x.storage}).read()),['nes-palette']);
});
test('Clear keeps initialized empty marker and next tab never reimports old completions',async()=>{
 const seed=setup();const raw=JSON.stringify((await seed.store.save(completion('ghost-position'),date())).progress),x=setup(raw);await x.store.clear(await x.store.read());x.store.close();const view=await createLearningStorage({indexedDB:x.indexedDB,storage:x.storage}).read();assert.deepEqual(ids(view),[]);assert.equal(view.legacyBackupRetained,true);assert.equal(x.indexedDB.document(KEY).legacyRaw,raw);
});
test('Clear refuses localStorage raw strings, null, other domains and recreated generations',async()=>{
 const x=setup(),token=await x.store.read();for(const wrong of [null,undefined,'{}',{...token,documentId:'other'}])await assert.rejects(x.store.clear(wrong),/Read/);
 x.indexedDB.records.delete(KEY);await x.store.read();await assert.rejects(x.store.clear(token),/changed in another tab/);
});
test('invalid legacy cannot be cleared or replaced through the new authority',async()=>{
 for(const raw of ['corrupt','x'.repeat(20001),'{"version":2,"records":[]}']){const x=setup(raw);await assert.rejects(x.store.read(),/Legacy browser data/);await assert.rejects(x.store.save(completion('ghost-position'),date()),/Legacy browser data/);await assert.rejects(x.store.clear(raw),/Read/);assert.equal(x.storage.getItem(KEY),raw);assert.equal(x.indexedDB.document(KEY),undefined);}
});
test('quota and commit abort preserve records, allow retry and never report successful Clear',async()=>{
 const x=setup();await x.store.save(completion('ghost-position'),date());const before=await x.store.read();
 x.indexedDB.failure={stage:'commit',name:'AbortError'};await assert.rejects(x.store.clear(before),/interrupted/);assert.deepEqual(ids(await x.store.read()),['ghost-position']);
 x.indexedDB.failure={stage:'request',name:'QuotaExceededError'};await assert.rejects(x.store.save(completion('nes-palette'),date()),/full/);assert.deepEqual(ids(await x.store.read()),['ghost-position']);await x.store.save(completion('nes-palette'),date());assert.deepEqual(ids(await x.store.read()),['ghost-position','nes-palette']);
});
test('IndexedDB unavailable refuses all authority operations without localStorage fallback',async()=>{
 const storage=legacyStorage(),store=createLearningStorage({indexedDB:null,storage});await assert.rejects(store.read(),/unavailable/);await assert.rejects(store.save(completion('ghost-position')),/unavailable/);assert.equal(storage.map.size,0);
});
test('all 47 completions retain original payload format through migration and saves',async()=>{
 const x=setup();for(const lesson of LEARNING_LESSONS)await x.store.save(completion(lesson.id),date());const raw=JSON.stringify((await x.store.read()).progress),migrated=setup(raw);assert.equal((await migrated.store.read()).progress.records.length,47);assert.equal(parseLearningProgress(raw).records.length,47);assert.equal(migrated.storage.getItem(KEY),raw);
});
test('same lesson replaces one completion and snapshots cannot mutate saved payload',async()=>{
 const x=setup();await x.store.save(completion('ghost-position'),date());const p=completion('ghost-position');p.edited.binarySha256='c'.repeat(64);const result=await x.store.save(p,date());assert.equal(result.progress.records.length,1);result.progress.records[0].binarySha256='d'.repeat(64);assert.equal((await x.store.read()).progress.records[0].binarySha256,'c'.repeat(64));
});
test('dos-colour and dos-position completions are separate records that never replace each other',async()=>{
 const x=setup();await x.store.save(completion('dos-position'),date());await x.store.save(completion('dos-colour'),date());
 assert.deepEqual(ids(await x.store.read()),['dos-colour','dos-position']);
 const again=completion('dos-colour');again.edited.binarySha256='c'.repeat(64);
 const result=await x.store.save(again,date());assert.deepEqual(ids(result),['dos-colour','dos-position']);
 assert.equal(result.progress.records.find(record=>record.id==='dos-colour').binarySha256,'c'.repeat(64));
 assert.equal(result.progress.records.find(record=>record.id==='dos-position').binarySha256,'b'.repeat(64));
 assert.equal(result.progress.records.find(record=>record.id==='dos-colour').revision,lessonById('dos-colour').revision);
});
test('boundary completions are separate records that never replace each other or the other lessons of their computer',async()=>{
 const ids3=['dos-boundary','spectrum-boundary','atari2600-boundary'],neighbours=['dos-position','dos-colour','spectrum-attributes','atari2600-position'];
 const x=setup();for(const id of [...neighbours,...ids3])await x.store.save(completion(id),date());
 assert.deepEqual(ids(await x.store.read()),[...neighbours,...ids3].sort());
 const again=completion('spectrum-boundary');again.edited.binarySha256='c'.repeat(64);
 const result=await x.store.save(again,date());assert.equal(result.progress.records.length,neighbours.length+ids3.length);
 assert.equal(result.progress.records.find(record=>record.id==='spectrum-boundary').binarySha256,'c'.repeat(64));
 for(const id of [...neighbours,'dos-boundary','atari2600-boundary'])assert.equal(result.progress.records.find(record=>record.id===id).binarySha256,'b'.repeat(64),id);
 for(const id of ids3)assert.equal(result.progress.records.find(record=>record.id===id).revision,lessonById(id).revision,id);
 // The saved payload still parses with the new records present.
 assert.equal(parseLearningProgress(JSON.stringify(result.progress)).records.length,neighbours.length+ids3.length);
});
test('compatibility entry points require IDB and authoritative clear token',async()=>{
 const x=setup(),options={indexedDB:x.indexedDB};const payload=await saveLearningCompletion(x.storage,completion('ghost-position'),date(),options);assert.equal(payload.records.length,1);const token=await readLearningProgress(x.storage,options);await clearLearningProgress(x.storage,token,options);assert.deepEqual(ids(await x.store.read()),[]);
});

test('explicit recovery acknowledgment retains completion payload and Clear retains all backup bytes',async()=>{
 const x=setup();await x.store.save(completion('ghost-position'),date());const before=await x.store.read();x.storage.setItem(KEY,'old-client raw bytes');const recovery=await x.store.readRecovery(),accepted=await x.store.acceptLegacy(recovery);assert.deepEqual(accepted.progress,before.progress);assert.equal(accepted.legacyBackupRetained,true);const cleared=await x.store.clear(accepted);assert.deepEqual(ids(cleared),[]);assert.equal(cleared.legacyBackupRetained,true);assert.deepEqual((await x.store.readRecovery()).previousAcceptedRaws,['old-client raw bytes']);assert.equal(x.storage.getItem(KEY),'old-client raw bytes');
});
