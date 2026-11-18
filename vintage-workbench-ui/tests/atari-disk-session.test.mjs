import {test} from 'node:test';
import assert from 'node:assert/strict';
import {captureMountedDisk,saveMountedDisk,sameDiskBytes} from '../src/atari-disk-session.mjs';
function deferred(){let resolve,reject;const promise=new Promise((yes,no)=>{resolve=yes;reject=no;});return{promise,resolve,reject};}
function fixture(){
 const nativeIdentity={saved:null};
 const disk={filename:'quest.atr',bytes:new Uint8Array([1,2]),baseline:new Uint8Array([1,2]),importBaseline:new Uint8Array([1,2]),writable:false,mayHaveWrites:false,nativeIdentity};
 const gate=deferred(),runtime={captureDisk:()=>gate.promise};
 const state={runtime,epoch:7,disk,machineId:'atari'};
 return{state,disk,nativeIdentity,gate,read:()=>state};
}
test('capture returns independent bytes and records conservative writable state',async()=>{
 const h=fixture(),pending=captureMountedDisk(h.read),bytes=new Uint8Array([3,4]);
 h.gate.resolve({bytes,writable:true});const captured=await pending;
 assert.notEqual(captured.bytes,bytes);assert.notEqual(captured.bytes,h.disk.bytes);
 assert.deepEqual(captured.bytes,new Uint8Array([3,4]));assert.equal(h.disk.mayHaveWrites,true);
 bytes.fill(0);captured.bytes[0]=8;assert.deepEqual(h.disk.bytes,new Uint8Array([3,4]));assert.deepEqual(h.disk.baseline,new Uint8Array([1,2]));
});
for(const field of ['runtime','epoch','disk'])test('late capture rejects changed '+field+' without mutating old disk',async()=>{
 const h=fixture(),pending=captureMountedDisk(h.read);
 h.state[field]=field==='epoch'?8:null;h.gate.resolve({bytes:new Uint8Array([9]),writable:true});
 await assert.rejects(pending,/runtime changed/);assert.deepEqual(h.disk.bytes,new Uint8Array([1,2]));assert.equal(h.disk.mayHaveWrites,false);
});
test('capture absence/failure cannot be treated as a clean baseline',async()=>{
 const h=fixture();h.state.machineId='c64';await assert.rejects(captureMountedDisk(h.read),/No ATR/);
 h.state.machineId='atari';const pending=captureMountedDisk(h.read);h.gate.resolve(null);await assert.rejects(pending,/no mounted disk/);
 const k=fixture(),failure=captureMountedDisk(k.read);k.gate.reject(Error('capture failed'));await assert.rejects(failure,/capture failed/);
 assert.deepEqual(k.disk.baseline,new Uint8Array([1,2]));
});
test('read-only snapshot does not erase conservative previous write evidence',async()=>{
 const h=fixture();h.disk.mayHaveWrites=true;const pending=captureMountedDisk(h.read);
 h.gate.resolve({bytes:new Uint8Array([1,2]),writable:false});await pending;assert.equal(h.disk.mayHaveWrites,true);assert.equal(h.disk.writable,false);
});
test('verified save uses optimistic revision and copies the baseline',async()=>{
 const h=fixture();h.disk.savedId='disk_one';h.disk.revision=2;const bytes=new Uint8Array([5,6]);let request;
 const record=await saveMountedDisk({disk:h.disk,bytes},{save:async value=>{request=value;return{id:'disk_one',revision:3};}},()=>h.state.disk,()=>h.nativeIdentity);
 assert.deepEqual(request,{filename:'quest.atr',bytes,id:'disk_one',expectedRevision:2});assert.deepEqual(record,{id:'disk_one',revision:3});
 assert.deepEqual(h.nativeIdentity.saved,record);assert.equal(h.disk.revision,3);bytes.fill(0);assert.deepEqual(h.disk.baseline,new Uint8Array([5,6]));assert.deepEqual(h.disk.importBaseline,new Uint8Array([1,2]));
});
test('new save omits existing-record fields and does not change another selected native program',async()=>{
 const h=fixture(),other={saved:null};let request;
 await saveMountedDisk({disk:h.disk,bytes:new Uint8Array([5])},{save:async value=>{request=value;return{id:'new',revision:1};}},()=>h.disk,()=>other);
 assert.equal(Object.hasOwn(request,'id'),false);assert.equal(Object.hasOwn(request,'expectedRevision'),false);
 assert.equal(other.saved,null);assert.equal(h.nativeIdentity.saved,null);
});
test('late save may persist a copy but never changes a different mounted disk',async()=>{
 const h=fixture(),gate=deferred(),bytes=new Uint8Array([9]);
 const pending=saveMountedDisk({disk:h.disk,bytes},{save:()=>gate.promise},()=>h.state.disk,()=>h.nativeIdentity);
 h.state.disk=null;gate.resolve({id:'stored',revision:1});
 await assert.rejects(pending,/stored copy is available/);assert.deepEqual(h.disk.baseline,new Uint8Array([1,2]));assert.equal(h.disk.savedId,undefined);assert.equal(h.nativeIdentity.saved,null);
});
test('storage rejection preserves mounted baseline and saved revision',async()=>{
 const h=fixture();h.disk.savedId='old';h.disk.revision=4;
 await assert.rejects(saveMountedDisk({disk:h.disk,bytes:new Uint8Array([9])},{save:async()=>{throw Error('revision conflict');}},()=>h.disk,()=>h.nativeIdentity),/revision conflict/);
 assert.equal(h.disk.revision,4);assert.deepEqual(h.disk.baseline,new Uint8Array([1,2]));
});
test('exact byte comparison rejects absent snapshots and compares content not references',()=>{
 assert.equal(sameDiskBytes(null,new Uint8Array()),false);assert.equal(sameDiskBytes(new Uint8Array(),new Uint8Array()),true);
 assert.equal(sameDiskBytes(new Uint8Array([1,2]),new Uint8Array([1,2])),true);
 assert.equal(sameDiskBytes(new Uint8Array([1]),new Uint8Array([1,2])),false);
 assert.equal(sameDiskBytes(new Uint8Array([1,3]),new Uint8Array([1,2])),false);
});
