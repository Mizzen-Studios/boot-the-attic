// SPDX-License-Identifier: MIT
// Test-only IndexedDB transaction protocol. Not a real browser implementation.
const clone = value => structuredClone(value);
const later = callback => setImmediate(callback);
const namedError = (name,message=name) => Object.assign(new Error(message),{name});
const copyMap = records => new Map([...records].map(([key,value]) => [key,clone(value)]));
function names(values) { return {length:values.length,contains:name => values.includes(name)}; }

export class ProtocolIDB {
  constructor(database='second-life-dos-disk-copies',store='disk-copies') { this.database=database;this.store=store;this.entries=new Map();this.opens=[];this.active=new Set();this.log=[];this.failure=null; }
  get records() { return this.entries.get(this.database).records; }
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
        if(store!==this.store)throw new Error('Unexpected store access.');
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
