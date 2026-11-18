import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {createDocumentStorage,DOCUMENT_DATABASE,DOCUMENT_STORE} from '../src/document-storage.mjs';
const {ProtocolIDB,legacyStorage,tick}=createRequire(import.meta.url)('./fixtures/document-idb.cjs');
const id='test-document',parse=raw=>{if(raw===null)return {items:[]};const x=JSON.parse(raw);if(!x||Object.keys(x).join()!=='items'||!Array.isArray(x.items)||x.items.some(v=>typeof v!=='string'))throw Error('Invalid test payload');return x;};
const setup=(options={})=>{const indexedDB=options.indexedDB??new ProtocolIDB(),storage=options.storage??legacyStorage();return {indexedDB,storage,store:createDocumentStorage({id,parse,indexedDB,storage,...options})};};
const append=value=>x=>({items:[...x.items,value]});
test('lazy authority initializes once, preserves exact legacy bytes, and never mirrors writes',async()=>{
 const raw=' { "items" : ["legacy"] } ',x=setup({storage:legacyStorage({[id]:raw})});assert.equal(x.indexedDB.opens.length,0);
 const a=await x.store.read();assert.equal(a.revision,1);assert.equal(a.legacyBackupRetained,true);assert.deepEqual(a.value.items,['legacy']);
 await x.store.change(append('new'));assert.equal(x.storage.getItem(id),raw);assert.equal(x.indexedDB.document(id).legacyRaw,raw);assert.deepEqual((await x.store.read()).value.items,['legacy','new']);
});
test('separate connections serialize initialization and read-modify-write',async()=>{
 const x=setup(),b=setup({indexedDB:x.indexedDB,storage:x.storage}).store;
 await Promise.all([x.store.change(append('A')),b.change(append('B'))]);assert.deepEqual((await b.read()).value.items,['A','B']);assert.equal(x.indexedDB.document(id).revision,2);
});
test('request success does not resolve before commit, and later abort rolls back',async()=>{
 const x=setup();await x.store.read();let tx,notify;const reached=new Promise(r=>notify=r);x.indexedDB.beforeCommit=t=>{tx=t;notify();return false;};let resolved=false;
 const promise=x.store.change(append('not committed')).then(()=>{resolved=true;});const rejection=assert.rejects(promise,/interrupted/);await reached;await tick();assert.equal(resolved,false);assert.deepEqual(x.indexedDB.document(id).value.items,[]);tx.abort();await rejection;assert.deepEqual((await x.store.read()).value.items,[]);
});
test('initial migration and mutation roll back together on quota or commit failure',async()=>{
 for(const stage of ['request','commit']){const raw=JSON.stringify({items:['old']}),x=setup({storage:legacyStorage({[id]:raw})});x.indexedDB.failure={stage,name:'QuotaExceededError'};await assert.rejects(x.store.change(append('new')),/full/);assert.equal(x.indexedDB.document(id),undefined);assert.equal(x.storage.getItem(id),raw);assert.deepEqual((await x.store.read()).value.items,['old']);}
});
test('corrupt and foreign legacy bytes are kept without initializing authority',async()=>{
 for(const raw of ['not json','{}','{"items":[1]}']){const x=setup({storage:legacyStorage({[id]:raw})});await assert.rejects(x.store.read(),/Legacy browser data/);assert.equal(x.storage.getItem(id),raw);assert.equal(x.indexedDB.document(id),undefined);}
});
test('wrong domain/generation/revision cannot authorize a change after replacement',async()=>{
 const x=setup(),before=await x.store.read();await x.store.change(append('new'));
 await assert.rejects(x.store.change(()=>({items:[]}),{expectedRevision:before.revision,expectedGeneration:before.generation}),/changed in another tab/);
 x.indexedDB.records.delete(id);const replacement=await x.store.read();assert.equal(replacement.revision,before.revision);assert.notEqual(replacement.generation,before.generation);
 await assert.rejects(x.store.change(()=>({items:[]}),{expectedRevision:before.revision,expectedGeneration:before.generation}),/changed in another tab/);
});
test('observed old-client changes remain readable but refuse mutation and preserve both copies',async()=>{
 const raw=JSON.stringify({items:['old']}),x=setup({storage:legacyStorage({[id]:raw})});await x.store.change(append('new'));
 const changed=JSON.stringify({items:['old tab edit']});x.storage.setItem(id,changed);const view=await x.store.read();assert.equal(view.legacyChanged,true);assert.deepEqual(view.value.items,['old','new']);
 await assert.rejects(x.store.change(append('blocked')),/older tab changed/);assert.equal(x.storage.getItem(id),changed);assert.equal(x.indexedDB.document(id).legacyRaw,raw);assert.deepEqual(x.indexedDB.document(id).value.items,['old','new']);
});
test('post-migration legacy access denial is a diagnostic, not fallback authority',async()=>{
 const x=setup();await x.store.read();x.storage.getItem=()=>{throw Error('Denied');};const result=await x.store.change(append('IDB only'));assert.equal(result.legacyCheckUnavailable,true);assert.deepEqual(result.value.items,['IDB only']);
});
test('unavailable, denied and blocked IndexedDB never falls back to legacy writes',async()=>{
 const storage=legacyStorage();await assert.rejects(setup({indexedDB:null,storage}).store.read(),/unavailable/);
 for(const option of ['throwOnOpen','rejectOpen']){const db=new ProtocolIDB();db[option]='SecurityError';await assert.rejects(setup({indexedDB:db,storage}).store.read(),/unavailable/);}
 const db=new ProtocolIDB();db.blockOpen=true;await assert.rejects(setup({indexedDB:db,storage}).store.read(),/blocking/);db.unblock();await tick();assert.equal(db.entries.size,0);assert.equal(storage.map.size,0);
});
test('close during open and close during commit cannot report success or leave writes',async()=>{
 const a=setup();const read=a.store.read();a.store.close();await assert.rejects(read,/closed/);assert.equal(a.indexedDB.document(id),undefined);
 const x=setup();await x.store.read();let notify;const held=new Promise(r=>notify=r);x.indexedDB.beforeCommit=()=>{notify();return false;};const pending=x.store.change(append('unsaved'));const rejection=assert.rejects(pending,/interrupted/);await held;x.store.close();await rejection;assert.deepEqual(x.indexedDB.document(id).value.items,[]);await assert.rejects(x.store.read(),/closed/);
});
test('versionchange closes the old connection and a later operation reopens safely',async()=>{
 const x=setup();await x.store.change(append('saved'));const connection=x.indexedDB.entries.get(DOCUMENT_DATABASE).connections[0];connection.onversionchange();assert.equal(connection.closed,true);assert.deepEqual((await x.store.read()).value.items,['saved']);assert.equal(x.indexedDB.opens.length,2);
});
test('unexpected database/store/envelope schema is never reset or deleted',async()=>{
 const x=setup();await x.store.read();const envelope=x.indexedDB.document(id);x.indexedDB.records.set(id,{...envelope,unexpected:true});await assert.rejects(x.store.read(),/unexpected format/);assert.equal(x.indexedDB.document(id).unexpected,true);
 const db=new ProtocolIDB();db.extraStore=true;await assert.rejects(setup({indexedDB:db}).store.read(),/unexpected schema/);
 const y=setup();await y.store.read();y.indexedDB.entries.get(DOCUMENT_DATABASE).keyPath='wrong';await assert.rejects(y.store.read(),/unexpected schema/);
});
test('plain transform validation errors retain meaning and abort, promises are refused',async()=>{
 const x=setup();await x.store.read();await assert.rejects(x.store.change(()=>{throw Error('specific validation detail');}),/specific validation detail/);
 await assert.rejects(x.store.change(()=>({items:[123]})),/Invalid test payload/);await assert.rejects(x.store.change(async()=>({items:['wrong']})),/cannot await/);assert.deepEqual(x.indexedDB.document(id).value.items,[]);
});
test('mutating returned snapshot never mutates committed authority',async()=>{
 const x=setup();const result=await x.store.change(append('saved'));result.value.items[0]='caller changed';assert.deepEqual((await x.store.read()).value.items,['saved']);
});
test('two domains share a database but never replace each other',async()=>{
 const x=setup(),b=createDocumentStorage({id:'other',parse,indexedDB:x.indexedDB,storage:x.storage});await Promise.all([x.store.change(append('A')),b.change(append('B'))]);assert.deepEqual(x.indexedDB.document(id).value.items,['A']);assert.deepEqual(x.indexedDB.document('other').value.items,['B']);assert.equal(DOCUMENT_STORE,'documents');
});

test('recovery exports exact original/current bytes and acceptance changes metadata only',async()=>{
 const original=' {"items":["original"]} ',x=setup({storage:legacyStorage({[id]:original})});await x.store.change(append('current authority'));const before=x.indexedDB.document(id),changed=' {"items":["older tab edit"]} ';x.storage.setItem(id,changed);
 const recovery=await x.store.readRecovery();assert.equal(recovery.originalRaw,original);assert.equal(recovery.acceptedRaw,original);assert.equal(recovery.currentRaw,changed);assert.equal(recovery.currentUnavailable,false);
 const result=await x.store.acceptLegacy(recovery);assert.equal(result.legacyChanged,false);assert.equal(result.revision,before.revision+1);assert.deepEqual(result.value,before.value);assert.equal(x.storage.getItem(id),changed);assert.equal(x.indexedDB.document(id).legacyRaw,original);assert.deepEqual(x.indexedDB.document(id).legacyHistory,[changed]);await x.store.change(append('allowed after explicit decision'));
});
test('late recovery acknowledgment refuses newer authority or changed observed legacy',async()=>{
 const original=JSON.stringify({items:['old']}),x=setup({storage:legacyStorage({[id]:original})});await x.store.read();x.storage.setItem(id,'first external bytes');const token=await x.store.readRecovery();x.storage.setItem(id,'newer external bytes');await assert.rejects(x.store.acceptLegacy(token),/changed after the recovery export/);assert.equal(x.indexedDB.document(id).acceptedLegacyRaw,original);
 const fresh=await x.store.readRecovery(),other=createDocumentStorage({id,parse,indexedDB:x.indexedDB,storage:legacyStorage({[id]:original})});await other.change(append('new authority'));await assert.rejects(x.store.acceptLegacy(fresh),/changed after the recovery export/);assert.equal(x.indexedDB.document(id).acceptedLegacyRaw,original);assert.deepEqual(x.indexedDB.document(id).value.items,['old','new authority']);
});
test('recovery quota/abort never promotes acceptance and all backups survive',async()=>{
 for(const stage of ['request','commit']){const original=JSON.stringify({items:['old']}),x=setup({storage:legacyStorage({[id]:original})});await x.store.read();x.storage.setItem(id,'external');const token=await x.store.readRecovery();x.indexedDB.failure={stage,name:stage==='request'?'QuotaExceededError':'AbortError'};await assert.rejects(x.store.acceptLegacy(token),/full|interrupted/);assert.equal(x.indexedDB.document(id).acceptedLegacyRaw,original);assert.equal(x.storage.getItem(id),'external');assert.equal((await x.store.read()).legacyChanged,true);}
});
test('acceptance captures token before queuing and waits for actual commit',async()=>{
 const x=setup();await x.store.read();x.storage.setItem(id,'external');const token={...await x.store.readRecovery()};let tx,notify;const reached=new Promise(r=>notify=r);x.indexedDB.beforeCommit=t=>{tx=t;notify();return false;};let fulfilled=false;const accept=x.store.acceptLegacy(token).then(value=>{fulfilled=true;return value;});token.currentRaw='caller mutation';token.revision=999;await reached;await tick();assert.equal(fulfilled,false);assert.equal(x.indexedDB.document(id).acceptedLegacyRaw,null);tx.commit();await accept;assert.equal(x.indexedDB.document(id).acceptedLegacyRaw,'external');
});
test('repeated recovery preserves acknowledged raw history and its bound fails closed',async()=>{
 const x=setup();await x.store.read();for(let n=0;n<8;n++){x.storage.setItem(id,'backup '+n);await x.store.acceptLegacy(await x.store.readRecovery());}
 const before=x.indexedDB.document(id);assert.equal(before.legacyHistory.length,8);x.storage.setItem(id,'backup beyond limit');await assert.rejects(x.store.acceptLegacy(await x.store.readRecovery()),/archive is full/);assert.deepEqual(x.indexedDB.document(id),before);assert.equal(x.storage.getItem(id),'backup beyond limit');
});
test('unreadable current legacy refuses recovery acceptance; corrupt legacy can export without token',async()=>{
 const x=setup();await x.store.read();x.storage.getItem=()=>{throw Error('Denied');};const token=await x.store.readRecovery();assert.equal(token.currentUnavailable,true);await assert.rejects(x.store.acceptLegacy(token),/Export and review/);
 const corrupt=setup({storage:legacyStorage({[id]:'corrupt raw'})}),recovery=await corrupt.store.readRecovery();assert.equal(recovery.currentRaw,'corrupt raw');assert.equal(recovery.generation,null);await assert.rejects(corrupt.store.acceptLegacy(recovery),/Export and review/);assert.equal(corrupt.indexedDB.document(id),undefined);
});
test('wrong-domain recovery and recreated authority token cannot acknowledge legacy',async()=>{
 const x=setup();await x.store.read();const recovery=await x.store.readRecovery();await assert.rejects(x.store.acceptLegacy({...recovery,documentId:'other'}),/Export and review/);x.indexedDB.records.delete(id);await x.store.read();await assert.rejects(x.store.acceptLegacy(recovery),/changed after the recovery export/);
});

test('native-style explicit abort with null transaction.error reports interruption',async()=>{
 const x=setup();await x.store.read();let tx,notify;const reached=new Promise(r=>notify=r);x.indexedDB.beforeCommit=t=>{tx=t;notify();return false;};const pending=x.store.change(append('not committed')),rejected=assert.rejects(pending,error=>error.code==='TRANSACTION_ABORTED'&&/interrupted/.test(error.message));await reached;assert.equal(tx.error,null);tx.abort();await rejected;assert.deepEqual(x.indexedDB.document(id).value.items,[]);
});

test('close settles every caller of a stalled open before browser callbacks arrive',async()=>{
 const request={},outcomes=[];let opens=0,transforms=0,closes=0,transactions=0;
 const x=setup({indexedDB:{open(){opens++;return request;}}});
 const observe=promise=>promise.then(()=>outcomes.push('success'),error=>outcomes.push(error.code));
 const pending=[observe(x.store.read()),observe(x.store.change(value=>{transforms++;return value;})),observe(x.store.readRecovery())];
 x.store.close();x.store.close();await tick();
 assert.deepEqual(outcomes,['CLOSED','CLOSED','CLOSED']);
 assert.equal(opens,1);assert.equal(transforms,0);assert.equal(x.storage.map.size,0);
 request.result={close(){closes++;},transaction(){transactions++;throw Error('late transaction');}};
 request.onsuccess();await Promise.all(pending);
 assert.equal(closes,1);assert.equal(transactions,0);
 await assert.rejects(x.store.read(),error=>error.code==='CLOSED');assert.equal(opens,1);
});
test('late upgrade after close is aborted without creating document authority',async()=>{
 const request={};let aborts=0,creates=0;
 const x=setup({indexedDB:{open(){return request;}}});
 let code;const pending=x.store.change(append('never saved')).catch(error=>{code=error.code;});
 x.store.close();await tick();assert.equal(code,'CLOSED');
 request.result={createObjectStore(){creates++;}};
 request.transaction={abort(){aborts++;}};
 request.onupgradeneeded({oldVersion:0});request.onerror();await pending;
 assert.equal(aborts,1);assert.equal(creates,0);assert.equal(x.storage.map.size,0);
});
