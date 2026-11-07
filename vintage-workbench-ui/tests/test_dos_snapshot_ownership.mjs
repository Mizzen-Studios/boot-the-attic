import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {createDosDataDisk} from '../src/emulators/dos-media.mjs';
import {createDosHardDisk} from '../src/emulators/dos-fat16.mjs';
import {createIsoFixture} from './fixtures/iso9660.mjs';
import {DOS_RUNTIME_BUILD} from '../src/emulators/v86-dos-session.js';
import {DOS_CD_PROFILE} from '../src/emulators/dos-iso.mjs';
import {encodeDosSnapshot,decodeDosSnapshot} from '../src/emulators/dos-state.mjs';
const encode=text=>new TextEncoder().encode(text),hash=bytes=>createHash('sha256').update(bytes).digest('hex');
function state(){const json=encode(JSON.stringify({buffer_infos:[{offset:0,length:16}],state:[]})),base=(16+json.length+3)&~3,bytes=new Uint8Array(base+16),view=new DataView(bytes.buffer);view.setInt32(0,-2039052682,true);view.setUint32(4,6,true);view.setUint32(8,bytes.length,true);view.setUint32(12,json.length,true);bytes.set(json,16);bytes.fill(71,base);return bytes;}
// Independent reference for the established on-disk ordering and digest fields.
function reference(parts){
 const {disk,diskB,hardDisk,iso,state,speaker}=parts;
 const meta={format:'second-life-dos-state',version:1,runtime:DOS_RUNTIME_BUILD,memoryBytes:32*1024*1024,vgaBytes:4*1024*1024,diskLength:disk.length,stateLength:state.length,diskSha256:hash(disk),stateSha256:hash(state),speaker};
 if(diskB||hardDisk||iso){meta.version=2;meta.diskBLength=diskB?.length||0;meta.diskBSha256=diskB?hash(diskB):null;}
 if(hardDisk||iso){meta.version=3;meta.hardDiskLength=hardDisk?.length||0;meta.hardDiskSha256=hardDisk?hash(hardDisk):null;}
 if(iso){meta.version=4;meta.isoLength=iso.length;meta.isoSha256=hash(iso);meta.cdromReadOnly=true;meta.cdromProfile=DOS_CD_PROFILE;}
 const json=encode(JSON.stringify(meta)),payloads=[disk,diskB,hardDisk,iso,state].filter(Boolean),bytes=new Uint8Array(12+json.length+payloads.reduce((n,p)=>n+p.length,0));
 bytes.set(encode('SLDOS001'));new DataView(bytes.buffer).setUint32(8,json.length,true);bytes.set(json,12);let at=12+json.length;for(const payload of payloads){bytes.set(payload,at);at+=payload.length;}return bytes;
}
for(const drives of ['', 'b', 'c', 'd', 'bcd'])test('snapshot owns every payload and speaker before awaiting; wire compatibility '+(drives||'a'),async()=>{
 const parts={disk:createDosDataDisk(368640),...(drives.includes('b')?{diskB:createDosDataDisk(737280)}:{}),...(drives.includes('c')?{hardDisk:createDosHardDisk()}:{}),...(drives.includes('d')?{iso:createIsoFixture()}:{}),state:state(),speaker:{enabled:true,frequency:440}};
 const expected=structuredClone(parts),wire=reference(expected),pending=encodeDosSnapshot(parts);
 for(const value of Object.values(parts))if(value instanceof Uint8Array)value.fill(0);parts.speaker.enabled=false;parts.speaker.frequency=0;
 const encoded=await pending;assert.deepEqual(encoded,wire);
 // A Node Buffer slice must be copied, not treated as Uint8Array.slice ownership.
 const backing=Buffer.alloc(encoded.length+35,0xA5),offset=backing.subarray(17,17+encoded.length);offset.set(encoded);
 const restoring=decodeDosSnapshot(offset);backing.fill(0);encoded.fill(0);const restored=await restoring;
 assert.deepEqual(restored,expected);
 const payloads=Object.values(restored).filter(value=>value instanceof Uint8Array);assert.equal(new Set(payloads.map(value=>value.buffer)).size,payloads.length);
 for(const payload of payloads){assert.equal(payload.byteOffset,0);assert.equal(payload.buffer.byteLength,payload.byteLength);}
 const stateHash=hash(restored.state);restored.disk.fill(0);assert.equal(hash(restored.state),stateHash);
});

test('owned snapshot validation still rejects structurally invalid media with valid hashes',async()=>{
 for(const kind of ['disk','diskB','hardDisk','iso','state']){
  const parts={disk:createDosDataDisk(368640),diskB:createDosDataDisk(737280),hardDisk:createDosHardDisk(),iso:createIsoFixture(),state:state(),speaker:{enabled:false,frequency:0}};
  if(kind==='disk'||kind==='diskB')parts[kind][510]=0;
  else if(kind==='hardDisk')parts.hardDisk[510]=0;
  else if(kind==='iso')parts.iso[16*2048+1]=0;
  else parts.state[0]=0;
  await assert.rejects(encodeDosSnapshot(parts),/signature|partition|descriptor|header/);
  await assert.rejects(decodeDosSnapshot(reference(parts)),/signature|partition|descriptor|header/);
 }
});

test('shared input media and shared encoded snapshots cannot change owned restore bytes',async()=>{
 const plain={disk:createDosDataDisk(368640),iso:createIsoFixture(),state:state(),speaker:{enabled:false,frequency:0}},shared={...plain};
 for(const [key,value] of Object.entries(plain))if(value instanceof Uint8Array){shared[key]=new Uint8Array(new SharedArrayBuffer(value.length));shared[key].set(value);}
 const encoding=encodeDosSnapshot(shared);for(const value of Object.values(shared))if(value instanceof Uint8Array)value.fill(0);
 const encoded=await encoding,input=new Uint8Array(new SharedArrayBuffer(encoded.length));input.set(encoded);const decoding=decodeDosSnapshot(input);input.fill(0);
 const decoded=await decoding;assert.deepEqual(decoded,plain);for(const value of Object.values(decoded))if(value instanceof Uint8Array)assert(value.buffer instanceof ArrayBuffer);
});

// These doubles perform the real structured clone/transfer operation. They only
// replace emulator startup so the boundary's ownership contract is deterministic.
import fs from 'node:fs';
import {createDosSession} from '../src/emulators/v86-dos-session.js';
import {createBrowserDosAdapter} from '../src/emulators/browser-dos.js';
const asset=async name=>new Uint8Array(fs.readFileSync(new URL('../src/vendor/'+name,import.meta.url)));
function cloningWorker(receipts){return ()=>({postMessage(data,transfer=[]){
 const lengths=transfer.map(buffer=>buffer.byteLength),received=structuredClone(data,{transfer});
 if(data.type==='boot'){receipts.push({data,received,transfer,lengths});queueMicrotask(()=>this.onmessage({data:{type:'ready'}}));}
},terminate(){}});}
test('adapter transfers private boot/restore media once without detaching user inputs',async()=>{
 const receipts=[],adapter=createBrowserDosAdapter({fetchAsset:asset,createWorker:cloningWorker(receipts)});
 const media={diskImage:createDosDataDisk(368640),diskImageB:createDosDataDisk(737280),hardDiskImage:createDosHardDisk(),isoImage:createIsoFixture()},hashes=Object.fromEntries(Object.entries(media).map(([key,value])=>[key,hash(value)]));
 await adapter.start(media);assert.equal(adapter.status.state,'running');assert.equal(receipts[0].transfer.length,4);
 for(const [key,value] of Object.entries(media)){assert.equal(hash(value),hashes[key]);assert.equal(hash(receipts[0].received[key]),hashes[key]);}
 await adapter.stop();
 const snapshot=await encodeDosSnapshot({disk:media.diskImage,diskB:media.diskImageB,hardDisk:media.hardDiskImage,iso:media.isoImage,state:state()}),snapshotHash=hash(snapshot);
 await adapter.start({snapshot});assert.equal(adapter.status.state,'paused');assert.equal(hash(snapshot),snapshotHash);
 const restore=receipts[1];assert.equal(restore.transfer.length,5);assert.equal(restore.received.diskImage,restore.received.machineState.disk);assert.equal(restore.received.isoImage,restore.received.machineState.iso);
 for(const receipt of receipts){assert.equal(new Set(receipt.transfer).size,receipt.transfer.length);assert(receipt.lengths.every(length=>length>0));assert(receipt.transfer.every(buffer=>buffer.byteLength===0));}
 await adapter.dispose();
});
test('direct session boot keeps caller buffers intact with clone-by-default behavior',async()=>{
 const receipts=[],session=createDosSession({fetchAsset:asset,createWorker:cloningWorker(receipts)}),diskImage=createDosDataDisk(368640),expected=hash(diskImage);
 await session.boot([],{diskImage});assert.equal(receipts[0].transfer.length,0);assert.equal(hash(diskImage),expected);assert.equal(hash(receipts[0].received.diskImage),expected);assert.notEqual(receipts[0].received.diskImage.buffer,diskImage.buffer);session.terminate();
});
