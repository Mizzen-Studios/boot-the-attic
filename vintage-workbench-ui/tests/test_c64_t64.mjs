import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {inspectT64Entries,extractT64PRG,validateViceMedia,C64_T64_MAX_ENTRIES} from '../src/emulators/c64-vice-media.mjs';
import {createC64ViceCore} from '../src/emulators/c64-vice-core.mjs';
import {decodeViceState} from '../src/emulators/c64-vice-state.mjs';
import {makeT64,multiT64,basicPRG,sysPRG} from './fixtures/c64-t64.mjs';
const readAsset=async url=>new Uint8Array(await readFile(url));
const firmware=Object.fromEntries(await Promise.all(Object.entries({basic:'basic_generic.rom',kernal:'kernal_generic.rom',chargen:'chargen_openroms.rom'}).map(async([k,n])=>[k,await readAsset(new URL('../src/vendor/open-roms/'+n,import.meta.url))])));
const tick=(c,n=60)=>{for(let i=0;i<n;i++)c.frame();};
const options={firmware,readAsset,filename:'Original.t64'};

test('T64 lists supported PRGs by original slot and extracts independent native load addresses',()=>{
 const source=multiT64(),before=source.slice(),entries=inspectT64Entries(source);
 assert.deepEqual(entries.map(e=>[e.index,e.name,e.startAddress]),[[2,'SYS ENTRY',4096],[4,'BASIC ENTRY',2049]]);
 assert.deepEqual(extractT64PRG(source,2).program,sysPRG);assert.deepEqual(extractT64PRG(source,4).program,basicPRG);
 const extracted=extractT64PRG(source,2);extracted.program.fill(0);assert.deepEqual(source,before);
 for(const bad of [undefined,-1,0,1,3,5,0.5,'2',null,1024])assert.throws(()=>extractT64PRG(source,bad),/entry/);
 const single=makeT64([null,{name:'ONE',program:sysPRG}]);assert.equal(extractT64PRG(single).entry.index,1);
 for(const fileType of [0x02,0x42,0x82,0xc2])assert.equal(inspectT64Entries(makeT64([{program:sysPRG,fileType}])).length,1);
 assert.throws(()=>extractT64PRG(makeT64([{program:sysPRG,fileType:0x81}])),/no supported PRG/);
 assert.throws(()=>extractT64PRG(makeT64([{program:sysPRG,type:2}])),/no supported PRG/);
});
test('T64 bounds reject count mismatch, oversized tables, overlapping payloads and overflow',()=>{
 for(const mutate of [
  (b,v)=>v.setUint16(36,2,true),
  (b,v)=>v.setUint16(34,C64_T64_MAX_ENTRIES+1,true),
  (b,v)=>v.setUint32(64+2*32+8,0xffffffff,true),
  (b,v)=>v.setUint32(64+2*32+8,64,true),
  (b,v)=>v.setUint32(64+4*32+8,v.getUint32(64+2*32+8,true),true),
  (b,v)=>v.setUint16(64+2*32+4,4096,true),
 ]){const b=multiT64();mutate(b,new DataView(b.buffer));assert.throws(()=>inspectT64Entries(b),/T64/);assert.throws(()=>validateViceMedia(b,'Bad.t64'),/T64/);}
 const top=Uint8Array.of(255,255,0x60),archive=makeT64([{program:top}]);assert.deepEqual(extractT64PRG(archive).program,top);assert.equal(inspectT64Entries(archive)[0].endAddress,65536);
 const name=makeT64([{program:sysPRG,name:'<script>'}]);name[80]=0xc1;name[81]=0xa0;name[82]=1;assert.equal(inspectT64Entries(name)[0].name.startsWith('A ?'),true);
});
test('invalid T64 selections and RUN address fail before runtime assets or module creation',async()=>{
 const fail=async()=>{throw Error('must not load');};
 for(const more of [{},{t64EntryIndex:0},{t64EntryIndex:2,launch:'run'},{t64EntryIndex:4,launch:'sys',entryAddress:-1}])await assert.rejects(createC64ViceCore(multiT64(),{...options,readAsset:fail,...more}),/entry|RUN|SYS/);
 await assert.rejects(createC64ViceCore(sysPRG,{...options,filename:'Normal.prg',t64EntryIndex:0,readAsset:fail}),/requires T64/);
});
test('real VICE executes selected T64 BASIC entries through Auto and RUN without tape autostart',{timeout:20000},async()=>{
 for(const launch of ['auto','run']){
  const source=multiT64(),before=source.slice(),c=await createC64ViceCore(source,{...options,t64EntryIndex:4,launch});
  try{tick(c);assert.equal(c.peek(0xc001),0x5a);assert.equal(c.status.launch,'run');assert.equal(c.status.t64Entry.index,4);assert.equal(c.status.stateSupported,true);assert.deepEqual(source,before);}finally{c.dispose();}
 }
});
test('real VICE Load/Auto preserve selected arbitrary-address PRG and explicit SYS executes it',{timeout:20000},async()=>{
 for(const launch of ['load','auto','sys']){
  const c=await createC64ViceCore(multiT64(),{...options,t64EntryIndex:2,launch,entryAddress:launch==='sys'?4096:null});
  try{const before=c.peek(0xc000);assert.deepEqual(Uint8Array.from({length:sysPRG.length-2},(_,i)=>c.peek(4096+i)),sysPRG.slice(2));tick(c);assert.equal(c.status.launch,launch==='sys'?'sys':'load');assert.equal(c.peek(0xc000),launch==='sys'?0x47:before);}finally{c.dispose();}
 }
});
test('real VICE T64 entry snapshot restores loaded program and display without tape or original archive',{timeout:15000},async()=>{
 const c=await createC64ViceCore(multiT64(),{...options,t64EntryIndex:2,launch:'sys',entryAddress:4096});let d;
 try{tick(c);const state=await c.saveState(),picture=c.screen(),decoded=await decodeViceState(state);assert.equal(decoded.disk,null);
  d=await createC64ViceCore(undefined,{firmware,readAsset,state});assert.equal(d.peek(0xc000),0x47);assert.deepEqual(d.screen(),picture);assert.equal(d.status.t64Entry,null);tick(d,3);assert.equal(d.peek(0xc000),0x47);
 }finally{c.dispose();d?.dispose();}
});
