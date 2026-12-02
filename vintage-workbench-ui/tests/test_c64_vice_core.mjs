import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {Worker} from 'node:worker_threads';
import {C64_WIDTH,C64_HEIGHT} from '../src/emulators/c64-format.mjs';
import {createC64ViceCore} from '../src/emulators/c64-vice-core.mjs';
const readAsset=async url=>new Uint8Array(await readFile(url));
const firmware=Object.fromEntries(await Promise.all(Object.entries({basic:'basic_generic.rom',kernal:'kernal_generic.rom',chargen:'chargen_openroms.rom'}).map(async([k,n])=>[k,await readAsset(new URL('../src/vendor/open-roms/'+n,import.meta.url))])));
const screen=c=>Array.from({length:1000},(_,i)=>{const n=c.peek(1024+i)&127;return String.fromCharCode(n<32?n+64:n);}).join('');
const tick=(c,n=1)=>{let f;for(let i=0;i<n;i++)f=c.frame();return f;};
async function core(program,options={}){return createC64ViceCore(program,{firmware,readAsset,...options});}

test('real ROM-free VICE x64sc boots lawful replacement firmware in PAL and NTSC',async()=>{
 for(const region of ['pal','ntsc']){
  const c=await core(undefined,{region});try{
   assert.match(screen(c),/READY\./);assert.equal(c.status.engine,'vice');assert.equal(c.status.region,region);
   const f=c.frame(3);assert.equal(f.frames,3);assert.equal(f.rgba.length,f.width*f.height*4);
   assert.equal(f.sampleRate,44100);assert.ok(f.audio.length>2000&&f.audio.length<3000);
   assert.ok(f.audio.every(x=>Number.isFinite(x)&&x>=-1&&x<=1));
   assert.ok(region==='pal'?f.frameRate>50&&f.frameRate<51:f.frameRate>59&&f.frameRate<61);
  }finally{c.dispose();}assert.throws(()=>c.frame(),/disposed/);
 }
});
test('actual VICE 6510 executes arbitrary-address PRG through firmware SYS',async()=>{
 const prg=new Uint8Array([0,16,0xa9,7,0x8d,0,4,0x4c,0,16]);
 const c=await core(prg,{launch:'sys',entryAddress:4096});try{tick(c,60);assert.equal(c.peek(1024),7);assert.equal(c.status.launch,'sys');}finally{c.dispose();}
});
test('VICE real keyboard input reaches firmware and release/disposal are bounded',async()=>{
 const c=await core(undefined,{inputMode:'keyboard'});try{
  c.key('KeyA',true);tick(c,4);c.key('KeyA',false);tick(c,4);
  assert.match(screen(c),/READY\..*A/s);assert.equal(c.key('NoKey',true),false);
  c.releaseKeys();c.setInputMode('joystick');c.setJoystickPort(1);c.reset();tick(c,160);assert.match(screen(c),/READY\./);
  assert.throws(()=>c.frame(4),/between/);assert.ok((await c.saveState()).length>100000);
 }finally{c.dispose();}
});
test('VICE real SID register program produces PCM and joystick ports affect CIA reads',async()=>{
 // Original 6510 program: sawtooth SID, then repeatedly sample CIA joystick port 2.
 const code=[0x78,0xa9,15,0x8d,0x18,0xd4,0xa9,0x20,0x8d,1,0xd4,0xa9,0xf0,0x8d,6,0xd4,0xa9,0x21,0x8d,4,0xd4,
 0xa9,0,0x8d,2,0xdc,0x8d,3,0xdc,0xad,0,0xdc,0x8d,1,4,0xad,1,0xdc,0x8d,2,4,0x4c,29,16];
 const c=await core(new Uint8Array([0,16,...code]),{launch:'sys',entryAddress:4096});try{
  tick(c,80);const f=c.frame();assert.ok(f.audio.some(x=>Math.abs(x)>0.001));
  const before=c.peek(1025);c.key('ArrowUp',true);tick(c,4);assert.equal(c.peek(1025)&1,0);c.key('ArrowUp',false);tick(c,4);assert.equal(c.peek(1025)&1,before&1);
  c.setJoystickPort(1);c.key('Space',true);tick(c,4);assert.equal(c.peek(1026)&16,0);c.releaseKeys();tick(c,4);assert.equal(c.peek(1026)&16,16);
 }finally{c.dispose();}
});
test('missing firmware, wrong region and disk without a drive ROM reject before loading a module',async()=>{
 const fail=async()=>{throw Error('must not load');};
 await assert.rejects(createC64ViceCore(undefined,{readAsset:fail}),/ROM files/);
 await assert.rejects(createC64ViceCore(undefined,{firmware,readAsset:fail,region:'bad'}),/region/);
 await assert.rejects(createC64ViceCore(new Uint8Array(174848),{firmware,readAsset:fail,filename:'test.d64'}),/1541/);
});
test('original 8 KiB CRT executes through VICE cartridge mapping and real firmware cold-start',async()=>{
 const bytes=new Uint8Array(64+16+8192),view=new DataView(bytes.buffer);
 bytes.set(new TextEncoder().encode('C64 CARTRIDGE   '));view.setUint32(16,64);view.setUint16(20,0x100);bytes[24]=0;bytes[25]=1;
 bytes.set(new TextEncoder().encode('CHIP'),64);view.setUint32(68,8208);view.setUint16(76,0x8000);view.setUint16(78,8192);
 // Original CBM80 header + 6510 cold start: SEI; LDA #$42; STA $0400; JMP $8009.
 bytes.set([9,128,9,128,0xc3,0xc2,0xcd,0x38,0x30,0x78,0xa9,0x42,0x8d,0,4,0x4c,9,128],80);
 const c=await core(bytes,{filename:'ORIGINAL.CRT'});try{assert.equal(c.peek(1024),0x42);tick(c,5);assert.equal(c.peek(1024),0x42);assert.equal(c.status.diskReadOnly,true);}finally{c.dispose();}
});
test('real ca65 source output executes in VICE and joystick changes VIC output',async()=>{
 const {compileC64InWorker}=await import('../src/compilers/c64-compiler-core.mjs');
 const wasmBinary=Object.fromEntries(await Promise.all(['ca65','ld65'].map(async n=>[n,await readAsset(new URL('../src/vendor/cc65/'+n+'.wasm',import.meta.url))])));
 const source=await readFile(new URL('../src/examples/firefly-field.asm',import.meta.url),'utf8');
 const build=await compileC64InWorker(source,{wasmBinary});const original=build.program.slice();
 const c=await core(build.program,{filename:'FIREFLY.PRG'});try{
  tick(c,60);assert.equal(c.status.launch,'run');assert.equal(c.peek(1024),9);const before=c.frame().rgba;
  c.key('ArrowRight',true);const moved=tick(c,15).rgba;c.key('ArrowRight',false);assert.notDeepEqual(moved,before);
  assert.deepEqual(build.program,original);
 }finally{c.dispose();}
});

// ---- Raw RAM page inspection (paused VICE, read-only, existing _sl_peek) ----
// Original 6510 program at $1000: writes DE AD BE EF to $2000-$2003, stores $5A to VIC register $D027 (I/O, not RAM), then loops.
const MARKER=new Uint8Array([0,16, 0xa9,0xde,0x8d,0,0x20, 0xa9,0xad,0x8d,1,0x20, 0xa9,0xbe,0x8d,2,0x20, 0xa9,0xef,0x8d,3,0x20, 0xa9,0x5a,0x8d,0x27,0xd0, 0x4c,0x19,0x10]);
const MARKER_BYTES=[0xde,0xad,0xbe,0xef];
const workerURL=new URL('./fixtures/c64-node-worker.mjs',import.meta.url);
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const list=bytes=>Array.from(bytes);

test('real VICE core reads the guest marker from raw RAM pages, not mapped I/O, without side effects',async()=>{
 const c=await core(MARKER,{launch:'sys',entryAddress:4096});try{
  const before=c.inspectRamPage(0xd0);tick(c,60);
  const frames=c.status.frames,page=c.inspectRamPage(0x20);
  assert.ok(page instanceof Uint8Array);assert.equal(page.length,256);assert.deepEqual(list(page.subarray(0,4)),MARKER_BYTES);
  assert.deepEqual(list(c.inspectRamPage(0x10).subarray(0,6)),list(MARKER.subarray(2,8)));
  // The guest stored $5A to VIC register $D027. A mapped read would show it; raw RAM under the I/O window must not change.
  assert.deepEqual(list(c.inspectRamPage(0xd0)),list(before));
  for(const p of [0,1,0x10,0x20,0xd0,255]){const bytes=c.inspectRamPage(p);for(let i=0;i<256;i++)assert.equal(bytes[i],c.peek(p*256+i));}
  assert.equal(c.status.frames,frames);
  page[0]=0;assert.equal(c.inspectRamPage(0x20)[0],0xde);
  for(const bad of [-1,256,1.5,'32',NaN,null,undefined])assert.throws(()=>c.inspectRamPage(bad),/RAM page/);
 }finally{c.dispose();}
 assert.throws(()=>c.inspectRamPage(0),/disposed/);
});
test('real VICE restored snapshot exposes the same guest marker and does not run frames',async()=>{
 let state;const live=await core(MARKER,{launch:'sys',entryAddress:4096});try{tick(live,60);state=await live.saveState();}finally{live.dispose();}
 const c=await core(undefined,{state});try{
  assert.equal(c.status.frames,60);assert.deepEqual(list(c.inspectRamPage(0x20).subarray(0,4)),MARKER_BYTES);assert.equal(c.status.frames,60);
 }finally{c.dispose();}
});

function rawWorker(){
 const w=new Worker(workerURL),inbox=[];let wake=null;
 w.on('message',data=>{inbox.push(data);wake?.();});
 w.on('error',error=>{inbox.push({type:'crash',error:error.message});wake?.();});
 return {send:message=>w.postMessage(message),stop:()=>w.terminate(),async next(){
  const deadline=Date.now()+30000;
  while(!inbox.length){if(Date.now()>deadline)throw new Error('Worker did not answer.');await new Promise(r=>{wake=r;setTimeout(r,50);});}
  return inbox.shift();}};
}
test('real VICE worker answers inspectRam read-only and rejects bad requests without disposing the core',async()=>{
 const w=rawWorker();try{
  w.send({type:'inspectRam',id:1,page:0});
  const early=await w.next();assert.deepEqual([early.type,early.id],['ramError',1]);
  w.send({type:'load',engine:'vice',region:'pal',filename:'MARKER.PRG',program:MARKER.slice(),firmware,launch:'sys',entryAddress:4096,inputMode:'joystick',joystickPort:2,diskWritable:false});
  const ready=await w.next();assert.equal(ready.type,'ready');assert.equal(ready.ramInspectSupported,true);assert.ok(!ready.debugSupported);
  for(let id=1;id<=20;id++){w.send({type:'frame',id,count:3});assert.equal((await w.next()).type,'frame');}
  w.send({type:'inspectRam',id:2,page:0x20});
  const page=await w.next();assert.deepEqual([page.type,page.id,page.page,page.frames,page.bytes.length],['ramPage',2,0x20,60,256]);
  assert.deepEqual(list(page.bytes.subarray(0,4)),MARKER_BYTES);
  for(const [i,bad] of [-1,256,1.5,'32',null,undefined].entries()){
   w.send({type:'inspectRam',id:10+i,page:bad});const e=await w.next();assert.deepEqual([e.type,e.id],['ramError',10+i]);
  }
  w.send({type:'inspectRam',id:3,page:0x20});assert.deepEqual(list((await w.next()).bytes),list(page.bytes));
  w.send({type:'frame',id:99,count:1});const after=await w.next();assert.deepEqual([after.type,after.frames],['frame',61]);
 }finally{w.stop();}
});

async function harness(makeWorker){
 const {createBrowserC64Adapter}=await import('../src/emulators/browser-c64.js');
 const h={raf:new Map(),clock:0,timers:[],workers:[]};let nextRaf=1;
 h.adapter=createBrowserC64Adapter({
  workerFactory:()=>{const w=makeWorker();h.workers.push(w);return w;},
  createCanvas:()=>({width:0,height:0,getContext:()=>({createImageData:(w,height)=>({data:new Uint8ClampedArray(w*height*4)}),putImageData(){}})}),
  requestFrame:callback=>{h.raf.set(nextRaf,callback);return nextRaf++;},cancelFrame:id=>h.raf.delete(id),
  setTimer:(callback,ms)=>{const t={callback,ms,cleared:false};h.timers.push(t);return t;},clearTimer:t=>{if(t)t.cleared=true;},
 });
 h.fire=ms=>{const t=h.timers.find(x=>x.ms===ms&&!x.cleared);assert.ok(t,'timer '+ms+' is armed');t.cleared=true;t.callback();};
 return h;
}
function realWorker(){
 const w=new Worker(workerURL),api={sent:[],hold:null,onmessage:null,onerror:null,onmessageerror:null,
  postMessage(message,transfer){api.sent.push(message);if(api.hold?.(message))return;w.postMessage(message,transfer);},
  forward(message){w.postMessage(message);},terminate(){w.terminate();},emit(data){api.onmessage?.({data});}};
 w.on('message',data=>api.onmessage?.({data}));
 w.on('error',error=>api.onerror?.({message:error.message,preventDefault(){}}));
 return api;
}
async function pump(h,target){
 for(let i=0;i<20000&&h.adapter.status.frames<target;i++){
  const entry=h.raf.entries().next().value;
  if(entry){h.raf.delete(entry[0]);entry[1](h.clock+=20);}
  await sleep(1);
 }
 assert.ok(h.adapter.status.frames>=target,'C64 frames advanced');
}
async function readWhenIdle(h,page){
 for(let i=0;i<2000;i++){
  try{return await h.adapter.inspectRamPage(page);}
  catch(error){if(!/busy/.test(error.message))throw error;await sleep(2);}
 }
 throw new Error('C64 never became idle.');
}
test('real VICE adapter binds RAM reads to the paused frame, blocks overlap and survives a lost reply',async()=>{
 const h=await harness(realWorker);try{
  await h.adapter.start({program:MARKER.slice(),filename:'MARKER.PRG',engine:'vice',firmware,launch:'sys',entryAddress:4096});
  assert.equal(h.adapter.status.ramInspectSupported,true);assert.ok(!h.adapter.status.debugSupported);
  await assert.rejects(h.adapter.inspectRamPage(0x20),/paused VICE/);
  await pump(h,60);
  // Race: Pause arrives while a frame is still in flight, so the read must wait for that frame.
  const [id,tick1]=h.raf.entries().next().value;h.raf.delete(id);tick1(h.clock+=40);
  h.adapter.pause(true);
  await assert.rejects(h.adapter.inspectRamPage(0x20),/busy/);
  const page=await readWhenIdle(h,0x20);
  assert.deepEqual(list(page.bytes.subarray(0,4)),MARKER_BYTES);assert.equal(page.address,0x2000);assert.equal(page.frames,h.adapter.status.frames);assert.equal(h.adapter.status.state,'paused');
  const frames=h.adapter.status.frames,worker=h.workers[0];
  for(const bad of [-1,256,1.5,'1',NaN,null])await assert.rejects(h.adapter.inspectRamPage(bad),RangeError);
  // Overlap, resume, reset and capture are blocked while a read is pending.
  const sentBefore=worker.sent.length,first=h.adapter.inspectRamPage(0x10);
  await assert.rejects(h.adapter.inspectRamPage(0x11),/busy/);
  await assert.rejects(h.adapter.captureState(),/RAM inspection/);
  h.adapter.pause(false);assert.equal(h.adapter.status.state,'paused');assert.equal(h.adapter.reset(),false);
  assert.deepEqual(list((await first).bytes.subarray(0,6)),list(MARKER.subarray(2,8)));
  assert.equal(worker.sent.length,sentBefore+1);assert.equal(h.adapter.status.frames,frames);assert.equal(h.raf.size,0);
  // A lost reply times out, keeps the paused session and retires the ID so the late reply is ignored.
  const held=[];worker.hold=m=>m.type==='inspectRam'&&(held.push(m),true);
  const lost=h.adapter.inspectRamPage(0x20),outcome=assert.rejects(lost,/timed out/);h.fire(3000);await outcome;
  assert.equal(h.adapter.status.state,'paused');
  worker.hold=null;worker.forward(held[0]);
  const next=await h.adapter.inspectRamPage(0x20);
  assert.ok(next.bytes[0]===0xde&&h.adapter.status.state==='paused'&&worker.sent.at(-1).id!==held[0].id);
  // The session still runs afterwards, and running sessions reject reads.
  h.adapter.pause(false);assert.equal(h.adapter.status.state,'running');await pump(h,frames+2);
  await assert.rejects(h.adapter.inspectRamPage(0x20),/paused VICE/);
 }finally{await h.adapter.stop();}
});

// Deterministic fake-response tests: a scripted Worker stub, no WASM and no CPU. They check adapter bookkeeping only.
const stubReady=extra=>({width:C64_WIDTH,height:C64_HEIGHT,frameRate:50,frames:0,stateSupported:true,ramInspectSupported:true,rgba:new Uint8ClampedArray(C64_WIDTH*C64_HEIGHT*4),...extra});
function stubWorker(extra){
 const api={sent:[],onmessage:null,onerror:null,onmessageerror:null,
  postMessage(message){api.sent.push(message);if(message.type==='load')queueMicrotask(()=>api.emit({type:'ready',...stubReady(extra)}));},
  terminate(){},emit(data){api.onmessage?.({data});}};
 return api;
}
async function stubSession(extra={},start={engine:'vice',firmware}){
 const h=await harness(()=>stubWorker(extra));await h.adapter.start(start);h.adapter.pause(true);
 h.worker=h.workers[0];h.request=page=>{const p=h.adapter.inspectRamPage(page);return {p,message:h.worker.sent.at(-1)};};
 h.page=(message,extra={})=>({type:'ramPage',id:message.id,page:message.page,frames:0,bytes:new Uint8Array(256).fill(7),...extra});
 return h;
}
test('fake-response adapter accepts a matching RAM reply as an independent frozen copy',async()=>{
 const h=await stubSession();try{
  assert.equal(h.adapter.status.ramInspectSupported,true,'default VICE stub advertises RAM inspection');
  const {p,message}=h.request(0x20);assert.deepEqual(message,{type:'inspectRam',id:message.id,page:0x20});
  const reply=h.page(message);h.worker.emit(reply);const result=await p;
  assert.deepEqual([result.page,result.address,result.frames,result.bytes.length,result.bytes[0]],[0x20,0x2000,0,256,7]);
  assert.ok(Object.isFrozen(result));reply.bytes.fill(0);assert.equal(result.bytes[0],7);assert.equal(h.adapter.status.state,'paused');
 }finally{await h.adapter.stop();}
});
test('fake-response adapter fails the runtime on a RAM reply that does not match its request',async()=>{
 const cases={
  'wrong request ID':m=>({id:m.id+1}),'wrong page':m=>({page:m.page+1}),'wrong frame count':()=>({frames:5}),
  'short bytes':()=>({bytes:new Uint8Array(255)}),'plain array bytes':()=>({bytes:new Array(256).fill(0)}),
 };
 for(const [name,change] of Object.entries(cases)){
  const h=await stubSession();try{
   const {p,message}=h.request(0x20),outcome=assert.rejects(p,/C64 RAM response/);
   h.worker.emit(h.page(message,change(message)));await outcome;assert.equal(h.adapter.status.state,'error',name);
  }finally{await h.adapter.stop();}
 }
 const h=await stubSession();try{
  h.worker.emit(h.page({id:1,page:0x20}));assert.equal(h.adapter.status.state,'error','unsolicited reply');
 }finally{await h.adapter.stop();}
});
test('fake-response adapter keeps a paused session after a rejected, timed-out or cancelled read',async()=>{
 let h=await stubSession();try{
  let {p,message}=h.request(0x20),outcome=assert.rejects(p,/page refused/);
  h.worker.emit({type:'ramError',id:message.id,error:'page refused'});await outcome;assert.equal(h.adapter.status.state,'paused');
  ({p,message}=h.request(0x21));outcome=assert.rejects(p,/timed out/);h.fire(3000);await outcome;assert.equal(h.adapter.status.state,'paused');
  h.worker.emit(h.page(message,{page:0x21}));assert.equal(h.adapter.status.state,'paused','late reply for a retired ID is ignored');
  const second=h.request(0x22);assert.ok(second.message.id>message.id);h.worker.emit(h.page(second.message));assert.equal((await second.p).page,0x22);
  const third=h.request(0x23),cancelled=assert.rejects(third.p,/runtime changed/);await h.adapter.stop();await cancelled;
  h.worker.emit(h.page(third.message));assert.equal(h.adapter.status.state,'idle');
 }finally{await h.adapter.stop();}
});
test('fake-response adapter leaves chips unchanged and never claims RAM inspection for it',async()=>{
 const h=await stubSession({ramInspectSupported:true},{});try{
  assert.equal(h.adapter.status.engine,'chips');assert.equal(h.adapter.status.ramInspectSupported,undefined);
  await assert.rejects(h.adapter.inspectRamPage(0x20),/paused VICE/);assert.ok(!h.worker.sent.some(m=>m.type==='inspectRam'));
 }finally{await h.adapter.stop();}
 const bad=await harness(()=>stubWorker({ramInspectSupported:'yes'}));
 await assert.rejects(bad.adapter.start({engine:'vice',firmware}),/support flag/);await bad.adapter.stop();
});
