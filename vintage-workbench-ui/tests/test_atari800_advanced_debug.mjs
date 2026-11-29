import assert from 'node:assert/strict';
import {Worker} from 'node:worker_threads';
import {createBrowserAtari800Adapter} from '../src/emulators/browser-atari800.js';

// Bridge only DOM APIs; run the production Worker and genuine Wasm sidecar.
const runner=new URL('../src/emulators/browser-atari800-debug-worker.js',import.meta.url);
const wrapper=`const {parentPort}=require('node:worker_threads');global.self=global;
self.postMessage=(message,transfer)=>parentPort.postMessage(message,transfer);
import(${JSON.stringify(runner.href)}).then(()=>parentPort.on('message',data=>self.onmessage({data}))).catch(error=>{throw error;});
`;
// Fixture-only: when set, the optional Worker msg.budget is added to outbound advanced debugCommand
// messages, so the real CPU stops at the work limit before a long loop reaches a normal IRQ/NMI.
let fixtureBudget=null;
const workerFactory=()=>{
  const worker=new Worker(wrapper,{eval:true});
  const client={postMessage:(message,...rest)=>{
    if(fixtureBudget!==null&&message&&message.type==='debugCommand')message={...message,budget:fixtureBudget};
    return worker.postMessage(message,...rest);
  },terminate:()=>worker.terminate()};
  worker.on('message',data=>client.onmessage?.({data}));
  worker.on('error',error=>client.onerror?.({message:error.message}));
  return client;
};
// Segment 2000-201C, then a one-byte segment 4000 (marker 00), then RUNAD $2000.
// 2000 LDX #$FF; 2002 TXS; 2003 JSR $2010; 2006 INC $4000; 2009 JMP $2009;
// 200C-200F NOP; 2010 JMP $2018; 2013-2017 NOP; 2018 RTS; 2019-201C NOP.
const positive=Uint8Array.from([0xff,0xff,0x00,0x20,0x1c,0x20,
  0xa2,0xff,0x9a,0x20,0x10,0x20,0xee,0x00,0x40,0x4c,0x09,0x20,0xea,0xea,0xea,0xea,
  0x4c,0x18,0x20,0xea,0xea,0xea,0xea,0xea,0x60,0xea,0xea,0xea,0xea,
  0x00,0x40,0x00,0x40,0x00,0xe0,0x02,0xe1,0x02,0x00,0x20]);
// Negative: guest 2018 (file offset 0x1e) becomes PLA PLA JMP $2006, which discards the return address
// and jumps back to the call site without a matching RTS.
const negative=Uint8Array.from(positive);
assert.equal(negative[0x1e],0x60);
negative.set([0x68,0x68,0x4c,0x06,0x20],0x1e);
assert.equal(negative.length,positive.length);
assert.equal(negative.filter((value,index)=>value!==positive[index]).length,5);

let adapter=null;
async function waitFor(f){
  for(let retry=0;retry<400;retry++){
    const status=adapter.status;
    if(status.state==='error')throw new Error(status.error);
    if(f(status))return status;
    await new Promise(resolve=>setTimeout(resolve,8));
  }
  assert.fail('Atari800 worker did not reach expected state');
}
const settled=()=>waitFor(s=>s.state==='paused'&&!s.debugBusy&&s.debug).then(s=>s.debug);
const pausedAt=pc=>waitFor(s=>s.state==='paused'&&!s.debugBusy&&s.debug?.pc===pc).then(s=>s.debug);

async function launch(program,name){
  adapter=createBrowserAtari800Adapter({debugWorkerFactory:workerFactory,
    requestFrame:fn=>setTimeout(()=>fn(performance.now()),2),cancelFrame:clearTimeout,onFrame(){},
    createCanvas:()=>({getContext:()=>({createImageData:(w,h)=>({data:new Uint8ClampedArray(w*h*4)}),putImageData(){}})}),
  });
  await adapter.start({program,filename:name,debug:true});
  const entry=await pausedAt(0x2000);
  assert.equal(entry.reason,'entry');
  assert.equal(adapter.status.debugAdvancedSupported,true,'worker must advertise advanced stepping');
  return entry;
}
async function stepTo2003(){
  assert.equal(adapter.debugCommand('step'),true);
  let s=await pausedAt(0x2002);
  assert.equal(s.reason,'step');
  assert.equal(adapter.debugCommand('step'),true);
  s=await pausedAt(0x2003);
  assert.equal(s.reason,'step');
  assert.equal(s.sp,0xff);
  return s;
}
async function markerAt(pc,address=0x4000){
  assert.equal(adapter.debugCommand('inspect',address),true);
  // Inspect preserves the existing stop reason, so it is not asserted here.
  const s=await waitFor(st=>st.state==='paused'&&!st.debugBusy&&st.debug?.pc===pc&&st.debug.memory)
    .then(st=>st.debug);
  assert.equal(s.pc,pc);
  assert.equal(s.memory[0],0x00,'$4000 marker must still be zero (INC at 2006 has not run)');
}
async function stepInto2010(){
  await stepTo2003();
  assert.equal(adapter.debugCommand('step'),true);
  const s=await pausedAt(0x2010);
  assert.equal(s.reason,'step');
  assert.equal(s.sp,0xfd);
  assert.equal(s.canStepOut,true);
  assert.equal(adapter.status.debug.canStepOut,true);
  return s;
}

try{
  // Out is refused at entry: no call frame has been proven.
  const entry=await launch(positive,'ADV-POS.XEX');
  assert.notEqual(entry.canStepOut,true);
  assert.equal(adapter.debugCommand('out'),false);
  const refused=adapter.status;
  assert.equal(refused.state,'paused');
  assert.equal(refused.debugBusy,false);
  assert.equal(refused.debug.pc,0x2000);
  assert.equal(refused.debug.reason,'entry');

  // Positive over: the JSR returns normally.
  await stepTo2003();
  assert.equal(adapter.debugCommand('over'),true);
  let stop=await pausedAt(0x2006);
  assert.equal(stop.reason,'over');
  assert.equal(stop.sp,0xff);
  await markerAt(0x2006);
  await adapter.stop();

  // Positive out: ordinary Step enters the subroutine, Out reaches the return address.
  await launch(positive,'ADV-POS.XEX');
  await stepInto2010();
  assert.equal(adapter.debugCommand('out'),true);
  stop=await pausedAt(0x2006);
  assert.equal(stop.reason,'return');
  assert.equal(stop.sp,0xff);
  await markerAt(0x2006);
  await adapter.stop();

  // Coincident breakpoint: a user breakpoint at 2006 outranks Over completion at the same PC/SP.
  await launch(positive,'ADV-POS.XEX');
  await stepTo2003();
  adapter.setDebugBreakpoints([0x2006]);
  assert.equal(adapter.debugCommand('over'),true);
  stop=await pausedAt(0x2006);
  assert.equal(stop.reason,'breakpoint','breakpoint must outrank Over completion');
  assert.equal(stop.sp,0xff);
  await markerAt(0x2006);
  await adapter.stop();

  // Bound: 2018 is JMP $2018 (never returns), so Over must hit the work limit, not complete.
  const bound=Uint8Array.from(positive);
  bound.set([0x4c,0x18,0x20],0x1e);
  await launch(bound,'ADV-BOUND.XEX');
  await stepTo2003();
  fixtureBudget=8;
  const boundSent=adapter.debugCommand('over');
  fixtureBudget=null;
  assert.equal(boundSent,true);
  stop=await settled();
  assert.equal(stop.reason,'limit');
  await markerAt(stop.pc);
  await adapter.stop();

  // Negative over: control reaches 2006 without a matching RTS, so it must not be reported as 'over'.
  await launch(negative,'ADV-NEG.XEX');
  await stepTo2003();
  assert.equal(adapter.debugCommand('over'),true);
  stop=await settled();
  assert.equal(stop.reason,'untracked');
  assert.notEqual(stop.reason,'over');
  await markerAt(stop.pc);
  await adapter.stop();

  // Negative out: same corrupted return, never reported as 'return'.
  await launch(negative,'ADV-NEG.XEX');
  await stepInto2010();
  assert.equal(adapter.debugCommand('out'),true);
  stop=await settled();
  assert.equal(stop.reason,'untracked');
  assert.notEqual(stop.reason,'return');
  await markerAt(stop.pc);

  console.log('Production adapter + Worker + Wasm: Out refused at entry; positive over 2006/SP FF/$4000=0 and out return; negative over and out untracked.');
}finally{await adapter?.stop();}
