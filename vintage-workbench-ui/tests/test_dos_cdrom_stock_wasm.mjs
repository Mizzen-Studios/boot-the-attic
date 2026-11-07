// Genuine guest baseline: stock source misses legacy v86 IDE; the marked source
// change alone enables D:. A is explicitly constructed, never injected/rewritten.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {Worker} from 'node:worker_threads';
import {createDosSession} from '../src/emulators/v86-dos-session.js';
import {createFat12} from '../src/emulators/dos-fat12.js';
import {createIsoFixture} from './fixtures/iso9660.mjs';
const root=new URL('../src/vendor/',import.meta.url),delay=ms=>new Promise(r=>setTimeout(r,ms)),asset=name=>new Uint8Array(fs.readFileSync(new URL(name,root))),file=(name,text)=>({name,contents:new TextEncoder().encode(text)});
let workers=0,terminated=0;const exits=[],results=[];
for(const patched of [false,true]){
 let text='';const session=createDosSession({fetchAsset:async name=>asset(name),onText:t=>text=t,createWorker(script){workers++;const w=new Worker(new URL('./fixtures/v86-node-worker.mjs',import.meta.url),{workerData:{script:script.href}}),wrapper={postMessage:(...args)=>w.postMessage(...args),terminate:()=>exits.push(w.terminate().then(()=>terminated++))};w.on('message',data=>wrapper.onmessage?.({data}));w.on('error',error=>wrapper.onerror?.(error));return wrapper;}});
 try{
  const disk=createFat12(asset('freedos/boot12.bin'),[{name:'KERNEL.SYS',contents:asset('freedos/KERNEL.SYS')},{name:'COMMAND.COM',contents:asset('freedos/COMMAND.COM')},{name:'GCDROM.SYS',contents:asset('dos-cdrom/'+(patched?'GCDROM.SYS':'GCDSTOCK.SYS'))},{name:'SHSUCDX.COM',contents:asset('dos-cdrom/SHSUCDX.COM')},file('FDCONFIG.SYS','DOS=LOW\r\nLASTDRIVE=Z\r\nFILES=20\r\nBUFFERS=8\r\nDEVICE=A:\\GCDROM.SYS /D:SLCD001 /UX /SM\r\nSHELL=A:\\COMMAND.COM A:\\ /P /E:512\r\n'),file('AUTOEXEC.BAT','@echo off\r\nA:\\SHSUCDX.COM /D:SLCD001,D\r\ntype D:\\README.TXT >CDREAD.TXT\r\necho READY>SLREADY.OK\r\n')]);
  await session.boot([],{diskImage:disk,isoImage:createIsoFixture()});let ready=false;for(let n=0;n<1000;n++){try{await session.read('SLREADY.OK',100);ready=true;break;}catch{}await delay(25);}assert.equal(ready,true,text);await delay(200);const read=new TextDecoder().decode(await session.read('CDREAD.TXT',4096));if(patched){assert.equal(read.trim(),'iso seed data');assert.match(text,/v86 ATAPI CD-ROM/);}else{assert.notEqual(read.trim(),'iso seed data');assert.match(text,/GCDROM not loaded/);}results.push({patched,read,text,passed:true});
 }finally{session.terminate();await Promise.all(exits);}
}
assert.equal(workers,terminated);const out=new URL('../artifacts/dos-iso-reconstruction/',import.meta.url);fs.mkdirSync(out,{recursive:true});fs.writeFileSync(new URL('stock-comparison.json',out),JSON.stringify({passed:true,workers,terminated,results},null,2)+'\n');console.log('PASS original and patched GPL driver comparison in genuine FreeDOS; '+terminated+'/'+workers+' workers terminated');
