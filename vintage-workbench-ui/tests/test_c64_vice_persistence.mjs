// Real production WASM, Open ROMs and original inert 1541 fixture.
// The fixture proves state/media plumbing, not Commodore DOS compatibility.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createC64ViceCore} from '../src/emulators/c64-vice-core.mjs';
import {decodeViceState,encodeViceState,inspectViceSnapshot,validateViceState} from '../src/emulators/c64-vice-state.mjs';
import {c64Digest} from '../src/emulators/c64-state.mjs';
const readAsset=async url=>new Uint8Array(await readFile(url));
const firmware=Object.fromEntries(await Promise.all(Object.entries({basic:'basic_generic.rom',kernal:'kernal_generic.rom',chargen:'chargen_openroms.rom'}).map(async([k,n])=>[k,await readAsset(new URL('../src/vendor/open-roms/'+n,import.meta.url))])));
const make=options=>createC64ViceCore(undefined,{firmware,readAsset,...options});
const tick=(c,n)=>{for(let i=0;i<n;i++)c.frame();};
const idleDrive=()=>{const b=new Uint8Array(16384);b.set([0x4c,0,0xc0]);b.set([0,0xc0,0,0xc0,0,0xc0],0x3ffa);return b;};
const rehash=async b=>{b.fill(0,88,120);b.set(await c64Digest(b),88);return b;};

test('real VICE PRG state preserves RAM, frame/input settings and picture then resumes',{timeout:20000},async()=>{
 // Original CPU program increments a RAM counter; IRQ disabled.
 const program=new Uint8Array([0,16,0x78,0xee,0,0xc0,0x4c,1,16]);
 const c=await createC64ViceCore(program,{firmware,readAsset,launch:'sys',entryAddress:4096,inputMode:'keyboard',joystickPort:1});let d;
 try{
  tick(c,60);const saved=await c.saveState(),memory=c.peek(0xc000),picture=c.screen(),frames=c.status.frames;
  d=await make({state:saved});assert.equal(d.peek(0xc000),memory);assert.deepEqual(d.screen(),picture);assert.equal(d.status.frames,frames);assert.equal(d.status.inputMode,'keyboard');assert.equal(d.status.joystickPort,1);
  const before=d.peek(0xc000);tick(d,5);assert.notEqual(d.peek(0xc000),before);assert.equal(d.status.frames,frames+5);
  // Snapshot/returned pixel mutation cannot mutate a live core.
  saved.fill(0);picture.fill(0);assert.ok(d.screen().some(x=>x!==0));
 }finally{c.dispose();d?.dispose();}
});

test('snapshot validates checksum, engine, exact firmware/core and module structure before native restore',{timeout:15000},async()=>{
 const c=await make();let snapshot;
 try{snapshot=await c.saveState();}finally{c.dispose();}
 const corrupted=snapshot.slice();corrupted[corrupted.length-1]^=1;await assert.rejects(decodeViceState(corrupted),/checksum/);
 const header=snapshot.slice();header[0]^=1;assert.throws(()=>validateViceState(header),/VICE/);
 await assert.rejects(decodeViceState(snapshot,{coreHash:new Uint8Array(32)}),/same core build/);
 const other={...firmware,basic:firmware.basic.slice()};other.basic[10]^=1;
 await assert.rejects(make({state:snapshot,firmware:other,moduleFactory:()=>{throw Error('must not instantiate');}}),/same firmware/);
 const bytes=snapshot.slice(),jsonSize=new DataView(bytes.buffer).getUint32(8,true),nativeStart=128+jsonSize;
 bytes.set(new TextEncoder().encode('C64ROM\0\0\0\0\0\0\0\0\0\0'),nativeStart+58);
 await assert.rejects(decodeViceState(await rehash(bytes)),/unsupported machine module/);
 const truncated=(await decodeViceState(snapshot)).payload.slice(0,-1);assert.throws(()=>inspectViceSnapshot(truncated),/module/);
});

test('real production VICE D64 captures isolated bytes and restores writable/read-only policy',{timeout:20000},async()=>{
 const roms={...firmware,drive1541:idleDrive()},original=new Uint8Array(174848);original[100]=47;
 for(const writable of [false,true]){
  const c=await createC64ViceCore(original,{firmware:roms,readAsset,filename:'Local disk.d64',diskWritable:writable});let d;
  try{
   const disk=c.captureDisk();assert.equal(disk.writable,writable);assert.deepEqual(disk.bytes,original);disk.bytes[100]=99;assert.equal(c.captureDisk().bytes[100],47);
   const snapshot=await c.saveState(),decoded=await decodeViceState(snapshot);assert.equal(decoded.disk.name,'Local disk.d64');assert.equal(decoded.disk.writable,writable);assert.deepEqual(decoded.disk.bytes,original);
   assert.ok(![...inspectViceSnapshot(decoded.payload)].some(name=>/ROM/.test(name)));
   const forged=snapshot.slice(),v=new DataView(forged.buffer),start=128+v.getUint32(8,true);let p=start+58;
   while(p<start+v.getUint32(12,true)){const name=new TextDecoder().decode(forged.subarray(p,p+16)).replace(/\0+$/,'');const n=v.getUint32(p+18,true);if(name==='GCRIMAGE0'){forged[p+22]=65;break;}p+=n;}
   await assert.rejects(decodeViceState(await rehash(forged)),/disk reference/);
   d=await createC64ViceCore(undefined,{firmware:roms,readAsset,state:snapshot});assert.equal(d.status.disk.writable,writable);assert.deepEqual(d.captureDisk().bytes,original);d.frame();assert.equal(original[100],47);
  }finally{c.dispose();d?.dispose();}
 }
});

test('capture without a D64 and writable non-D64 are explicit errors, live machine survives',async()=>{
 const c=await make();try{assert.throws(()=>c.captureDisk(),/No D64/);c.frame();}finally{c.dispose();}
 await assert.rejects(make({diskWritable:true}),/only for D64/);
});
