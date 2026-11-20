import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {createDocumentStorage} from '../src/document-storage.mjs';
const {ProtocolIDB,legacyStorage}=createRequire(import.meta.url)('./fixtures/document-idb.cjs');
const id='edge-document',parse=raw=>{if(raw===null)return {items:[]};const x=JSON.parse(raw);if(!x||Object.keys(x).join()!=='items'||!Array.isArray(x.items)||x.items.some(v=>typeof v!=='string'))throw Error('Invalid test payload');return x;};
const generation='00000000-0000-4000-8000-000000000000';
const setup=()=>{const indexedDB=new ProtocolIDB(),storage=legacyStorage();return {indexedDB,storage,store:createDocumentStorage({id,parse,indexedDB,storage})};};
const append=value=>x=>({items:[...x.items,value]});

test('invalid inputs are rejected before IndexedDB is opened',async()=>{
  assert.throws(()=>createDocumentStorage({id:'',parse}),{code:'INVALID_INPUT'});
  assert.throws(()=>createDocumentStorage({id,parse:null}),{code:'INVALID_INPUT'});
  const {indexedDB,store}=setup();
  await assert.rejects(store.change('not a function'),{code:'INVALID_INPUT'});
  await assert.rejects(store.change(x=>x,{expectedRevision:1}),{code:'INVALID_INPUT'});
  await assert.rejects(store.change(x=>x,{expectedRevision:0,expectedGeneration:generation}),{code:'INVALID_INPUT'});
  await assert.rejects(store.acceptLegacy({documentId:id,generation,revision:1,currentRaw:null,currentUnavailable:true}),{code:'INVALID_INPUT'});
  await assert.rejects(store.acceptLegacy({documentId:id,generation,revision:0,currentRaw:null,currentUnavailable:false}),{code:'INVALID_INPUT'});
  assert.equal(indexedDB.opens.length,0);
  store.close();
});

test('a failed first commit leaves no record and a retry initializes cleanly',async()=>{
  const {indexedDB,storage,store}=setup();
  indexedDB.failure={stage:'commit',name:'QuotaExceededError'};
  await assert.rejects(store.change(append('a')),{code:'QUOTA_EXCEEDED'});
  assert.equal(indexedDB.document(id),undefined);
  assert.equal(storage.map.size,0);
  const result=await store.change(append('b'));
  assert.equal(result.revision,1);
  assert.deepEqual(result.value,{items:['b']});
  assert.equal(indexedDB.document(id).revision,1);
  assert.deepEqual(indexedDB.document(id).value,{items:['b']});
  assert.equal(storage.map.size,0);
  store.close();
});

test('a closed store rejects every operation with CLOSED and close is idempotent',async()=>{
  const {indexedDB,store}=setup();
  store.close();
  assert.doesNotThrow(()=>store.close());
  await assert.rejects(store.read(),{code:'CLOSED'});
  await assert.rejects(store.readRecovery(),{code:'CLOSED'});
  await assert.rejects(store.change(append('a')),{code:'CLOSED'});
  await assert.rejects(store.acceptLegacy({documentId:id,generation,revision:1,currentRaw:null,currentUnavailable:false}),{code:'CLOSED'});
  assert.equal(indexedDB.opens.length,0);
});

test('unchanged saves keep a valid cross-handle revision; actual writes invalidate it',async()=>{
  const {indexedDB,storage,store}=setup();
  const other=createDocumentStorage({id,parse,indexedDB,storage});
  try{
    const token=await store.read();
    const guard={expectedRevision:token.revision,expectedGeneration:token.generation};
    const same=await other.change(value=>({...value}),guard);
    assert.equal(same.revision,token.revision);
    assert.equal(indexedDB.document(id).revision,token.revision);
    const saved=await store.change(append('real change'),guard);
    assert.equal(saved.revision,token.revision+1);
    assert.deepEqual(saved.value,{items:['real change']});
    await assert.rejects(other.change(append('stale change'),guard),{code:'CONFLICT'});
    assert.deepEqual((await other.read()).value,saved.value);
  }finally{store.close();other.close();}
});
