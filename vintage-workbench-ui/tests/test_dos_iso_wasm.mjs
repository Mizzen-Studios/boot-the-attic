// Actual pinned v86 + FreeDOS guest. Canvas and file-loader are doubles.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {Worker} from 'node:worker_threads';
import {createHash} from 'node:crypto';
import {createBrowserDosAdapter} from '../src/emulators/browser-dos.js';
import {createDosHardDisk,readFat16,DOS_HARD_DISK_SIZES} from '../src/emulators/dos-fat16.mjs';
import {createIsoFixture} from './fixtures/iso9660.mjs';
import {inspectDosIso} from '../src/emulators/dos-iso.mjs';
import {createFat12,readFat12} from '../src/emulators/dos-fat12.js';
import {decodeDosSnapshot} from '../src/emulators/dos-state.mjs';
const source=new URL('../src/',import.meta.url),delay=ms=>new Promise(r=>setTimeout(r,ms)),encode=s=>new TextEncoder().encode(s),hash=b=>createHash('sha256').update(b).digest('hex');
const boot=new Uint8Array(fs.readFileSync(new URL('vendor/freedos/boot12.bin',source)));
let workers=0,terminated=0,text='',frames=0;const exits=[],results=[],transfers=[];
const adapter=createBrowserDosAdapter({
 fetchAsset:async name=>new Uint8Array(fs.readFileSync(new URL('vendor/'+name,source))),
 createWorker(script){workers++;const thread=new Worker(new URL('./fixtures/v86-node-worker.mjs',import.meta.url),{workerData:{script:script.href,verifyOwnedTransfers:true}});let stopped=false;const wrapper={postMessage:(...args)=>thread.postMessage(...args),terminate(){if(!stopped){stopped=true;exits.push(thread.terminate().then(()=>terminated++));}}};thread.on('message',data=>{if(data.testOwnedTransfer)transfers.push(data.testOwnedTransfer);else wrapper.onmessage?.({data});});thread.on('error',error=>wrapper.onerror?.(error));return wrapper;},
 createCanvas:()=>({getContext:()=>({createImageData:(w,h)=>({data:new Uint8ClampedArray(w*h*4)}),putImageData(){frames++;}})}),
 onOutput:value=>text=(text+value).slice(-12000),
});
const until=async predicate=>{for(let n=0;n<1200;n++){if(await predicate())return;if(adapter.status.state==='error')throw Error(adapter.status.error);await delay(25);}throw Error('Timeout: '+text);};
const type=async value=>{for(const c of value){const key=/[a-z]/i.test(c)?'Key'+c.toUpperCase():/[0-9]/.test(c)?'Digit'+c:({' ':'Space','.':'Period','\n':'Enter','>':'Period',':':'Semicolon','\\':'Backslash'})[c];if(!key)throw Error('Unmapped key '+c);const shift=c==='>'||c===':';if(shift)adapter.key('ShiftLeft',true);adapter.key(key,true);await delay(35);adapter.key(key,false);if(shift)adapter.key('ShiftLeft',false);await delay(15);}};
const content=(bytes,name)=>{const f=(bytes.length>=8*1024*1024?readFat16:readFat12)(bytes).get(name);return f?new TextDecoder().decode(f.read()).trim():null;};
const waitFile=async(drive,name,value)=>{let disk;await until(async()=>{disk=await adapter.exportDisk(drive);try{return content(disk,name)===value;}catch{return false;}});return disk;};
const stop=async()=>{await adapter.stop();await Promise.all(exits);};
// Stop the guest before decoding its full RAM/device envelope, and do not keep
// decoded copies alive across later saves/restores just for scalar assertions.
const inspectSnapshot=async(snapshot,check)=>check(await decodeDosSnapshot(snapshot));
const rejectMismatchedSnapshot=async snapshot=>{
 // start() synchronously owns all restore bytes before its first await. Build
 // the invalid fixture in place and immediately restore the caller's envelope,
 // avoiding another complete envelope plus a decoded copy solely for a fixture.
 const originalHash=hash(snapshot),length=new DataView(snapshot.buffer,snapshot.byteOffset).getUint32(8,true),header=snapshot.slice(12,12+length),metadata=JSON.parse(new TextDecoder().decode(header));
 const isoStart=12+length+metadata.diskLength+metadata.diskBLength+metadata.hardDiskLength,at=isoStart+metadata.isoLength-1;
 const originalByte=snapshot[at];let restoring;
 try{snapshot[at]^=1;metadata.isoSha256=hash(snapshot.subarray(isoStart,at+1));const invalidHeader=encode(JSON.stringify(metadata));assert.equal(invalidHeader.length,length);snapshot.set(invalidHeader,12);restoring=adapter.start({snapshot});}
 finally{snapshot[at]=originalByte;snapshot.set(header,12);}
 assert.equal(hash(snapshot),originalHash);await assert.rejects(restoring,/snapshot manifest/);await stop();
};
try{
 const payload=Uint8Array.from({length:5678},(_,i)=>i%251);let iso=createIsoFixture([{name:'README.TXT',contents:encode('iso seed data\r\n')},{name:'DATA.BIN',contents:payload}],32*1024*1024);const isoHash=hash(iso),guard=new Uint8Array(fs.readFileSync(new URL('./fixtures/cdguard.com',import.meta.url)));
 await adapter.start({files:[{name:'CDGUARD.COM',contents:guard}],geometryBytes:368640,diskImageB:createFat12(boot,[],737280),hardDiskImage:createDosHardDisk(32*1024*1024),isoImage:iso});await until(()=>text.includes('A:\\>'));
 text='';await type('type d:\\readme.txt\n');await until(()=>text.includes('iso seed data'));
 await type('copy d:\\data.bin c:\\copy.bin\n');await until(async()=>{const f=readFat16(await adapter.exportDisk('c')).get('COPY.BIN');return f?.size===payload.length;});assert.deepEqual(readFat16(await adapter.exportDisk('c')).get('COPY.BIN').read(),payload);
 text='';await type('cdguard\n');await until(()=>text.includes('CDGUARD PASS')||text.includes('CDGUARD FAIL'));assert.match(text,/CDGUARD PASS/);assert.doesNotMatch(text,/CDGUARD FAIL/);assert.equal(hash(await adapter.exportDisk('d')),isoHash);assert.equal(hash(iso),isoHash);iso=null;
 await type('echo before>c:\\before.txt\n');await waitFile('c','BEFORE.TXT','before');
 let snapshot=await adapter.saveState();const snapshotBytes=snapshot.length;await stop();await inspectSnapshot(snapshot,decoded=>{assert.equal(hash(decoded.iso),isoHash);assert.equal(decoded.hardDisk.length,32*1024*1024);});assert.equal(JSON.parse(new TextDecoder().decode(snapshot.subarray(12,12+new DataView(snapshot.buffer).getUint32(8,true)))).version,4);
 // Re-hash the envelope with different CD bytes; the raw-device mismatch must reject.
 await rejectMismatchedSnapshot(snapshot);text='';const restoring=adapter.start({snapshot});snapshot=null;await restoring;assert.equal(adapter.status.state,'paused');assert.equal(hash(await adapter.exportDisk('d')),isoHash);assert.equal(content(await adapter.exportDisk('c'),'BEFORE.TXT'),'before');adapter.pause(false);
 text='';await type('cdguard\n');await until(()=>text.includes('CDGUARD PASS')||text.includes('CDGUARD FAIL'));assert.match(text,/CDGUARD PASS/);assert.equal(hash(await adapter.exportDisk('d')),isoHash);
 for(const [drive,value] of [['a','first'],['b','second'],['c','third']]){await type('echo '+value+'>'+drive+':\\after.txt\n');await waitFile(drive,'AFTER.TXT',value);}
 text='';await type('type d:\\readme.txt\n');await until(()=>text.includes('iso seed data'));
 let second=await adapter.saveState();const secondSnapshotBytes=second.length;await stop();await inspectSnapshot(second,secondDecoded=>{assert.equal(hash(secondDecoded.iso),isoHash);assert.equal(content(secondDecoded.disk,'AFTER.TXT'),'first');assert.equal(content(secondDecoded.diskB,'AFTER.TXT'),'second');assert.equal(content(secondDecoded.hardDisk,'AFTER.TXT'),'third');});
 const restoringSecond=adapter.start({snapshot:second});second=null;await restoringSecond;assert.equal(adapter.status.state,'paused');adapter.pause(false);await type('echo again>c:\\third.txt\n');await waitFile('c','THIRD.TXT','again');text='';await type('type d:\\readme.txt\n');await until(()=>text.includes('iso seed data'));assert.equal(hash(await adapter.exportDisk('d')),isoHash);
 await adapter.reset();text='';await until(()=>text.includes('A:\\>'));text='';await type('type d:\\readme.txt\n');await until(()=>text.includes('iso seed data'));text='';await type('type c:\\third.txt\n');await until(()=>text.includes('again'));await stop();
 results.push({scenario:'32 MiB ISO + 32 MiB FAT16 C + 360 KiB A + 720 KiB B',isoSha256:isoHash,snapshotBytes,secondSnapshotBytes,passed:true});
 // D remains D even without B or C. Existing A images are never reconfigured.
 text='';const smallIso=createIsoFixture();await adapter.start({shell:true,isoImage:smallIso});await until(()=>text.includes('A:\\>'));text='';await type('type d:\\readme.txt\n');await until(()=>text.includes('iso seed data'));const noBC=await adapter.saveState();await stop();await adapter.start({snapshot:noBC});assert.equal(adapter.status.state,'paused');await assert.rejects(adapter.exportDisk('b'),/No disk/);await assert.rejects(adapter.exportDisk('c'),/No disk/);assert.equal(adapter.status.state,'paused');const savedA=await adapter.exportDisk('a');assert.equal(hash(await adapter.exportDisk('d')),hash(smallIso));await stop();
 text='';await adapter.start({diskImage:savedA,isoImage:smallIso});await until(()=>text.includes('A:\\>'));text='';await type('type d:\\readme.txt\n');await until(()=>text.includes('iso seed data'));assert.equal(hash(await adapter.exportDisk('d')),hash(smallIso));await stop();results.push({scenario:'A:/D: without B or C, snapshot restore and exported A/ISO reopen',passed:true});
 text='';const eject=new Uint8Array(fs.readFileSync(new URL('./fixtures/cdeject.com',import.meta.url)));await adapter.start({files:[{name:'CDEJECT.COM',contents:eject}],hardDiskImage:createDosHardDisk(),isoImage:smallIso});await until(()=>text.includes('A:\\>'));await type('echo retained>c:\\keep.txt\n');await waitFile('c','KEEP.TXT','retained');text='';await type('cdeject\n');await until(()=>text.includes('EJECT SENT'));await assert.rejects(adapter.exportDisk('d'),/No disk/);await assert.rejects(adapter.saveState(),/No disk/);assert.equal(adapter.status.state,'running');assert.equal(content(await adapter.exportDisk('c'),'KEEP.TXT'),'retained');await type('echo safe>a:\\keep.txt\n');await waitFile('a','KEEP.TXT','safe');await stop();results.push({scenario:'Unsupported guest CD eject: failed D export/state keeps A/C writable and exportable',passed:true});
 assert.equal(transfers.filter(item=>item.snapshot).length,3);assert(transfers.filter(item=>!item.snapshot).length>10);assert(transfers.some(item=>item.snapshot&&item.buffers===5));
 const report={passed:true,environment:'Node worker_threads; real pinned v86/SeaBIOS/FreeDOS/GCDROM/SHSUCDX; Canvas and file-loader doubles',workers,terminated,frames,results,verified:['32 MiB bounded ISO mounts as D: alongside A/B and 32 MiB C','Real guest ISO text read and multi-sector binary copied to writable C','Guest DOS file creation on D: denied','Guest raw ATA DMA command and bus-master DMA write rejected before and after restore','ISO export bytes remain identical; original input unchanged','Schema 4 restores paused with all four disks; A/B/C writes remain captured','Two restores, cold reset, CD read after restore/reset','Fresh snapshot/export buffers transfer once and detach only worker-owned copies','D: remains D without B/C; missing drive export preserves paused session','Raw CD device/envelope byte mismatch rejected','Exported A with CD configuration and ISO reopen together','Unsupported CD eject rejects D export/state without losing A/C session or writes'],notVerified:['Real browser rendering, downloads, mobile devices or memory pressure','Broad game compatibility, audio CDs, multisession or hybrid media','Joliet/Rock Ridge alternate trees, encrypted content or CD boot','Live CD swap/eject is unsupported; power off to change media']};
 const destination=new URL('../artifacts/dos-iso-reconstruction/',import.meta.url);fs.mkdirSync(destination,{recursive:true});fs.writeFileSync(new URL('real-worker.json',destination),JSON.stringify(report,null,2)+'\n');console.log(JSON.stringify(report,null,2));
}finally{await adapter.dispose();await Promise.all(exits);assert.equal(workers,terminated);}
