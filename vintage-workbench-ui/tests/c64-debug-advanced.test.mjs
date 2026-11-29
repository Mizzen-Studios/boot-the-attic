import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createC64Core} from '../src/emulators/c64-core.mjs';
import {compileC64InWorker} from '../src/compilers/c64-compiler-core.mjs';

// Real native WASM only: real ca65/ld65, real C64 debug core, real Open ROMs.
// Every synthetic program starts with SEI so no periodic KERNAL IRQ can enter the
// stack or change RAM while instructions are stepped.
const wasmBinary=Object.fromEntries(await Promise.all(['ca65','ld65'].map(async tool=>[tool,new Uint8Array(await readFile(new URL('../src/vendor/cc65/'+tool+'.wasm',import.meta.url)))])));
const readAsset=async url=>new Uint8Array(await readFile(url));
const MARK=0xc000;

// Builds a program and resolves the address of each exact, unique source line.
const build=async lines=>{
 const source=lines.join('\n');
 const {program,debugInfo}=await compileC64InWorker(source,{wasmBinary});
 const sourceLines=source.split('\n');
 const addr=text=>{
  const matches=sourceLines.map((line,index)=>line===text?index:-1).filter(index=>index!==-1);
  assert.equal(matches.length,1,'source line is unique: '+text);
  const row=debugInfo.locations.find(entry=>entry[1]===matches[0]+1);
  assert.ok(row,'debug location exists for: '+text);
  assert.ok(Number.isInteger(row[0]),'address resolved for: '+text);
  return row[0];
 };
 return {program,entry:debugInfo.locations[0][0],addr};
};
const open=program=>createC64Core(program,{debug:true,readAsset});
const cmd=(core,mode,points=[],watches=[],changes=false,address=MARK)=>core.debugCommand(mode,address,points,watches,changes).debug;
const stepTo=(core,sample,pc,limit=32)=>{
 let current=sample;
 for(let n=0;n<limit;n++){
  if(current.pc===pc)return current;
  current=cmd(core,'step');
 }
 assert.fail('did not reach pc '+pc.toString(16));
};
const c000=core=>core.inspect(MARK,1).ram[0];

// Recursive program. Rec calls itself through one JSR until $c000 reaches 4, so the
// four activations share the same JSR address, the same return address and the same RTS.
// Activation 1 is entered from the outer call.
const recSource=[
 '.segment "CODE"',
 ' sei',
 ' lda #0',
 ' sta $c000',
 ' jsr Rec+0',
 ' ldx #$55',
 'Park:',
 ' jmp Park',
 'Rec:',
 ' inc $c000',
 ' lda $c000',
 ' cmp #4',
 ' beq Unwind',
 ' jsr Rec',
 'Unwind:',
 ' rts',
 ''];
const rec=await build(recSource);
const outerCall=rec.addr(' jsr Rec+0'), after=rec.addr(' ldx #$55'), recStart=rec.addr(' inc $c000');
const recCall=rec.addr(' jsr Rec'), unwind=rec.addr(' rts');
const openRec=()=>open(rec.program);
// Steps from the entry into recursion activation `level` (at its first instruction).
const intoLevel=(core,level)=>{
 let sample=stepTo(core,core.status.debug,outerCall);
 sample=cmd(core,'step');
 for(let n=1;n<level;n++){
  sample=stepTo(core,sample,recCall);
  sample=cmd(core,'step');
 }
 return sample;
};

test('recursive program has distinct JSR, return and RTS addresses',()=>{
 assert.equal(new Set([rec.entry,outerCall,after,recStart,recCall,unwind]).size,6);
 assert.equal(unwind,recCall+3,'recursive return address is the RTS');
});

test('Step Over of the outer call finishes only when all recursive activations returned',async()=>{
 const core=await openRec();
 try{
  assert.equal(core.status.debug.pc,rec.entry);
  const start=stepTo(core,core.status.debug,outerCall);
  assert.equal(start.callDepth,0);
  const over=cmd(core,'over');
  assert.equal(over.reason,'step');
  assert.equal(over.pc,after);
  assert.equal(over.sp,start.sp);
  assert.equal(over.callDepth,0);
  assert.equal(c000(core),4);
  // JSR + 3 activations of 5 + final activation of 4 + 4 RTS.
  assert.equal(over.instructions,24);
 }finally{core.dispose();}
});

test('Step Over of a recursive JSR is not fooled by inner returns to the same PC',async()=>{
 const core=await openRec();
 try{
  const start=stepTo(core,intoLevel(core,1),recCall);
  assert.equal(start.callDepth,1);
  assert.equal(c000(core),1);
  const over=cmd(core,'over');
  assert.equal(over.reason,'step');
  assert.equal(over.pc,unwind);
  // An inner RTS also lands on the same address, but with a deeper stack pointer.
  assert.equal(over.sp,start.sp);
  assert.equal(over.callDepth,1);
  assert.equal(c000(core),4);
  // JSR + activations 2 and 3 of 5 + activation 4 of 4 + 3 RTS. Stopping at the first inner return would give 16.
  assert.equal(over.instructions,18);
  assert.equal(over.canStepOut,true);
 }finally{core.dispose();}
});

test('Step Out stops only at the matched return of the top frame, not at same-address inner returns',async()=>{
 const core=await openRec();
 try{
  let sample=intoLevel(core,2);
  sample=stepTo(core,sample,recCall);
  const spAtCall=sample.sp;
  sample=cmd(core,'step');
  assert.equal(sample.pc,recStart);
  assert.equal(sample.callDepth,3);
  assert.equal(sample.canStepOut,true);
  assert.equal(c000(core),2);

  const first=cmd(core,'out');
  assert.equal(first.reason,'return');
  assert.equal(first.pc,unwind);
  assert.equal(first.sp,spAtCall);
  assert.equal(first.callDepth,2);
  assert.equal(c000(core),4);
  // Activation 3 (5) + activation 4 (4) + RTS of 4 + RTS of 3. The inner RTS also returns to this address.
  assert.equal(first.instructions,11);

  const second=cmd(core,'out');
  assert.equal(second.reason,'return');
  assert.equal(second.pc,unwind);
  assert.equal(second.callDepth,1);
  assert.equal(second.instructions,1);

  const third=cmd(core,'out');
  assert.equal(third.reason,'return');
  assert.equal(third.pc,after);
  assert.equal(third.callDepth,0);
  assert.equal(third.canStepOut,false);
  assert.equal(third.instructions,1);
 }finally{core.dispose();}
});

test('a breakpoint inside the callee preempts Step Over, and a matched return outranks a breakpoint at its own pc',async()=>{
 const core=await openRec();
 try{
  const start=stepTo(core,intoLevel(core,1),recCall);
  const over=cmd(core,'over',[unwind]);
  assert.equal(over.reason,'breakpoint');
  assert.equal(over.pc,unwind);
  assert.equal(c000(core),4);
  assert.ok(over.sp<start.sp,'stopped deep inside the recursion');
  // JSR + activations 2 and 3 of 5 + the four instructions of activation 4 up to the taken BEQ.
  assert.equal(over.instructions,15);
  assert.equal(over.callDepth,4);
  assert.equal(over.canStepOut,true);

  // A breakpoint at the current pc is not reported before the first instruction executes.
  // The matched return is reported as 'return' even though the return address is a breakpoint.
  const out=cmd(core,'out',[unwind]);
  assert.equal(out.reason,'return');
  assert.equal(out.pc,unwind);
  assert.equal(out.instructions,1);
  assert.equal(out.callDepth,3);
 }finally{core.dispose();}
});

test('a breakpoint inside a deeper call preempts Step Out',async()=>{
 const core=await openRec();
 try{
  const start=intoLevel(core,3);
  assert.equal(start.pc,recStart);
  assert.equal(start.callDepth,3);
  const out=cmd(core,'out',[unwind]);
  assert.equal(out.reason,'breakpoint');
  assert.equal(out.pc,unwind);
  assert.ok(out.sp<start.sp);
  assert.equal(out.callDepth,4);
  assert.equal(out.instructions,9);
  assert.equal(c000(core),4);
 }finally{core.dispose();}
});

test('checkpoint restore clears call tracking so Step Out is untracked and fresh calls track again',async()=>{
 const core=await openRec();
 try{
  let sample=intoLevel(core,1);
  assert.equal(sample.pc,recStart);
  assert.equal(sample.callDepth,1);
  assert.equal(sample.canStepOut,true);
  const saved=await core.capturePlayState(MARK);
  // Capture is read-only for tracking.
  assert.equal(cmd(core,'inspect').callDepth,1);

  sample=stepTo(core,sample,recCall);
  const spAtCall=sample.sp;
  sample=cmd(core,'step');
  assert.equal(sample.callDepth,2);
  assert.equal(sample.canStepOut,true);

  const restored=await core.restorePlayState(saved.handle,MARK);
  assert.equal(restored.debug.pc,recStart);
  assert.equal(restored.debug.callDepth,0);
  assert.equal(restored.debug.canStepOut,false);
  assert.equal(c000(core),0);
  assert.equal(cmd(core,'inspect').callDepth,0);

  const out=cmd(core,'out');
  assert.equal(out.reason,'untracked');
  assert.equal(out.instructions,0);
  assert.equal(out.pc,recStart);
  assert.equal(out.callDepth,0);

  // New calls are tracked again from the restored point.
  sample=stepTo(core,out,recCall);
  assert.equal(sample.sp,spAtCall);
  const over=cmd(core,'over');
  assert.equal(over.reason,'step');
  assert.equal(over.pc,unwind);
  assert.equal(over.sp,spAtCall);
  assert.equal(over.callDepth,0);
  assert.equal(over.instructions,18);
  assert.equal(c000(core),4);

  // The outer call predates the restore, so its return cannot be verified.
  const ret=cmd(core,'over');
  assert.equal(ret.reason,'untracked');
  assert.equal(ret.pc,after);
  assert.equal(ret.callDepth,0);
 }finally{core.dispose();}
});

// Watch program. $4010 is rewritten with the same value twice, then changes to 7, is
// rewritten with 7, then changes to 9. $4011 changes but is not watched.
const WATCH=0x4010;
const watchSource=[
 '.segment "CODE"',
 ' sei',
 ' lda #0',
 ' sta $4010',
 ' sta $4011',
 ' ldx #1 ; ready',
 ' lda #0',
 ' sta $4010 ; same value one',
 ' inc $4011 ; unwatched change',
 ' sta $4010 ; same value two',
 ' lda #7',
 ' sta $4010 ; first change',
 ' sta $4010 ; same value after change',
 ' lda #9',
 ' sta $4010 ; second change',
 'Park:',
 ' jmp Park',
 ''];
const watch=await build(watchSource);
const ready=watch.addr(' ldx #1 ; ready');
const firstChange=watch.addr(' sta $4010 ; first change');
const sameAfter=watch.addr(' sta $4010 ; same value after change');
const secondChange=watch.addr(' sta $4010 ; second change');
const parked=watch.addr(' jmp Park');
const toReady=async()=>{
 const core=await open(watch.program);
 const hit=core.frame(1,[ready],WATCH);
 assert.equal(hit.debug.pc,ready);
 assert.equal(hit.debug.reason,'breakpoint');
 return {core,hit};
};

test('a watch stops only on a changed byte while running normally, never on same-value writes',async()=>{
 const {core,hit}=await toReady();
 try{
  assert.deepEqual(core.inspect(WATCH,2).ram,Uint8Array.from([0,0]));
  const stop=core.frame(1,[],WATCH,[WATCH],true);
  assert.equal(stop.debug.reason,'watchpoint');
  // The two same-value writes and the unwatched change before it did not stop execution.
  assert.deepEqual(stop.debug.watchHit,{address:WATCH,before:0,value:7,pc:firstChange,nextPc:sameAfter});
  assert.equal(stop.debug.pc,sameAfter);
  assert.equal(stop.debug.bytes[0],7);
  assert.equal(stop.debug.bytes[1],1);
  assert.deepEqual(stop.debug.watches,[{address:WATCH,value:7}]);

  // The baseline is the value at the start of the next call, so the same-value write is skipped.
  const next=core.frame(1,[],WATCH,[WATCH],true);
  assert.equal(next.debug.reason,'watchpoint');
  assert.deepEqual(next.debug.watchHit,{address:WATCH,before:7,value:9,pc:secondChange,nextPc:parked});

  // With no further changes a whole frame completes without a stop.
  const idle=core.frame(1,[],WATCH,[WATCH],true);
  assert.equal(idle.debug,undefined);
  assert.equal(idle.frames,next.frames+1);
  assert.equal(core.inspect(WATCH,1).ram[0],9);
 }finally{core.dispose();}
});

test('the same writes do not stop a run when value-change watches are not armed',async()=>{
 const {core}=await toReady();
 try{
  const unarmed=core.frame(1,[],WATCH,[WATCH],false);
  assert.equal(unarmed.debug,undefined);
  assert.equal(core.inspect(WATCH,1).ram[0],9);
 }finally{core.dispose();}
});

test('checkpoint restore retakes the watch baseline from the restored RAM',async()=>{
 const {core}=await toReady();
 try{
  const saved=await core.capturePlayState(WATCH);
  assert.equal(saved.debug.pc,ready);
  const expected=core.frame(1,[],WATCH,[WATCH],true);
  assert.equal(expected.debug.watchHit.before,0);
  assert.equal(expected.debug.watchHit.value,7);
  assert.equal(core.inspect(WATCH,1).ram[0],7);

  for(let n=0;n<2;n++){
   const restored=await core.restorePlayState(saved.handle,WATCH);
   assert.equal(restored.debug.pc,ready);
   assert.equal(core.inspect(WATCH,1).ram[0],0,'RAM returned to the checkpoint');
   const again=core.frame(1,[],WATCH,[WATCH],true);
   // A stale baseline of 7 would skip this change and stop at the later write of 9.
   assert.equal(again.debug.watchHit.before,0);
   assert.equal(again.debug.watchHit.value,7);
   assert.equal(again.debug.pc,sameAfter);
   assert.deepEqual(again.debug,expected.debug);
   assert.equal(again.frames,expected.frames);
  }

  // The same applies to a single watched step after restore.
  await core.restorePlayState(saved.handle,WATCH);
  let sample=cmd(core,'step',[],[WATCH],true,WATCH);
  while(sample.reason==='step'&&sample.pc!==sameAfter)sample=cmd(core,'step',[],[WATCH],true,WATCH);
  assert.equal(sample.reason,'watchpoint');
  assert.equal(sample.watchHit.before,0);
  assert.equal(sample.watchHit.value,7);
 }finally{core.dispose();}
});
