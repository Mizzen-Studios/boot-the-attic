// Node Worker host for the unchanged production browser Worker. File-only fetch shim.
// This tests module transport and actual native computation, not browser CSP.
import {parentPort,workerData} from 'node:worker_threads';
import {readFile} from 'node:fs/promises';
const entry=new URL(workerData.entry),root=new URL('./',entry).href,requests=[];
globalThis.self=globalThis;
self.location={href:entry.href};
globalThis.fetch=async input=>{
  const url=new URL(input,entry);if(url.protocol!=='file:'||!url.href.startsWith(root))throw Error('Nonlocal asset refused.');requests.push(url.href);
  if(workerData.mode==='missing'&&url.href.endsWith('ca65.wasm'))return new Response('',{status:404});
  const bytes=await readFile(url);if(workerData.mode==='corrupt'&&url.href.endsWith('ca65.wasm'))bytes[20]^=1;
  return new Response(bytes,{headers:{'Content-Type':url.href.endsWith('.wasm')?'application/wasm':'text/plain'}});
};
self.postMessage=(data,transfer=[])=>{const lengths=transfer.map(b=>b.byteLength);parentPort.postMessage(data,transfer);if(Object.hasOwn(data,'ok'))parentPort.postMessage({audit:{requests,lengths,detached:transfer.map(b=>b.byteLength)}});};
await import(entry.href);parentPort.on('message',data=>self.onmessage({data}));parentPort.postMessage({ready:true});
