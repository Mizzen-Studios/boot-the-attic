import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {Worker} from 'node:worker_threads';
import {createBrowserDosAdapter} from '../src/emulators/browser-dos.js';

// Real adapter, real Worker, real v86 + FreeDOS. No mocked VM. Same worker fixture as test-dos-watch-browser.mjs.
function createWorker(url){
 const worker=new Worker(new URL('./fixtures/library-v86-node-worker.mjs',import.meta.url),{workerData:{script:url.href}});
 const port={postMessage:(...args)=>worker.postMessage(...args),terminate:()=>{void worker.terminate();}};
 worker.on('message',data=>port.onmessage?.({data}));
 worker.on('error',error=>port.onerror?.(error));
 worker.on('messageerror',error=>port.onmessageerror?.(error));
 return port;
}
const fetchAsset=async path=>new Uint8Array(await readFile(new URL('../src/vendor/'+path,import.meta.url)));
const sleep=ms=>new Promise(resolve=>setTimeout(resolve,ms));

// Paired 528-byte (0210h) zero-filled COM files.
//  0100 FA              cli
//  0101 0E              push cs
//  0102 17              pop ss              ; SS=CS
//  0103 BC 00 03        mov sp,0300
//  0106 E8 17 00        call 0120           ; return address 0109 pushed at SS:02FE
//  0109 2E FE 06 00 02  inc byte cs:[0200]  ; must not run: marker stays 00
//  010E EB FE           jmp $
//  0120 8C C8           mov ax,cs
//  0122 40              inc ax
//  0123 8E D8           mov ds,ax           ; true DS change, DS=CS+1
//  0125 C3              ret
//  020E 09 01           CS:030E = 0109, which is also SS:02FE when SS=CS+1 (counterfeit return word)
// Negative: byte 0124 D8->D0, so the instruction is mov ss,ax. SS becomes CS+1, the stack is substituted, and the
// RET pops the counterfeit 0109 from CS+1:02FE (= CS:030E) instead of the call's frame. It must never be
// reported as a completed step out.
const main=[0xFA,0x0E,0x17,0xBC,0x00,0x03,0xE8,0x17,0x00,0x2E,0xFE,0x06,0x00,0x02,0xEB,0xFE];
const callee=[0x8C,0xC8,0x40,0x8E,0xD8,0xC3];
// POP/JMP negative: 0120 58 pop ax (takes the 0109 return word, SP=0300), 0121 EB E6 jmp 0109 (0123+FFE6).
// No RET runs, so the call frame is consumed without a return instruction.
function makeProgram(kind){
 const p=new Uint8Array(0x210);
 p.set(main,0);p.set(callee,0x20);p.set([0x09,0x01],0x20E);
 if(kind==='ss'){assert.equal(p[0x24],0xD8);p[0x24]=0xD0;}
 if(kind==='popjmp'){p.fill(0,0x20,0x26);p.set([0x58,0xEB,0xE6],0x20);}
 return p;
}
const positiveProgram=makeProgram('positive'),negativeProgram=makeProgram('ss'),popJmpProgram=makeProgram('popjmp');
assert.equal(positiveProgram.length,528);assert.equal(negativeProgram.length,528);assert.equal(popJmpProgram.length,528);
assert.equal(0x123+(0xE6-0x100),0x109);
let outputLines=0;
const say=m=>{outputLines++;console.log(m);};

const adapter=createBrowserDosAdapter({fetchAsset,createWorker,
 createCanvas:()=>({getContext:()=>({createImageData:(w,h)=>({data:new Uint8ClampedArray(w*h*4)}),putImageData(){}})})});

async function paused(predicate,what){
 for(let i=0;i<2500;i++){
  const s=adapter.status;if(s.state==='error')throw Error(s.error);
  if(s.state==='paused'&&!s.debugBusy&&s.debug&&predicate(s.debug))return s.debug;
  await sleep(12);
 }
 assert.fail('DOS did not produce an acknowledged pause for '+what+': '+JSON.stringify(adapter.status));
}
async function inspect(address){
 assert.equal(adapter.debugCommand('inspect',address),true);
 return paused(s=>s.address===address,'inspect '+address.toString(16));
}
async function ackWatches(addresses,before){
 assert.equal(adapter.setDebugWatches(addresses),true);
 await paused(x=>Array.isArray(x.watchValues)&&x.watchValues.length===addresses.length&&
  addresses.every((a,j)=>x.watchValues[j].address===a),'watch install');
 const sample=await inspect(addresses[0]);
 assert.equal(sample.pc,before.pc);assert.equal(sample.cs,before.cs);
 return sample;
}
// Stop at the DOS COM entry, run to 0106 with one breakpoint, then drop every breakpoint.
async function reachCall(program){
 await adapter.start({program,debug:true});
 const entry=await paused(s=>s.reason==='entry','entry');
 assert.equal(entry.pc,0x100);assert.ok(entry.cs>0);
 assert.equal(adapter.setDebugBreakpoints([0x106]),true);
 assert.equal(adapter.debugCommand('resume'),true);
 const at=await paused(s=>s.reason==='breakpoint'&&s.pc===0x106,'breakpoint 0106');
 assert.equal(at.cs,entry.cs);assert.equal(at.ss,entry.cs,'SS not set by pop ss');assert.equal(at.sp,0x300);
 assert.equal(at.ds,entry.cs);
 assert.equal(adapter.setDebugBreakpoints([]),true,'extra breakpoints not removed');
 return {entry,at};
}
// Native-stepper results observed from the real Worker: over completes with advancedResult 1, out with 2, both with
// nativeReason 7. An untracked stack change is accepted, then stops with nativeReason 8 and advancedResult 3.
const DONE_OVER={nativeReason:7,advancedResult:1},DONE_OUT={nativeReason:7,advancedResult:2};
const UNTRACKED={nativeReason:8,advancedResult:3};
function assertResult(s,want,what){
 assert.equal(s.nativeReason,want.nativeReason,what+' nativeReason: '+JSON.stringify(s));
 assert.equal(typeof s.advancedResult,'number',what+' advancedResult is not a number');
 assert.equal(s.advancedResult,want.advancedResult,what+' advancedResult');
}
const untracked=s=>s.nativeReason===8&&s.advancedResult===3;
// Native patch stop: before MOV SS (0123, SS=CS), just after it (0125, SS=CS+1), or after the RET popped from the
// substituted stack (0109, SS=CS+1). SS is substituted only if the MOV SS ran.
function assertSsStop(s,entry,what){
 assertResult(s,UNTRACKED,what);
 assert.equal(s.cs,entry.cs);
 const sub=(entry.cs+1)&0xffff;
 if(s.pc===0x123)assert.equal(s.ss,entry.cs,what+' stopped before mov ss but SS changed');
 else if(s.pc===0x125||s.pc===0x109)assert.equal(s.ss,sub,what+' stopped after mov ss but SS is not CS+1');
 else assert.fail(what+' stopped at unexpected pc '+s.pc.toString(16));
 assert.equal(s.pc===0x109&&s.ss===entry.cs&&s.sp===0x300,false,what+' looks like a completed return');
}

try{
 // ---------- Positive: over, with an old watch kept ----------
 {
  const {entry,at}=await reachCall(positiveProgram);
  const armed=await ackWatches([0x200],at);
  assert.deepEqual(armed.watchValues,[{address:0x200,value:0x00}]);
  assert.equal(adapter.debugCommand('over'),true);
  const done=await paused(s=>s.pc===0x109&&s.nativeReason===7,'over completion');
  assertResult(done,DONE_OVER,'over');
  assert.equal(done.cs,entry.cs);assert.equal(done.ss,entry.cs,'SS changed across over');
  assert.equal(done.sp,0x300);
  assert.equal(done.ds,(entry.cs+1)&0xffff,'DS did not change inside the callee');
  assert.ok(done.advancedFrames!==undefined);
  assert.deepEqual(done.watchHits??[],[],'Old watch fired without a write');
  const m=await inspect(0x200);
  assert.equal(m.memory[0],0x00,'Marker ran past the call');
  assert.equal(m.ds,(entry.cs+1)&0xffff);assert.equal(m.pc,0x109);assert.equal(m.sp,0x300);
  assert.deepEqual(m.watchValues,[{address:0x200,value:0x00}]);
  say('DOS step: over call 0106 returned to 0109 SP 0300 SS=CS DS=CS+1, marker 00, watch intact.');
  await adapter.stop();
 }

 // ---------- Positive: step, then out ----------
 {
  const {entry}=await reachCall(positiveProgram);
  assert.equal(adapter.debugCommand('step'),true);
  const inside=await paused(s=>s.pc===0x120,'step into call');
  assert.equal(inside.canStepOut,true,'canStepOut not true after step');
  assert.equal(adapter.status.debug.canStepOut,true);
  assert.equal(inside.cs,entry.cs);assert.equal(inside.ss,entry.cs);assert.equal(inside.sp,0x2FE);
  assert.equal(inside.ds,entry.cs,'DS changed before the callee ran');
  const ret=await inspect(0x2FE);
  assert.equal(ret.memory[0],0x09);assert.equal(ret.memory[1],0x01);assert.equal(ret.pc,0x120);
  assert.equal(adapter.debugCommand('out'),true);
  const done=await paused(s=>s.pc===0x109&&s.nativeReason===7,'out completion');
  assertResult(done,DONE_OUT,'out');
  assert.equal(done.cs,entry.cs);assert.equal(done.ss,entry.cs);assert.equal(done.sp,0x300);
  assert.equal(done.ds,(entry.cs+1)&0xffff);
  assert.ok(done.advancedFrames!==undefined);
  const m=await inspect(0x200);assert.equal(m.memory[0],0x00);
  say('DOS step: step to 0120 SP 02FE (canStepOut), out returned to 0109 SP 0300, marker 00.');
  await adapter.stop();
 }

 // ---------- Regression: refused over at a non-call keeps the completed over stop ----------
 {
  const {entry}=await reachCall(positiveProgram);
  assert.equal(adapter.debugCommand('over'),true);
  const done=await paused(s=>s.pc===0x109&&s.nativeReason===7,'over completion before refusal');
  assertResult(done,DONE_OVER,'over before refusal');
  assert.equal(adapter.status.debugRefused,'','refusal text present before the refused request');
  // 0109 is inc byte cs:[0200], not a call. The adapter accepts the request and the Worker refuses it asynchronously.
  assert.equal(adapter.debugCommand('over'),true,'over at a non-call was not accepted for the native refusal');
  let refused=null;
  for(let i=0;i<2500&&!refused;i++){
   const s=adapter.status;if(s.state==='error')throw Error(s.error);
   if(s.debugRefused!==''&&s.state==='paused'&&!s.debugBusy&&s.debug)refused=s;else await sleep(12);
  }
  assert.ok(refused,'status.debugRefused was not published: '+JSON.stringify(adapter.status));
  assert.equal(typeof refused.debugRefused,'string');
  const same=refused.debug;
  for(const name of ['pc','cs','ss','sp','ds','count','nativeReason','advancedResult','reason'])assert.equal(same[name],done[name],'refused over changed '+name);
  assert.equal(same.pc,0x109);assert.equal(same.cs,entry.cs);assert.equal(same.sp,0x300);
  assert.equal(same.nativeReason,7,'refusal lost nativeReason 7');
  assert.ok(same.advancedResult===1||same.advancedResult===2,'refusal lost the advanced result: '+same.advancedResult);
  const m=await inspect(0x200);
  assert.equal(m.nativeReason,7,'inspect after refusal lost nativeReason 7');
  assert.ok(m.advancedResult===1||m.advancedResult===2,'inspect after refusal lost the advanced result: '+m.advancedResult);
  assert.equal(m.pc,0x109);assert.equal(m.sp,0x300);assert.equal(m.memory[0],0x00,'Marker ran after refused over');
  say('DOS step: over at non-call 0109 refused asynchronously, native 7 result '+m.advancedResult+' kept through inspect, marker 00.');
  await adapter.stop();
 }

 // ---------- Regression: breakpoint at the return address wins over a completed over ----------
 {
  const {entry}=await reachCall(positiveProgram);
  assert.equal(adapter.setDebugBreakpoints([0x109]),true);
  assert.equal(adapter.debugCommand('over'),true);
  const hit=await paused(s=>s.pc===0x109&&s.reason==='breakpoint','over onto breakpoint 0109');
  assert.equal(hit.nativeReason,4,'breakpoint stop is not native 4: '+JSON.stringify(hit));
  assert.equal(hit.advancedResult,1,'breakpoint coincident with over lost result 1');
  assert.equal(hit.cs,entry.cs);assert.equal(hit.ss,entry.cs);assert.equal(hit.sp,0x300);
  const m=await inspect(0x200);
  assert.equal(m.reason,'breakpoint','inspect refresh changed the breakpoint reason');
  assert.equal(m.nativeReason,4);assert.equal(m.advancedResult,1);
  assert.equal(m.pc,hit.pc);assert.equal(m.sp,hit.sp);assert.equal(m.ss,hit.ss);assert.equal(m.cs,hit.cs);
  assert.equal(m.memory[0],0x00,'Marker ran past the breakpoint');
  // A supported ordinary checkpoint keeps the breakpoint but not the advanced result on the restored Worker.
  if(adapter.status.playStateSupported===true){
   const handle=await adapter.capturePlayState();
   assert.equal(await adapter.restorePlayState(handle),true);
   const r=adapter.status;
   assert.equal(r.state,'paused');assert.equal(r.debugBusy,false);
   assert.equal(r.debug.reason,'breakpoint','restored stop is not a breakpoint');
   assert.equal(r.debug.nativeReason,4);
   assert.equal(r.debug.advancedResult,0,'restored Worker kept the advanced result');
   assert.equal(r.debug.pc,hit.pc);assert.equal(r.debug.sp,hit.sp);assert.equal(r.debug.ss,hit.ss);assert.equal(r.debug.cs,hit.cs);
   say('DOS step: over onto breakpoint 0109 kept native 4 result 1, checkpoint restored as breakpoint with result 0.');
  }else say('DOS step: over onto breakpoint 0109 kept native 4 result 1 (play-state capture unavailable in this fixture).');
  await adapter.stop();
 }

 // ---------- Negative: mov ss,ax substitutes the stack, over ----------
 {
  const {entry}=await reachCall(negativeProgram);
  assert.equal(adapter.debugCommand('over'),true,'negative over not accepted');
  const s=await paused(untracked,'negative over');
  assertSsStop(s,entry,'negative over');
  say('DOS step: negative over (mov ss,ax) accepted, native 8 result 3 at '+s.pc.toString(16)+' SS='+s.ss.toString(16)+', no completion.');
  await adapter.stop();
 }

 // ---------- Negative: step, then out through the counterfeit return ----------
 {
  const {entry}=await reachCall(negativeProgram);
  assert.equal(adapter.debugCommand('step'),true);
  const inside=await paused(s=>s.pc===0x120,'negative step');
  assert.equal(inside.canStepOut,true,'canStepOut not true after step');
  assert.equal(inside.ss,entry.cs);assert.equal(inside.sp,0x2FE);
  assert.equal(adapter.debugCommand('out'),true,'negative out not accepted');
  const s=await paused(untracked,'negative out');
  assertSsStop(s,entry,'negative out');
  say('DOS step: negative out (mov ss,ax) accepted, native 8 result 3 at '+s.pc.toString(16)+' SS='+s.ss.toString(16)+', no completion.');
  await adapter.stop();
 }

 // ---------- Negative: pop ax then jmp 0109 at 0120, over and out ----------
 for(const action of ['over','out']){
  const {entry}=await reachCall(popJmpProgram);
  if(action==='out'){
   assert.equal(adapter.debugCommand('step'),true);
   const inside=await paused(s=>s.pc===0x120,'pop/jmp step');
   assert.equal(inside.canStepOut,true,'canStepOut not true after step');
   assert.equal(inside.sp,0x2FE);
  }
  assert.equal(adapter.debugCommand(action),true,'pop/jmp '+action+' not accepted');
  const s=await paused(untracked,'pop/jmp '+action);
  assertResult(s,UNTRACKED,'pop/jmp '+action);
  assert.equal(s.cs,entry.cs);assert.equal(s.ss,entry.cs);
  say('DOS step: negative '+action+' (pop ax; jmp 0109) accepted, native 8 result 3, no completion.');
  await adapter.stop();
 }
 say('runner output lines: '+(outputLines+1));
}finally{await adapter.dispose();}
