// Node bridge executes the exact production worker. This is not browser evidence.
import {parentPort} from 'node:worker_threads';
globalThis.self={postMessage:(data,transfer)=>parentPort.postMessage(data,transfer)};
await import('../../src/compilers/spectrum-compiler-worker.js');
parentPort.on('message',data=>self.onmessage({data}));
