// Actual pinned v86 + FreeDOS guest. Canvas and file-loader are doubles.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {Worker} from 'node:worker_threads';
import {createHash} from 'node:crypto';
import {createBrowserDosAdapter} from '../src/emulators/browser-dos.js';
import {createDosHardDisk,readFat16,DOS_HARD_DISK_SIZES} from '../src/emulators/dos-fat16.mjs';
import {createFat12,readFat12} from '../src/emulators/dos-fat12.js';
import {decodeDosSnapshot,encodeDosSnapshot} from '../src/emulators/dos-state.mjs';
const source=new URL('../src/',import.meta.url),delay=ms=>new Promise(r=>setTimeout(r,ms)),encode=s=>new TextEncoder().encode(s),hash=b=>createHash('sha256').update(b).digest('hex');
const boot=new Uint8Array(fs.readFileSync(new URL('vendor/freedos/boot12.bin',source)));
let workers=0,terminated=0,text='',frames=0;const exits=[],results=[];
const adapter=createBrowserDosAdapter({
 fetchAsset:async name=>new Uint8Array(fs.readFileSync(new URL('vendor/'+name,source))),
 createWorker(script){workers++;const thread=new Worker(new URL('./fixtures/v86-node-worker.mjs',import.meta.url),{workerData:{script:script.href}});let stopped=false;const wrapper={postMessage:(...args)=>thread.postMessage(...args),terminate(){if(!stopped){stopped=true;exits.push(thread.terminate().then(()=>terminated++));}}};thread.on('message',data=>wrapper.onmessage?.({data}));thread.on('error',error=>wrapper.onerror?.(error));return wrapper;},
 createCanvas:()=>({getContext:()=>({createImageData:(w,h)=>({data:new Uint8ClampedArray(w*h*4)}),putImageData(){frames++;}})}),
 onOutput:value=>text=(text+value).slice(-12000),
});
const until=async predicate=>{for(let n=0;n<1200;n++){if(await predicate())return;if(adapter.status.state==='error')throw Error(adapter.status.error);await delay(25);}throw Error('Timeout: '+text);};
const type=async value=>{for(const c of value){const key=/[a-z]/i.test(c)?'Key'+c.toUpperCase():/[0-9]/.test(c)?'Digit'+c:({' ':'Space','.':'Period','\n':'Enter','>':'Period',':':'Semicolon','\\':'Backslash'})[c];if(!key)throw Error('Unmapped key '+c);const shift=c==='>'||c===':';if(shift)adapter.key('ShiftLeft',true);adapter.key(key,true);await delay(35);adapter.key(key,false);if(shift)adapter.key('ShiftLeft',false);await delay(15);}};
const content=(bytes,name)=>{const f=(bytes.length>=8*1024*1024?readFat16:readFat12)(bytes).get(name);return f?new TextDecoder().decode(f.read()).trim():null;};
const waitFile=async(drive,name,value)=>{let disk;await until(async()=>{disk=await adapter.exportDisk(drive);try{return content(disk,name)===value;}catch{return false;}});return disk;};
const stop=async()=>{await adapter.stop();await Promise.all(exits);};
// Keep decoded envelopes local to each assertion, and stop the real guest before
// decoding. A snapshot owns a full RAM/device image as well as its disk copies.
const inspectSnapshot=async(snapshot,check)=>check(await decodeDosSnapshot(snapshot));
const rejectMismatchedSnapshot=async snapshot=>{
 const mismatched=await decodeDosSnapshot(snapshot);mismatched.hardDisk[mismatched.hardDisk.length-1]^=1;
 await assert.rejects(adapter.start({snapshot:await encodeDosSnapshot(mismatched)}),/snapshot manifest/);await stop();
};
try{
 for(const geometry of DOS_HARD_DISK_SIZES){
  text='';const hardDisk=createDosHardDisk(geometry.bytes,[{name:'SEED.TXT',contents:encode('seeddata\r\n')}]),originalHash=hash(hardDisk),diskB=createFat12(boot,[],737280);
  await adapter.start({shell:true,geometryBytes:368640,diskImageB:diskB,hardDiskImage:hardDisk});await until(()=>text.includes('A:\\>'));
  text='';await type('type c:\\seed.txt\n');await until(()=>text.includes('seeddata'));
  await type('echo before>c:\\before.txt\n');await waitFile('c','BEFORE.TXT','before');
  let snapshot=await adapter.saveState();const snapshotBytes=snapshot.length;assert.equal(hash(hardDisk),originalHash,'caller hard disk is unchanged');
  await stop();await inspectSnapshot(snapshot,decoded=>assert.equal(decoded.hardDisk.length,geometry.bytes));text='';await adapter.start({snapshot});snapshot=null;assert.equal(adapter.status.state,'paused');assert.equal(content(await adapter.exportDisk('c'),'BEFORE.TXT'),'before');adapter.pause(false);
  await type('echo restored>c:\\after.txt\n');const hardDiskSha256=hash(await waitFile('c','AFTER.TXT','restored'));
  await type('echo floppy>a:\\after.txt\n');await waitFile('a','AFTER.TXT','floppy');
  await type('echo second>b:\\after.txt\n');await waitFile('b','AFTER.TXT','second');
  let second=await adapter.saveState();const secondSnapshotBytes=second.length;
  await stop();await inspectSnapshot(second,secondDecoded=>{assert.equal(content(secondDecoded.hardDisk,'AFTER.TXT'),'restored');assert.equal(content(secondDecoded.disk,'AFTER.TXT'),'floppy');assert.equal(content(secondDecoded.diskB,'AFTER.TXT'),'second');});
  if(geometry===DOS_HARD_DISK_SIZES.at(-1))await rejectMismatchedSnapshot(second);
  text='';await adapter.start({snapshot:second});second=null;assert.equal(adapter.status.state,'paused');assert.equal(content(await adapter.exportDisk('c'),'AFTER.TXT'),'restored');adapter.pause(false);text='';await type('type c:\\after.txt\n');await until(()=>text.includes('restored'));
  await type('echo again>c:\\third.txt\n');const third=await waitFile('c','THIRD.TXT','again');
  await adapter.reset();text='';await until(()=>text.includes('A:\\>'));await type('type c:\\third.txt\n');await until(()=>text.includes('again'));
  await stop();text='';await adapter.start({shell:true,hardDiskImage:third});await until(()=>text.includes('A:\\>'));text='';await type('type c:\\third.txt\n');await until(()=>text.includes('again'));await stop();
  results.push({geometry:geometry.label,diskBytes:geometry.bytes,snapshotBytes,secondSnapshotBytes,hardDiskSha256,passed:true});console.log('PASS '+geometry.label+' real FreeDOS C: read/write, all three drives, two restores, reset and reimport');
 }
 text='';await adapter.start({shell:true,hardDiskImage:createDosHardDisk()});await until(()=>text.includes('A:\\>'));const withoutB=await adapter.saveState();await stop();await adapter.start({snapshot:withoutB});assert.equal(adapter.status.state,'paused');assert.equal((await adapter.exportDisk('c')).length,8*1024*1024);await assert.rejects(adapter.exportDisk('b'),/No disk/);assert.equal(adapter.status.state,'paused');await stop();
 const report={passed:true,environment:'Node worker_threads; real pinned v86/SeaBIOS/FreeDOS; Canvas and file-loader doubles',workers,terminated,frames,results,verified:['8/16/32 MiB FAT16 C: reads and guest writes','A:/B:/C: snapshots restore paused','C: writes after restore appear in exports and later snapshots','A: and B: remain writable after C: snapshot restore','Second restore allows additional C: writes','Cold reset retains disk writes','Exported C: reimports and is readable after a fresh boot','Original hard-disk bytes remain unchanged','C: raw-device/envelope mismatch is rejected','A:/C: snapshot without B: restores; missing B: export keeps session paused'],notVerified:['Real browser rendering, downloads, memory-pressure behavior and mobile devices','Browser-local IndexedDB storage of hard disks','ISO CD-ROM, D: second hard disks, arbitrary partitions and FAT32','Booting an OS directly from C:','Broad commercial DOS software compatibility']};
 const destination=new URL('../artifacts/dos-fat16-reconstruction/',import.meta.url);fs.mkdirSync(destination,{recursive:true});fs.writeFileSync(new URL('real-worker.json',destination),JSON.stringify(report,null,2)+'\n');console.log(JSON.stringify(report,null,2));
}finally{await adapter.dispose();await Promise.all(exits);assert.equal(workers,terminated);}
