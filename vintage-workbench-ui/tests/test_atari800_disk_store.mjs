// SPDX-License-Identifier: MIT
// In-memory IndexedDB transaction PROTOCOL tests, not real-browser acceptance.
// This fake deliberately models queued transactions, cursor events, cloning,
// rollback, request-success-before-commit, and cross-connection serialization.
// Real-browser quota, private mode, reload and multi-tab checks remain manual QA.
import test from 'node:test';
import assert from 'node:assert/strict';
import {webcrypto,createHash} from 'node:crypto';
import {
  createAtari800DiskStore,Atari800DiskStoreError,ATARI800_DISK_DATABASE,
  ATARI800_DISK_STORE,ATARI800_DISK_LIMITS,
} from '../src/emulators/atari800-disk-store.mjs';

const clone = value => structuredClone(value);
const later = callback => setImmediate(callback);
const tick = () => new Promise(resolve => later(resolve));
const namedError = (name,message=name) => Object.assign(new Error(message),{name});
const hash = bytes => createHash('sha256').update(bytes).digest('hex');
const copyMap = records => new Map([...records].map(([key,value]) => [key,clone(value)]));
function atr(seed = 0, sectors = 3) {
  const bytes = new Uint8Array(16 + 128*sectors), paragraphs = (bytes.length-16)/16;
  bytes.set([0x96,0x02,paragraphs&255,(paragraphs>>>8)&255,128,0,(paragraphs>>>16)&255,0]);
  for(let i=16;i<bytes.length;i++) bytes[i]=(i+seed)&255;
  return bytes;
}
function names(values) { return {length:values.length,contains:name => values.includes(name)}; }

class ProtocolIDB {
  constructor() { this.entries=new Map();this.opens=[];this.active=new Set();this.log=[];this.failure=null; }
  get records() { return this.entries.get(ATARI800_DISK_DATABASE).records; }
  open(name,version) {
    this.opens.push({name,version});
    if(this.throwOnOpen) throw namedError(this.throwOnOpen);
    const request = {};
    later(() => {
      if(this.rejectOpen) { request.error=namedError(this.rejectOpen);request.onerror?.();return; }
      if(this.blockOpen) { request.onblocked?.();this.unblock=() => this.finishOpen(request,name,version);return; }
      this.finishOpen(request,name,version);
    });
    return request;
  }
  finishOpen(request,name,version) {
    let entry=this.entries.get(name), fresh=!entry;
    if(!entry) { entry={records:new Map(),storeNames:[],queue:[],running:false,connections:[]};this.entries.set(name,entry); }
    if(this.extraStore && fresh)entry.storeNames.push('unexpected');
    const db = {
      closed:false,
      get objectStoreNames() { return names(entry.storeNames); },
      createObjectStore:(store,options) => {
        this.log.push(['createObjectStore',store]);entry.storeNames.push(store);entry.keyPath=options.keyPath;entry.autoIncrement=!!options.autoIncrement;
      },
      transaction:(store,mode) => {
        if(db.closed)throw namedError('InvalidStateError');
        if(store!==ATARI800_DISK_STORE)throw new Error('Unexpected store access.');
        if(this.throwOnTransaction)throw namedError(this.throwOnTransaction);
        const tx=new ProtocolTransaction(this,entry,mode);entry.queue.push(tx);this.pump(entry);return tx;
      },
      close:() => { db.closed=true; },
    };
    entry.connections.push(db);request.result=db;
    if(fresh) {
      let aborted=false;
      request.transaction={abort:() => { aborted=true; }};
      request.onupgradeneeded?.({oldVersion:0});
      if(aborted) { this.entries.delete(name);request.error=namedError('AbortError');request.onerror?.();return; }
    }
    request.onsuccess?.();
  }
  pump(entry) {
    if(entry.running || !entry.queue.length)return;
    entry.running=true;const tx=entry.queue.shift();
    later(() => { if(!tx.done)tx.start();else { entry.running=false;this.pump(entry); } });
  }
  finish(tx) { this.active.delete(tx);tx.entry.running=false;this.pump(tx.entry); }
}
class ProtocolTransaction {
  constructor(factory,entry,mode) {
    this.factory=factory;this.entry=entry;this.mode=mode;this.queue=[];this.done=false;this.changed=false;
    factory.log.push(['transaction',mode]);
  }
  start() { this.records=copyMap(this.entry.records);this.factory.active.add(this);this.run(); }
  objectStore() {
    const write=(kind,key,value) => {
      if(this.mode!=='readwrite')throw namedError('ReadOnlyError');
      const owned=value===undefined?undefined:clone(value); // IDB clones on enqueue.
      return this.enqueue(() => {
        if(this.factory.failure?.stage==='request') { const failure=this.factory.failure;this.factory.failure=null;throw namedError(failure.name); }
        if(kind==='add' && this.records.has(key))throw namedError('ConstraintError');
        if(kind==='delete')this.records.delete(key);else this.records.set(key,owned);
        this.changed=true;return key;
      });
    };
    return {
      keyPath:this.entry.keyPath,autoIncrement:this.entry.autoIncrement,
      get:id => this.enqueue(() => clone(this.records.get(id))),
      add:value => write('add',value.id,value),put:value => write('put',value.id,value),delete:id => write('delete',id),
      openCursor:() => {
        let index=0,keys;
        const request={};
        const advance=() => {
          keys??=[...this.records.keys()].sort();
          if(index===keys.length)return null;
          const key=keys[index++];
          return {primaryKey:key,value:clone(this.records.get(key)),continue:() => this.enqueue(advance,request)};
        };
        return this.enqueue(advance,request);
      },
    };
  }
  enqueue(action,request={}) {
    if(this.done)throw namedError('TransactionInactiveError');
    this.queue.push({action,request});return request;
  }
  run() {
    if(this.done)return;
    const next=this.queue.shift();
    if(!next) {
      if(this.mode==='readwrite' && this.factory.beforeCommit) {
        const hook=this.factory.beforeCommit;this.factory.beforeCommit=null;
        if(hook(this)===false)return;
      }
      this.commit();return;
    }
    const {action,request}=next;
    try { request.result=action();request.onsuccess?.({target:request}); }
    catch(error) {
      request.error=error;request.onerror?.({target:request});this.error=error;
      this.onerror?.({target:request});this.abort();return;
    }
    later(() => this.run());
  }
  commit() {
    if(this.done)return;
    if(this.mode==='readwrite' && this.factory.failure?.stage==='commit') {
      const failure=this.factory.failure;this.factory.failure=null;this.error=namedError(failure.name);this.abort();return;
    }
    if(this.mode==='readwrite')this.entry.records=copyMap(this.records);
    this.done=true;this.factory.finish(this);this.oncomplete?.();
  }
  abort() {
    if(this.done)throw namedError('InvalidStateError');
    this.done=true;this.error??=namedError('AbortError');
    later(() => { if(this.factory.active.has(this))this.factory.finish(this);this.onabort?.(); });
  }
}
function setup(options={}) {
  const indexedDB=options.indexedDB??new ProtocolIDB();
  const store=createAtari800DiskStore({indexedDB,crypto:webcrypto,now:() => 1000,...options});
  return {indexedDB,store};
}
async function expectCode(promise,code) {
  await assert.rejects(promise,error => {
    assert.ok(error instanceof Atari800DiskStoreError);assert.equal(error.code,code);
    assert.match(error.message,/This storage operation did not change the mounted disk/);return true;
  });
}

// Lifecycle and isolation.
test('construction is opt-in/lazy and only opens the dedicated disk database',async () => {
  const {store,indexedDB}=setup();assert.deepEqual(indexedDB.opens,[]);
  assert.deepEqual(await store.list(),[]);
  assert.deepEqual(indexedDB.opens,[{name:ATARI800_DISK_DATABASE,version:1}]);
  assert.equal(ATARI800_DISK_DATABASE,'second-life-atari800-disk-copies');
  assert.deepEqual(indexedDB.log.filter(row=>row[0]==='createObjectStore'),[['createObjectStore',ATARI800_DISK_STORE]]);
  assert.ok(Object.isFrozen(store));store.close();
});
test('save, list and read preserve ATR bytes, metadata, protection, hashes and filename duplicates',async () => {
  const {store,indexedDB}=setup();const bytes=atr();bytes.set([12,21,34,43,56,65,78,1],8);
  const first=await store.save({filename:'My Disk.ATR',bytes});
  const second=await store.save({filename:'My Disk.ATR',bytes});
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
    const {store}=setup();const original=atr(12),input=make(original.slice());
    const pending=store.save({filename:'copy.atr',bytes:input});input.fill(0);
    const saved=await pending,read=await store.read(saved.id),listed=await store.list();
    assert.ok(Object.isFrozen(saved));assert.ok(Object.isFrozen(read));assert.ok(Object.isFrozen(listed));assert.ok(Object.isFrozen(listed[0]));
    assert.throws(()=>{read.filename='other.atr';},TypeError);assert.throws(()=>listed.push(saved),TypeError);
    const detached=read.bytes;detached.fill(0);assert.notEqual(detached,read.bytes);
    assert.deepEqual(read.bytes,original);assert.deepEqual((await store.read(saved.id)).bytes,original);
    store.close();
  }
});
test('close is idempotent and prevents reopening or writes after hashing',async () => {
  const {store,indexedDB}=setup();store.close();store.close();
  await expectCode(store.list(),'CLOSED');await expectCode(store.read('disk_'+'a'.repeat(32)),'CLOSED');
  await expectCode(store.save({filename:'x.atr',bytes:atr()}),'CLOSED');assert.equal(indexedDB.opens.length,0);
  let resume,entered;const hashing=new Promise(resolve=>entered=resolve);
  const second=setup({crypto:{getRandomValues:webcrypto.getRandomValues.bind(webcrypto),subtle:{digest:async (...args) => {
    entered();await new Promise(resolve=>resume=resolve);return webcrypto.subtle.digest(...args);
  }}}});
  const pending=second.store.save({filename:'x.atr',bytes:atr()});await hashing;second.store.close();resume();
  await expectCode(pending,'CLOSED');assert.equal(second.indexedDB.opens.length,0);
});
test('unavailable, security-denied, blocked and failed opens report recoverable errors',async () => {
  await expectCode(setup({indexedDB:null}).store.list(),'UNAVAILABLE');
  for(const field of ['throwOnOpen','rejectOpen']) { const indexedDB=new ProtocolIDB();indexedDB[field]='SecurityError';await expectCode(setup({indexedDB}).store.list(),'UNAVAILABLE'); }
  const indexedDB=new ProtocolIDB();indexedDB.blockOpen=true;const {store}=setup({indexedDB});
  await expectCode(store.list(),'BLOCKED');indexedDB.unblock();
  assert.ok(indexedDB.entries.get(ATARI800_DISK_DATABASE)===undefined,'late blocked open aborts creation');store.close();
  await expectCode(setup({crypto:null}).store.save({filename:'x.atr',bytes:atr()}),'UNAVAILABLE');
});
test('close during database open closes the late connection without creating a store',async () => {
  const {store,indexedDB}=setup();const pending=store.list();store.close();
  await expectCode(pending,'CLOSED');assert.equal(indexedDB.entries.size,0);
});
test('unexpected database/object store schemas are rejected without deleting saved records',async () => {
  const {store,indexedDB}=setup();const saved=await store.save({filename:'x.atr',bytes:atr()});store.close();
  indexedDB.entries.get(ATARI800_DISK_DATABASE).storeNames.push('unexpected');
  await expectCode(setup({indexedDB}).store.list(),'CORRUPT_RECORD');assert.ok(indexedDB.records.has(saved.id));
  indexedDB.entries.get(ATARI800_DISK_DATABASE).storeNames.pop();indexedDB.entries.get(ATARI800_DISK_DATABASE).keyPath='filename';
  await expectCode(setup({indexedDB}).store.list(),'CORRUPT_RECORD');assert.ok(indexedDB.records.has(saved.id));
});

// Atomic writes, rollback and cross-tab compare-and-swap.
test('replace requires the exact revision, advances it, and preserves creation time',async () => {
  let time=1000;const {store}=setup({now:()=>time});const first=await store.save({filename:'x.atr',bytes:atr()});time=2000;
  const second=await store.save({id:first.id,expectedRevision:1,filename:'renamed.atr',bytes:atr(4)});
  assert.equal(second.id,first.id);assert.equal(second.revision,2);assert.equal(second.createdAt,1000);assert.equal(second.updatedAt,2000);
  assert.deepEqual((await store.read(first.id)).bytes,atr(4));
  await expectCode(store.save({id:first.id,filename:'x.atr',bytes:atr()}),'INVALID_INPUT');
  await expectCode(store.save({id:first.id,expectedRevision:1,filename:'x.atr',bytes:atr()}),'CONFLICT');
  await expectCode(store.remove({id:first.id,expectedRevision:1}),'CONFLICT');
  assert.equal(await store.remove({id:first.id,expectedRevision:2}),true);assert.equal(await store.read(first.id),null);
  await expectCode(store.remove({id:first.id,expectedRevision:2}),'NOT_FOUND');store.close();
});
test('simultaneous cross-connection updates commit one revision and reject the stale writer',async () => {
  const {store,indexedDB}=setup();const other=setup({indexedDB}).store;const first=await store.save({filename:'x.atr',bytes:atr()});
  const updates=[atr(1),atr(2)];const results=await Promise.allSettled([store,other].map((tab,i)=>tab.save({id:first.id,expectedRevision:1,filename:'x.atr',bytes:updates[i]})));
  const winner=results.findIndex(result=>result.status==='fulfilled');assert.ok(winner>=0);
  assert.equal(results.filter(result=>result.status==='fulfilled').length,1);
  assert.equal(results[1-winner].reason.code,'CONFLICT');const current=await store.read(first.id);
  assert.equal(current.revision,2);assert.deepEqual(current.bytes,updates[winner]);store.close();other.close();
});
test('concurrent fresh copies and deletes never overwrite or resurrect a newer snapshot',async () => {
  const {store,indexedDB}=setup();const other=setup({indexedDB}).store;
  const results=await Promise.allSettled([store,other].map(tab=>tab.save({filename:'same.atr',bytes:atr()})));
  const good=results.filter(result=>result.status==='fulfilled');assert.ok(good.length>=1);
  for(const result of results.filter(result=>result.status==='rejected'))assert.equal(result.reason.code,'CONFLICT');
  assert.equal((await store.list()).length,good.length);
  const first=good[0].value;
  const change=await Promise.allSettled([
    store.remove({id:first.id,expectedRevision:1}),
    other.save({id:first.id,expectedRevision:1,filename:'changed.atr',bytes:atr(5)}),
  ]);
  assert.equal(change.filter(result=>result.status==='fulfilled').length,1);
  assert.ok(['CONFLICT','NOT_FOUND'].includes(change.find(result=>result.status==='rejected').reason.code));
  const after=await store.read(first.id);if(after) { assert.equal(after.revision,2);assert.deepEqual(after.bytes,atr(5)); }
  store.close();other.close();
});
test('request success is not committed success and interrupted commits leave all old bytes intact',async () => {
  const {store,indexedDB}=setup();const first=await store.save({filename:'x.atr',bytes:atr()});
  for(const failure of [{stage:'request',name:'QuotaExceededError'},{stage:'commit',name:'QuotaExceededError'},{stage:'commit',name:'AbortError'}]) {
    indexedDB.failure=failure;const replacement=atr(23);
    await expectCode(store.save({id:first.id,expectedRevision:1,filename:'new.atr',bytes:replacement}),failure.name==='QuotaExceededError'?'QUOTA_EXCEEDED':'TRANSACTION_ABORTED');
    assert.deepEqual((await store.read(first.id)).bytes,atr());assert.equal((await store.list()).length,1);assert.deepEqual(replacement,atr(23));
  }
  let paused,notify;const reached=new Promise(resolve=>notify=resolve);indexedDB.beforeCommit=tx=>{paused=tx;notify();return false;};
  let resolved=false;const pending=store.save({id:first.id,expectedRevision:1,filename:'new.atr',bytes:atr(2)}).then(value=>{resolved=true;return value;});
  await reached;await tick();assert.equal(resolved,false);assert.equal(indexedDB.records.get(first.id).revision,1);
  paused.commit();assert.equal((await pending).revision,2);store.close();
});
test('interrupted removal and close during write roll back rather than remove the old copy',async () => {
  const {store,indexedDB}=setup();const first=await store.save({filename:'x.atr',bytes:atr()});indexedDB.failure={stage:'commit',name:'AbortError'};
  await expectCode(store.remove({id:first.id,expectedRevision:1}),'TRANSACTION_ABORTED');assert.ok(indexedDB.records.has(first.id));
  let notify;const paused=new Promise(resolve=>notify=resolve);indexedDB.beforeCommit=()=>{notify();return false;};
  const pending=store.save({id:first.id,expectedRevision:1,filename:'new.atr',bytes:atr(2)});await paused;store.close();
  await expectCode(pending,'TRANSACTION_ABORTED');assert.equal(indexedDB.records.get(first.id).revision,1);
});
test('SHA-256 is awaited only outside active IndexedDB transactions',async () => {
  const indexedDB=new ProtocolIDB();let digests=0;
  const crypto={getRandomValues:webcrypto.getRandomValues.bind(webcrypto),subtle:{digest:async (...args)=>{
    assert.equal(indexedDB.active.size,0,'hashing inside a transaction risks browser auto-commit');digests++;await tick();return webcrypto.subtle.digest(...args);
  }}};
  const {store}=setup({indexedDB,crypto});const first=await store.save({filename:'x.atr',bytes:atr()});
  await store.list();await store.read(first.id);await store.save({id:first.id,expectedRevision:1,filename:'x.atr',bytes:atr(4)});
  await store.remove({id:first.id,expectedRevision:2});assert.ok(digests>=6);store.close();
});

// Validation, integrity and finite quotas. No automatic eviction or repair.
test('strict inputs fail before disk storage opens',async () => {
  const {store,indexedDB}=setup();
  for(const filename of ['', 'x.xex','a/b.atr','a\\b.atr','\0.atr','x'.repeat(256)+'.atr'])await expectCode(store.save({filename,bytes:atr()}),'INVALID_INPUT');
  for(const bytes of [[],atr().buffer,undefined,new Uint8Array(15),new Uint8Array(16*1024*1024+1),new Uint8Array(400),atr().subarray(0,-1)])await expectCode(store.save({filename:'x.atr',bytes}),'INVALID_INPUT');
  for(const revision of [undefined,null,0,-1,1.2,NaN,Number.MAX_SAFE_INTEGER+1])await expectCode(store.save({id:'disk_'+'a'.repeat(32),expectedRevision:revision,filename:'x.atr',bytes:atr()}),'INVALID_INPUT');
  await expectCode(store.save({expectedRevision:1,filename:'x.atr',bytes:atr()}),'INVALID_INPUT');
  await expectCode(store.save(null),'INVALID_INPUT');await expectCode(store.read('filename.atr'),'INVALID_INPUT');await expectCode(store.remove(null),'INVALID_INPUT');
  assert.equal(indexedDB.opens.length,0);store.close();
});
test('eight-copy and aggregate-byte limits reject instead of evicting existing copies',async () => {
  assert.deepEqual(ATARI800_DISK_LIMITS,{maxDiskBytes:16777216,maxRecords:8,maxTotalBytes:67108864});
  const {store}=setup();const saved=[];for(let i=0;i<8;i++)saved.push(await store.save({filename:'same.atr',bytes:atr(i)}));
  await expectCode(store.save({filename:'ninth.atr',bytes:atr(9)}),'QUOTA_EXCEEDED');assert.equal((await store.list()).length,8);
  for(let i=0;i<8;i++)assert.deepEqual((await store.read(saved[i].id)).bytes,atr(i));
  assert.equal((await store.save({id:saved[0].id,expectedRevision:1,filename:'replace.atr',bytes:atr(99)})).revision,2);
  store.close();const bounded=setup({maxTotalBytes:800}).store;const first=await bounded.save({filename:'one.atr',bytes:atr()});
  await bounded.save({filename:'two.atr',bytes:atr()});
  await expectCode(bounded.save({id:first.id,expectedRevision:1,filename:'bigger.atr',bytes:atr(1,4)}),'QUOTA_EXCEEDED');
  assert.deepEqual((await bounded.read(first.id)).bytes,atr());await bounded.remove({id:first.id,expectedRevision:1});
  await bounded.save({filename:'three.atr',bytes:atr(3)});assert.equal((await bounded.list()).length,2);bounded.close();
});
test('limits cannot be expanded by options and invalid timestamps cannot create copies',async () => {
  for(const options of [{maxRecords:9},{maxRecords:0},{maxTotalBytes:67108865},{maxTotalBytes:NaN},{now:3}])assert.throws(()=>setup(options),{code:'INVALID_INPUT'});
  const {store}=setup({now:()=>-1});await expectCode(store.save({filename:'x.atr',bytes:atr()}),'INVALID_INPUT');assert.deepEqual(await store.list(),[]);store.close();
});
test('tampered bytes, hashes, geometry and metadata reject read/list/save/delete without repair',async () => {
  const mutations=[
    r=>{new Uint8Array(r.bytes)[20]^=255;},r=>{r.sha256='0'.repeat(64);},r=>{r.sha256='bad';},
    r=>{new Uint8Array(r.bytes)[0]=0;r.sha256=hash(new Uint8Array(r.bytes));},r=>{r.byteLength++;},
    r=>{r.revision=0;},r=>{r.schemaVersion=2;},r=>{r.filename='../x.atr';},r=>{r.updatedAt=-1;},
    r=>{r.bytes=new Uint8Array(r.bytes);},r=>{r.unrecognized=true;},r=>{delete r.createdAt;},
  ];
  for(const mutate of mutations) {
    const {store,indexedDB}=setup();const first=await store.save({filename:'x.atr',bytes:atr()});
    mutate(indexedDB.records.get(first.id));const corrupted=clone(indexedDB.records.get(first.id));
    await expectCode(store.read(first.id),'CORRUPT_RECORD');await expectCode(store.list(),'CORRUPT_RECORD');
    await expectCode(store.save({filename:'new.atr',bytes:atr(2)}),'CORRUPT_RECORD');
    await expectCode(store.remove({id:first.id,expectedRevision:1}),'CORRUPT_RECORD');
    assert.deepEqual(indexedDB.records.get(first.id),corrupted);assert.equal(indexedDB.records.size,1);store.close();
  }
});
test('identifier collisions, key mismatches and revision overflow cannot overwrite a saved copy',async () => {
  const crypto={subtle:webcrypto.subtle,getRandomValues:bytes=>{bytes.fill(1);return bytes;}};
  const {store,indexedDB}=setup({crypto});const first=await store.save({filename:'x.atr',bytes:atr()});
  await expectCode(store.save({filename:'same.atr',bytes:atr(2)}),'CONFLICT');assert.deepEqual((await store.read(first.id)).bytes,atr());
  indexedDB.records.get(first.id).revision=Number.MAX_SAFE_INTEGER;
  await expectCode(store.save({id:first.id,expectedRevision:Number.MAX_SAFE_INTEGER,filename:'x.atr',bytes:atr(2)}),'CONFLICT');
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
  const {store}=setup({indexedDB,crypto});const first=await store.save({filename:'x.atr',bytes:atr()});
  tamper=first;await expectCode(store.save({id:first.id,expectedRevision:1,filename:'new.atr',bytes:atr(1)}),'CONFLICT');
  assert.equal(indexedDB.records.get(first.id).revision,1);assert.equal(indexedDB.records.get(first.id).filename,'x.atr');
  assert.notDeepEqual(new Uint8Array(indexedDB.records.get(first.id).bytes),atr());store.close();
});
test('unrelated concurrent copy during preflight conservatively rejects without clobbering either copy',async () => {
  const indexedDB=new ProtocolIDB();let beforeHashReturns=null;
  const crypto={getRandomValues:webcrypto.getRandomValues.bind(webcrypto),subtle:{digest:async (...args)=>{
    const result=await webcrypto.subtle.digest(...args);
    if(beforeHashReturns && hash(new Uint8Array(args[1]))===hash(atr())) {
      const hook=beforeHashReturns;beforeHashReturns=null;await hook();
    }
    return result;
  }}};
  const {store}=setup({indexedDB,crypto});const other=setup({indexedDB}).store;
  const first=await store.save({filename:'x.atr',bytes:atr()});
  beforeHashReturns=()=>other.save({filename:'other.atr',bytes:atr(2)});
  await expectCode(store.save({id:first.id,expectedRevision:1,filename:'new.atr',bytes:atr(1)}),'CONFLICT');
  const listed=await store.list();assert.equal(listed.length,2);assert.deepEqual((await store.read(first.id)).bytes,atr());
  assert.deepEqual((await store.read(listed.find(item=>item.filename==='other.atr').id)).bytes,atr(2));store.close();other.close();
});
test('largest supported padded double-density ATR round trips byte for byte',async () => {
  const {store}=setup();const bytes=new Uint8Array(16+65535*256),paragraphs=(bytes.length-16)/16;
  bytes.set([0x96,2,paragraphs&255,(paragraphs>>>8)&255,0,1,(paragraphs>>>16)&255,(paragraphs>>>24)&255,9,8,7,6,5,4,3,1]);
  bytes[bytes.length-1]=234;
  const saved=await store.save({filename:'large.atr',bytes});assert.equal(saved.byteLength,bytes.length);
  assert.deepEqual((await store.read(saved.id)).bytes,bytes);store.close();
});
test('a failed crypto operation never changes saved copies or consumes a new slot',async () => {
  let reject=false;const crypto={getRandomValues:webcrypto.getRandomValues.bind(webcrypto),subtle:{digest:async (...args)=>{
    if(reject)throw namedError('OperationError');return webcrypto.subtle.digest(...args);
  }}};
  const {store,indexedDB}=setup({crypto});const first=await store.save({filename:'x.atr',bytes:atr()});const before=clone(indexedDB.records.get(first.id));reject=true;
  await expectCode(store.save({id:first.id,expectedRevision:1,filename:'new.atr',bytes:atr(2)}),'UNAVAILABLE');
  assert.deepEqual(indexedDB.records.get(first.id),before);assert.equal(indexedDB.records.size,1);store.close();
});
test('version changes release the old connection and reconnect without erasing data',async () => {
  const {store,indexedDB}=setup();const first=await store.save({filename:'x.atr',bytes:atr()});
  const connection=indexedDB.entries.get(ATARI800_DISK_DATABASE).connections[0];connection.onversionchange();
  assert.equal(connection.closed,true);assert.deepEqual((await store.read(first.id)).bytes,atr());assert.equal(indexedDB.opens.length,2);store.close();
});


test('stale save offers the existing Export current ATR recovery without replacing newer bytes',async()=>{
 const {store}=setup();const first=await store.save({filename:'x.atr',bytes:atr()});
 await store.save({id:first.id,expectedRevision:1,filename:'x.atr',bytes:atr(4)});
 await assert.rejects(store.save({id:first.id,expectedRevision:1,filename:'x.atr',bytes:atr(8)}),error=>{
  assert.equal(error.code,'CONFLICT');assert.match(error.message,/Export current ATR/);assert.doesNotMatch(error.message,/save.*new copy/i);return true;
 });
 assert.deepEqual((await store.read(first.id)).bytes,atr(4));store.close();
});
