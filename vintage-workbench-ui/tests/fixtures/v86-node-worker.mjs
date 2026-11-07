// Test-only environment adapter. Product Worker module is loaded unchanged.
import {parentPort,workerData,Worker as NodeWorker} from 'node:worker_threads';
import assert from 'node:assert/strict';
// Optional read-only assertions against the real pinned WASM exports. This does
// not replace the compiler or mutate its configuration.
let jitExports=null;
if(workerData.verifyJitPageLimit){
 const instantiate=WebAssembly.instantiate.bind(WebAssembly);
 WebAssembly.instantiate=async(...args)=>{
  const result=await instantiate(...args),exports=(result.instance||result).exports;
  if(typeof exports.get_jit_config==='function')jitExports=exports;
  return result;
 };
}
globalThis.self=globalThis;
globalThis.ImageData=class{constructor(data,width,height){this.data=data;this.width=width;this.height=height;}};
globalThis.postMessage=(message,transfer=[])=>{
 if(workerData.verifyJitPageLimit&&message.type==='ready'){
  assert(jitExports,'Expected the real v86 WASM configuration exports.');
  const config={jitDisabled:jitExports.get_jit_config(0),maxPages:jitExports.get_jit_config(1),loopSafety:jitExports.get_jit_config(2),extraBasicBlocks:jitExports.get_jit_config(3)};
  assert.equal(config.jitDisabled,0,'The real v86 JIT must remain enabled.');
  assert.equal(config.maxPages,workerData.verifyJitPageLimit,'Bound actual generated WASM module page count.');
  assert.equal(config.loopSafety,1,'Keep upstream JIT loop-safety checks enabled.');
  assert.equal(config.extraBasicBlocks,250,'Keep the upstream block expansion budget.');
  parentPort.postMessage({testJitConfiguration:config});
 }
 let owned=[];
 if(workerData.verifyOwnedTransfers&&message.type==='response'){
  const result=message.result;owned=result instanceof Uint8Array?[result]:result?.state instanceof Uint8Array?Object.values(result).filter(value=>value instanceof Uint8Array):[];
  if(owned.length){assert.equal(transfer.length,owned.length);assert.equal(new Set(transfer).size,transfer.length);for(const value of owned){assert.equal(value.byteOffset,0);assert.equal(value.byteLength,value.buffer.byteLength);assert(transfer.includes(value.buffer));}}
 }
 const bytes=owned.reduce((total,value)=>total+value.length,0),snapshot=!!message.result?.state;
 parentPort.postMessage(message,transfer);
 if(owned.length){assert(owned.every(value=>value.byteLength===0));parentPort.postMessage({testOwnedTransfer:{buffers:owned.length,bytes,snapshot}});}
};
if(workerData.browserScheduler){
  // Exercise the actual library's browser branch rather than its Node setImmediate path.
  globalThis.process=undefined;
  globalThis.location={href:'https://local.test/emulators/v86-dos-worker.js'};
  URL.createObjectURL=()=>{throw Error('Blob creation is forbidden by the same-origin-only CSP test.');};
  globalThis.Worker=class{
    constructor(url){
      if(!(url instanceof URL)||!url.pathname.endsWith('/vendor/v86/v86-yield-worker.js'))throw Error('Unexpected nested worker URL: '+url);
      parentPort.postMessage({testScheduler:'created',url:url.href});
      this.thread=new NodeWorker(new URL(import.meta.url),{workerData:{script:url.href}});
      this.thread.on('message',data=>this.onmessage?.({data}));
      this.thread.on('error',error=>{throw error;});
    }
    postMessage(...args){this.thread.postMessage(...args);}
    terminate(){this.thread.terminate();parentPort.postMessage({testScheduler:'terminated'});}
  };
}
const queue=[];parentPort.on('message',data=>{if(globalThis.onmessage)globalThis.onmessage({data});else queue.push(data);});
await import(workerData.script);
// Boot payloads can include large machine states. Do not retain dispatched data.
while(queue.length)globalThis.onmessage({data:queue.shift()});
