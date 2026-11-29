'use strict';
// Genuine NASM DOS executable, genuine v86 + FreeDOS WASM and unchanged browser worker.
// Node Worker/file loading are test shims. This is NOT browser/device visual QA.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),crypto=require('node:crypto');
const {Worker}=require('node:worker_threads');const {pathToFileURL}=require('node:url');
const root=path.resolve(__dirname,'..'),src=path.join(root,'src');

global.ImageData=class{constructor(data,width,height){this.data=data;this.width=width;this.height=height;}};
(async()=>{
 const {createBrowserNasmCompiler}=await import(pathToFileURL(path.join(__dirname,'fixtures/legacy-dos-nasm.mjs')));
 const {DEFAULT_DOS_ASM}=await import(pathToFileURL(path.join(src,'compilers/browser-nasm.js')));
 const {createBrowserDosAdapter}=await import(pathToFileURL(path.join(src,'emulators/browser-dos.js')));
 let workers=0,terminated=0;const states=[],exits=[],jitConfigurations=[];
 // Node's Worker.terminate() returns an exit promise. Await actual exits before
 // starting another guest; count completed exits, not shutdown requests.
 const settleWorkers=async()=>{await Promise.all(exits.splice(0));assert.equal(workers,terminated);};
 const createWorker=script=>{
  assert.equal(workers,terminated,'The previous Node guest must exit before a new one starts.');workers++;
  const thread=new Worker(path.join(__dirname,'fixtures/v86-node-worker.mjs'),{workerData:{script:typeof script==='string'?pathToFileURL(script).href:script.href,verifyJitPageLimit:1}});
  const wrapper={terminated:false,postMessage:(...a)=>thread.postMessage(...a),terminate(){if(!this.terminated){this.terminated=true;exits.push(thread.terminate().then(()=>terminated++));}}};
  thread.on('message',data=>{if(data.testJitConfiguration)jitConfigurations.push(data.testJitConfiguration);else wrapper.onmessage?.({data});});thread.on('error',e=>wrapper.onerror?.(e));return wrapper;
 };
 const common={createWorker,fetchAsset:async name=>new Uint8Array(fs.readFileSync(path.join(src,'vendor',name)))};
 const compiler=createBrowserNasmCompiler({...common,fetchFile:async name=>new Uint8Array(fs.readFileSync(path.join(__dirname,'fixtures/private-legacy-nasm',name))),onStatus:s=>states.push(s.state)});
 const start=performance.now();const original=await compiler.compile(DEFAULT_DOS_ASM);const firstBuildMs=Math.round(performance.now()-start);assert.equal(compiler.busy,false);await settleWorkers();
 assert.equal(workers,1);assert.equal(terminated,1);assert.equal(compiler.busy,false);assert.equal(original.sourceSha256,crypto.createHash('sha256').update(DEFAULT_DOS_ASM).digest('hex'));
 assert.equal(original.binarySha256,crypto.createHash('sha256').update(original.program).digest('hex'));
 const editedSource=DEFAULT_DOS_ASM.replace('SECOND LIFE / BROWSER-BUILT DOS','SOURCE EDIT REALLY EXECUTED');
 const edited=await compiler.compile(editedSource);await settleWorkers();assert.notEqual(original.binarySha256,edited.binarySha256);assert.notEqual(original.sourceSha256,edited.sourceSha256);assert.equal(workers,terminated);
 let error;try{await compiler.compile('bits 16\norg 0x100\nthis_is_not_an_opcode ax, bx\n');}catch(e){error=e;}await settleWorkers();assert(error);assert(error.diagnostics.some(d=>/PROGRAM.ASM:3/.test(d)));assert.equal(workers,terminated);
 let cpuError;try{await compiler.compile('bits 16\ncpu 8086\norg 0x100\nmov eax, 1\n');}catch(e){cpuError=e;}await settleWorkers();assert(cpuError?.diagnostics.some(d=>/cpu/i.test(d)));assert.equal(workers,terminated);
 const macros=await compiler.compile('bits 16\norg 0x100\n%macro put 1\n db %1\n%endmacro\n%assign n 1\n%rep 3\nput n\n%assign n n+1\n%endrep\n');await settleWorkers();assert.deepEqual([...macros.program],[1,2,3]);
 let oversized;try{await compiler.compile('bits 16\norg 0x100\ntimes 65281 db 0\n');}catch(e){oversized=e;}await settleWorkers();assert.match(oversized?.message,/65,280/);assert.equal(workers,terminated);
 const timeoutController=new AbortController();const cancelled=compiler.compile(DEFAULT_DOS_ASM,{signal:timeoutController.signal});timeoutController.abort();await assert.rejects(cancelled,{name:'AbortError'});await settleWorkers();assert.equal(workers,terminated);
 const beforeTimed=workers;await assert.rejects(compiler.compile(DEFAULT_DOS_ASM,{timeoutMs:100}),/timed out/);await settleWorkers();assert(workers>beforeTimed);assert.equal(workers,terminated);
 const beforeCancelled=workers;const activeCancelled=compiler.compile(DEFAULT_DOS_ASM);while(workers===beforeCancelled)await new Promise(r=>setTimeout(r,1));compiler.cancel();await assert.rejects(activeCancelled,{name:'AbortError'});await settleWorkers();assert.equal(workers,terminated);
 const wait=ms=>new Promise(r=>setTimeout(r,ms));
 async function execute(program,expected){
  let stdout='',frameCount=0;const frameHashes=new Set();
  const adapter=createBrowserDosAdapter({...common,createCanvas:()=>({getContext:()=>({createImageData:(w,h)=>({data:new Uint8ClampedArray(w*h*4)}),putImageData(image){frameHashes.add(crypto.createHash('sha256').update(image.data).digest('hex'));}})}),onOutput:t=>stdout+=t,onFrame:()=>frameCount++});
  await adapter.start({program});for(let i=0;i<500&&!stdout.includes(expected);i++)await wait(20);assert(stdout.includes(expected));adapter.key('KeyA',true);await wait(40);adapter.key('KeyA',false);for(let i=0;i<500&&!stdout.includes('0x61');i++)await wait(20);assert(stdout.includes('0x61'));await adapter.dispose();await settleWorkers();return{expectedBanner:expected,keyResult:'0x61',frameCount,distinctFrameHashes:frameHashes.size};
 }
 const originalRun=await execute(original.program,'SECOND LIFE / BROWSER-BUILT DOS');const editedRun=await execute(edited.program,'SOURCE EDIT REALLY EXECUTED');assert.equal(workers,terminated);
 fs.mkdirSync(path.join(root,'artifacts/browser-dos-v86'),{recursive:true});fs.writeFileSync(path.join(root,'artifacts/browser-dos-v86/KEYPROOF-browser.COM'),original.program);
 assert(jitConfigurations.length>=8,'All six completed compiler guests and both execution guests must prove the real JIT configuration.');
 const result={passed:true,environment:'Node worker_threads, genuine DOS NASM and actual browser v86 + FreeDOS WASM; no browser/GPU claim',compilerVersion:original.compilerVersion,firstBuildMs,original:{sourceSha256:original.sourceSha256,binarySha256:original.binarySha256,bytes:original.program.length,diagnostics:original.diagnostics,execution:originalRun},edited:{sourceSha256:edited.sourceSha256,binarySha256:edited.binarySha256,bytes:edited.program.length,execution:editedRun},failureDiagnostics:error.diagnostics,cpuRestrictionDiagnostics:cpuError.diagnostics,macros:[...macros.program],workers,terminated,workerExitsAwaited:true,jitConfigurations,states,timestamp:new Date().toISOString()};
 fs.writeFileSync(path.join(root,'artifacts/browser-dos-v86/actual-pipeline.json'),JSON.stringify(result,null,2)+'\n');console.log(JSON.stringify(result,null,2));compiler.dispose();
})().then(()=>process.exit(0)).catch(e=>{console.error(e);process.exit(1);});
setTimeout(()=>{console.error('Compiler test timed out');process.exit(1);},150000).unref();
