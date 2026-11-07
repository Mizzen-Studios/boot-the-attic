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
