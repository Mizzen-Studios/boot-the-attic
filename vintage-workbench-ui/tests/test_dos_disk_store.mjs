// SPDX-License-Identifier: MIT
// In-memory IndexedDB transaction PROTOCOL tests, not real-browser acceptance.
// This fake deliberately models queued transactions, cursor events, cloning,
// rollback, request-success-before-commit, and cross-connection serialization.
// Real-browser quota, private mode, reload and multi-tab checks remain manual QA.
import test from 'node:test';
import assert from 'node:assert/strict';
import {webcrypto,createHash} from 'node:crypto';
import {
  createDosDiskStore,DosDiskStoreError,DOS_DISK_DATABASE,
  DOS_DISK_STORE,DOS_DISK_LIMITS,
} from '../src/emulators/dos-disk-store.mjs';
import {ProtocolIDB} from './fixtures/disk-store-protocol.mjs';
import {createFat12,DOS_DISK_BYTES} from '../src/emulators/dos-fat12.js';

const clone = value => structuredClone(value);
const later = callback => setImmediate(callback);
const tick = () => new Promise(resolve => later(resolve));
const namedError = (name,message=name) => Object.assign(new Error(message),{name});
const hash = bytes => createHash('sha256').update(bytes).digest('hex');
const copyMap = records => new Map([...records].map(([key,value]) => [key,clone(value)]));
function disk(seed = 0) {
  const boot = new Uint8Array(512);boot.set([0x55,0xaa],510);
  const bytes = createFat12(boot,[{name:'TEST.DAT',contents:new Uint8Array([seed,2,3,4])}]);
  bytes[bytes.length-1]=seed;return bytes;
}
function setup(options={}) {
  const indexedDB=options.indexedDB??new ProtocolIDB();
  const store=createDosDiskStore({indexedDB,crypto:webcrypto,now:() => 1000,...options});
  return {indexedDB,store};
}
async function expectCode(promise,code) {
  await assert.rejects(promise,error => {
    assert.ok(error instanceof DosDiskStoreError);assert.equal(error.code,code);
    assert.match(error.message,/This storage operation did not change the mounted disk/);return true;
  });
}

// Lifecycle and isolation.
test('construction is opt-in/lazy and only opens the dedicated disk database',async () => {
  const {store,indexedDB}=setup();assert.deepEqual(indexedDB.opens,[]);
  assert.deepEqual(await store.list(),[]);
  assert.deepEqual(indexedDB.opens,[{name:DOS_DISK_DATABASE,version:1}]);
  assert.equal(DOS_DISK_DATABASE,'second-life-dos-disk-copies');
  assert.deepEqual(indexedDB.log.filter(row=>row[0]==='createObjectStore'),[['createObjectStore',DOS_DISK_STORE]]);
  assert.ok(Object.isFrozen(store));store.close();
});
test('save, list and read preserve DOS bytes, metadata, protection, hashes and filename duplicates',async () => {
  const {store,indexedDB}=setup();const bytes=disk();bytes.set([12,21,34,43,56,65,78,1],80);
  const first=await store.save({filename:'My Disk.IMG',bytes});
  const second=await store.save({filename:'My Disk.IMG',bytes});
  assert.notEqual(first.id,second.id);assert.match(first.id,/^disk_[a-f0-9]{32}$/);
  assert.equal(first.revision,1);assert.equal(first.byteLength,bytes.length);assert.equal(first.sha256,hash(bytes));
  assert.equal(first.createdAt,1000);assert.equal(first.updatedAt,1000);
  assert.deepEqual(Object.keys(first).sort(),['id','revision','filename','byteLength','sha256','createdAt','updatedAt'].sort());
  assert.equal((await store.list()).length,2);assert.deepEqual((await store.read(first.id)).bytes,bytes);
  const reopened=setup({indexedDB}).store;store.close();assert.deepEqual((await reopened.read(first.id)).bytes,bytes);
  reopened.close();
});
test('input Buffer/subarray mutation and returned snapshots cannot mutate saved data',async () => {
  for(const make of [bytes=>bytes,bytes=>Buffer.from(bytes),bytes=>{const out=new Uint8Array(bytes.length+10);out.set(bytes,5);return out.subarray(5,-5);}]) {
    const {store}=setup();const original=disk(12),input=make(original.slice());
    const pending=store.save({filename:'copy.img',bytes:input});input.fill(0);
    const saved=await pending,read=await store.read(saved.id),listed=await store.list();
    assert.ok(Object.isFrozen(saved));assert.ok(Object.isFrozen(read));assert.ok(Object.isFrozen(listed));assert.ok(Object.isFrozen(listed[0]));
    assert.throws(()=>{read.filename='other.img';},TypeError);assert.throws(()=>listed.push(saved),TypeError);
    const detached=read.bytes;detached.fill(0);assert.notEqual(detached,read.bytes);
    assert.deepEqual(read.bytes,original);assert.deepEqual((await store.read(saved.id)).bytes,original);
    store.close();
  }
});
test('close is idempotent and prevents reopening or writes after hashing',async () => {
  const {store,indexedDB}=setup();store.close();store.close();
  await expectCode(store.list(),'CLOSED');await expectCode(store.read('disk_'+'a'.repeat(32)),'CLOSED');
  await expectCode(store.save({filename:'x.img',bytes:disk()}),'CLOSED');assert.equal(indexedDB.opens.length,0);
  let resume,entered;const hashing=new Promise(resolve=>entered=resolve);
  const second=setup({crypto:{getRandomValues:webcrypto.getRandomValues.bind(webcrypto),subtle:{digest:async (...args) => {
    entered();await new Promise(resolve=>resume=resolve);return webcrypto.subtle.digest(...args);
  }}}});
  const pending=second.store.save({filename:'x.img',bytes:disk()});await hashing;second.store.close();resume();
  await expectCode(pending,'CLOSED');assert.equal(second.indexedDB.opens.length,0);
});
test('unavailable, security-denied, blocked and failed opens report recoverable errors',async () => {
  await expectCode(setup({indexedDB:null}).store.list(),'UNAVAILABLE');
  for(const field of ['throwOnOpen','rejectOpen']) { const indexedDB=new ProtocolIDB();indexedDB[field]='SecurityError';await expectCode(setup({indexedDB}).store.list(),'UNAVAILABLE'); }
  const indexedDB=new ProtocolIDB();indexedDB.blockOpen=true;const {store}=setup({indexedDB});
  await expectCode(store.list(),'BLOCKED');indexedDB.unblock();
  assert.ok(indexedDB.entries.get(DOS_DISK_DATABASE)===undefined,'late blocked open aborts creation');store.close();
  await expectCode(setup({crypto:null}).store.save({filename:'x.img',bytes:disk()}),'UNAVAILABLE');
});
test('close during database open closes the late connection without creating a store',async () => {
  const {store,indexedDB}=setup();const pending=store.list();store.close();
  await expectCode(pending,'CLOSED');assert.equal(indexedDB.entries.size,0);
});
test('unexpected database/object store schemas are rejected without deleting saved records',async () => {
  const {store,indexedDB}=setup();const saved=await store.save({filename:'x.img',bytes:disk()});store.close();
  indexedDB.entries.get(DOS_DISK_DATABASE).storeNames.push('unexpected');
  await expectCode(setup({indexedDB}).store.list(),'CORRUPT_RECORD');assert.ok(indexedDB.records.has(saved.id));
  indexedDB.entries.get(DOS_DISK_DATABASE).storeNames.pop();indexedDB.entries.get(DOS_DISK_DATABASE).keyPath='filename';
  await expectCode(setup({indexedDB}).store.list(),'CORRUPT_RECORD');assert.ok(indexedDB.records.has(saved.id));
});

// Atomic writes, rollback and cross-tab compare-and-swap.
test('replace requires the exact revision, advances it, and preserves creation time',async () => {
  let time=1000;const {store}=setup({now:()=>time});const first=await store.save({filename:'x.img',bytes:disk()});time=2000;
  const second=await store.save({id:first.id,expectedRevision:1,filename:'renamed.img',bytes:disk(4)});
  assert.equal(second.id,first.id);assert.equal(second.revision,2);assert.equal(second.createdAt,1000);assert.equal(second.updatedAt,2000);
  assert.deepEqual((await store.read(first.id)).bytes,disk(4));
  await expectCode(store.save({id:first.id,filename:'x.img',bytes:disk()}),'INVALID_INPUT');
  await expectCode(store.save({id:first.id,expectedRevision:1,filename:'x.img',bytes:disk()}),'CONFLICT');
  await expectCode(store.remove({id:first.id,expectedRevision:1}),'CONFLICT');
  assert.equal(await store.remove({id:first.id,expectedRevision:2}),true);assert.equal(await store.read(first.id),null);
  await expectCode(store.remove({id:first.id,expectedRevision:2}),'NOT_FOUND');store.close();
});
test('simultaneous cross-connection updates commit one revision and reject the stale writer',async () => {
  const {store,indexedDB}=setup();const other=setup({indexedDB}).store;const first=await store.save({filename:'x.img',bytes:disk()});
  const updates=[disk(1),disk(2)];const results=await Promise.allSettled([store,other].map((tab,i)=>tab.save({id:first.id,expectedRevision:1,filename:'x.img',bytes:updates[i]})));
  const winner=results.findIndex(result=>result.status==='fulfilled');assert.ok(winner>=0);
  assert.equal(results.filter(result=>result.status==='fulfilled').length,1);
  assert.equal(results[1-winner].reason.code,'CONFLICT');const current=await store.read(first.id);
  assert.equal(current.revision,2);assert.deepEqual(current.bytes,updates[winner]);store.close();other.close();
});
test('concurrent fresh copies and deletes never overwrite or resurrect a newer snapshot',async () => {
  const {store,indexedDB}=setup();const other=setup({indexedDB}).store;
  const results=await Promise.allSettled([store,other].map(tab=>tab.save({filename:'same.img',bytes:disk()})));
  const good=results.filter(result=>result.status==='fulfilled');assert.ok(good.length>=1);
  for(const result of results.filter(result=>result.status==='rejected'))assert.equal(result.reason.code,'CONFLICT');
  assert.equal((await store.list()).length,good.length);
  const first=good[0].value;
  const change=await Promise.allSettled([
    store.remove({id:first.id,expectedRevision:1}),
    other.save({id:first.id,expectedRevision:1,filename:'changed.img',bytes:disk(5)}),
  ]);
  assert.equal(change.filter(result=>result.status==='fulfilled').length,1);
  assert.ok(['CONFLICT','NOT_FOUND'].includes(change.find(result=>result.status==='rejected').reason.code));
  const after=await store.read(first.id);if(after) { assert.equal(after.revision,2);assert.deepEqual(after.bytes,disk(5)); }
  store.close();other.close();
});
test('request success is not committed success and interrupted commits leave all old bytes intact',async () => {
  const {store,indexedDB}=setup();const first=await store.save({filename:'x.img',bytes:disk()});
  for(const failure of [{stage:'request',name:'QuotaExceededError'},{stage:'commit',name:'QuotaExceededError'},{stage:'commit',name:'AbortError'}]) {
    indexedDB.failure=failure;const replacement=disk(23);
    await expectCode(store.save({id:first.id,expectedRevision:1,filename:'new.img',bytes:replacement}),failure.name==='QuotaExceededError'?'QUOTA_EXCEEDED':'TRANSACTION_ABORTED');
    assert.deepEqual((await store.read(first.id)).bytes,disk());assert.equal((await store.list()).length,1);assert.deepEqual(replacement,disk(23));
  }
  let paused,notify;const reached=new Promise(resolve=>notify=resolve);indexedDB.beforeCommit=tx=>{paused=tx;notify();return false;};
  let resolved=false;const pending=store.save({id:first.id,expectedRevision:1,filename:'new.img',bytes:disk(2)}).then(value=>{resolved=true;return value;});
  await reached;await tick();assert.equal(resolved,false);assert.equal(indexedDB.records.get(first.id).revision,1);
  paused.commit();assert.equal((await pending).revision,2);store.close();
});
test('interrupted removal and close during write roll back rather than remove the old copy',async () => {
  const {store,indexedDB}=setup();const first=await store.save({filename:'x.img',bytes:disk()});indexedDB.failure={stage:'commit',name:'AbortError'};
  await expectCode(store.remove({id:first.id,expectedRevision:1}),'TRANSACTION_ABORTED');assert.ok(indexedDB.records.has(first.id));
  let notify;const paused=new Promise(resolve=>notify=resolve);indexedDB.beforeCommit=()=>{notify();return false;};
  const pending=store.save({id:first.id,expectedRevision:1,filename:'new.img',bytes:disk(2)});await paused;store.close();
  await expectCode(pending,'TRANSACTION_ABORTED');assert.equal(indexedDB.records.get(first.id).revision,1);
});
test('SHA-256 is awaited only outside active IndexedDB transactions',async () => {
  const indexedDB=new ProtocolIDB();let digests=0;
  const crypto={getRandomValues:webcrypto.getRandomValues.bind(webcrypto),subtle:{digest:async (...args)=>{
    assert.equal(indexedDB.active.size,0,'hashing inside a transaction risks browser auto-commit');digests++;await tick();return webcrypto.subtle.digest(...args);
  }}};
  const {store}=setup({indexedDB,crypto});const first=await store.save({filename:'x.img',bytes:disk()});
  await store.list();await store.read(first.id);await store.save({id:first.id,expectedRevision:1,filename:'x.img',bytes:disk(4)});
  await store.remove({id:first.id,expectedRevision:2});assert.ok(digests>=6);store.close();
});

// Validation, integrity and finite quotas. No automatic eviction or repair.
test('strict inputs fail before disk storage opens',async () => {
  const {store,indexedDB}=setup();
  for(const filename of ['', 'x.xex','a/b.img','a\\b.img','\0.img','x'.repeat(256)+'.img'])await expectCode(store.save({filename,bytes:disk()}),'INVALID_INPUT');
  for(const bytes of [[],disk().buffer,undefined,new Uint8Array(15),new Uint8Array(16*1024*1024+1),new Uint8Array(400),disk().subarray(0,-1)])await expectCode(store.save({filename:'x.img',bytes}),'INVALID_INPUT');
  for(const revision of [undefined,null,0,-1,1.2,NaN,Number.MAX_SAFE_INTEGER+1])await expectCode(store.save({id:'disk_'+'a'.repeat(32),expectedRevision:revision,filename:'x.img',bytes:disk()}),'INVALID_INPUT');
  await expectCode(store.save({expectedRevision:1,filename:'x.img',bytes:disk()}),'INVALID_INPUT');
  await expectCode(store.save(null),'INVALID_INPUT');await expectCode(store.read('filename.img'),'INVALID_INPUT');await expectCode(store.remove(null),'INVALID_INPUT');
  assert.equal(indexedDB.opens.length,0);store.close();
});
test('eight-copy and aggregate-byte limits reject instead of evicting existing copies',async () => {
  assert.deepEqual(DOS_DISK_LIMITS,{maxDiskBytes:DOS_DISK_BYTES,maxRecords:8,maxTotalBytes:8*DOS_DISK_BYTES});
  const {store}=setup();const saved=[];for(let i=0;i<8;i++)saved.push(await store.save({filename:'same.img',bytes:disk(i)}));
  await expectCode(store.save({filename:'ninth.img',bytes:disk(9)}),'QUOTA_EXCEEDED');assert.equal((await store.list()).length,8);
  for(let i=0;i<8;i++)assert.deepEqual((await store.read(saved[i].id)).bytes,disk(i));
  assert.equal((await store.save({id:saved[0].id,expectedRevision:1,filename:'replace.img',bytes:disk(99)})).revision,2);
  store.close();const bounded=setup({maxTotalBytes:DOS_DISK_BYTES}).store;
  const first=await bounded.save({filename:'one.img',bytes:disk()});
  await expectCode(bounded.save({filename:'two.img',bytes:disk(2)}),'QUOTA_EXCEEDED');
  assert.deepEqual((await bounded.read(first.id)).bytes,disk());
  await bounded.remove({id:first.id,expectedRevision:1});
  await bounded.save({filename:'three.img',bytes:disk(3)});assert.equal((await bounded.list()).length,1);bounded.close();
});
test('limits cannot be expanded by options and invalid timestamps cannot create copies',async () => {
  for(const options of [{maxRecords:9},{maxRecords:0},{maxTotalBytes:8*DOS_DISK_BYTES+1},{maxTotalBytes:NaN},{now:3}])assert.throws(()=>setup(options),{code:'INVALID_INPUT'});
  const {store}=setup({now:()=>-1});await expectCode(store.save({filename:'x.img',bytes:disk()}),'INVALID_INPUT');assert.deepEqual(await store.list(),[]);store.close();
});
test('tampered bytes, hashes, geometry and metadata reject read/list/save/delete without repair',async () => {
  const mutations=[
    r=>{new Uint8Array(r.bytes)[20]^=255;},r=>{r.sha256='0'.repeat(64);},r=>{r.sha256='bad';},
    r=>{new Uint8Array(r.bytes)[510]=0;r.sha256=hash(new Uint8Array(r.bytes));},r=>{r.byteLength++;},
    r=>{r.revision=0;},r=>{r.schemaVersion=2;},r=>{r.filename='../x.img';},r=>{r.updatedAt=-1;},
    r=>{r.bytes=new Uint8Array(r.bytes);},r=>{r.unrecognized=true;},r=>{delete r.createdAt;},
  ];
  for(const mutate of mutations) {
    const {store,indexedDB}=setup();const first=await store.save({filename:'x.img',bytes:disk()});
    mutate(indexedDB.records.get(first.id));const corrupted=clone(indexedDB.records.get(first.id));
    await expectCode(store.read(first.id),'CORRUPT_RECORD');await expectCode(store.list(),'CORRUPT_RECORD');
    await expectCode(store.save({filename:'new.img',bytes:disk(2)}),'CORRUPT_RECORD');
    await expectCode(store.remove({id:first.id,expectedRevision:1}),'CORRUPT_RECORD');
    assert.deepEqual(indexedDB.records.get(first.id),corrupted);assert.equal(indexedDB.records.size,1);store.close();
  }
});
test('identifier collisions, key mismatches and revision overflow cannot overwrite a saved copy',async () => {
  const crypto={subtle:webcrypto.subtle,getRandomValues:bytes=>{bytes.fill(1);return bytes;}};
  const {store,indexedDB}=setup({crypto});const first=await store.save({filename:'x.img',bytes:disk()});
  await expectCode(store.save({filename:'same.img',bytes:disk(2)}),'CONFLICT');assert.deepEqual((await store.read(first.id)).bytes,disk());
  indexedDB.records.get(first.id).revision=Number.MAX_SAFE_INTEGER;
  await expectCode(store.save({id:first.id,expectedRevision:Number.MAX_SAFE_INTEGER,filename:'x.img',bytes:disk(2)}),'CONFLICT');
  indexedDB.records.get(first.id).id='disk_'+'b'.repeat(32);
  await expectCode(store.read(first.id),'CORRUPT_RECORD');await expectCode(store.list(),'CORRUPT_RECORD');assert.equal(indexedDB.records.size,1);store.close();
});

test('unchanged revision with tampered bytes between preflight and write is still rejected',async () => {
  const indexedDB=new ProtocolIDB();let tamper=null;
  const crypto={getRandomValues:webcrypto.getRandomValues.bind(webcrypto),subtle:{digest:async (...args)=>{
    const result=await webcrypto.subtle.digest(...args);
    if(tamper && hash(new Uint8Array(args[1]))===tamper.sha256) {
      new Uint8Array(indexedDB.records.get(tamper.id).bytes)[30]^=255;tamper=null;
    }
    return result;
  }}};
  const {store}=setup({indexedDB,crypto});const first=await store.save({filename:'x.img',bytes:disk()});
  tamper=first;await expectCode(store.save({id:first.id,expectedRevision:1,filename:'new.img',bytes:disk(1)}),'CONFLICT');
  assert.equal(indexedDB.records.get(first.id).revision,1);assert.equal(indexedDB.records.get(first.id).filename,'x.img');
  assert.notDeepEqual(new Uint8Array(indexedDB.records.get(first.id).bytes),disk());store.close();
});
test('unrelated concurrent copy during preflight conservatively rejects without clobbering either copy',async () => {
  const indexedDB=new ProtocolIDB();let beforeHashReturns=null;
  const crypto={getRandomValues:webcrypto.getRandomValues.bind(webcrypto),subtle:{digest:async (...args)=>{
    const result=await webcrypto.subtle.digest(...args);
    if(beforeHashReturns && hash(new Uint8Array(args[1]))===hash(disk())) {
      const hook=beforeHashReturns;beforeHashReturns=null;await hook();
    }
    return result;
  }}};
  const {store}=setup({indexedDB,crypto});const other=setup({indexedDB}).store;
  const first=await store.save({filename:'x.img',bytes:disk()});
  beforeHashReturns=()=>other.save({filename:'other.img',bytes:disk(2)});
  await expectCode(store.save({id:first.id,expectedRevision:1,filename:'new.img',bytes:disk(1)}),'CONFLICT');
  const listed=await store.list();assert.equal(listed.length,2);assert.deepEqual((await store.read(first.id)).bytes,disk());
  assert.deepEqual((await store.read(listed.find(item=>item.filename==='other.img').id)).bytes,disk(2));store.close();other.close();
});
test('exact 2.88 MB geometry and arbitrary guest file bytes round trip without rebuilding',async () => {
  const {store}=setup();const bytes=disk(234);bytes[100000]=127;
  const saved=await store.save({filename:'workspace.img',bytes});assert.equal(saved.byteLength,DOS_DISK_BYTES);
  assert.deepEqual((await store.read(saved.id)).bytes,bytes);store.close();
});
test('a failed crypto operation never changes saved copies or consumes a new slot',async () => {
  let reject=false;const crypto={getRandomValues:webcrypto.getRandomValues.bind(webcrypto),subtle:{digest:async (...args)=>{
    if(reject)throw namedError('OperationError');return webcrypto.subtle.digest(...args);
  }}};
  const {store,indexedDB}=setup({crypto});const first=await store.save({filename:'x.img',bytes:disk()});const before=clone(indexedDB.records.get(first.id));reject=true;
  await expectCode(store.save({id:first.id,expectedRevision:1,filename:'new.img',bytes:disk(2)}),'UNAVAILABLE');
  assert.deepEqual(indexedDB.records.get(first.id),before);assert.equal(indexedDB.records.size,1);store.close();
});
test('version changes release the old connection and reconnect without erasing data',async () => {
  const {store,indexedDB}=setup();const first=await store.save({filename:'x.img',bytes:disk()});
  const connection=indexedDB.entries.get(DOS_DISK_DATABASE).connections[0];connection.onversionchange();
  assert.equal(connection.closed,true);assert.deepEqual((await store.read(first.id)).bytes,disk());assert.equal(indexedDB.opens.length,2);store.close();
});
