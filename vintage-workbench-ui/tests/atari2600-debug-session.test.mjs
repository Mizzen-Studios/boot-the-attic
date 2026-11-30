import test from 'node:test';
import assert from 'node:assert/strict';
import {Worker} from 'node:worker_threads';
import {createBrowserAtari2600Adapter} from '../src/emulators/browser-atari2600.js';

const rom=new Uint8Array(4096).fill(0xea);
rom.set([0xa9,5,0x85,0x80,0xe6,0x80,0x4c,0x04,0xf0]);
rom.set([0,0xf0,0,0xf0,0,0xf0],0xffa);
function workerFactory(){
 const url=new URL('../src/emulators/browser-atari2600-worker.js',import.meta.url);
 const init=`import {parentPort} from 'node:worker_threads';globalThis.self={postMessage:(data,transfer)=>parentPort.postMessage(data,transfer)};await import(${JSON.stringify(url.href)});parentPort.on('message',data=>self.onmessage({data}));`;
 const thread=new Worker(new URL('data:text/javascript,'+encodeURIComponent(init)));
 const worker={postMessage:(message,transfer)=>thread.postMessage(message,transfer),terminate:()=>thread.terminate()};
 thread.on('message',data=>worker.onmessage?.({data}));thread.on('error',error=>worker.onerror?.({message:error.message}));
 return worker;
}

test('browser adapter drains an in-flight frame and uses the real cartridge worker for CPU and RAM',async()=>{
 let tick=null,frames=0,observe=()=>{};
 const adapter=createBrowserAtari2600Adapter({
  workerFactory,requestFrame(fn){tick=fn;return 1;},cancelFrame(){tick=null;},
  createCanvas:()=>({getContext:()=>({createImageData:(w,h)=>({data:new Uint8ClampedArray(w*h*4)}),putImageData(){}})}),
  onStatus:state=>observe(state),onFrame:()=>frames++,
 });
 const statusAfter=(action,condition)=>new Promise((resolve,reject)=>{
  const timeout=setTimeout(()=>reject(new Error('Missed status: '+JSON.stringify(adapter.status))),2500);
  observe=state=>{if(condition(state)||state.state==='error'){clearTimeout(timeout);observe=()=>{};state.state==='error'?reject(new Error(state.error)):resolve(state);}};
  action();
 });
 try{
  await adapter.start({program:rom,board:'4k'});
  assert.equal(adapter.status.debugSupported,true);
  assert.equal(adapter.setDebugBreakpoints([0xf002]),true);
  const hit=await statusAfter(()=>tick(20),s=>s.debug?.reason==='breakpoint');
  assert.equal(hit.debug.pc,0xf002);assert.equal(hit.debug.a,5);assert.equal(frames,0);
  const step=await statusAfter(()=>{
   assert.equal(adapter.debugCommand('step'),true);
   assert.equal(adapter.debugCommand('step'),false);
   adapter.pause(false);assert.equal(adapter.status.state,'paused');
  },s=>s.debug?.reason==='step'&&!s.debugBusy);
  assert.equal(step.debug.pc,0xf004);assert.equal(step.debug.bytes[0],5);
  adapter.pause(false);adapter.setDebugBreakpoints([]);
  const drained=await statusAfter(()=>{
   tick(40);adapter.pause();assert.equal(adapter.status.debugBusy,true);
   assert.equal(adapter.debugCommand('inspect'),false);
  },s=>s.state==='paused'&&!s.debugBusy);
  assert.equal(drained.frames,1);assert.equal(drained.debug.atInstruction,true);
  const read=await statusAfter(()=>adapter.debugCommand('inspect',0xf0),s=>s.debug?.reason==='inspect');
  assert.equal(read.debug.address,0xf0);assert.equal(read.debug.bytes.length,16);
  // The supported pause drain now paints the settled frame (silently) so the picture matches save state.
  assert.equal(frames,1);
  adapter.pause(false);await statusAfter(()=>tick(60),s=>s.frames===2);
  assert.equal(frames,2);
 }finally{await adapter.stop();}
});

// F8 fixture: both banks hold JSR $F020 / JMP $F000 at $F000, LDA $FFF8 (select bank 0) at $F020 and RTS at $F026.
// Bank 0 at $F023 either selects bank 1 again (valid return) or reads $F100 and stays in bank 0 (wrong bank).
function f8CallRom(returnsToBank1){
 const f8=new Uint8Array(8192).fill(0xea);
 for(const base of [0,0x1000]){
  f8.set([0x20,0x20,0xf0,0x4c,0x00,0xf0],base);
  f8.set([0xad,0xf8,0xff],base+0x20);
  f8.set(returnsToBank1?[0xad,0xf9,0xff]:[0xad,0x00,0xf1],base+0x23);
  f8[base+0x26]=0x60;
  f8.set([0,0xf0,0,0xf0],base+0xffc);
 }
 return f8;
}
// Command names are the adapter's debugCommand verbs for the three stepping gates.
const stepInto='step',stepOut='out';

for(const fixture of [
 {name:'valid return to bank 1 completes step out',returns:true,reason:'step',bank:1,detail:undefined},
 {name:'wrong-bank return refuses step out as bank-mismatch',returns:false,reason:'unavailable',bank:0,detail:'bank-mismatch'},
]){
 test('actual F8 worker banked JSR/RTS: '+fixture.name,async()=>{
  let tick=null,observe=()=>{};
  const adapter=createBrowserAtari2600Adapter({
   workerFactory,requestFrame(fn){tick=fn;return 1;},cancelFrame(){tick=null;},
   createCanvas:()=>({getContext:()=>({createImageData:(w,h)=>({data:new Uint8ClampedArray(w*h*4)}),putImageData(){}})}),
   onStatus:state=>observe(state),
  });
  const statusAfter=(action,condition)=>new Promise((resolve,reject)=>{
   const timeout=setTimeout(()=>reject(new Error('Missed status: '+JSON.stringify(adapter.status))),2500);
   observe=state=>{if(condition(state)||state.state==='error'){clearTimeout(timeout);observe=()=>{};state.state==='error'?reject(new Error(state.error)):resolve(state);}};
   action();
  });
  try{
   await adapter.start({program:f8CallRom(fixture.returns),board:'f8'});
   assert.equal(adapter.status.debugSupported,true);
   assert.equal(adapter.status.debugAdvancedSupported,true,'worker exposes advanced stepping');
   // Same setup as the 4k integration test: start schedules the initial frame, so tick is installed.
   assert.equal(typeof tick,'function','initial frame is scheduled');
   // Gate the fixture before the first frame: stop at the reset-vector breakpoint.
   assert.equal(adapter.setDebugBreakpoints([0xf000]),true);
   const hit=await statusAfter(()=>tick(20),s=>s.debug?.reason==='breakpoint');
   assert.equal(hit.debug.pc,0xf000);assert.equal(hit.debug.bank,1);
   assert.equal(hit.debug.fetchBytes,null);
   adapter.setDebugBreakpoints([]);
   // Step into JSR $F020: the call frame makes step out available.
   const into=await statusAfter(()=>assert.equal(adapter.debugCommand(stepInto),true),s=>s.debug?.reason==='step'&&!s.debugBusy);
   assert.equal(into.debug.pc,0xf020);assert.equal(into.debug.canStepOut,true);
   // Step out runs LDA $FFF8, bank 0 code, and RTS back to $F003 in the expected bank only.
   const out=await statusAfter(()=>assert.equal(adapter.debugCommand(stepOut),true),s=>s.debug?.reason===fixture.reason&&!s.debugBusy);
   assert.equal(out.debug.pc,0xf003);assert.equal(out.debug.bank,fixture.bank);
   assert.equal(out.debug.detail,fixture.detail);
   assert.equal(out.debug.fetchBytes,null);
  }finally{await adapter.stop();}
 });
}

test('actual 4k worker saves and restores exact frames, pixels and RAM through the adapter',async()=>{
 let tick=null,clock=0,observe=()=>{};
 const paints=[];
 const adapter=createBrowserAtari2600Adapter({
  workerFactory,requestFrame(fn){tick=fn;return 1;},cancelFrame(){tick=null;},
  createCanvas:()=>({getContext:()=>({createImageData:(w,h)=>({data:new Uint8ClampedArray(w*h*4)}),putImageData(image){paints.push(new Uint8ClampedArray(image.data));}})}),
  onStatus:state=>observe(state),
 });
 const until=(condition,action=()=>{})=>new Promise((resolve,reject)=>{
  const timeout=setTimeout(()=>reject(new Error('Missed status: '+JSON.stringify(adapter.status))),4000);
  const done=(state)=>{clearTimeout(timeout);observe=()=>{};resolve(state);};
  observe=state=>{
   if(state.state==='error'){clearTimeout(timeout);observe=()=>{};reject(new Error(state.error));}
   else if(condition(state))done(state);
  };
  action();
  if(condition(adapter.status))done(adapter.status);
 });
 const settled=s=>s.state==='paused'&&!s.debugBusy&&!s.playStateBusy&&!!s.debug;
 const pauseSettled=async()=>{adapter.pause();return until(settled);};
 const runFrames=async count=>{
  const target=adapter.status.frames+count;
  adapter.pause(false);
  assert.equal(adapter.status.state,'running');
  // Each real triggered RAF advances one frame; wait for that frame before the next tick.
  while(adapter.status.frames<target){
   const before=adapter.status.frames;
   await until(s=>s.frames>before,()=>{
    assert.equal(typeof tick,'function','tick callback is installed');
    tick(clock+=20);
   });
  }
  return pauseSettled();
 };
 const snapshot=()=>{const s=adapter.status;return {frames:s.frames,debug:s.debug,ram:Uint8Array.from(s.debug.bytes),pixels:paints.at(-1)};};
 const assertRestored=(saved,note)=>{
  const s=adapter.status;
  assert.equal(s.state,'paused',note);
  assert.equal(s.frames,saved.frames,note);
  assert.deepEqual([...s.debug.bytes],[...saved.ram],note);
  assert.equal(s.debug.address,saved.debug.address,note);
  assert.equal(s.debug.pc,saved.debug.pc,note);
  assert.equal(s.debug.a,saved.debug.a,note);
  assert.equal(Buffer.compare(Buffer.from(paints.at(-1)),Buffer.from(saved.pixels)),0,note);
 };
 try{
  await adapter.start({program:rom,board:'4k'});
  assert.equal(adapter.status.debugSupported,true);
  assert.equal(adapter.status.playStateSupported,true);
  await pauseSettled();
  assert.equal(adapter.status.debug.reason==='pause'||adapter.status.debug.reason==='unavailable'||adapter.status.debug.reason==='inspect',true);

  const first=await adapter.capturePlayState();
  assert.equal(typeof first,'object');assert.equal(Object.isFrozen(first),true);
  assert.equal(adapter.status.state,'paused');
  const saved1=snapshot();
  assert.ok(saved1.pixels&&saved1.pixels.length>0,'capture paints the saved pixels');

  await runFrames(2);
  assert.ok(adapter.status.frames>saved1.frames,'running advanced frames');
  assert.notEqual(adapter.status.debug.bytes[0],saved1.ram[0],'RAM changed while running');
  assert.equal(await adapter.restorePlayState(first),true);
  assertRestored(saved1,'first restore');

  // Repeat: restoring the same handle again after more running is exact.
  await runFrames(3);
  assert.notEqual(adapter.status.debug.bytes[0],saved1.ram[0]);
  assert.equal(await adapter.restorePlayState(first),true);
  assertRestored(saved1,'repeated restore');

  // A newer capture replaces the single slot; the earlier handle is rejected.
  await runFrames(1);
  const second=await adapter.capturePlayState();
  const saved2=snapshot();
  await assert.rejects(adapter.restorePlayState(first),/not valid/);
  await runFrames(2);
  assert.notEqual(adapter.status.debug.bytes[0],saved2.ram[0],'RAM changed after second capture');
  assert.equal(await adapter.restorePlayState(second),true);
  assertRestored(saved2,'second restore');

  // Stop invalidates handles, and so does a restart of the same ROM.
  await adapter.stop();
  await assert.rejects(adapter.restorePlayState(second));
  await adapter.start({program:rom,board:'4k'});
  await pauseSettled();
  await assert.rejects(adapter.restorePlayState(second),/not valid/);
  await assert.rejects(adapter.restorePlayState(first),/not valid/);
  const third=await adapter.capturePlayState();
  assert.equal(await adapter.restorePlayState(third),true);
  await assert.rejects(adapter.restorePlayState(second),/not valid/);
 }finally{await adapter.stop();}
});
