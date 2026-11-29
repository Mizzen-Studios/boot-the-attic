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
// Shared play-state handle: pause-only capture, candidate-first restore. The Worker
// doubles use real structuredClone (with the caller's transfer list) and scripted
// messages; they are deterministic fakes, not a WASM/CPU run. The candidate may be
// booted with transferred fresh copies or with clones; the contract is the same.
const MARKER_AT=200000,diskWithMarker=marker=>{const disk=createDosDataDisk(368640);disk[MARKER_AT]=marker;return disk;};
const frameMessage=value=>({type:'frame',width:2,height:2,rgba:new Uint8ClampedArray(16).fill(value)});
const until=async(condition,what)=>{for(let i=0;i<2000;i++){if(condition())return;await new Promise(resolve=>setTimeout(resolve,1));}assert.fail('Timed out waiting for '+what);};
const settle=()=>new Promise(resolve=>setTimeout(resolve,10));
function playHarness(scripts){
 const workers=[],receipts=[],frequencies=[];let volume=0,last=null,created=0;
 const context={state:'running',currentTime:0,resume:async()=>{},close:async()=>{},
  createOscillator:()=>({frequency:{setValueAtTime(value){frequencies.push(value);}},connect(){},start(){},stop(){},disconnect(){}}),
  createGain:()=>({gain:{setValueAtTime(value){volume=value;}},connect(){},disconnect(){}})};
 const createWorker=()=>{
  const index=created++,script=scripts[index];assert(script,'unexpected Worker #'+index);
  const worker={index,messages:[],marker:0x5A,terminated:false,
   emit(message){if(!this.terminated)this.onmessage({data:message});},
   reply(id,result){this.emit({type:'response',id,result:structuredClone(result)});},
   postMessage(data,transfer=[]){
    const lengths=transfer.map(buffer=>buffer.byteLength),received=structuredClone(data,{transfer});
    this.messages.push(received.type==='boot'?{type:'boot'}:received);
    if(received.type==='boot'){const receipt={worker:this,received,transfer,lengths};receipts.push(receipt);queueMicrotask(()=>script(this,receipt));}
    else if(received.type==='save-state')queueMicrotask(()=>this.reply(received.id,{disk:diskWithMarker(this.marker),state:state(),speaker:{enabled:true,frequency:440}}));
    else if(received.type==='export-disk')queueMicrotask(()=>this.reply(received.id,diskWithMarker(this.marker)));
   },
   terminate(){this.terminated=true;}};
  workers.push(worker);return worker;};
 const createCanvas=()=>{const ctx={createImageData:(w,h)=>({data:new Uint8ClampedArray(w*h*4)}),putImageData(image){last=Uint8ClampedArray.from(image.data);}};return{width:0,height:0,getContext:()=>ctx};};
 return{workers,receipts,frequencies,createWorker,createCanvas,audio:{createContext:()=>context},get volume(){return volume;},shown:()=>last&&[...new Set(last)]};
}
// The adapter ignores display frames until it has left 'loading', so the primary
// emits ready first and delivers its first frame on a later timer tick.
const primary=(worker)=>{worker.emit({type:'speaker',enabled:true,frequency:440});worker.emit({type:'ready'});setTimeout(()=>worker.emit(frameMessage(0x33)),0);};
// The adapter adopts a candidate only after BOTH a valid first frame and ready. The
// distinguishable 0x44 frame must never replace the saved 0x33 pixels. Both messages
// are delivered immediately, so an accepted restore settles without the startup timeout.
const accepted=(worker)=>{worker.emit(frameMessage(0x44));worker.emit({type:'ready'});};
// A paused candidate that has just been swapped in must not repaint the saved frame.
const strayFrame=async(h,adapter,worker,value)=>{const frames=adapter.status.frames;worker.emit(frameMessage(value));await settle();assert.equal(adapter.status.frames,frames);assert.deepEqual(h.shown(),[0x33]);assert.equal(adapter.status.state,'paused');assert.equal(h.volume,0);};
const failing=(worker)=>{worker.emit({type:'speaker',enabled:true,frequency:880});worker.emit(frameMessage(0x99));queueMicrotask(()=>worker.emit({type:'error',message:'candidate boot failed'}));};
async function runningPlay(scripts){
 const h=playHarness(scripts),adapter=createBrowserDosAdapter({fetchAsset:asset,createWorker:h.createWorker,createCanvas:h.createCanvas,audio:h.audio});
 await adapter.enableSpeaker(true);await adapter.start({shell:true});
 assert.equal(adapter.status.state,'running');await until(()=>h.shown(),'first primary frame');assert.deepEqual(h.shown(),[0x33]);assert(h.volume>0);
 return{h,adapter};
}
const bootMedia=receipt=>{const machine=receipt.received.machineState,disk=machine?.disk??receipt.received.diskImage;return{disk:hash(disk),state:hash(machine.state)};};
const expectedMedia={disk:hash(diskWithMarker(0x5A)),state:hash(state())};
function assertOwnedTransfer(receipt){assert.equal(new Set(receipt.transfer).size,receipt.transfer.length);assert(receipt.lengths.every(length=>length>0));assert(receipt.transfer.every(buffer=>buffer.byteLength===0));}

test('play state pauses once, survives a failed candidate, and reuses one handle with identical bytes',async()=>{
 const {h,adapter}=await runningPlay([primary,failing,accepted,accepted]),old=h.workers[0];
 assert.equal(typeof adapter.capturePlayState,'function');assert.equal(typeof adapter.restorePlayState,'function');
 // Capture is pause-only: a running session is rejected without touching the Worker.
 await assert.rejects(adapter.capturePlayState());
 assert.equal(adapter.status.state,'running');assert(!old.messages.some(m=>m.type==='save-state'||m.type==='export-disk'));
 adapter.pause(true);assert.equal(adapter.status.state,'paused');
 const handle=await adapter.capturePlayState();
 assert(handle);assert.equal(adapter.status.state,'paused');assert.equal(h.workers.length,1);assert.equal(h.volume,0);
 assert(old.messages.some(m=>m.type==='pause'&&m.paused===true));
 // Worker save-state already returns every drive, so capture must not export disks separately.
 assert.equal(old.messages.filter(m=>m.type==='save-state').length,1);assert(!old.messages.some(m=>m.type==='export-disk'));
 assert(!old.messages.some(m=>m.type==='pause'&&m.paused===false));assert(!old.messages.some(m=>m.type==='reset'));
 old.marker=0x77;const frames=adapter.status.frames,tones=h.frequencies.length,posted=old.messages.length;
 // Candidate fails after its boot message has been posted (and media cloned or transferred).
 await assert.rejects(adapter.restorePlayState(handle),/candidate boot failed/);
 assert.equal(h.receipts.length,2);assert.equal(h.workers[1].messages[0].type,'boot');assertOwnedTransfer(h.receipts[1]);
 assert.deepEqual(bootMedia(h.receipts[1]),expectedMedia);
 assert(h.workers[1].terminated);assert(!old.terminated);assert.equal(old.messages.length,posted);
 assert.equal(adapter.status.state,'paused');assert.equal(adapter.status.error,null);assert.equal(adapter.status.frames,frames);
 assert.deepEqual(h.shown(),[0x33]);assert.equal(h.volume,0);assert(!h.frequencies.slice(tones).includes(880));
 const exported=await adapter.exportDisk('a');assert.equal(exported[MARKER_AT],0x77);assert.equal(hash(exported),hash(diskWithMarker(0x77)));
 assert(!old.messages.some(m=>m.type==='reset'));
 // The same handle retries after the failure, then is used again.
 assert.strictEqual(await adapter.restorePlayState(handle),true);
 assert.equal(h.receipts.length,3);assertOwnedTransfer(h.receipts[2]);assert(old.terminated);
 assert.equal(adapter.status.state,'paused');assert.deepEqual(h.shown(),[0x33]);assert.equal(h.volume,0);
 assert.deepEqual(bootMedia(h.receipts[2]),expectedMedia);
 await strayFrame(h,adapter,h.workers[2],0x55);
 assert.strictEqual(await adapter.restorePlayState(handle),true);
 assert.equal(h.receipts.length,4);assertOwnedTransfer(h.receipts[3]);assert(h.workers[2].terminated);
 assert.deepEqual(bootMedia(h.receipts[3]),bootMedia(h.receipts[2]));assert.deepEqual(bootMedia(h.receipts[3]),expectedMedia);
 assert.equal(adapter.status.state,'paused');assert.deepEqual(h.shown(),[0x33]);
 await strayFrame(h,adapter,h.workers[3],0x66);
 await adapter.dispose();
});

test('play state blocks a competing restore and resume while a candidate is pending',async()=>{
 let candidate;const holding=worker=>{candidate=worker;worker.emit(frameMessage(0x33));};
 const {h,adapter}=await runningPlay([primary,holding,accepted]),old=h.workers[0];
 adapter.pause(true);const handle=await adapter.capturePlayState();
 let settled=false;const restoring=adapter.restorePlayState(handle);restoring.then(()=>{settled=true;},()=>{settled=true;});
 await until(()=>h.receipts.length===2,'candidate boot');await settle();
 assert.equal(settled,false,'a first frame alone must not finish the restore');
 await assert.rejects(adapter.restorePlayState(handle));
 adapter.pause(false);assert.equal(adapter.status.state,'paused');assert.equal(h.volume,0);
 assert(!old.messages.some(m=>m.type==='pause'&&m.paused===false));assert.equal(h.workers.length,2);
 candidate.emit({type:'ready'});assert.strictEqual(await restoring,true);
 assert.equal(adapter.status.state,'paused');assert(old.terminated);assert.equal(h.volume,0);assert.deepEqual(h.shown(),[0x33]);
 await strayFrame(h,adapter,candidate,0x77);
 assert(!candidate.messages.some(m=>m.type==='pause'&&m.paused===false));
 assert.deepEqual(bootMedia(h.receipts[1]),expectedMedia);
 await adapter.dispose();
});

test('Stop called from the restored onFrame callback leaves the session idle and the candidate dead',async()=>{
 const h=playHarness([primary,accepted]),statuses=[];let adapter,stopping=null,stopOnFrame=false;
 adapter=createBrowserDosAdapter({fetchAsset:asset,createWorker:h.createWorker,createCanvas:h.createCanvas,audio:h.audio,
  onStatus:status=>statuses.push(status.state),
  onFrame:()=>{if(stopOnFrame){stopOnFrame=false;stopping=adapter.stop();}}});
 await adapter.enableSpeaker(true);await adapter.start({shell:true});
 await until(()=>h.shown(),'first primary frame');assert.deepEqual(h.shown(),[0x33]);
 adapter.pause(true);const handle=await adapter.capturePlayState();
 stopOnFrame=true;const before=statuses.length;
 assert.strictEqual(await adapter.restorePlayState(handle),true);
 assert(stopping,'the restored frame callback must have run');await stopping;
 assert.equal(adapter.status.state,'idle');assert.equal(h.volume,0);
 assert(h.workers[0].terminated);assert(h.workers[1].terminated);
 // No stale "paused" status is published after the reentrant Stop.
 assert(!statuses.slice(before).includes('paused'));assert.equal(statuses.at(-1),'idle');
 const frames=adapter.status.frames;h.workers[1].emit(frameMessage(0x66));await settle();
 assert.equal(adapter.status.frames,frames);assert.deepEqual(h.shown(),[0x33]);
 await assert.rejects(adapter.restorePlayState(handle));assert.equal(h.workers.length,2);
 await adapter.dispose();
});

test('Stop invalidates a play-state handle, including an in-flight restore',async()=>{
 const holding=worker=>worker.emit(frameMessage(0x33));
 const {h,adapter}=await runningPlay([primary,holding,primary]);
 adapter.pause(true);const handle=await adapter.capturePlayState();
 const restoring=adapter.restorePlayState(handle);await until(()=>h.receipts.length===2,'candidate boot');
 await adapter.stop();await assert.rejects(restoring,{name:'AbortError'});
 assert(h.workers[0].terminated);assert(h.workers[1].terminated);assert.equal(adapter.status.state,'idle');
 await assert.rejects(adapter.restorePlayState(handle));assert.equal(h.workers.length,2);
 // A later session must not accept the handle from the stopped one.
 await adapter.start({shell:true});assert.equal(adapter.status.state,'running');
 await assert.rejects(adapter.restorePlayState(handle));assert.equal(h.workers.length,3);assert.equal(adapter.status.state,'running');
 await adapter.dispose();
});

test('direct session boot keeps caller buffers intact with clone-by-default behavior',async()=>{
 const receipts=[],session=createDosSession({fetchAsset:asset,createWorker:cloningWorker(receipts)}),diskImage=createDosDataDisk(368640),expected=hash(diskImage);
 await session.boot([],{diskImage});assert.equal(receipts[0].transfer.length,0);assert.equal(hash(diskImage),expected);assert.equal(hash(receipts[0].received.diskImage),expected);assert.notEqual(receipts[0].received.diskImage.buffer,diskImage.buffer);session.terminate();
});
