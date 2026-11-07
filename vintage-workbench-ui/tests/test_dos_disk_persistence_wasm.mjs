// SPDX-License-Identifier: MIT
// Real v86/FreeDOS disk writes + protocol-modeled IndexedDB persistence.
// File loader and Canvas doubles; not real-browser IndexedDB acceptance.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {Worker} from 'node:worker_threads';
import {createHash,webcrypto} from 'node:crypto';
import {createBrowserDosAdapter} from '../src/emulators/browser-dos.js';
import {createDosDiskStore} from '../src/emulators/dos-disk-store.mjs';
import {readFat12} from '../src/emulators/dos-fat12.js';
import {ProtocolIDB} from './fixtures/disk-store-protocol.mjs';
const source=new URL('../src/',import.meta.url),delay=ms=>new Promise(resolve=>setTimeout(resolve,ms));
const hash=bytes=>createHash('sha256').update(bytes).digest('hex');
let workers=0,terminated=0,text='',frames=0;
const exits=[],settleWorkers=()=>Promise.all(exits);
const adapter=createBrowserDosAdapter({
  fetchAsset:async name=>new Uint8Array(fs.readFileSync(new URL('vendor/'+name,source))),
  createWorker(script){
    workers++;const thread=new Worker(new URL('./fixtures/v86-node-worker.mjs',import.meta.url),{workerData:{script:script.href}});let stopped=false;
    const wrapper={postMessage:(...args)=>thread.postMessage(...args),terminate(){if(!stopped){stopped=true;exits.push(thread.terminate().then(()=>terminated++));}}};
    thread.on('message',data=>wrapper.onmessage?.({data}));thread.on('error',error=>wrapper.onerror?.(error));return wrapper;
  },
  createCanvas:()=>({getContext:()=>({createImageData:(w,h)=>({data:new Uint8ClampedArray(w*h*4)}),putImageData(){frames++;}})}),
  onOutput:value=>{text=(text+value).slice(-80000);},
});
const until=async predicate=>{for(let count=0;count<800;count++){if(await predicate())return;if(adapter.status.state==='error')throw Error(adapter.status.error);await delay(25);}throw Error('DOS timed out: '+text);};
const type=async value=>{for(const character of value){
  const code=character===' '?'Space':character==='.'?'Period':character==='\n'?'Enter':character==='>'?'Period':'Key'+character.toUpperCase();
  if(character==='>')adapter.key('ShiftLeft',true);adapter.key(code,true);await delay(35);adapter.key(code,false);if(character==='>')adapter.key('ShiftLeft',false);await delay(15);
}};
const indexedDB=new ProtocolIDB();let store=createDosDiskStore({indexedDB,crypto:webcrypto});
try {
  await adapter.start({shell:true});await until(()=>text.includes('A:\\>'));
  await type('echo browsercopy>LOCAL.TXT\n');let captured;
  await until(async()=>{captured=await adapter.exportDisk();const file=readFat12(captured).get('LOCAL.TXT');return file && new TextDecoder().decode(file.read()).trim()==='browsercopy';});
  const sha256=hash(captured),saved=await store.save({filename:'GUEST-WRITE.img',bytes:captured});
  assert.equal(saved.sha256,sha256);assert.equal(adapter.status.state,'running');
  captured.fill(0);store.close();await adapter.stop();await settleWorkers();
  store=createDosDiskStore({indexedDB,crypto:webcrypto});const restored=await store.read(saved.id);
  assert.equal(restored.revision,1);assert.equal(hash(restored.bytes),sha256);text='';
  await adapter.start({diskImage:restored.bytes});await until(()=>text.includes('A:\\>'));
  await type('type LOCAL.TXT\n');await until(()=>text.includes('browsercopy'));
  adapter.pause(true);const secondCapture=await adapter.exportDisk();assert.equal(adapter.status.state,'paused');
  assert.equal(new TextDecoder().decode(readFat12(secondCapture).get('LOCAL.TXT').read()).trim(),'browsercopy');
  assert.equal(hash((await store.read(saved.id)).bytes),sha256,'guest reboot never changes the saved revision');
  await adapter.stop();await settleWorkers();assert.equal(workers,terminated);
  const report={passed:true,environment:'Actual production v86/FreeDOS Node Worker, Canvas/file loader doubles, in-memory IndexedDB transaction protocol',workers,terminated,frames,savedDiskBytes:restored.byteLength,savedDiskSha256:sha256,
    verified:['guest FreeCOM echo writes disk file','exact exported bytes committed through production disk store','store reopen verifies SHA-256 and detached input buffers','saved copy reboots in a fresh real Worker','guest FreeCOM type reads persisted file','reboot and pause/export leave saved revision unchanged'],
    notVerified:['real browser IndexedDB durability, quota and private mode','browser module/CSP/DOM/download acceptance','browser audio, mouse and mobile devices','forced browser termination or application-memory recovery']};
  const destination=new URL('../artifacts/dos-disk-storage/',import.meta.url);fs.mkdirSync(destination,{recursive:true});fs.writeFileSync(new URL('real-worker.json',destination),JSON.stringify(report,null,2)+'\n');console.log(JSON.stringify(report,null,2));
} finally {store.close();await adapter.dispose();await settleWorkers();assert.equal(workers,terminated);}
