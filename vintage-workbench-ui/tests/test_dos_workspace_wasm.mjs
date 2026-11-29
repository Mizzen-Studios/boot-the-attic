// Original lawful test programs, real production Worker + v86/FreeDOS/NASM.
// File loader, Canvas and Web Audio doubles. Not real browser/device QA.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {Worker} from 'node:worker_threads';
import {createHash} from 'node:crypto';
import {createBrowserNasmCompiler} from './fixtures/legacy-dos-nasm.mjs';
import {createBrowserDosAdapter} from '../src/emulators/browser-dos.js';
import {readFat12} from '../src/emulators/dos-fat12.js';
const src=new URL('../src/',import.meta.url),delay=ms=>new Promise(r=>setTimeout(r,ms)),hash=b=>createHash('sha256').update(b).digest('hex');
let workers=0,terminated=0,text='',frames=0,frequency=0,volume=0;
const exits=[];const settleWorkers=()=>Promise.all(exits); // Node terminate() is asynchronous, unlike the browser API.
const common={fetchAsset:async name=>new Uint8Array(fs.readFileSync(new URL('vendor/'+name,src))),createWorker(script){workers++;const thread=new Worker(new URL('./fixtures/v86-node-worker.mjs',import.meta.url),{workerData:{script:script.href}});let stopped=false;const result={postMessage:(...args)=>thread.postMessage(...args),terminate(){if(!stopped){stopped=true;exits.push(thread.terminate().then(()=>terminated++));}}};thread.on('message',data=>result.onmessage?.({data}));thread.on('error',error=>result.onerror?.(error));return result;}};
const compiler=createBrowserNasmCompiler({...common,fetchFile:async name=>new Uint8Array(fs.readFileSync(new URL('./fixtures/private-legacy-nasm/'+name,import.meta.url)))});
const canvas={getContext:()=>({createImageData:(w,h)=>({data:new Uint8ClampedArray(w*h*4)}),putImageData(){frames++;}})};
const context={state:'running',currentTime:0,resume:async()=>{},close:async()=>{},createOscillator:()=>({frequency:{setValueAtTime(n){frequency=n;}},connect(){},start(){},stop(){},disconnect(){}}),createGain:()=>({gain:{setValueAtTime(n){volume=n;}},connect(){},disconnect(){}})};
const adapter=createBrowserDosAdapter({...common,createCanvas:()=>canvas,onOutput:t=>text=(text+t).slice(-80000),audio:{createContext:()=>context}});
const until=async predicate=>{for(let i=0;i<600;i++){if(await predicate())return;if(adapter.status.state==='error')throw Error(adapter.status.error);await delay(25);}throw Error('Timeout: '+text);};
const tap=async code=>{adapter.key(code,true);await delay(35);adapter.key(code,false);await delay(15);};
const type=async str=>{for(const c of str){const code=c===' '?'Space':c==='.'?'Period':c==='\n'?'Enter':c==='>'?'Period':'Key'+c.toUpperCase();if(c==='>')adapter.key('ShiftLeft',true);await tap(code);if(c==='>')adapter.key('ShiftLeft',false);}};
try{
 const source=`bits 16
cpu 8086
org 0
push cs
pop ds
mov dx,input
mov ax,0x3d00
int 0x21
jc failed
mov bx,ax
mov dx,buffer
mov cx,8
mov ah,0x3f
int 0x21
mov ah,0x3e
int 0x21
mov dx,output
xor cx,cx
mov ah,0x3c
int 0x21
jc failed
mov bx,ax
mov dx,buffer
mov cx,8
mov ah,0x40
int 0x21
mov ah,0x3e
int 0x21
mov dx,passed
mov ah,9
int 0x21
mov al,0xb6
out 0x43,al
mov ax,2712
out 0x42,al
mov al,ah
out 0x42,al
mov al,3
out 0x61,al
xor ax,ax
int 0x16
mov al,1
out 0x61,al
mov dx,muted
mov ah,9
int 0x21
xor ax,ax
int 0x16
mov ax,0x4c00
int 0x21
failed:
mov dx,failure
mov ah,9
int 0x21
mov ax,0x4c01
int 0x21
input: db 'INPUT.DAT',0
output: db 'RESULT.DAT',0
passed: db 'MZ FILE IO PASSED',13,10,'$'
muted: db 'SPEAKER GATE CLOSED',13,10,'$'
failure: db 'FILE IO FAILED',13,10,'$'
buffer: times 8 db 0
`;
 const compiled=await compiler.compile(source);await settleWorkers();const program=new Uint8Array(32+compiled.program.length),v=new DataView(program.buffer);program.set([77,90]);v.setUint16(2,program.length%512,true);v.setUint16(4,Math.ceil(program.length/512),true);v.setUint16(8,2,true);v.setUint16(10,4096,true);v.setUint16(12,65535,true);v.setUint16(16,65534,true);program.set(compiled.program,32);
 const input=new TextEncoder().encode('KEEPDATA');await adapter.enableSpeaker(true);
 await adapter.start({files:[{name:'PROBE.EXE',contents:program},{name:'INPUT.DAT',contents:input}],entry:'PROBE.EXE'});input.fill(0);await until(()=>text.includes('MZ FILE IO PASSED')&&volume>0);assert.ok(Math.abs(frequency-440)<1);const initial=await adapter.exportDisk();assert.equal(new TextDecoder().decode(readFat12(initial).get('RESULT.DAT').read()),'KEEPDATA');assert.equal(adapter.status.state,'running');
 adapter.pause(true);await delay(100);assert.equal(volume,0);const paused=await adapter.exportDisk();assert.equal(adapter.status.state,'paused');assert.deepEqual(await adapter.exportDisk(),paused);adapter.pause(false);await until(()=>volume>0);await tap('Enter');await until(()=>text.includes('SPEAKER GATE CLOSED')&&volume===0);await tap('Enter');await until(()=>text.includes('A:\\>'));
 await adapter.stop();await settleWorkers();assert.equal(volume,0);text='';const originalHash=hash(initial);await adapter.start({diskImage:initial});await until(()=>text.includes('MZ FILE IO PASSED'));assert.equal(hash(initial),originalHash);assert.equal(new TextDecoder().decode(readFat12(await adapter.exportDisk()).get('RESULT.DAT').read()),'KEEPDATA');await adapter.stop();await settleWorkers();
 text='';await adapter.start({shell:true});await until(()=>text.includes('A:\\>'));await type('echo durable>REOPEN.TXT\n');let saved;await until(async()=>{saved=await adapter.exportDisk();return readFat12(saved).has('REOPEN.TXT');});assert.equal(new TextDecoder().decode(readFat12(saved).get('REOPEN.TXT').read()).trim(),'durable');await adapter.stop();await settleWorkers();text='';await adapter.start({diskImage:saved});await until(()=>text.includes('A:\\>'));await type('type REOPEN.TXT\n');await until(()=>text.includes('durable'));await adapter.stop();await settleWorkers();
 const invalid=saved.slice();invalid[16]=1;const before=workers;await assert.rejects(adapter.start({diskImage:invalid}),/geometry/);assert.equal(workers,before);
 const report={passed:true,environment:'Node worker_threads; real production v86/FreeDOS/NASM Worker, Canvas/Web Audio/file loader doubles',workers,terminated,frames,exeBytes:program.length,exeSha256:hash(program),savedDiskSha256:hash(saved),verified:['real MZ EXE launch','guest DOS INT 21h data file read/create/write/close','caller bytes immutable','consistent disk export while running and paused','disk reimport/reboot preserves guest-written data','interactive FreeCOM shell commands','PIT mode 3 frequency and both port 61 gate bits','pause/stop audio silence','invalid geometry rejected before Worker creation'],notVerified:['real browser modules/CSP/download completion','real browser audio/mobile input','commercial software compatibility','full PC audio/mouse/hard disks/machine snapshots']};
 fs.mkdirSync(new URL('../artifacts/dos-workspace/',import.meta.url),{recursive:true});fs.writeFileSync(new URL('../artifacts/dos-workspace/real-worker.json',import.meta.url),JSON.stringify(report,null,2)+'\n');console.log(JSON.stringify(report,null,2));
}finally{await adapter.dispose();compiler.dispose();await settleWorkers();assert.equal(workers,terminated);}
