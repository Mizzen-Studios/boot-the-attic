// Deterministic IndexedDB protocol double. Not real-browser acceptance.
// Models shared transaction queues, request success before commit, and rollback.
const clone=value=>structuredClone(value),later=callback=>setImmediate(callback);
const namedError=name=>Object.assign(new Error(name),{name});
const copy=records=>new Map([...records].map(([k,v])=>[k,clone(v)]));
const names=values=>({length:values.length,contains:name=>values.includes(name)});
class ProtocolIDB {
  constructor(){this.entries=new Map();this.opens=[];this.active=new Set();this.log=[];this.failure=null;this.beforeCommit=null;}
  document(id){return clone(this.entries.get('second-life-documents')?.records.get(id));}
  get records(){return this.entries.get('second-life-documents')?.records;}
  open(name,version){
    this.opens.push({name,version});if(this.throwOnOpen)throw namedError(this.throwOnOpen);const request={};
    later(()=>{if(this.rejectOpen){request.error=namedError(this.rejectOpen);request.onerror?.();return;}if(this.blockOpen){request.onblocked?.();this.unblock=()=>this.finishOpen(request,name,version);return;}this.finishOpen(request,name,version);});return request;
  }
  finishOpen(request,name,version){
    let entry=this.entries.get(name),fresh=!entry;
    if(!entry){entry={records:new Map(),storeNames:[],queue:[],running:false,connections:[],version};this.entries.set(name,entry);}
    if(this.extraStore&&fresh)entry.storeNames.push('unexpected');
    const db={closed:false,version,
      get objectStoreNames(){return names(entry.storeNames);},
      createObjectStore:(store,options)=>{entry.storeNames.push(store);entry.keyPath=options.keyPath;entry.autoIncrement=!!options.autoIncrement;this.log.push(['createObjectStore',store]);},
      transaction:(store,mode)=>{if(db.closed)throw namedError('InvalidStateError');if(!entry.storeNames.includes(store))throw namedError('NotFoundError');if(this.throwOnTransaction)throw namedError(this.throwOnTransaction);const tx=new ProtocolTransaction(this,entry,mode);entry.queue.push(tx);this.pump(entry);return tx;},
      close:()=>{db.closed=true;},
    };
    entry.connections.push(db);request.result=db;
    if(fresh){let aborted=false;request.transaction={abort:()=>{aborted=true;}};request.onupgradeneeded?.({oldVersion:0});if(aborted){this.entries.delete(name);request.error=namedError('AbortError');request.onerror?.();return;}}
    request.onsuccess?.();
  }
  pump(entry){if(entry.running||!entry.queue.length)return;entry.running=true;const tx=entry.queue.shift();later(()=>{if(!tx.done)tx.start();else{entry.running=false;this.pump(entry);}});}
  finish(tx){this.active.delete(tx);tx.entry.running=false;this.pump(tx.entry);}
}
class ProtocolTransaction {
  constructor(factory,entry,mode){this.factory=factory;this.entry=entry;this.mode=mode;this.queue=[];this.done=false;this.error=null;factory.log.push(['transaction',mode]);}
  start(){this.records=copy(this.entry.records);this.factory.active.add(this);this.run();}
  objectStore(){
    const write=(kind,key,value)=>{if(this.mode!=='readwrite')throw namedError('ReadOnlyError');const owned=clone(value);return this.enqueue(()=>{if(this.factory.failure?.stage==='request'){const e=this.factory.failure;this.factory.failure=null;throw namedError(e.name);}if(kind==='delete')this.records.delete(key);else this.records.set(key,owned);return key;});};
    return {keyPath:this.entry.keyPath,autoIncrement:this.entry.autoIncrement,get:id=>this.enqueue(()=>clone(this.records.get(id))),put:value=>write('put',value.id,value),delete:id=>write('delete',id)};
  }
  enqueue(action,request={}){if(this.done)throw namedError('TransactionInactiveError');this.queue.push({action,request});return request;}
  run(){
    if(this.done)return;const next=this.queue.shift();
    if(!next){if(this.factory.beforeCommit){const hook=this.factory.beforeCommit;this.factory.beforeCommit=null;if(hook(this)===false)return;}this.commit();return;}
    const {action,request}=next;
    try{request.result=action();request.onsuccess?.({target:request});}
    catch(error){request.error=error;request.onerror?.({target:request});this.error=error;this.onerror?.({target:request});if(!this.done)this.abort();return;}
    later(()=>this.run());
  }
  commit(){if(this.done)return;if(this.factory.failure?.stage==='commit'){const failure=this.factory.failure;this.factory.failure=null;this.error=namedError(failure.name);this.abort();return;}if(this.mode==='readwrite')this.entry.records=copy(this.records);this.done=true;this.factory.finish(this);this.oncomplete?.();}
  abort(){if(this.done)throw namedError('InvalidStateError');this.done=true;later(()=>{if(this.factory.active.has(this))this.factory.finish(this);this.onabort?.();});}
}
function legacyStorage(initial={}){const map=initial instanceof Map?initial:new Map(Object.entries(initial));return {map,getItem:key=>map.get(key)??null,setItem:(key,value)=>map.set(key,value),removeItem:key=>map.delete(key)};}
module.exports={ProtocolIDB,legacyStorage,tick:()=>new Promise(resolve=>later(resolve))};
