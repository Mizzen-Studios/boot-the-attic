// SPDX-License-Identifier: MIT
// Real production WASM wrapper and exact production worker hosted by Node.
// These captures prove emulator behavior, not browser/UI/device acceptance.
import test,{after} from 'node:test';
import assert from 'node:assert/strict';
import {Worker} from 'node:worker_threads';
import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {crc32,deflateSync,inflateSync} from 'node:zlib';
import {pathToFileURL} from 'node:url';
import {resolve} from 'node:path';
import {createAtari800Machine} from '../src/emulators/atari800-machine.mjs';
import {parseAtari800ATR} from '../src/emulators/atari800-media.mjs';
import {makeATR,makeBootATR,makeStartupJamATR,makeTinyFormatATR,sectorPattern,sectorOffset,DISK_PROBE} from './fixtures/atari800-disk-fixtures.mjs';

const directory=process.env.A8_DISK_WORKFLOW_REPORTS?pathToFileURL(resolve(process.env.A8_DISK_WORKFLOW_REPORTS)+'/'):new URL('../artifacts/atari800-disks/workflow/',import.meta.url);
const wasmBinary=await readFile(new URL('../src/vendor/atari800/atari800.wasm',import.meta.url));
const hash=bytes=>createHash('sha256').update(bytes).digest('hex');
const report={scope:'Node-hosted production WASM wrapper and production module worker. Not browser screenshots or UI/device acceptance.',
  runtime:process.version,core:'Atari800 7.2.1',firmware:'Bundled redistributable Altirra OS/BASIC; no original Atari ROM or DOS',
  wasmSha256:hash(wasmBinary),method:'Original three-sector boot program calls CIOV $E456 and SIOV $E459. User-input paths trigger actual emulated 6502 read/write/format. No host RAM writes or SIO test hooks.',
  tests:[],captures:[],files:[]};
const checked=(name,body)=>test(name,async()=>{
  const entry={name,status:'running'};report.tests.push(entry);
  try{entry.evidence=await body();entry.status='passed';}catch(error){entry.status='failed';entry.error=error.message;throw error;}
});
after(async()=>{
  await mkdir(directory,{recursive:true});
  report.passed=report.tests.filter(t=>t.status==='passed').length;
  report.failed=report.tests.filter(t=>t.status!=='passed').length;
  await writeFile(new URL('disk-workflow-results.json',directory),JSON.stringify(report,null,2)+'\n');
});
const fresh=(bytes,options={})=>createAtari800Machine(bytes,{wasmBinary,filename:'ORIGINAL-PROBE.ATR',...options});
const tick=(machine,count=6)=>{let frame;while(count>0){const n=Math.min(count,3);frame=machine.frame(n);count-=n;}return frame;};
const memory=machine=>machine.inspect().memory;
const state=machine=>{const s=machine.inspect();return {frames:s.frames,startupFrames:s.startupFrames,ram:hash(s.memory)};};
const press=(machine,code)=>{machine.key(code,true);tick(machine,9);machine.key(code,false);return tick(machine,6);};
const screen=machine=>{const r=memory(machine),address=r[88]|r[89]<<8;return Array.from(r.subarray(address,address+960),v=>{v&=127;return String.fromCharCode(v<64?v+32:v<96?v-64:v)}).join('');};
const expectedWrite=(original,sectorSize=128)=>{const bytes=original.slice();bytes.set(sectorPattern(sectorSize),sectorOffset({sectorSize}));return bytes;};
async function artifact(name,bytes){await mkdir(directory,{recursive:true});await writeFile(new URL(name,directory),bytes);const saved=await readFile(new URL(name,directory));assert.equal(hash(saved),hash(bytes));report.files.push({file:name,bytes:bytes.length,sha256:hash(bytes)});}
async function capture(name,rgba,description) {
  assert.equal(rgba.length,384*240*4);
  const chunk=(type,data)=>{const b=Buffer.alloc(data.length+12);b.writeUInt32BE(data.length);b.write(type,4);Buffer.from(data).copy(b,8);b.writeUInt32BE(crc32(b.subarray(4,-4)),b.length-4);return b;};
  const header=Buffer.alloc(13);header.writeUInt32BE(384);header.writeUInt32BE(240,4);header[8]=8;header[9]=6;
  const rows=Buffer.alloc(240*1537);for(let y=0;y<240;y++)Buffer.from(rgba.subarray(y*1536,(y+1)*1536)).copy(rows,y*1537+1);
  const png=Buffer.concat([Buffer.from([137,80,78,71,13,10,26,10]),chunk('IHDR',header),chunk('IDAT',deflateSync(rows)),chunk('IEND',Buffer.alloc(0))]);
  const compressed=[];for(let offset=8;offset<png.length;){const size=png.readUInt32BE(offset);assert.equal(png.readUInt32BE(offset+size+8),crc32(png.subarray(offset+4,offset+size+8)));if(png.toString('ascii',offset+4,offset+8)==='IDAT')compressed.push(png.subarray(offset+8,offset+size+8));offset+=size+12;}
  assert.deepEqual(inflateSync(Buffer.concat(compressed)),rows);
  await artifact(name,png);report.captures.push({file:name,kind:'Node framebuffer capture, not a browser screenshot',description,width:384,height:240,rgbaSha256:hash(rgba),crcVerified:true,pixelRoundTripVerified:true});
}

checked('Original ATR boots through real OS and readonly SIO rejects write and format without changing upload',async()=>{
  const original=makeBootATR(),originalHash=hash(original),machine=await fresh(original);
  try{
    assert.equal(memory(machine)[DISK_PROBE.marker],0x5a);assert.match(screen(machine),/ORIGINAL ATR SIO PROBE/);
    assert.equal(memory(machine)[DISK_PROBE.status],1);assert.equal(memory(machine)[DISK_PROBE.firstReadByte],0);
    assert.deepEqual(machine.diskInfo(),{writable:false,byteLength:original.length});
    const before=state(machine);assert.deepEqual(machine.captureDisk().bytes,original);assert.deepEqual(state(machine),before,'snapshot must not run CPU or mutate RAM');
    press(machine,'ArrowLeft');assert.equal(memory(machine)[DISK_PROBE.status],144);assert.deepEqual(machine.captureDisk().bytes,original);
    press(machine,'ArrowDown');assert.equal(memory(machine)[DISK_PROBE.status],144);assert.deepEqual(machine.captureDisk().bytes,original);
    press(machine,'ArrowRight');assert.equal(memory(machine)[DISK_PROBE.status],1);assert.ok(memory(machine).subarray(0x4200,0x4280).every(v=>v===0));
    assert.equal(hash(original),originalHash);await artifact('original-interactive-128.atr',original);
    await capture('readonly-boot-node.png',tick(machine).rgba,'Original boot ATR CIO output; SIO write and format were denied.');
    return {originalSha256:originalHash,bootMarker:0x5a,readStatus:1,writeStatus:144,formatStatus:144,bytes:original.length};
  }finally{machine.dispose();}
});

checked('Writable 128/256 disks export exact CPU-written sectors and fresh machines recover full sector contents',async()=>{
  const results=[];
  for(const sectorSize of [128,256]) {
    const original=makeBootATR({sectorSize}),originalHash=hash(original),machine=await fresh(original,{diskWritable:true});
    let exported;
    try{
      const initial=tick(machine).rgba;assert.equal(memory(machine)[DISK_PROBE.marker],0x5a);
      press(machine,'ArrowLeft');assert.equal(memory(machine)[DISK_PROBE.status],1);
      const frame=press(machine,'ArrowRight');assert.equal(memory(machine)[DISK_PROBE.status],1);
      assert.deepEqual(memory(machine).slice(DISK_PROBE.readBuffer,DISK_PROBE.readBuffer+sectorSize),sectorPattern(sectorSize));
      exported=machine.captureDisk();assert.equal(exported.writable,true);assert.equal(exported.byteLength,original.length);
      assert.deepEqual(exported.bytes,expectedWrite(original,sectorSize));assert.equal(hash(original),originalHash);
      const unmodified=exported.bytes.slice();exported.bytes[500]^=255;assert.deepEqual(machine.captureDisk().bytes,unmodified,'snapshot is an independent copy');exported.bytes=unmodified;
      assert.notEqual(hash(frame.rgba),hash(initial),'SIO read data drives the real display background');
      await artifact(`exported-written-${sectorSize}.atr`,exported.bytes);
      if(sectorSize===128)await capture('written-readback-node.png',frame.rgba,'SIO read of CPU-written sector 4 changes the background to its first byte.');
    }finally{machine.dispose();}
    const remounted=await fresh(exported.bytes);
    try{
      assert.equal(memory(remounted)[DISK_PROBE.marker],0x5a);assert.equal(memory(remounted)[DISK_PROBE.status],1);
      assert.deepEqual(memory(remounted).slice(DISK_PROBE.readBuffer,DISK_PROBE.readBuffer+sectorSize),sectorPattern(sectorSize));
      assert.deepEqual(remounted.captureDisk().bytes,exported.bytes);assert.equal(remounted.diskInfo().writable,false);
      results.push({sectorSize,originalSha256:originalHash,exportedSha256:hash(exported.bytes),bytes:exported.bytes.length,fullSectorRecovered:true});
    }finally{remounted.dispose();}
  }
  return results;
});

checked('ATR header protection overrides explicit writable-copy requests and preserves metadata',async()=>{
  for(const protection of [1,0x80,0xff]) {
    const original=makeBootATR();original[15]=protection;original.set([7,11,13,17,19,23,29],8);
    const machine=await fresh(original,{diskWritable:true});
    try{
      assert.equal(machine.diskInfo().writable,false);press(machine,'ArrowLeft');assert.equal(memory(machine)[DISK_PROBE.status],144);
      press(machine,'ArrowDown');assert.equal(memory(machine)[DISK_PROBE.status],144);assert.deepEqual(machine.captureDisk().bytes,original);
      const mounted=machine.mountDisk(original,{writable:true});assert.equal(mounted.writable,false);assert.deepEqual(mounted.bytes,original);
    }finally{machine.dispose();}
  }
  return {protectionValues:[1,128,255],writeAndFormatDenied:true};
});

checked('SIO enhanced-density format changes snapshot geometry and exported disk remounts exactly',async()=>{
  const machine=await fresh(makeBootATR(),{diskWritable:true});
  try{
    press(machine,'ArrowLeft');const before=machine.captureDisk();press(machine,'ArrowDown');
    assert.equal(memory(machine)[DISK_PROBE.status],1);const after=machine.captureDisk(),blank=makeATR({sectors:1040});
    assert.deepEqual(after.bytes,blank);assert.equal(after.byteLength,133136);assert.equal(after.writable,true);
    const parsed=parseAtari800ATR(after.bytes);assert.equal(parsed.sectors,1040);assert.equal(parsed.sectorSize,128);
    assert.notEqual(hash(before.bytes),hash(after.bytes));await artifact('exported-formatted-enhanced.atr',after.bytes);
    const saved=after.bytes.slice(),beforeMount=state(machine);assert.deepEqual(machine.mountDisk(saved).bytes,saved);
    assert.deepEqual(state(machine),beforeMount);assert.equal(machine.diskInfo().writable,false);
    return {beforeBytes:before.byteLength,afterBytes:after.byteLength,sectors:1040,sectorSize:128,sha256:hash(saved)};
  }finally{machine.dispose();}
});

checked('Invalid mounts preserve running machine and written disk; valid nonboot mounts and eject do not reset',async()=>{
  const original=makeBootATR(),machine=await fresh(original,{diskWritable:true});
  try{
    press(machine,'ArrowLeft');const saved=machine.captureDisk(),before=state(machine);
    const badMagic=original.slice();badMagic[0]=0;
    for(const [bytes,options] of [[badMagic,{}],[original.slice(0,-16),{}],[original,{writable:1}],[original,{boot:1}],[original,{basicEnabled:null}]]) {
      assert.throws(()=>machine.mountDisk(bytes,options),/ATR|booleans/);
      assert.deepEqual(state(machine),before);assert.deepEqual(machine.captureDisk(),saved);
    }
    const caller=original.slice(),mounted=machine.mountDisk(caller);assert.deepEqual(state(machine),before);assert.deepEqual(mounted.bytes,original);
    caller[500]^=255;mounted.bytes[501]^=255;assert.deepEqual(machine.captureDisk().bytes,original);
    machine.ejectDisk();assert.equal(machine.captureDisk(),null);assert.equal(machine.diskInfo(),null);assert.deepEqual(state(machine),before);
    machine.ejectDisk();assert.deepEqual(state(machine),before);
    const boot=machine.mountDisk(saved.bytes,{boot:true});assert.equal(boot.writable,false);
    assert.equal(memory(machine)[DISK_PROBE.status],1);assert.deepEqual(memory(machine).slice(0x4200,0x4280),sectorPattern());
    assert.equal(machine.inspect().startupFrames,before.startupFrames+120);
    return {invalidMounts:5,originalAndSnapshotCopiesIsolated:true,ejectIdempotent:true,bootRemountReadStatus:1};
  }finally{machine.dispose();}
});

checked('Disk lifecycle guards, no-media BASIC, and explicit BASIC boot selection remain usable',async()=>{
  const machine=await createAtari800Machine(undefined,{wasmBinary});
  try{
    assert.equal(machine.captureDisk(),null);assert.equal(machine.diskInfo(),null);machine.ejectDisk();assert.match(screen(machine),/Altirra 8K BASIC/);
    machine.mountDisk(makeBootATR(),{boot:true,basicEnabled:true});assert.match(screen(machine),/Altirra 8K BASIC/);assert.match(screen(machine),/Ready/);
    machine.mountDisk(makeBootATR(),{boot:true,basicEnabled:false});assert.match(screen(machine),/ORIGINAL ATR SIO PROBE/);
  }finally{machine.dispose();}
  for(const action of [()=>machine.captureDisk(),()=>machine.diskInfo(),()=>machine.mountDisk(makeATR()),()=>machine.ejectDisk()])assert.throws(action,/disposed/);
  machine.dispose();
  for(const options of [{diskWritable:1},{basicEnabled:1}])await assert.rejects(fresh(makeBootATR(),options),/booleans/);
  return {emptyDrive:true,basicEnabledAndDisabledVerified:true,disposedMethodsGuarded:true};
});

function runtime(){return new Worker(new URL('./fixtures/atari800-node-worker.mjs',import.meta.url));}
function request(worker,message) {
  return new Promise((resolve,reject)=>{
    const finish=(error,data)=>{clearTimeout(timer);worker.off('message',onMessage);worker.off('error',onError);worker.off('exit',onExit);error?reject(error):resolve(data);};
    const onMessage=data=>finish(null,data),onError=error=>finish(error),onExit=code=>finish(Error(`Worker exited ${code}`));
    const timer=setTimeout(()=>finish(Error(`Worker timed out for ${message.type}`)),10000);
    worker.once('message',onMessage);worker.once('error',onError);worker.once('exit',onExit);worker.postMessage(message);
  });
}
let frameId=0,diskId=0;
async function workerFrames(worker,n=6){let frame;while(n>0){const count=Math.min(n,3);frame=await request(worker,{type:'frame',id:++frameId,count});assert.equal(frame.type,'frame');assert.equal(frame.id,frameId);assert.equal(frame.rgba.length,384*240*4);n-=count;}return frame;}
async function workerPress(worker,code){worker.postMessage({type:'key',code,down:true});await workerFrames(worker,9);worker.postMessage({type:'key',code,down:false});return workerFrames(worker,6);}
async function workerSnapshot(worker){const id=++diskId,result=await request(worker,{type:'diskSnapshot',id});assert.equal(result.type,'diskSnapshot');assert.equal(result.id,id);return result.disk;}

checked('Exact production worker boots readonly, mounts writable, exports, and fresh-worker reimport recovers disk-driven pixels',async()=>{
  const worker=runtime(),original=makeBootATR(),originalHash=hash(original);let exported,readFrame;
  try{
    const ready=await request(worker,{type:'load',program:original,filename:'PROBE.ATR'});assert.equal(ready.type,'ready');assert.deepEqual(ready.disk,{writable:false,byteLength:original.length});
    const initial=await workerFrames(worker);await workerPress(worker,'ArrowLeft');assert.deepEqual((await workerSnapshot(worker)).bytes,original);
    const id=++diskId,mounted=await request(worker,{type:'mountDisk',id,program:original,writable:true,boot:false,basicEnabled:false});
    assert.equal(mounted.type,'diskMounted');assert.equal(mounted.id,id);assert.equal(mounted.disk.writable,true);assert.deepEqual(mounted.disk.bytes,original);
    await workerPress(worker,'ArrowLeft');readFrame=await workerPress(worker,'ArrowRight');exported=await workerSnapshot(worker);
    assert.deepEqual(exported.bytes,expectedWrite(original));assert.equal(exported.writable,true);assert.equal(hash(original),originalHash);
    assert.notEqual(hash(initial.rgba),hash(readFrame.rgba));
    await artifact('worker-exported-written.atr',exported.bytes);await capture('worker-readback-node.png',readFrame.rgba,'Production worker, hosted by Node, reads CPU-written sector and renders disk-driven color.');
  }finally{await worker.terminate();}
  const recovered=runtime();
  try{
    const ready=await request(recovered,{type:'load',program:exported.bytes,filename:'RECOVERED.ATR'});assert.equal(ready.type,'ready');assert.equal(ready.disk.writable,false);
    const frame=await workerFrames(recovered);assert.deepEqual((await workerSnapshot(recovered)).bytes,exported.bytes);
    assert.equal(hash(frame.rgba),hash(readFrame.rgba),'new worker must render color read from persisted bytes on its independent cold boot');
    await capture('worker-reimport-node.png',frame.rgba,'New independent production worker cold boots exported ATR and reads its persisted sector.');
    return {originalSha256:originalHash,exportedSha256:hash(exported.bytes),readbackFrameSha256:hash(readFrame.rgba),reimportFrameSha256:hash(frame.rgba),independentWorker:true};
  }finally{await recovered.terminate();}
});

checked('Worker malformed mounts are recoverable diskError replies and preserve disk and execution',async()=>{
  const worker=runtime(),original=makeBootATR();
  try{
    assert.equal((await request(worker,{type:'load',program:original,filename:'PROBE.ATR',diskWritable:true})).type,'ready');
    await workerPress(worker,'ArrowLeft');const saved=await workerSnapshot(worker),before=await workerFrames(worker,1);
    for(const options of [{program:original.slice(0,-16)},{program:original,writable:'yes'},{program:original,boot:2},{program:original,basicEnabled:null}]) {
      const id=++diskId,result=await request(worker,{type:'mountDisk',id,...options});assert.equal(result.type,'diskError');assert.equal(result.id,id);assert.match(result.error,/ATR|booleans/);
      assert.deepEqual(await workerSnapshot(worker),saved);
    }
    const frame=await workerFrames(worker,1);assert.equal(frame.frames,before.frames+1);
    return {recoverableFailures:4,diskSha256:hash(saved.bytes),frameCounterContinued:true};
  }finally{await worker.terminate();}
});

checked('Actual emulated CPU jam returns last-chance writable disk snapshot before worker teardown',async()=>{
  const worker=runtime(),original=makeBootATR();let recovered;
  try{
    assert.equal((await request(worker,{type:'load',program:original,filename:'PROBE.ATR',diskWritable:true})).type,'ready');
    await workerPress(worker,'ArrowLeft');const expected=expectedWrite(original);
    worker.postMessage({type:'key',code:'ArrowUp',down:true});
    let failure;for(let i=0;i<6;i++){failure=await request(worker,{type:'frame',id:++frameId,count:3});if(failure.type==='error')break;}
    assert.equal(failure.type,'error');assert.match(failure.error,/frame execution failed \(core code 2\)/);
    assert.equal(failure.disk.writable,true);assert.deepEqual(failure.disk.bytes,expected);recovered=failure.disk.bytes;
    const after=await request(worker,{type:'frame',id:++frameId,count:1});assert.equal(after.type,'error');assert.match(after.error,/not been started/);
    await artifact('worker-recovered-after-cpu-jam.atr',recovered);
  }finally{await worker.terminate();}
  const machine=await fresh(recovered);
  try{assert.deepEqual(memory(machine).slice(0x4200,0x4280),sectorPattern());return {fatalCoreCode:2,recoverySha256:hash(recovered),freshMachineFullSectorRecovered:true};}
  finally{machine.dispose();}
});

checked('Worker empty-drive snapshots and command queue survive immediate post-load disk requests',async()=>{
  const worker=runtime();
  try{
    const load=request(worker,{type:'load'});const id=++diskId;
    const messages=[];const collect=data=>messages.push(data);worker.on('message',collect);worker.postMessage({type:'diskSnapshot',id});
    assert.equal((await load).type,'ready');
    for(let i=0;i<50&&!messages.some(m=>m.type==='diskSnapshot');i++)await new Promise(resolve=>setTimeout(resolve,10));
    worker.off('message',collect);const snapshot=messages.find(m=>m.type==='diskSnapshot');assert.ok(snapshot);assert.equal(snapshot.id,id);assert.equal(snapshot.disk,null);
    assert.equal((await workerFrames(worker,1)).type,'frame');
    return {snapshot:null,queuedDuringInitialization:true};
  }finally{await worker.terminate();}
});

checked('Startup SIO write then CPU jam preserves exact disk when factory and production worker load never return ready',async()=>{
  const original=makeStartupJamATR(),originalHash=hash(original),expected=expectedWrite(original);
  let factoryError;
  await assert.rejects(fresh(original,{diskWritable:true}),error=>{
    factoryError=error;assert.match(error.message,/frame execution failed \(core code 2\)/);
    assert.deepEqual(error.disk,{byteLength:original.length,writable:true,bytes:expected});return true;
  });
  assert.equal(hash(original),originalHash);
  const normal=await fresh(makeBootATR());
  try{
    normal.mountDisk(factoryError.disk.bytes);press(normal,'ArrowRight');
    assert.equal(memory(normal)[DISK_PROBE.status],1);assert.deepEqual(memory(normal).slice(0x4200,0x4280),sectorPattern());
  }finally{normal.dispose();}
  const worker=runtime();
  try{
    const failure=await request(worker,{type:'load',program:original,filename:'STARTUP-JAM.ATR',diskWritable:true});
    assert.equal(failure.type,'error');assert.match(failure.error,/frame execution failed \(core code 2\)/);
    assert.deepEqual(failure.disk,{byteLength:original.length,writable:true,bytes:expected});
    const after=await request(worker,{type:'frame',id:++frameId,count:1});assert.equal(after.type,'error');assert.match(after.error,/not been started/);
    await artifact('original-startup-write-jam.atr',original);await artifact('worker-recovered-startup-jam.atr',failure.disk.bytes);
    return {failureDuringFactoryStartup:true,fatalCoreCode:2,originalSha256:originalHash,recoveredSha256:hash(failure.disk.bytes),bytes:failure.disk.byteLength,fullSectorRecoveredThroughSIO:true};
  }finally{await worker.terminate();}
});

checked('Self-formatted one/two-sector disks remain exactly exportable while strict imports reject their geometry',async()=>{
  const results=[];
  for(const sectors of [1,2]) {
    const original=makeTinyFormatATR(sectors),originalHash=hash(original),expected=makeATR({sectors});
    const machine=await fresh(original,{diskWritable:true});
    let exported;
    try{
      assert.equal(memory(machine)[DISK_PROBE.marker],0x5a);assert.equal(memory(machine)[0x4005],1,'real SIO PERCOM write succeeds');
      assert.equal(memory(machine)[DISK_PROBE.status],1,'real SIO format succeeds');
      exported=machine.captureDisk();assert.deepEqual(exported,{byteLength:16+sectors*128,writable:true,bytes:expected});
      assert.equal(hash(original),originalHash);const before=state(machine);
      assert.throws(()=>parseAtari800ATR(exported.bytes),/400 bytes/);
      assert.throws(()=>machine.mountDisk(exported.bytes),/400 bytes/);
      assert.deepEqual(state(machine),before);assert.deepEqual(machine.captureDisk(),exported,'failed reimport must retain raw recoverable disk');
      await assert.rejects(fresh(exported.bytes),/400 bytes/);
      await artifact(`original-format-${sectors}-sector.atr`,original);await artifact(`exported-raw-${sectors}-sector.atr`,exported.bytes);
    }finally{machine.dispose();}
    const worker=runtime();
    try{
      const ready=await request(worker,{type:'load',program:original,filename:'TINY-FORMAT.ATR',diskWritable:true});
      assert.equal(ready.type,'ready');assert.deepEqual(ready.disk,{byteLength:expected.length,writable:true});
      const snapshot=await workerSnapshot(worker);assert.deepEqual(snapshot,exported);
      const id=++diskId,rejected=await request(worker,{type:'mountDisk',id,program:snapshot.bytes});
      assert.equal(rejected.type,'diskError');assert.equal(rejected.id,id);assert.match(rejected.error,/400 bytes/);
      assert.deepEqual(await workerSnapshot(worker),exported);await workerFrames(worker,1);
      results.push({sectors,percomStatus:1,formatStatus:1,exportedBytes:expected.length,rawSha256:hash(expected),strictReimportRejected:true,workerExportPreserved:true});
    }finally{await worker.terminate();}
  }
  return results;
});
