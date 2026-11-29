// Exact production Worker/adapter with Node file and Canvas bridges, not browser acceptance.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {Worker} from 'node:worker_threads';
import {multiT64} from './fixtures/c64-t64.mjs';
import {createBrowserC64Adapter} from '../src/emulators/browser-c64.js';
const firmware=Object.fromEntries(await Promise.all(Object.entries({basic:'basic_generic.rom',kernal:'kernal_generic.rom',chargen:'chargen_openroms.rom'}).map(async([k,n])=>[k,new Uint8Array(await readFile(new URL('../src/vendor/open-roms/'+n,import.meta.url)))])));
function harness(){
 let raf=null,pixels,received,rejected,time=0;const exits=[],output=[];
 const adapter=createBrowserC64Adapter({
  workerFactory(){const w=new Worker(new URL('./fixtures/c64-node-worker.mjs',import.meta.url));const bridge={postMessage:(m,t)=>w.postMessage(m,t),terminate:()=>w.terminate()};w.on('message',data=>bridge.onmessage?.({data}));w.on('error',e=>bridge.onerror?.({message:e.message,preventDefault(){}}));exits.push(new Promise(r=>w.once('exit',r)));return bridge;},
  requestFrame:cb=>{assert.equal(raf,null);raf=cb;return 1;},cancelFrame:()=>{raf=null;},
  createCanvas:()=>({getContext:()=>({createImageData:(w,h)=>({data:new Uint8ClampedArray(w*h*4)}),putImageData:i=>{pixels=i.data.slice();}})}),
  onFrame:()=>received?.(),onStatus:s=>{if(s.state==='error')rejected?.(new Error(s.error));},onOutput:t=>output.push(t),
 });
 return{adapter,output,get pixels(){return pixels;},async step(){assert.ok(raf);const f=raf;raf=null;await new Promise((resolve,reject)=>{const timer=setTimeout(()=>reject(Error('No VICE frame')),5000);received=()=>{clearTimeout(timer);resolve();};rejected=e=>{clearTimeout(timer);reject(e);};f(time);time+=1000/adapter.status.frameRate;});},async stop(){await adapter.stop();await Promise.all(exits);assert.equal(raf,null);}};
}
test('production VICE Worker uses dynamic NTSC frame size/rate, local firmware and opt-in audio',{timeout:20000},async()=>{
 const h=harness();try{
  await h.adapter.start({engine:'vice',region:'ntsc',firmware,inputMode:'keyboard'});
  assert.equal(h.adapter.status.engine,'vice');assert.equal(h.adapter.status.muted,true);assert.equal(h.adapter.status.width,384);assert.ok(h.adapter.status.frameRate>59);
  await h.step();assert.equal(h.pixels.length,h.adapter.status.width*h.adapter.status.height*4);assert.equal(h.adapter.status.frames,1);
  assert.match(h.output[0],/VICE x64sc \(NTSC/);assert.equal(firmware.basic.length,8192);
  h.adapter.key('KeyA',true);h.adapter.pause(true);assert.equal(h.adapter.status.state,'paused');const snapshot=await h.adapter.captureState();assert.ok(snapshot.length>100000);
  h.adapter.pause(false);await h.step();assert.equal(h.adapter.status.frames,2);assert.equal(h.adapter.reset(),true);
 }finally{await h.stop();}
});
test('VICE worker startup cancellation remains restartable and chips still follows it',{timeout:20000},async()=>{
 const h=harness();try{
  const loading=h.adapter.start({engine:'vice',firmware});await h.stop();await loading;assert.equal(h.adapter.status.state,'idle');
  await h.adapter.start();assert.equal(h.adapter.status.engine,'chips');await h.step();assert.equal(h.pixels.length,392*272*4);
 }finally{await h.stop();}
});

test('chips refuses a previously imported VICE tape after switching engines',async()=>{
 const h=harness();try{await assert.rejects(h.adapter.start({engine:'chips',program:new Uint8Array([0x43,0x36,1]),filename:'DEMO.t64'}),/PRG files only/);assert.equal(h.adapter.status.state,'error');}finally{await h.stop();}
});

 test('production VICE Worker snapshot restores paused, muted and pixel-identical across fresh Workers',{timeout:20000},async()=>{
 const h=harness();try{
  await h.adapter.start({engine:'vice',region:'ntsc',firmware,inputMode:'keyboard',joystickPort:1});
  await h.step();await h.step();h.adapter.pause(true);const pixels=h.pixels.slice(),frames=h.adapter.status.frames;
  const snapshot=await h.adapter.captureState();await h.stop();
  await h.adapter.start({engine:'vice',firmware,state:snapshot});
  assert.equal(h.adapter.status.state,'paused');assert.equal(h.adapter.status.muted,true);
  assert.equal(h.adapter.status.region,'ntsc');assert.equal(h.adapter.status.frames,frames);
  assert.equal(h.adapter.status.inputMode,'keyboard');assert.equal(h.adapter.status.joystickPort,1);assert.deepEqual(h.pixels,pixels);
  h.adapter.pause(false);await h.step();assert.equal(h.adapter.status.frames,frames+1);
 }finally{await h.stop();}
});

test('production Worker captures D64 and restores embedded disk policy in a fresh paused instance',{timeout:20000},async()=>{
 const h=harness(),drive=new Uint8Array(16384),program=new Uint8Array(174848);program[43]=93;
 // Original inert drive fixture tests transport/state, not drive DOS commands.
 drive.set([0x4c,0,0xc0]);drive.set([0,0xc0,0,0xc0,0,0xc0],0x3ffa);const roms={...firmware,drive1541:drive};
 try{
  await h.adapter.start({engine:'vice',firmware:roms,program,filename:'Local.d64',diskWritable:true});h.adapter.pause(true);
  const status=h.adapter.status;assert.equal(status.disk.writable,true);status.disk.writable=false;assert.equal(h.adapter.status.disk.writable,true);
  const disk=await h.adapter.captureDisk();assert.deepEqual(disk.bytes,program);assert.equal(disk.writable,true);
  const state=await h.adapter.captureState();await h.stop();assert.equal(h.adapter.status.disk,null);
  await h.adapter.start({engine:'vice',firmware:roms,state});assert.equal(h.adapter.status.state,'paused');assert.equal(h.adapter.status.disk.writable,true);
  assert.deepEqual((await h.adapter.captureDisk()).bytes,program);assert.equal(program[43],93);
 }finally{await h.stop();}
});

// Regular (non-debug) play state is exercised through the production Worker protocol with the real
// chips and VICE WASM cores. The fixture only supplies Node worker_threads glue. A paused session is modelled
// as "no frame request outstanding"; every wait below is a response message, never a timer sleep.
function rawWorker(){
 const w=new Worker(new URL('./fixtures/c64-node-worker.mjs',import.meta.url)),inbox=[],exited=new Promise(r=>w.once('exit',r));
 let waiter=null,failure=null,id=0,stopped=false;
 const wake=()=>waiter?.();
 w.on('message',m=>{inbox.push(m);wake();});
 w.on('error',e=>{failure=e;wake();});
 const take=()=>new Promise((resolve,reject)=>{
  const timer=setTimeout(()=>{waiter=null;reject(Error('No C64 Worker response'));},90000);
  const check=()=>{if(failure){clearTimeout(timer);reject(failure);return true;}if(inbox.length){clearTimeout(timer);resolve(inbox.shift());return true;}return false;};
  if(!check())waiter=()=>{if(check())waiter=null;};
 });
 const api={
  send:(m,t)=>w.postMessage(m,t),
  async expect(type){const m=await take();if(m.type==='error')throw Error(m.error);assert.equal(m.type,type);return m;},
  async load(options,transfer){api.send({type:'load',...options},transfer);return api.expect('ready');},
  async frame(){const request=++id;api.send({type:'frame',id:request,count:1});const m=await api.expect('frame');assert.equal(m.id,request);return m;},
  async run(count){let m;for(let i=0;i<count;i++)m=await api.frame();return m;},
  // Returns playStateCaptured/playStateRestored/playStateError unchanged.
  async play(type,token){const request=++id;api.send({type,id:request,address:0x80,...(token===undefined?{}:{token})});const m=await take();assert.equal(m.id,request);return m;},
  async capture(){const m=await api.play('capturePlayState');assert.equal(m.type,'playStateCaptured',m.error);return m;},
  async restore(token){const m=await api.play('restorePlayState',token);assert.equal(m.type,'playStateRestored',m.error);return m;},
  async disk(){const request=++id;api.send({type:'captureDisk',id:request});const m=await api.expect('disk');assert.equal(m.id,request);return m.disk;},
  async type(){api.send({type:'key',code:'KeyA',down:true});await api.run(3);api.send({type:'key',code:'KeyA',down:false});return api.run(3);},
  async stop(){if(stopped)return;stopped=true;await w.terminate();await exited;},
 };
 return api;
}
const same=(a,b,message)=>assert.ok(a.length===b.length&&Buffer.compare(Buffer.from(a.buffer,a.byteOffset,a.length),Buffer.from(b.buffer,b.byteOffset,b.length))===0,message);
const differs=(a,b,message)=>assert.ok(a.length!==b.length||Buffer.compare(Buffer.from(a.buffer,a.byteOffset,a.length),Buffer.from(b.buffer,b.byteOffset,b.length))!==0,message);
// Original 6510 program at $1000: once per raster-0 line, INC $D020 (border colour), then loop forever.
const borderPrg=()=>new Uint8Array([0x00,0x10,0xad,0x12,0xd0,0xd0,0xfb,0xee,0x20,0xd0,0xad,0x12,0xd0,0xf0,0xfb,0x4c,0x00,0x10]);
const playEngines=[['chips',{}],['vice',{engine:'vice',region:'ntsc',firmware}]];
for(const [engine,extra] of playEngines){
 test(`regular ${engine} play state restores the exact saved frame and counter after 6510 colour changes, repeatably`,{timeout:180000},async()=>{
  const w=rawWorker();try{
   const prg=borderPrg(),ready=await w.load({...extra,program:prg.slice(),filename:'Border.prg',inputMode:'joystick',joystickPort:2,launch:'sys',entryAddress:0x1000},[]);
   assert.equal(ready.playStateSupported,true);assert.notEqual(ready.debugSupported,true);
   const saved=await w.run(150),border=m=>Array.from(m.rgba.slice(0,4));
   const slot=await w.capture();assert.equal(slot.frames,saved.frames);same(slot.rgba,saved.rgba,'captured pixels are the paused frame');
   const moved=await w.run(3);assert.notDeepEqual(border(moved),border(saved),'original PRG changed the border colour');assert.equal(moved.frames,saved.frames+3);
   for(let round=0;round<2;round++){
    const back=await w.restore(slot.token);assert.equal(back.token,slot.token);assert.equal(back.frames,saved.frames);same(back.rgba,saved.rgba,'restored pixels are the saved frame');
    const again=await w.run(3);assert.equal(again.frames,saved.frames+3,'frame counter resumes from the saved value');same(again.rgba,moved.rgba,'resumed run repeats the original colour changes');
   }
  }finally{await w.stop();}
 });
 test(`regular ${engine} play state restores a real keyboard screen change, repeats it and keeps the latest host input preference`,{timeout:180000},async()=>{
  const w=rawWorker();try{
   const ready=await w.load({...extra,inputMode:'keyboard',joystickPort:2});assert.equal(ready.playStateSupported,true);
   const saved=await w.run(240),slot=await w.capture();assert.equal(slot.frames,saved.frames);same(slot.rgba,saved.rgba,'captured pixels are the paused frame');
   const typed=await w.type();differs(typed.rgba,saved.rgba,'real keyboard input changed the screen');
   for(let round=0;round<2;round++){
    const back=await w.restore(slot.token);assert.equal(back.frames,saved.frames);same(back.rgba,saved.rgba,'restored pixels are the saved frame');
    const again=await w.type();assert.equal(again.frames,typed.frames);same(again.rgba,typed.rgba,'repeated keyboard input gives the same screen');
   }
   // The saved state was captured in keyboard mode with port 2. A later host choice of joystick on port 1 must survive restore.
   // The restore reply reports the current settings. KeyA is still valid keyboard input in joystick mode (only actual joystick keys map).
   w.send({type:'inputMode',inputMode:'joystick'});w.send({type:'joystickPort',joystickPort:1});
   const joy=await w.restore(slot.token);
   assert.equal(joy.frames,saved.frames);same(joy.rgba,saved.rgba,'restored pixels are the saved frame');
   assert.equal(joy.inputMode,'joystick','restore kept the latest input mode');assert.equal(joy.joystickPort,1,'restore kept the latest joystick port');
   const joyTyped=await w.type();assert.equal(joyTyped.frames,typed.frames);same(joyTyped.rgba,typed.rgba,'KeyA remains keyboard input in joystick mode');
   w.send({type:'inputMode',inputMode:'keyboard'});w.send({type:'joystickPort',joystickPort:2});
   const kb=await w.restore(slot.token);
   assert.equal(kb.inputMode,'keyboard','restore kept the later input mode');assert.equal(kb.joystickPort,2,'restore kept the later joystick port');
   const keyboard=await w.type();same(keyboard.rgba,typed.rgba,'repeated keyboard input gives the same screen');
  }finally{await w.stop();}
 });
 test(`regular ${engine} play state is latest-only and invalidated by reload or Stop`,{timeout:180000},async()=>{
  const w=rawWorker();let fresh;try{
   await w.load({...extra,inputMode:'keyboard'});await w.run(20);
   const first=await w.capture();await w.run(2);const second=await w.capture();assert.ok(second.token>first.token);
   const stale=await w.play('restorePlayState',first.token);assert.equal(stale.type,'playStateError');
   const third=await w.capture();assert.ok(third.token>second.token);
   await w.load({...extra,inputMode:'keyboard'});
   assert.equal((await w.play('restorePlayState',third.token)).type,'playStateError','reload invalidates the slot');
   const kept=await w.capture();await w.stop();
   fresh=rawWorker();await fresh.load({...extra,inputMode:'keyboard'});
   // Raw Worker tokens are sequence-local. The adapter's latest opaque handle is the only authority, so a freshly empty Worker rejects any token.
   assert.equal((await fresh.play('restorePlayState',kept.token)).type,'playStateError','a fresh empty Worker has no saved state');
  }finally{await w.stop();await fresh?.stop();}
 });
}

// Inert 1541 fixture: it proves D64 media transport, policy and play state only. The fixture drive runs no DOS,
// so these tests make no claim that guest software can write to the disk.
for(const writable of [false,true]){
 test(`regular VICE play state keeps the exact original inert-fixture ${writable?'writable':'read-only'} D64 bytes and policy`,{timeout:180000},async()=>{
  const w=rawWorker(),drive=new Uint8Array(16384),program=new Uint8Array(174848);program[43]=93;
  drive.set([0x4c,0,0xc0]);drive.set([0,0xc0,0,0xc0,0,0xc0],0x3ffa);const original=program.slice();
  try{
   const media=program.slice(),ready=await w.load({engine:'vice',region:'ntsc',firmware:{...firmware,drive1541:drive},program:media,filename:'Local.d64',diskWritable:writable,inputMode:'keyboard',joystickPort:2},[media.buffer]);
   assert.equal(ready.playStateSupported,true);assert.equal(ready.disk.writable,writable);
   const saved=await w.run(3),slot=await w.capture();assert.equal(slot.frames,saved.frames);same(slot.rgba,saved.rgba,'captured pixels are the paused frame');
   await w.run(2);const back=await w.restore(slot.token);assert.equal(back.frames,saved.frames);same(back.rgba,saved.rgba,'restored pixels are the saved frame');
   const disk=await w.disk();assert.equal(disk.writable,writable);assert.equal(disk.name,ready.disk.name);same(disk.bytes,original,'disk bytes equal the imported bytes');
   assert.equal((await w.run(1)).frames,saved.frames+1);
   same(program,original,'caller bytes untouched');assert.equal(program[43],93);
  }finally{await w.stop();}
 });
}

test('production VICE Worker selects sparse T64 PRG entry and restores its machine snapshot',{timeout:20000},async()=>{
 const h=harness(),program=multiT64(),before=program.slice();try{
  await assert.rejects(h.adapter.start({engine:'vice',firmware,program,filename:'Original.t64'}),/Choose a T64/);
  await h.adapter.start({engine:'vice',firmware,program,filename:'Original.t64',t64EntryIndex:2,launch:'sys',entryAddress:4096});
  for(let i=0;i<60;i++)await h.step();h.adapter.pause(true);
  assert.equal(h.adapter.status.t64Entry.index,2);assert.equal(h.adapter.status.launch,'sys');assert.equal(h.adapter.status.stateSupported,true);assert.deepEqual(program,before);
  assert.match(h.output.at(-1),/PRG path/);const state=await h.adapter.captureState(),pixels=h.pixels.slice(),frames=h.adapter.status.frames;await h.stop();
  await h.adapter.start({engine:'vice',firmware,state});assert.equal(h.adapter.status.state,'paused');assert.equal(h.adapter.status.frames,frames);assert.deepEqual(h.pixels,pixels);assert.equal(h.adapter.status.t64Entry,null);
  h.adapter.pause(false);await h.step();assert.equal(h.adapter.status.frames,frames+1);
 }finally{await h.stop();}
});
