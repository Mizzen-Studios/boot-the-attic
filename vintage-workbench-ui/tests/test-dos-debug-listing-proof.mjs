import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {Worker} from 'node:worker_threads';
import {createBrowserNasmCompiler} from './fixtures/legacy-dos-nasm.mjs';
import {DEFAULT_DOS_ASM} from '../src/compilers/browser-nasm.js';
function createWorker(url){
 const worker=new Worker(new URL('./fixtures/library-v86-node-worker.mjs',import.meta.url),{workerData:{script:url.href}});
 return new class {
  constructor(){
   worker.on('message',data=>this.onmessage?.({data}));
   worker.on('error',error=>this.onerror?.(error));
   worker.on('messageerror',error=>this.onmessageerror?.(error));
  }
  postMessage(...args){worker.postMessage(...args);}
  terminate(){void worker.terminate();}
 };
}
const fetchAsset=async path=>new Uint8Array(await readFile(new URL('../src/vendor/'+path,import.meta.url)));

const source='bits 16\ncpu 8086\norg 0x100\nstart: mov ax,1\n    inc ax\n    int 0x10\n.loop: jmp .loop\n    db 7,8\n';
const compiler=createBrowserNasmCompiler({createWorker,fetchAsset,fetchFile:async name=>new Uint8Array(await readFile(new URL('./fixtures/private-legacy-nasm/'+name,import.meta.url)))});
try{
 const result=await compiler.compile(source,{timeoutMs:30000,debug:true});
 const map=result.debugInfo;
 assert.deepEqual(map?.locations,[[0x100,4,3],[0x103,5,1],[0x104,6,2],[0x106,7,2]]);
 const standard=await compiler.compile(DEFAULT_DOS_ASM,{timeoutMs:30000,debug:true});
 const full=standard.debugInfo;
 assert.equal(full?.locations.length,32);
 assert.deepEqual(full.locations.find(([pc])=>pc===0x107),[0x107,12,3]);
 console.log('Packaged NASM ran in genuine FreeDOS/v86 and emitted byte-verified COM instruction offsets. Data rows are excluded.');
}finally{compiler.dispose();}
