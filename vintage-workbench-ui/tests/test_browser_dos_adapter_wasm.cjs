'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),crypto=require('node:crypto');
const {Worker}=require('node:worker_threads');
const root=path.resolve(__dirname,'..');
require(path.join(root,'src/vendor/js-dos/emulators.js'));
global.ImageData=class{constructor(data,width,height){this.data=data;this.width=width;this.height=height;}};
(async()=>{
 const {createBrowserDosAdapter}=await import(require('node:url').pathToFileURL(path.join(root,'src/emulators/browser-dos.js')));
 let output='',canvasFrames=0,workers=0,terminations=0;const hashes=new Set(),statuses=[];
 function createWorker(script){workers++;const thread=new Worker(path.join(__dirname,'fixtures/dos-node-worker.cjs'),{workerData:{script}});const wrapper={postMessage:(...args)=>thread.postMessage(...args),terminate(){terminations++;thread.terminate();}};thread.on('message',data=>wrapper.onmessage?.({data}));thread.on('error',e=>wrapper.onerror?.(e));return wrapper;}
 const canvas={width:0,height:0,getContext:()=>({createImageData:(width,height)=>({data:new Uint8ClampedArray(width*height*4),width,height}),putImageData(image){assert.equal(image.data[3],255);hashes.add(crypto.createHash('sha256').update(image.data).digest('hex'));}})};
 const adapter=createBrowserDosAdapter({loadEmulators:async()=>global.emulators,workerUrl:path.join(root,'src/vendor/js-dos/wdosbox.js'),createWorker,createCanvas:()=>canvas,onFrame(value){assert.equal(value,canvas);canvasFrames++;},onStatus:s=>statuses.push(s.state),onOutput:t=>output+=t,startupTimeoutMs:5000});
 const program=new Uint8Array(fs.readFileSync(path.join(root,'src/programs/dos/KEYPROOF.COM')));
 const wait=ms=>new Promise(r=>setTimeout(r,ms));const until=async fn=>{for(let i=0;i<150;i++){if(fn())return;await wait(20);}throw new Error('Timeout: '+output);};
 await adapter.start({program});await until(()=>output.includes('SECOND LIFE'));
 assert.equal(adapter.status.state,'running');
 adapter.key('KeyA',true);await wait(40);adapter.key('KeyA',false);await until(()=>output.includes('0x61'));
 adapter.key('ShiftLeft',true);adapter.key('KeyB',true);await wait(40);adapter.key('KeyB',false);adapter.key('ShiftLeft',false);await until(()=>output.includes('0x42'));
 adapter.pause(true);assert.equal(adapter.status.state,'paused');assert.equal(adapter.key('KeyZ',true),false);adapter.pause(false);
 await until(()=>canvasFrames>1);const firstStatus=adapter.status;await adapter.stop();assert.equal(adapter.status.state,'idle');assert.equal(terminations,1);
 output='';await adapter.start({program});await until(()=>output.includes('SECOND LIFE'));adapter.key('Digit7',true);await wait(40);adapter.key('Digit7',false);await until(()=>output.includes('0x37'));await adapter.dispose();assert.equal(terminations,2);
 const result={passed:true,testEnvironment:'Node worker_threads with unchanged browser worker and actual WASM; Canvas test double',workers,terminations,canvasFrames,distinctRgbaFrameHashes:hashes.size,firstSession:firstStatus,statuses,verified:['adapter start/restart','actual worker messages','CPU ASCII computation','RGB to RGBA framebuffer','pause/resume','worker termination'],notVerified:['browser URL loading and CSP','real Canvas/WebGL rendering','Android physical device'],timestamp:new Date().toISOString()};
 fs.writeFileSync(path.join(root,'artifacts/browser-dos/adapter-wasm-test.json'),JSON.stringify(result,null,2)+'\n');console.log(JSON.stringify(result,null,2));
})().then(()=>process.exit(0)).catch(e=>{console.error(e);process.exit(1);});
setTimeout(()=>{console.error('Adapter/WASM test timed out');process.exit(1);},15000).unref();
