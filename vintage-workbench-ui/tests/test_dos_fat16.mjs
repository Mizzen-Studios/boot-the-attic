import test from 'node:test';
import assert from 'node:assert/strict';
import {createDosHardDisk,copyDosHardDisk,readFat16,fat16Geometry,DOS_HARD_DISK_SIZES} from '../src/emulators/dos-fat16.mjs';
import {createDosDataDisk} from '../src/emulators/dos-media.mjs';
import {encodeDosSnapshot,decodeDosSnapshot,DOS_MAX_SNAPSHOT_BYTES} from '../src/emulators/dos-state.mjs';
import {createBrowserDosAdapter} from '../src/emulators/browser-dos.js';
function state(){const json=new TextEncoder().encode(JSON.stringify({buffer_infos:[],state:[]})),size=(16+json.length+3)&~3,bytes=new Uint8Array(size),v=new DataView(bytes.buffer);v.setInt32(0,-2039052682,true);v.setUint32(4,6,true);v.setUint32(8,size,true);v.setUint32(12,json.length,true);bytes.set(json,16);return bytes;}
function rewrite(bytes,update){const length=new DataView(bytes.buffer).getUint32(8,true),metadata=JSON.parse(new TextDecoder().decode(bytes.subarray(12,12+length)));update(metadata);const json=new TextEncoder().encode(JSON.stringify(metadata)),result=new Uint8Array(bytes.length-length+json.length);result.set(bytes.subarray(0,8));new DataView(result.buffer).setUint32(8,json.length,true);result.set(json,12);result.set(bytes.subarray(12+length),12+json.length);return result;}
for(const g of DOS_HARD_DISK_SIZES){
 test(g.label+' allocator, exact import, multi-cluster data and FAT16 bounds',()=>{
  const contents=Uint8Array.from({length:5678},(_,i)=>i%251),disk=createDosHardDisk(g.bytes,[{name:'DATA.BIN',contents},{name:'EMPTY',contents:new Uint8Array()}]),geometry=fat16Geometry(g.bytes),copy=copyDosHardDisk(disk);assert.deepEqual(copy,disk);disk.fill(0);assert.deepEqual(readFat16(copy).get('DATA.BIN').read(),contents);assert.equal(readFat16(copy).get('EMPTY').read().length,0);
  const full=createDosHardDisk(g.bytes,[{name:'FULL',contents:new Uint8Array(geometry.clusters*geometry.cluster)}]);assert.equal(readFat16(full).get('FULL').read(g.bytes).length,geometry.clusters*geometry.cluster);assert.throws(()=>createDosHardDisk(g.bytes,[{name:'OVER',contents:new Uint8Array(geometry.clusters*geometry.cluster+1)}]),/full/);
  for(const at of [450,454,458,462,510,geometry.boot+11,geometry.boot+13,geometry.boot+14,geometry.boot+16,geometry.boot+17,geometry.boot+19,geometry.boot+21,geometry.boot+22,geometry.boot+24,geometry.boot+26,geometry.boot+28,geometry.boot+32,geometry.boot+510]){const bad=copy.slice();bad[at]^=1;assert.throws(()=>copyDosHardDisk(bad),/partition|geometry/);}
  const bad=copy.slice();new DataView(bad.buffer).setUint16(geometry.fat+4,2,true);assert.throws(()=>readFat16(bad).get('DATA.BIN').read(),/chain/);assert.throws(()=>readFat16(copy).get('DATA.BIN').read(Infinity),/limit/);
 });
}
test('hard-disk file names, duplicate roots, unsupported sizes and reserved capacity remain bounded',()=>{
 for(const bytes of [0,512,4194304,8388609,67108864,NaN])assert.throws(()=>createDosHardDisk(bytes),/bounded/);
 for(const name of ['../DATA','LOWER.txt','TOOLONGNAME.COM','X.TOOO'])assert.throws(()=>createDosHardDisk(8388608,[{name,contents:new Uint8Array()}]),/8.3/);
 assert.throws(()=>createDosHardDisk(8388608,[{name:'DUP',contents:new Uint8Array()},{name:'DUP',contents:new Uint8Array()}]),/Duplicate/);
 assert.throws(()=>createDosHardDisk(8388608,Array.from({length:513},(_,i)=>({name:'F'+i,contents:new Uint8Array()}))),/Too many/);
 assert.throws(()=>copyDosHardDisk(new Uint8Array(8388608)),/partition/);
});
for(const withB of [false,true])test('v3 snapshot owns and hashes C: with '+(withB?'B: present':'no B:'),async()=>{
 const source={disk:createDosDataDisk(368640),...(withB?{diskB:createDosDataDisk(737280)}:{}),hardDisk:createDosHardDisk(),state:state()},expected=structuredClone(source),pending=encodeDosSnapshot(source);source.hardDisk.fill(0);source.disk.fill(0);if(source.diskB)source.diskB.fill(0);const bytes=await pending,decoded=await decodeDosSnapshot(bytes);assert.deepEqual(decoded.hardDisk,expected.hardDisk);assert.deepEqual(decoded.disk,expected.disk);assert.equal(!!decoded.diskB,withB);if(withB)assert.deepEqual(decoded.diskB,expected.diskB);
 const length=new DataView(bytes.buffer).getUint32(8,true),bad=bytes.slice();bad[12+length+expected.disk.length+(expected.diskB?.length||0)+1000]^=1;await assert.rejects(decodeDosSnapshot(bad),/integrity/);
 for(const mutate of [m=>m.hardDiskLength=67108864,m=>m.hardDiskLength=-1,m=>m.hardDiskSha256='bad',m=>m.diskBLength=1,m=>m.version=2,m=>m.extra=true])await assert.rejects(decodeDosSnapshot(rewrite(bytes,mutate)),/length|configuration/);
});
test('invalid hard disks and mixed restore media reject before Worker creation; cancellation preserves idle state',async()=>{
 let workers=0;const adapter=createBrowserDosAdapter({createWorker(){workers++;throw Error('must not create');}});await assert.rejects(adapter.start({shell:true,hardDiskImage:new Uint8Array(8388608)}),/partition/);const snapshot=await encodeDosSnapshot({disk:createDosDataDisk(),hardDisk:createDosHardDisk(),state:state()});await assert.rejects(adapter.start({snapshot,hardDiskImage:createDosHardDisk()}),/not both/);const pending=adapter.start({snapshot});await adapter.stop();await assert.rejects(pending,{name:'AbortError'});assert.equal(workers,0);assert.equal(adapter.status.state,'idle');await assert.rejects(adapter.exportDisk('e'),/drive/);await assert.rejects(decodeDosSnapshot(new Uint8Array(DOS_MAX_SNAPSHOT_BYTES+1)),/supported/);await adapter.dispose();
});
