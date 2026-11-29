import test from 'node:test';
import assert from 'node:assert/strict';
import {Worker} from 'node:worker_threads';
import {createBrowserSpectrumAdapter} from '../src/emulators/browser-spectrum.js';
import {createDebugSourceMap,resolveDebugBreakpoints} from '../src/live-debug-source.mjs';
import {compileSpectrumInWorker,SPECTRUM_DEBUG_FORMAT} from '../src/compilers/spectrum-compiler-core.mjs';

const source='ORG $8000\nDI\nloop: LD A,5\nINC A\nLD ($4000),A\nJP loop\nDB $ff\n';
const compiled=compileSpectrumInWorker(source);
const locations=createDebugSourceMap({...compiled,source,lineMap:source.split('\n').map((_,i)=>({path:'demo.asm',line:i+1}))},
 {format:SPECTRUM_DEBUG_FORMAT,min:0x6000,max:0xfeff});
test('assembler maps only opcode starts, without changing native bytes',()=>{
 assert.deepEqual(compiled.debugInfo.locations,[[0x8000,2,1],[0x8001,3,2],[0x8003,4,1],[0x8004,5,3],[0x8007,6,3]]);
 assert.equal(locations.get(0x8001).source,'loop: LD A,5');
 assert.deepEqual(resolveDebugBreakpoints('demo.asm:3, $8004',locations,{min:0x4000,max:0xffff}),[0x8001,0x8004]);
 assert.throws(()=>resolveDebugBreakpoints('8001,demo.asm:7',locations,{min:0x4000,max:0xffff}));
 assert.throws(()=>resolveDebugBreakpoints('0038',locations,{min:0x4000,max:0xffff}));
});
function workerFactory(){
 const url=new URL('../src/emulators/browser-spectrum-worker.js',import.meta.url);
 const init=`import {parentPort} from 'node:worker_threads';globalThis.self={postMessage:(data,transfer)=>parentPort.postMessage(data,transfer)};await import(${JSON.stringify(url.href)});parentPort.on('message',data=>self.onmessage({data}));`;
 const thread=new Worker(new URL('data:text/javascript,'+encodeURIComponent(init)));
 const worker={postMessage:(message,transfer)=>thread.postMessage(message,transfer),terminate:()=>thread.terminate()};
 thread.on('message',data=>worker.onmessage?.({data}));thread.on('error',error=>worker.onerror?.({message:error.message}));
 return worker;
}
test('browser adapter waits for real worker acknowledgement and operates the Z80',async()=>{
 let tick=null,frames=0,observe=()=>{};
 const adapter=createBrowserSpectrumAdapter({
  workerFactory,requestFrame(fn){tick=fn;return 1;},cancelFrame(){tick=null;},
  createCanvas:()=>({getContext:()=>({createImageData:(w,h)=>({data:new Uint8ClampedArray(w*h*4)}),putImageData(){}})}),
  onStatus:state=>observe(state),onFrame:()=>frames++,
 });
 const statusAfter=(action,condition)=>new Promise((resolve,reject)=>{
  const timeout=setTimeout(()=>reject(new Error('Missed state: '+JSON.stringify(adapter.status))),2500);
  observe=state=>{if(condition(state)||state.state==='error'){clearTimeout(timeout);observe=()=>{};state.state==='error'?reject(new Error(state.error)):resolve(state);}};
  action();
 });
 try{
  await adapter.start({program:compiled.program,filename:'Demo.sna'});
  assert.equal(adapter.status.playStateSupported,true,'real worker advertises verified paused-frame support');
  assert.equal(adapter.setDebugBreakpoints([0x0038]),false);
  assert.equal(adapter.setDebugBreakpoints([0x8001]),true);
  const hit=await statusAfter(()=>tick(20),s=>s.debug?.reason==='breakpoint');
  assert.equal(hit.debug.pc,0x8001);assert.equal(hit.debug.atInstruction,true);assert.notEqual(hit.debug.a,5);
  const first=await statusAfter(()=>{
   assert.equal(adapter.debugCommand('step'),true);
   assert.equal(adapter.debugCommand('step'),false);
   adapter.pause(false);assert.equal(adapter.status.state,'paused');
  },s=>s.debug?.reason==='step'&&!s.debugBusy);
  assert.equal(first.debug.pc,0x8003);assert.equal(first.debug.a,5);
  adapter.pause(false);adapter.setDebugBreakpoints([]);
  const drained=await statusAfter(()=>{
   tick(40);adapter.pause();assert.equal(adapter.status.debugBusy,true);
   assert.equal(adapter.debugCommand('inspect'),false);
  },s=>s.state==='paused'&&!s.debugBusy);
  assert.equal(drained.frames,1);
  const snapshot=await statusAfter(()=>adapter.debugCommand('inspect'),s=>s.debug?.reason==='paused'&&!s.debugBusy);
  assert.equal(snapshot.debug.ram[0],6);
  assert.equal(snapshot.debug.screenBytes.length,6912);assert.equal(snapshot.debug.screenBytes[0],6);
  assert.equal(frames,1,'pause paints exactly the one in-flight frame while draining');
  assert.equal(snapshot.frames,1,'inspect while paused renders no extra frame');
  adapter.pause(false);
  await statusAfter(()=>tick(60),s=>s.frames===2);
  assert.equal(frames,2,'explicit resume renders one more frame, two in total');
 }finally{await adapter.stop();}
});
