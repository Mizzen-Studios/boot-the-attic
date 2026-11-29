'use strict';
// Browser scheduling branch with a Node Worker API shim and blob creation forbidden.
// Actual WASM/guest/compiler run; this is deliberately NOT real-browser/CSP QA.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),{Worker}=require('node:worker_threads'),{pathToFileURL}=require('node:url');
const root=path.resolve(__dirname,'..'),src=path.join(root,'src'),wait=ms=>new Promise(r=>setTimeout(r,ms));
(async()=>{
 const {createBrowserDosAdapter}=await import(pathToFileURL(path.join(src,'emulators/browser-dos.js')));
 const {createBrowserNasmCompiler}=await import(pathToFileURL(path.join(__dirname,'fixtures/legacy-dos-nasm.mjs')));
 const {DEFAULT_DOS_ASM}=await import(pathToFileURL(path.join(src,'compilers/browser-nasm.js')));
 let workers=0,terminated=0,nested=0,output='',frames=0;const nestedUrls=[];
 const options={fetchAsset:async name=>new Uint8Array(fs.readFileSync(path.join(src,'vendor',name))),createWorker:script=>{workers++;const thread=new Worker(path.join(__dirname,'fixtures/v86-node-worker.mjs'),{workerData:{script:script.href,browserScheduler:true}});let done=false;const w={postMessage:(...args)=>thread.postMessage(...args),terminate(){if(!done){done=true;terminated++;thread.terminate();}}};thread.on('message',data=>{if(data.testScheduler==='created'){nested++;nestedUrls.push(data.url);}else w.onmessage?.({data});});thread.on('error',e=>w.onerror?.(e));return w;}};
 const compiler=createBrowserNasmCompiler({...options,fetchFile:async name=>new Uint8Array(fs.readFileSync(path.join(__dirname,'fixtures/private-legacy-nasm',name)))});
 const built=await compiler.compile(DEFAULT_DOS_ASM,{timeoutMs:30000});assert.equal(nested,1);assert.equal(built.binarySha256,'ae7d9d3b7182464f6158da260bb40277d78c74ba503fe7426917beec3810a8ea');
 const canvas={getContext:()=>({createImageData:(w,h)=>({data:new Uint8ClampedArray(w*h*4)}),putImageData(){}})};
 const adapter=createBrowserDosAdapter({...options,startupTimeoutMs:30000,createCanvas:()=>canvas,onOutput:t=>output+=t,onFrame:()=>frames++});
 await adapter.start({program:built.program});assert.equal(nested,2);
 const until=async fn=>{for(let i=0;i<400;i++){if(fn())return;if(adapter.status.state==='error')throw Error(adapter.status.error);await wait(25);}throw Error('Timeout: '+output);};
 await until(()=>output.includes('SECOND LIFE / BROWSER-BUILT DOS'));
 adapter.key('KeyA',true);await wait(60);adapter.key('KeyA',false);await until(()=>output.includes('0x61'));
 adapter.pause(true);assert.equal(adapter.status.state,'paused');adapter.pause(false);adapter.key('KeyB',true);await wait(60);adapter.key('KeyB',false);await until(()=>output.includes('0x62'));
 await adapter.dispose();compiler.dispose();assert.equal(workers,terminated);assert(frames>0);
 const report={passed:true,environment:'Node Worker API shim forcing v86 browser scheduler branch; URL.createObjectURL throws',notVerified:['real browser enforcement of CSP','GPU presentation','Android'],workers,terminated,externalSchedulers:nested,nestedUrls:nestedUrls.map(x=>x.slice(x.indexOf('/vendor/'))),frames,binarySha256:built.binarySha256,keys:['a=>0x61','b=>0x62 after pause/resume'],timestamp:new Date().toISOString()};
 fs.writeFileSync(path.join(root,'artifacts/browser-dos-v86/browser-scheduler-test.json'),JSON.stringify(report,null,2)+'\n');console.log(JSON.stringify(report,null,2));
})().then(()=>process.exit(0)).catch(e=>{console.error(e);process.exit(1);});
setTimeout(()=>{console.error('Browser scheduler shim test timed out');process.exit(1);},75000).unref();
