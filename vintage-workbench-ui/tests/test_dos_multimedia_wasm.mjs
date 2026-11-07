// Actual pinned v86 + FreeDOS guest. Canvas/file-loader and IndexedDB are doubles.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {Worker} from 'node:worker_threads';
import {createHash,webcrypto} from 'node:crypto';
import {createBrowserDosAdapter} from '../src/emulators/browser-dos.js';
import {createFat12,readFat12,DOS_FLOPPY_GEOMETRIES} from '../src/emulators/dos-fat12.js';
import {createDosDiskStore} from '../src/emulators/dos-disk-store.mjs';
import {decodeDosSnapshot,encodeDosSnapshot} from '../src/emulators/dos-state.mjs';
import {ProtocolIDB} from './fixtures/disk-store-protocol.mjs';
const source=new URL('../src/',import.meta.url),delay=ms=>new Promise(r=>setTimeout(r,ms)),encode=s=>new TextEncoder().encode(s),hash=b=>createHash('sha256').update(b).digest('hex');
const boot=new Uint8Array(fs.readFileSync(new URL('vendor/freedos/boot12.bin',source)));
let workers=0,terminated=0,text='',frames=0,lastSnapshot=null;const exits=[],results=[];
const adapter=createBrowserDosAdapter({
 fetchAsset:async name=>new Uint8Array(fs.readFileSync(new URL('vendor/'+name,source))),
 createWorker(script){workers++;const thread=new Worker(new URL('./fixtures/v86-node-worker.mjs',import.meta.url),{workerData:{script:script.href}});let stopped=false;const wrapper={postMessage:(...args)=>thread.postMessage(...args),terminate(){if(!stopped){stopped=true;exits.push(thread.terminate().then(()=>terminated++));}}};thread.on('message',data=>wrapper.onmessage?.({data}));thread.on('error',error=>wrapper.onerror?.(error));return wrapper;},
 createCanvas:()=>({getContext:()=>({createImageData:(w,h)=>({data:new Uint8ClampedArray(w*h*4)}),putImageData(){frames++;}})}),
 onOutput:value=>text=(text+value).slice(-12000),
});
const until=async predicate=>{for(let n=0;n<1200;n++){if(await predicate())return;if(adapter.status.state==='error')throw Error(adapter.status.error);await delay(25);}throw Error('Timeout: '+text);};
const type=async value=>{for(const c of value){const key=/[a-z]/i.test(c)?'Key'+c.toUpperCase():/[0-9]/.test(c)?'Digit'+c:({' ':'Space','.':'Period','\n':'Enter','>':'Period',':':'Semicolon','\\':'Backslash'})[c];if(!key)throw Error('Unmapped key '+c);const shift=c==='>'||c===':';if(shift)adapter.key('ShiftLeft',true);adapter.key(key,true);await delay(35);adapter.key(key,false);if(shift)adapter.key('ShiftLeft',false);await delay(15);}};
const content=(bytes,name)=>{const f=readFat12(bytes).get(name);return f?new TextDecoder().decode(f.read()).trim():null;};
const waitFile=async(drive,name,value)=>{let disk;await until(async()=>{disk=await adapter.exportDisk(drive);try{return content(disk,name)===value;}catch{return false;}});return disk;};
const stop=async()=>{await adapter.stop();await Promise.all(exits);};
try{
 for(const geometry of DOS_FLOPPY_GEOMETRIES){
  text='';const originalB=createFat12(boot,[{name:'SEED.TXT',contents:encode('seeddata\r\n')}],geometry.bytes),originalHash=hash(originalB);
  await adapter.start({shell:true,geometryBytes:geometry.bytes,diskImageB:originalB});await until(()=>text.includes('A:\\>'));
  text='';await type('type b:\\seed.txt\n');await until(()=>text.includes('seeddata'));
  await type('echo before>b:\\before.txt\n');await waitFile('b','BEFORE.TXT','before');
  const snapshot=await adapter.saveState(),decoded=await decodeDosSnapshot(snapshot);assert.equal(decoded.disk.length,geometry.bytes);assert.equal(decoded.diskB.length,geometry.bytes);
  assert.equal(hash(originalB),originalHash,'mount never changes imported original');
  await stop();text='';await adapter.start({snapshot});assert.equal(adapter.status.state,'paused');assert.equal(content(await adapter.exportDisk('b'),'BEFORE.TXT'),'before');adapter.pause(false);
  // Regression: restore_state replaces v86 disk buffers, so stale pre-restore
  // Uint8Array exports would silently omit both of these writes.
  await type('echo restored>a:\\after.txt\n');await waitFile('a','AFTER.TXT','restored');
  await type('echo restored>b:\\after.txt\n');const b=await waitFile('b','AFTER.TXT','restored');
  const second=await adapter.saveState(),secondDecoded=await decodeDosSnapshot(second);assert.equal(content(secondDecoded.disk,'AFTER.TXT'),'restored');assert.equal(content(secondDecoded.diskB,'AFTER.TXT'),'restored');
  const indexedDB=new ProtocolIDB();let store=createDosDiskStore({indexedDB,crypto:webcrypto});const record=await store.save({filename:'B-'+geometry.bytes+'.img',bytes:b});store.close();store=createDosDiskStore({indexedDB,crypto:webcrypto});const saved=await store.read(record.id);assert.equal(hash(saved.bytes),hash(b));store.close();
  await stop();text='';await adapter.start({snapshot:second});assert.equal(adapter.status.state,'paused');assert.equal(content(await adapter.exportDisk('a'),'AFTER.TXT'),'restored');assert.equal(content(await adapter.exportDisk('b'),'AFTER.TXT'),'restored');adapter.pause(false);text='';await type('type b:\\after.txt\n');await until(()=>text.includes('restored'));
  await type('echo again>b:\\third.txt\n');await waitFile('b','THIRD.TXT','again');
  await adapter.reset();text='';await until(()=>text.includes('A:\\>'));await type('type b:\\third.txt\n');await until(()=>text.includes('again'));
  lastSnapshot=second;results.push({geometry:geometry.label,diskBytes:geometry.bytes,snapshotBytes:snapshot.length,secondSnapshotBytes:second.length,diskBSha256:hash(b),passed:true});console.log('PASS '+geometry.label+' both drives, guest read/write, two restores, reset and saved copy');
  await stop();
 }
 text='';await adapter.start({shell:true,geometryBytes:368640,diskImageB:createFat12(boot,[{name:'SEED.TXT',contents:encode('mixeddata\r\n')}],2949120)});await until(()=>text.includes('A:\\>'));text='';await type('type b:\\seed.txt\n');await until(()=>text.includes('mixeddata'));const mixed=await adapter.saveState();await stop();await adapter.start({snapshot:mixed});assert.equal((await adapter.exportDisk('a')).length,368640);assert.equal((await adapter.exportDisk('b')).length,2949120);await stop();
 // A valid outer checksum cannot hide inconsistent duplicate device disk data.
 const mismatched=await decodeDosSnapshot(lastSnapshot);mismatched.disk[mismatched.disk.length-1]^=1;await assert.rejects(adapter.start({snapshot:await encodeDosSnapshot(mismatched)}),/snapshot manifest/);await stop();
 const report={passed:true,environment:'Node worker_threads, actual pinned v86/SeaBIOS/FreeDOS; Canvas, file loader and IndexedDB protocol doubles',workers,terminated,frames,results,verified:['All five geometries boot as A: and read/write as B:','Real FreeCOM reads seeded B: file','Imported B: bytes unchanged','Snapshot restores paused with both disk sizes and contents','Guest writes to A: and B: AFTER restore are exported and captured in the next snapshot','Second restore reads saved guest file and accepts another write','Cold reset retains guest disk writes','Disk store reopen preserves each size and hash','Mixed 360 KiB A: / 2.88 MiB B: snapshot restores exact geometries','Restored raw-device/envelope disk mismatch is rejected'],notVerified:['Real browser rendering, downloads, IndexedDB durability and mobile devices','FAT16 hard disks or ISO CD-ROM','Other floppy layouts, long filenames or commercial software compatibility']};
 fs.mkdirSync(new URL('../artifacts/dos-media-reconstruction/',import.meta.url),{recursive:true});fs.writeFileSync(new URL('../artifacts/dos-media-reconstruction/real-worker.json',import.meta.url),JSON.stringify(report,null,2)+'\n');console.log(JSON.stringify(report,null,2));
}finally{await adapter.dispose();await Promise.all(exits);assert.equal(workers,terminated);}
