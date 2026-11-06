'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),{pathToFileURL}=require('node:url');
globalThis.crypto ||= require('node:crypto').webcrypto;
const root=path.resolve(__dirname,'..'),wait=ms=>new Promise(r=>setTimeout(r,ms));let checks=0;
const eq=(a,b)=>{checks++;assert.deepEqual(a,b);},reject=async(p,m)=>{checks++;await assert.rejects(p,m);};
(async()=>{
 const {createBrowserDosAdapter,DOS_KEY_CODES,createDosConfig}=await import(pathToFileURL(path.join(root,'src/emulators/browser-dos.js')));
 const asset=async name=>new Uint8Array(fs.readFileSync(path.join(root,'src/vendor',name)));
 function env(o={}){const workers=[],frames=[],outputs=[],states=[],canvas={getContext:()=>({createImageData:(w,h)=>({data:new Uint8ClampedArray(w*h*4)}),putImageData:i=>canvas.pixels=[...i.data]})};
 const adapter=createBrowserDosAdapter({fetchAsset:o.fetchAsset||asset,createCanvas:()=>canvas,startupTimeoutMs:o.timeout||2000,onFrame:x=>frames.push(x),onOutput:x=>outputs.push(x),onStatus:x=>states.push(x.state),createWorker(){const w={messages:[],terminated:0,emit(data){this.onmessage?.({data});},postMessage(m){this.messages.push(m);if(m.type==='boot'&&!o.hold)queueMicrotask(()=>this.emit({type:'ready'}));},terminate(){this.terminated++;}};workers.push(w);return w;}});return{adapter,workers,frames,outputs,states,canvas};}
 const until=async e=>{for(let i=0;i<300&&!e.workers.length;i++)await wait(5);assert(e.workers.length);};
 eq([DOS_KEY_CODES.KeyA,DOS_KEY_CODES.Enter,DOS_KEY_CODES.ArrowUp],[30,28,0x148]);eq(createDosConfig('HI.COM'),'@echo off\r\necho READY>SLREADY.OK\r\ncls\r\nHI.COM\r\n');assert.throws(()=>createDosConfig('A.COM\nEXIT'));
 const e=env(),bytes=new Uint8Array([1,2,3]),p=e.adapter.start({program:bytes});bytes[0]=99;await p;const w=e.workers[0];eq([...w.messages[0].files.find(f=>f.name==='PROGRAM.COM').contents],[1,2,3]);eq(e.adapter.status.state,'running');
 w.emit({type:'frame',width:2,height:1,rgba:new Uint8ClampedArray([1,2,3,255,4,5,6,255])});eq(e.canvas.pixels,[1,2,3,255,4,5,6,255]);eq(e.frames.length,1);w.emit({type:'text',text:'hello'});eq(e.outputs,['[VGA text screen]\nhello\n']);
 eq(e.adapter.key('unknown',true),false);e.adapter.key('KeyA',true);e.adapter.key('KeyA',true);e.adapter.key('KeyA',false);e.adapter.key('ArrowUp',true);e.adapter.releaseKeys();e.adapter.key('PrintScreen',true);e.adapter.key('PrintScreen',false);e.adapter.key('Pause',true);e.adapter.key('Pause',false);
 eq(w.messages.filter(m=>m.type==='key').map(m=>m.codes),[[30],[158],[224,72],[224,200],[224,42,224,55],[224,183,224,170],[225,29,69,225,157,197],[]]);
 e.adapter.key('KeyB',true);e.adapter.pause(true);eq(w.messages.at(-2).codes,[176]);eq(e.adapter.status.state,'paused');eq(e.adapter.key('KeyC',true),false);e.adapter.pause(false);eq(w.messages.at(-1),{type:'pause',paused:false});await reject(e.adapter.start({program:bytes}),/Stop/);
 e.adapter.key('KeyA',true);await e.adapter.stop();eq(w.messages.at(-1).codes,[158]);eq(w.terminated,1);w.emit({type:'ready'});w.emit({type:'text',text:'stale'});eq(e.outputs.length,1);await e.adapter.stop();eq(w.terminated,1);await e.adapter.start({program:bytes});eq(e.workers.length,2);await e.adapter.dispose();await e.adapter.dispose();eq(e.workers[1].terminated,1);await reject(e.adapter.start({program:bytes}),/disposed/);
 for(const program of [null,[],new Uint8Array(),new Uint8Array(65281)]){const a=env();await reject(a.adapter.start({program}),/1–65,280/);eq(a.workers.length,0);}
 let release;const gate=new Promise(r=>release=r),a=env({fetchAsset:async n=>{await gate;return asset(n);}}),ap=a.adapter.start({program:bytes});const ar=reject(ap,{name:'AbortError'});await a.adapter.stop();await ar;release();await wait(100);eq(a.workers.length,0);
 const b=env({hold:true}),bp=b.adapter.start({program:bytes});await until(b);const br=reject(bp,{name:'AbortError'});await b.adapter.stop();await br;b.workers[0].emit({type:'ready'});eq(b.adapter.status.state,'idle');eq(b.workers[0].terminated,1);
 for(const mode of ['error','onerror','onmessageerror']){const c=env({hold:true}),cp=c.adapter.start({program:bytes});await until(c);const cr=reject(cp,/broken|unreadable/);if(mode==='error')c.workers[0].emit({type:'error',message:'broken'});else c.workers[0][mode]({message:'broken',preventDefault(){}});await cr;eq(c.adapter.status.state,'error');eq(c.workers[0].terminated,1);}
 for(const frame of [{width:9999,height:1,rgba:new Uint8ClampedArray(1)},{width:2,height:1,rgba:new Uint8ClampedArray(1)}]){const c=env();await c.adapter.start({program:bytes});c.workers[0].emit({type:'frame',...frame});eq(c.adapter.status.state,'error');eq(c.workers[0].terminated,1);}
 for(const fetchAsset of [async()=>new Uint8Array([0]),async()=>{throw Error('download failed');}]){const c=env({fetchAsset});await reject(c.adapter.start({program:bytes}),/Integrity|download/);eq(c.workers.length,0);}
 const t=env({hold:true,timeout:20});await reject(t.adapter.start({program:bytes}),/timed out/);eq(t.adapter.status.state,'error');
 const race=env();const disposal=race.adapter.dispose();await reject(race.adapter.start({program:bytes}),/disposed/);await disposal;eq(race.workers.length,0);
 const {createDosSession}=await import(pathToFileURL(path.join(root,'src/emulators/v86-dos-session.js')));
 let unlock;const loading=new Promise(r=>unlock=r);let owned=0,terminated=0;
 const session=createDosSession({fetchAsset:async n=>{await loading;return asset(n);},createWorker(){owned++;return{postMessage(){},terminate(){terminated++;}};}});
 const firstBoot=session.boot([]);const firstRejected=reject(firstBoot,{name:'AbortError'});await reject(session.boot([]),/already booted/);session.terminate();unlock();await firstRejected;eq(owned,0);eq(terminated,0);
 console.log(`Browser DOS: ${checks} checks plus assertions passed. Fake Worker protocol tests, not WASM execution or browser QA.`);
})().catch(e=>{console.error(e);process.exitCode=1;});
