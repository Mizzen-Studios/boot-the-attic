// Original test program; actual production v86 Worker/FreeDOS/NASM. No browser claim.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {Worker} from 'node:worker_threads';
import {createBrowserNasmCompiler} from './fixtures/legacy-dos-nasm.mjs';
import {createBrowserDosAdapter} from '../src/emulators/browser-dos.js';
import {decodeDosSnapshot} from '../src/emulators/dos-state.mjs';
const src=new URL('../src/',import.meta.url),delay=ms=>new Promise(r=>setTimeout(r,ms));
const exits=[];let workers=0,terminated=0,text='',frames=0,lastPixels=null;
const common={fetchAsset:async name=>new Uint8Array(fs.readFileSync(new URL('vendor/'+name,src))),createWorker(script){workers++;const thread=new Worker(new URL('./fixtures/v86-node-worker.mjs',import.meta.url),{workerData:{script:script.href}});let stopped=false;const result={postMessage:(...args)=>thread.postMessage(...args),terminate(){if(!stopped){stopped=true;exits.push(thread.terminate().then(()=>terminated++));}}};thread.on('message',data=>result.onmessage?.({data}));thread.on('error',error=>result.onerror?.(error));return result;}};
const compiler=createBrowserNasmCompiler({...common,fetchFile:async name=>new Uint8Array(fs.readFileSync(new URL('./fixtures/private-legacy-nasm/'+name,import.meta.url)))});
const adapter=createBrowserDosAdapter({...common,createCanvas:()=>({getContext:()=>({createImageData:(w,h)=>({data:new Uint8ClampedArray(w*h*4)}),putImageData(image){frames++;lastPixels=image.data.slice();}})}),onOutput:t=>text=(text+t).slice(-80000)});
const until=async predicate=>{for(let i=0;i<800;i++){if(await predicate())return;if(adapter.status.state==='error')throw Error(adapter.status.error);await delay(25);}throw Error('Timeout: '+JSON.stringify(adapter.status)+' pixels='+lastPixels?.slice(0,12)+' '+text);};
const tap=async code=>{adapter.key(code,true);await delay(35);adapter.key(code,false);await delay(30);};
const source=`bits 16
cpu 8086
org 0x100
push cs
pop ds
mov dx,ready
mov ah,9
int 0x21
again:
xor ax,ax
int 0x16
inc byte [counter]
mov dx,result
mov ah,9
int 0x21
mov dl,[counter]
mov ah,2
int 0x21
jmp again
counter: db '0'
ready: db 'SNAPSHOT READY',13,10,'$'
result: db 13,10,'COUNT=','$'
`;
try{
 const compiled=await compiler.compile(source);await Promise.all(exits);
 await adapter.start({program:compiled.program});await until(()=>text.includes('SNAPSHOT READY'));await tap('KeyA');await until(()=>text.includes('COUNT=1'));
 const running=await adapter.saveState();assert.equal(adapter.status.state,'running');const decoded=await decodeDosSnapshot(running);assert.ok(decoded.state.length>1024*1024);
 await tap('KeyB');await until(()=>text.includes('COUNT=2'));await adapter.stop();await Promise.all(exits);text='';
 await adapter.start({snapshot:running});assert.equal(adapter.status.state,'paused');await until(()=>text.includes('COUNT=1'));assert(!text.includes('COUNT=2'));assert.equal(adapter.key('KeyA',true),false);
 const paused=await adapter.saveState();assert.equal(adapter.status.state,'paused');assert.deepEqual((await decodeDosSnapshot(paused)).disk,decoded.disk);
 adapter.pause(false);await tap('KeyC');await until(()=>text.includes('COUNT=2'));assert(!text.includes('COUNT=3'));
 text='';await adapter.reset();assert.equal(adapter.status.state,'running');await until(()=>text.includes('SNAPSHOT READY'));await tap('KeyD');await until(()=>text.includes('COUNT=1'));
 await adapter.stop();await Promise.all(exits);const corrupted=running.slice();corrupted[corrupted.length-100]^=1;const before=workers;await assert.rejects(adapter.start({snapshot:corrupted}),/integrity/);assert.equal(workers,before);
 const mouseProgram=await compiler.compile(`bits 16
cpu 8086
org 0x100
push cs
pop ds
cli
call input_ready
mov al,0xa8
out 0x64,al
call input_ready
mov al,0xd4
out 0x64,al
call input_ready
mov al,0xf4
out 0x60,al
call read_mouse
cmp al,0xfa
jne failed
mov dx,ready
mov ah,9
int 0x21
cli
call read_mouse
mov [packet],al
call read_mouse
mov [packet+1],al
call read_mouse
mov [packet+2],al
; The button change is its own zero-delta PS/2 packet.
mov dx,clicked
mov ah,9
int 0x21
cli
call read_mouse
mov [packet],al
call read_mouse
mov [packet+1],al
call read_mouse
mov [packet+2],al
cmp byte [packet],0x29
jne failed
cmp byte [packet+1],12
jne failed
cmp byte [packet+2],0xf8
jne failed
sti
mov dx,passed
mov ah,9
int 0x21
jmp done
failed:
sti
mov dx,failure
mov ah,9
int 0x21
done:
mov ax,0x4c00
int 0x21
input_ready:
in al,0x64
test al,2
jnz input_ready
ret
read_mouse:
in al,0x64
and al,0x21
cmp al,0x21
jne read_mouse
in al,0x60
ret
packet: times 3 db 0
ready: db 'PS2 READY',13,10,'$'
clicked: db 'PS2 CLICK',13,10,'$'
passed: db 'PS2 PASSED',13,10,'$'
failure: db 'PS2 FAILED',13,10,'$'
`);await Promise.all(exits);text='';await adapter.start({program:mouseProgram.program});await until(()=>text.includes('PS2 READY'));adapter.mouse(12,8,1);await until(()=>text.includes('PS2 PASSED')||text.includes('PS2 FAILED'));assert(!text.includes('PS2 FAILED'));await adapter.stop();await Promise.all(exits);
 const graphics=await compiler.compile(`bits 16
cpu 8086
org 0x100
mov ax,0x13
int 0x10
mov ax,0xa000
mov es,ax
xor di,di
mov al,4
mov cx,64000
rep stosb
xor ax,ax
int 0x16
xor di,di
mov al,1
mov cx,64000
rep stosb
hang: jmp hang
`);await Promise.all(exits);await adapter.start({program:graphics.program});await until(()=>adapter.status.width===320&&lastPixels?.[0]>=160&&lastPixels?.[2]===0);const graphical=await adapter.saveState();await tap('Space');await until(()=>lastPixels?.[0]===0&&lastPixels?.[2]>=160);await adapter.stop();await Promise.all(exits);lastPixels=null;await adapter.start({snapshot:graphical});assert.equal(adapter.status.state,'paused');await until(()=>adapter.status.width===320&&lastPixels?.[0]>=160&&lastPixels?.[2]===0);adapter.pause(false);await tap('Space');await until(()=>lastPixels?.[0]===0&&lastPixels?.[2]>=160);await adapter.stop();await Promise.all(exits);
 const report={passed:true,environment:'Node worker_threads, actual v86/SeaBIOS/FreeDOS/NASM; Canvas and file loader doubles',snapshotBytes:running.length,stateBytes:decoded.state.length,workers,terminated,frames,verified:['CPU/RAM execution restored without reboot','VGA text and mode 13h graphics restored','restoration starts paused','running and paused snapshots include exact disk','cold reset retains disk and restarts execution','corruption rejected before Worker creation','real guest PS/2 controller button/motion packets'],notVerified:['browser downloads','browser audio/input','cross-runtime state migration','commercial software']};
 fs.mkdirSync(new URL('../artifacts/dos-completion/',import.meta.url),{recursive:true});fs.writeFileSync(new URL('../artifacts/dos-completion/machine-state-worker.json',import.meta.url),JSON.stringify(report,null,2)+'\n');console.log(JSON.stringify(report,null,2));
}finally{await adapter.dispose();compiler.dispose();await Promise.all(exits);assert.equal(workers,terminated);}
