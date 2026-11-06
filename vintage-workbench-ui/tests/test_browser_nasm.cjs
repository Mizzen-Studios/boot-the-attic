'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');const{pathToFileURL}=require('node:url');
const root=path.resolve(__dirname,'..'),wait=ms=>new Promise(r=>setTimeout(r,ms));
let checks=0;const equal=(a,b,label)=>{checks++;assert.deepEqual(a,b,label);};
(async()=>{
 const {createBrowserNasmCompiler,DEFAULT_DOS_ASM}=await import(pathToFileURL(path.join(root,'src/compilers/browser-nasm.js')));
 const {DOS_RUNTIME_BUILD}=await import(pathToFileURL(path.join(root,'src/emulators/browser-dos.js')));
 const deferred=()=>{let resolve;const promise=new Promise(r=>{resolve=r;});return{resolve,promise};};
 const assets=Object.fromEntries(['NASM.EXE','CWSDPMI.EXE'].map(name=>[name,new Uint8Array(fs.readFileSync(path.join(root,'src/vendor/nasm',name)))]));
 function env(options={}){
  const workers=[],states=[];let files,stdout;
  const ci={mute(){},events:()=>({onMessage(){},onStdout(f){stdout=f;if(!options.holdOutput)f('NASM version 2.16.03 compiled on Apr 17 2024\r\n__SECOND_LIFE_BUILD_DONE__\r\n');}}),
   fsTree:async()=>({nodes:[{name:options.failure?'BUILD.ERR':'BUILD.OK',size:3},{name:'ERRORS.TXT',size:options.largeErrors?140000:20},{name:'PROGRAM.COM',size:options.outputSize??3}]}),
   fsReadFile:async name=>name==='ERRORS.TXT'?new TextEncoder().encode(options.diagnostics||''):Uint8Array.from([1,2,3])};
  const runtime={version:options.wrongVersion?'latest':DOS_RUNTIME_BUILD,backend(init,transport){files=init;transport.initMessageHandler(()=>{});return options.ready?.promise||Promise.resolve(ci);}};
  const compiler=createBrowserNasmCompiler({loadEmulators:()=>options.load?.promise||Promise.resolve(runtime),fetchFile:options.fetchFile||((name)=>Promise.resolve(assets[name].slice())),createWorker(){const w={terminated:0,postMessage(){},terminate(){this.terminated++;}};workers.push(w);return w;},workerUrl:'test-worker.js',onStatus:s=>states.push(s.state)});
  return{compiler,workers,states,ci,runtime,get files(){return files;},finish(){stdout?.('NASM version 2.16.03 compiled on Apr 17 2024\n__SECOND_LIFE_BUILD_DONE__\n');}};
 }
 const e=env({diagnostics:'PROGRAM.ASM:2: warning: demo\r\n'}),source='bits 16\norg 0x100\ndb 1,2,3\n';
 const result=await e.compiler.compile(source);equal([...result.program],[1,2,3],'Native bytes returned');equal(result.diagnostics,['PROGRAM.ASM:2: warning: demo'],'Diagnostics preserved');equal(result.sourceSha256.length,64,'Exact source digest');equal(result.binarySha256.length,64,'Binary digest');equal(new TextDecoder().decode(e.files.find(f=>f.path==='PROGRAM.ASM').contents),source,'Source not rewritten or prefixed');equal(e.workers[0].terminated,1,'Success terminates owned worker');equal(e.compiler.busy,false,'Idle after success');
 await e.compiler.compile(source);equal(e.workers.length,2,'Repeat build creates isolated filesystem');equal(e.workers[1].terminated,1,'Repeat build cleanup');e.compiler.dispose();await assert.rejects(e.compiler.compile(source),/disposed/);
 for(const source of ['',null,42,'x'.repeat(32769),'é'.repeat(16385)]){const v=env();await assert.rejects(v.compiler.compile(source));equal(v.workers.length,0,'Invalid source rejected before native runtime');}
 const pre=env(),abort=new AbortController();abort.abort();await assert.rejects(pre.compiler.compile(source,{signal:abort.signal}),{name:'AbortError'});equal(pre.workers.length,0,'Pre-cancelled request never loads worker');
 for(const timeoutMs of [0,-1,NaN,60001])await assert.rejects(env().compiler.compile(source,{timeoutMs}),/timeout/);
 const bad=env({failure:true,diagnostics:'PROGRAM.ASM:7: error: invalid instruction\r\n'});await assert.rejects(bad.compiler.compile(source),err=>err.diagnostics[0]==='PROGRAM.ASM:7: error: invalid instruction');equal(bad.workers[0].terminated,1,'Native compile error cleanup');
 const integrity=env({fetchFile:async()=>new Uint8Array([0])});await assert.rejects(integrity.compiler.compile(source),/Integrity/);equal(integrity.workers.length,0,'Mismatched binary never executed');
 const wrong=env({wrongVersion:true});await assert.rejects(wrong.compiler.compile(source),/mismatched/);equal(wrong.workers.length,0,'Unpinned WASM rejected');
 const failedDownload=env({fetchFile:async()=>{throw new Error('asset unavailable');}});await assert.rejects(failedDownload.compiler.compile(source),/asset unavailable/);equal(failedDownload.compiler.busy,false,'Download failure reset');
 const slow=deferred(),s=env({load:slow});const pending=s.compiler.compile(source,{timeoutMs:10});await assert.rejects(pending,/timed out/);slow.resolve(s.runtime);await wait(0);equal(s.workers.length,0,'Late dependency cannot boot after timeout');
 const ready=deferred(),c=env({ready});const p=c.compiler.compile(source);for(let i=0;i<30&&!c.workers.length;i++)await wait(2);assert(c.workers.length);await assert.rejects(c.compiler.compile(source),/already/);c.compiler.cancel();await assert.rejects(p,{name:'AbortError'});equal(c.workers[0].terminated,1,'Cancel during native boot terminates worker');ready.resolve(c.ci);await wait(0);equal(c.compiler.busy,false,'Late runtime completion remains cancelled');
 const w=env({ready:deferred()}),p2=w.compiler.compile(source);for(let i=0;i<30&&!w.workers.length;i++)await wait(2);w.workers[0].onerror({message:'worker unavailable'});await assert.rejects(p2,/worker unavailable/);equal(w.workers[0].terminated,1,'Worker error cleanup');
 const oversized=env({outputSize:65281});await assert.rejects(oversized.compiler.compile(source),/65,280/);equal(oversized.workers[0].terminated,1,'Output limit cleanup');const errors=env({largeErrors:true});await assert.rejects(errors.compiler.compile(source),/diagnostics exceeded/);equal(errors.workers[0].terminated,1,'Diagnostics limit cleanup');
 equal(fs.readFileSync(path.join(root,'src/programs/dos/KEYPROOF.asm'),'utf8'),DEFAULT_DOS_ASM,'Published sample matches exported default');
 const compilerSource=fs.readFileSync(path.join(root,'src/compilers/browser-nasm.js'),'utf8');equal(/\/api\/|child_process|dosboxNode|dosboxDirect/.test(compilerSource),false,'Product compilation is browser-only');
 console.log(`Browser NASM: ${checks} assertions plus rejection checks passed. Unit doubles; actual NASM/WASM verified separately.`);
})().catch(e=>{console.error(e);process.exitCode=1;});
