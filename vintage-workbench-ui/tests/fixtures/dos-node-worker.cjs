// Test-only shim for Node worker_threads. Executes the unchanged browser worker
// using Node's file loader. It is NOT a browser, network, canvas or Android test.
const {parentPort,workerData}=require('node:worker_threads');
global.importScripts=()=>{};
global.postMessage=(data,transfer)=>parentPort.postMessage(data,transfer);
global.onmessage=null;
require(workerData.script);
parentPort.on('message',data=>global.onmessage({data}));
