import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {webcrypto} from 'node:crypto';
import {createFat12,readFat12,dosGeometry,DOS_FLOPPY_GEOMETRIES} from '../src/emulators/dos-fat12.js';
import {copyDosDisk,createDosDataDisk,prepareDosFiles} from '../src/emulators/dos-media.mjs';
import {encodeDosSnapshot,decodeDosSnapshot} from '../src/emulators/dos-state.mjs';
import {createBrowserDosAdapter} from '../src/emulators/browser-dos.js';
import {createDosDiskStore} from '../src/emulators/dos-disk-store.mjs';
import {ProtocolIDB} from './fixtures/disk-store-protocol.mjs';
const boot=new Uint8Array(fs.readFileSync(new URL('../src/vendor/freedos/boot12.bin',import.meta.url)));
function state(){const metadata=new TextEncoder().encode(JSON.stringify({buffer_infos:[],state:[]})),size=(16+metadata.length+3)&~3,bytes=new Uint8Array(size),view=new DataView(bytes.buffer);view.setInt32(0,-2039052682,true);view.setUint32(4,6,true);view.setUint32(8,size,true);view.setUint32(12,metadata.length,true);bytes.set(metadata,16);return bytes;}
function rewrite(bytes,update){const length=new DataView(bytes.buffer).getUint32(8,true),meta=JSON.parse(new TextDecoder().decode(bytes.subarray(12,12+length)));update(meta);const json=new TextEncoder().encode(JSON.stringify(meta)),result=new Uint8Array(bytes.length-length+json.length);result.set(bytes.subarray(0,8));new DataView(result.buffer).setUint32(8,json.length,true);result.set(json,12);result.set(bytes.subarray(12+length),12+json.length);return result;}
for(const g of DOS_FLOPPY_GEOMETRIES){
 test(g.label+' geometry, exact copies, multi-cluster files and allocator bounds',()=>{
  const contents=Uint8Array.from({length:12345},(_,i)=>i%251),disk=createFat12(boot,[{name:'DATA.BIN',contents}],g.bytes),copy=copyDosDisk(disk);
  assert.equal(disk.length,g.bytes);assert.deepEqual(copy,disk);disk.fill(0);assert.deepEqual(readFat12(copy).get('DATA.BIN').read(),contents);
  for(const at of [11,13,14,16,17,19,21,22,24,26,28,32,510]){const bad=copy.slice();bad[at]^=1;assert.throws(()=>copyDosDisk(bad));}
  const geometry=dosGeometry(g.bytes),full=createFat12(boot,[{name:'FULL',contents:new Uint8Array(geometry.clusters*geometry.cluster)}],g.bytes);assert.equal(readFat12(full).get('FULL').read(g.bytes).length,geometry.clusters*geometry.cluster);
  assert.throws(()=>createFat12(boot,[{name:'OVER',contents:new Uint8Array(geometry.clusters*geometry.cluster+1)}],g.bytes),/full/);
  const bad=copy.slice();bad[515]=2;bad[516]&=240;assert.throws(()=>readFat12(bad).get('DATA.BIN').read(),/chain/);
  assert.equal(copyDosDisk(createDosDataDisk(g.bytes)).length,g.bytes);
 });
 test(g.label+' browser storage keeps its geometry across reopen and replacement',async()=>{
  const indexedDB=new ProtocolIDB();let store=createDosDiskStore({indexedDB,crypto:webcrypto});const bytes=createFat12(boot,[],g.bytes),saved=await store.save({filename:'FLOPPY.img',bytes});bytes.fill(0);store.close();store=createDosDiskStore({indexedDB,crypto:webcrypto});const record=await store.read(saved.id);assert.equal(record.byteLength,g.bytes);copyDosDisk(record.bytes);assert.equal((await store.list()).length,1);store.close();
 });
}
test('unsupported sizes and nonstandard BPBs are rejected rather than normalized',()=>{for(const size of [0,512,184320,819200,2949121]){assert.throws(()=>createDosDataDisk(size),/geometry/);assert.throws(()=>copyDosDisk(new Uint8Array(size)));}});
test('mixed-size dual snapshots own both buffers and verify both disk hashes',async()=>{
 const a=createDosDataDisk(368640),b=createDosDataDisk(2949120),original={disk:a,diskB:b,state:state()},expected=structuredClone(original),pending=encodeDosSnapshot(original);a.fill(0);b.fill(0);const bytes=await pending,decoded=await decodeDosSnapshot(bytes);assert.deepEqual(decoded.disk,expected.disk);assert.deepEqual(decoded.diskB,expected.diskB);
 const length=new DataView(bytes.buffer).getUint32(8,true),bad=bytes.slice();bad[12+length+expected.disk.length+512]^=1;await assert.rejects(decodeDosSnapshot(bad),/integrity/);
 for(const change of [m=>m.diskBLength=0,m=>m.diskBLength=368641,m=>m.diskBSha256='bad',m=>m.version=1,m=>m.extra=true])await assert.rejects(decodeDosSnapshot(rewrite(bytes,change)),/length|configuration/);
});
test('malformed second media, incompatible snapshot options and invalid export drive fail before boot',async()=>{
 let workers=0;const adapter=createBrowserDosAdapter({createWorker(){workers++;throw Error('must not boot');}});
 await assert.rejects(adapter.start({shell:true,diskImageB:new Uint8Array(368640)}),/geometry/);
 await assert.rejects(adapter.start({shell:true,geometryBytes:512}),/geometry/);
 const snapshot=await encodeDosSnapshot({disk:createDosDataDisk(),state:state()});await assert.rejects(adapter.start({snapshot,diskImageB:createDosDataDisk()}),/not both/);await assert.rejects(adapter.exportDisk('e'),/drive/);assert.equal(workers,0);await adapter.dispose();
});

test('small workspaces reserve all five boot and readiness root entries before Worker creation',()=>{
 const files=Array.from({length:107},(_,i)=>({name:'F'+i,contents:new Uint8Array()}));
 for(const size of [368640,737280]){assert.equal(prepareDosFiles(files,null,size).files.length,107);assert.throws(()=>prepareDosFiles([...files,{name:'OVER',contents:new Uint8Array()}],null,size),/107/);}
});
