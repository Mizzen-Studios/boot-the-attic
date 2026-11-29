'use strict';
// Actual pinned v86 + SeaBIOS + FreeDOS + NASM, inside the unchanged module Worker.
// Node worker_threads and a Canvas double only. Not browser, CSP or Android QA.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const {Worker}=require('node:worker_threads'),{pathToFileURL}=require('node:url');
const root=path.resolve(__dirname,'..'),src=path.join(root,'src'),delay=ms=>new Promise(r=>setTimeout(r,ms));
(async()=>{
 const {createBrowserNasmCompiler}=await import(pathToFileURL(path.join(__dirname,'fixtures/legacy-dos-nasm.mjs')));
 const {createBrowserDosAdapter}=await import(pathToFileURL(path.join(src,'emulators/browser-dos.js')));
 let workers=0,terminated=0,frames=0,graphics=null,text='',last=null;const hashes=new Set();
 const common={fetchAsset:async name=>new Uint8Array(fs.readFileSync(path.join(src,'vendor',name))),createWorker:script=>{workers++;const t=new Worker(path.join(__dirname,'fixtures/v86-node-worker.mjs'),{workerData:{script:script.href}});let stopped=false;const w={postMessage:(...a)=>t.postMessage(...a),terminate(){if(!stopped){stopped=true;terminated++;t.terminate();}}};t.on('message',data=>w.onmessage?.({data}));t.on('error',e=>w.onerror?.(e));return w;}};
 const compiler=createBrowserNasmCompiler({...common,fetchFile:async name=>new Uint8Array(fs.readFileSync(path.join(__dirname,'fixtures/private-legacy-nasm',name)))});
 const source=`bits 16\ncpu 8086\norg 0x100\nmov ax,0x13\nint 0x10\nmov ax,0xa000\nmov es,ax\nxor di,di\nmov ax,0x0404\nmov cx,32000\ncld\nrep stosw\nmov byte [es:0],1\nmov byte [es:321],2\nxor ax,ax\nint 0x16\nmov ax,3\nint 0x10\nmov dx,msg\nmov ah,9\nint 0x21\nagain: jmp again\nmsg: db 'GRAPHICS RETURNED TO TEXT',13,10,'$'\n`;
 const result=await compiler.compile(source);
 const canvas={width:0,height:0,getContext:()=>({createImageData:(w,h)=>({data:new Uint8ClampedArray(w*h*4)}),putImageData(image){last=image.data.slice();hashes.add(crypto.createHash('sha256').update(last).digest('hex'));}})};
 const adapter=createBrowserDosAdapter({...common,createCanvas:()=>canvas,onOutput:t=>text+=t,onFrame(){frames++;if(canvas.width===320&&canvas.height===200)graphics=last.slice();}});
 await adapter.start({program:result.program});
 const until=async fn=>{for(let i=0;i<400;i++){if(fn())return;if(adapter.status.state==='error')throw Error(adapter.status.error);await delay(25);}throw Error('Timeout: '+text);};
 await until(()=>graphics&&graphics[0]===0&&graphics[2]===168);
 assert.deepEqual([...graphics.slice(0,4)],[0,0,168,255]);
 assert.deepEqual([...graphics.slice(4,8)],[168,0,0,255]);
 assert.deepEqual([...graphics.slice(321*4,322*4)],[0,168,0,255]);
 adapter.key('Enter',true);await delay(50);adapter.key('Enter',false);await until(()=>text.includes('GRAPHICS RETURNED TO TEXT'));
 await until(()=>canvas.width===720&&canvas.height===400);await adapter.dispose();compiler.dispose();assert.equal(workers,terminated);
 const report={passed:true,environment:'Real module Worker / v86 WASM / DOS NASM under Node; Canvas test double',workers,terminated,frames,distinctFrameHashes:hashes.size,graphics:{mode:'VGA 13h',width:320,height:200,firstPixel:[0,0,168,255],background:[168,0,0,255],offset321:[0,168,0,255]},textModeRestored:true,binarySha256:result.binarySha256,unverified:['real browser module/CSP load','GPU presentation','physical Android','arbitrary DOS software compatibility'],timestamp:new Date().toISOString()};
 fs.writeFileSync(path.join(root,'artifacts/browser-dos-v86/graphics-wasm-test.json'),JSON.stringify(report,null,2)+'\n');console.log(JSON.stringify(report,null,2));
})().then(()=>process.exit(0)).catch(e=>{console.error(e);process.exit(1);});
setTimeout(()=>{console.error('Graphics WASM test timed out');process.exit(1);},45000).unref();
