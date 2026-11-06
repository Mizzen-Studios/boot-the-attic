// Test-only Node environment adapter. Product module Worker source is unchanged.
import {parentPort,workerData} from 'node:worker_threads';
globalThis.self=globalThis;
globalThis.ImageData=class{constructor(data,width,height){this.data=data;this.width=width;this.height=height;}};
globalThis.postMessage=(message,transfer)=>parentPort.postMessage(message,transfer);
const queue=[];parentPort.on('message',data=>{if(globalThis.onmessage)globalThis.onmessage({data});else queue.push(data);});
await import(workerData.script);for(const data of queue)globalThis.onmessage({data});
