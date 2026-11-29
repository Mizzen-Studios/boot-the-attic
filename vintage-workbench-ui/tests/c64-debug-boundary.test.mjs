// C64 debug clock: instruction-boundary and frame-accounting checks.
//
// [MOCK ABI] tests drive the real createC64DebugClock() against a deterministic
// JavaScript stand-in for the Wasm debug ABI. The stand-in is a hand port of the
// loop in native/c64/c64-debug-ticks.h (c64dbg_advance) over a tiny fake CPU. It is
// NOT the C64 core, NOT the header compiled, and NOT a hardware-timing claim.
// Results prove the JS clock's handling of the ABI contract, nothing about the chips.
// Initialized-core Wasm checks are done in separate QA, not here.
import test from 'node:test';
import assert from 'node:assert/strict';
import {createC64DebugClock} from '../src/emulators/c64-debug-clock.mjs';

const FRAME=63*312;
const PRELUDE=0x07fd, LOOP=0x0800, AFTER_STORE=0x0802, AFTER_INX=0x0803, WATCHED=0x10;
const CYCLES={0xea:2,0xe8:2,0x85:3,0x86:3,0x4c:3};
const STA_ZP=0x85, STX_ZP=0x86;

/**
 * Fake CPU + hand-ported c64dbg_advance. Program (period 8 ticks, 3 NOP prelude = 6 ticks):
 *   07FD NOP NOP NOP
 *   0800 STA/STX $10   (3 ticks, memory written on the last tick)
 *   0802 INX           (2)
 *   0803 JMP $0800     (3)
 * With the 6-tick prelude, tick FRAME lands 2 ticks into a store: mid-opcode, 1 tick left.
 * @param {number} store STA_ZP (writes A, constant 0) or STX_ZP (writes the changing X)
 */
function createMock(store){
 const memory=new WebAssembly.Memory({initial:1});
 const POINTS=0x100, RAW=0x200;
 const pointers=new Uint16Array(memory.buffer,POINTS,32);
 const raw=new Uint32Array(memory.buffer,RAW,10);
 const mem=new Uint8Array(65536);
 mem.set([0xea,0xea,0xea],PRELUDE);
 mem.set([store,WATCHED,0xe8,0x4c,0x00,0x08],LOOP);
 const m={pc:PRELUDE,cur:null,a:0,x:0,y:0,sp:0xfd,flags:0x24,ticks:0};
 const log=[];
 let keyboardFrames=0,audioBegins=0;
 function tick(){
  if(!m.cur){
   const op=mem[m.pc];
   if(!CYCLES[op])throw new Error(`mock: unsupported opcode ${op}`);
   m.cur={op,left:CYCLES[op],pc:m.pc};
  }
  m.cur.left--;m.ticks++;
  if(m.cur.left)return;
  const {op,pc}=m.cur;
  if(op===0xea)m.pc=pc+1;
  else if(op===0xe8){m.x=(m.x+1)&255;m.pc=pc+1;}
  else if(op===STA_ZP){mem[mem[pc+1]]=m.a;m.pc=pc+2;}
  else if(op===STX_ZP){mem[mem[pc+1]]=m.x;m.pc=pc+2;}
  else if(op===0x4c)m.pc=mem[pc+1]|(mem[pc+2]<<8);
  m.cur=null;
 }
 // Port of c64dbg_advance. mode: 0 run, 1 skip entry breakpoint, 2 single step, 3 align.
 function advance(budget,count,mode){
  const entry={budget,count,mode,start:m.ticks};
  log.push(entry);
  if(budget>FRAME*2||count>32||!Number.isInteger(mode)||mode<0||mode>3)return 0;
  let skipEntry=mode===1;const single=mode===2,align=mode===3;
  let ticks=0,retired=0,reason=0,issued=false;
  scan:while(true){
   const eligible=m.cur===null;
   if(eligible){
    if(align){reason=1;break;}
    if(issued){retired++;issued=false;if(single){reason=2;break;}}
    if(!skipEntry){
     for(let i=0;i<count;i++)if(pointers[i]===m.pc){reason=1;break scan;}
    }
   }
   if(ticks===budget)break;
   if(eligible){issued=true;skipEntry=false;}
   tick();ticks++;
  }
  const atBoundary=m.cur===null;
  raw.set([ticks,reason,atBoundary?1:0,atBoundary?m.pc:(m.cur.pc+1)&0xffff,m.a,m.x,m.y,m.sp,m.flags,retired]);
  entry.ticks=ticks;entry.reason=reason;entry.retired=retired;entry.after10=mem[WATCHED];
  return 1;
 }
 const exports={
  memory,
  debug_abi:()=>1,
  debug_points_ptr:()=>POINTS,
  debug_state_ptr:()=>RAW,
  debug_audio_begin:()=>{audioBegins++;},
  debug_keyboard_frame:()=>{keyboardFrames++;},
  debug_advance:advance,
  peek:address=>mem[address&0xffff],
 };
 return {exports,m,mem,log,get keyboardFrames(){return keyboardFrames;},get audioBegins(){return audioBegins;}};
}

/** Frame 1 (plain, no watches) must end mid-opcode: the precondition of every test below. */
function midOpcodeMachine(store){
 const h=createMock(store);
 const clock=createC64DebugClock(h.exports);
 const first=clock.frame([],0);
 assert.deepEqual(first,{sample:null,ended:true});
 assert.equal(h.m.ticks,FRAME);
 assert.ok(h.m.cur,'frame must end mid-opcode');
 assert.equal(h.m.cur.op,store);
 assert.equal(h.m.cur.left,1,'one tick of the store remains');
 assert.equal(clock.frames,1);
 assert.equal(clock.safe,false);
 return {h,clock};
}
const state=h=>JSON.stringify({pc:h.m.pc,cur:h.m.cur,a:h.m.a,x:h.m.x,ticks:h.m.ticks,calls:h.log.length,mem:Array.from(h.mem.subarray(0,0x900))});

test('[MOCK ABI] unarmed frame ends mid-opcode and the mock matches the header contract',()=>{
 const {h}=midOpcodeMachine(STX_ZP);
 assert.equal(h.keyboardFrames,1);
 assert.deepEqual(h.log.map(c=>c.mode),[0]);
 assert.equal(h.log[0].budget,FRAME);
});

for(const [mode,reason] of [['step','unavailable'],['over','untracked'],['out','untracked']]){
 test(`[MOCK ABI] ${mode} from mid-opcode executes nothing`,()=>{
  const {h,clock}=midOpcodeMachine(STX_ZP);
  const before=state(h),frames=clock.frames,audio=h.audioBegins;
  // Armed watch and a breakpoint on the current pc must not tempt the clock into running.
  const s=clock.command(mode,0,[h.m.cur.pc],[WATCHED],true);
  assert.equal(s.reason,reason);
  assert.equal(s.atInstruction,false);
  assert.equal(clock.safe,false);
  assert.equal(clock.frames,frames);
  assert.equal(h.audioBegins,audio);
  assert.equal(state(h),before,'no tick, no memory write, no ABI call');
  if(mode!=='step'){assert.equal(s.instructions,0);assert.equal(s.framesAdvanced,0);}
  assert.throws(()=>clock.capture(),/safe instruction boundary/);
 });
}

test('[MOCK ABI] pause aligns mid-opcode with one tick, then step retires exactly one instruction',()=>{
 const {h,clock}=midOpcodeMachine(STX_ZP);
 const p=clock.command('pause',0);
 assert.equal(p.reason,'pause');
 assert.equal(p.atInstruction,true);
 assert.equal(p.pc,AFTER_STORE);
 assert.equal(h.m.ticks,FRAME+1);
 assert.equal(clock.safe,true);
 const s=clock.command('step',0);
 assert.equal(s.reason,'step');
 assert.equal(s.pc,AFTER_INX);
 assert.equal(h.m.ticks,FRAME+3);
 assert.equal(h.log.at(-1).retired,1);
});

test('[MOCK ABI] mode 3 alignment runs before the watch baseline',()=>{
 const {h,clock}=midOpcodeMachine(STX_ZP);
 const before10=h.mem[WATCHED];
 const r=clock.frame([],0,[WATCHED],true);
 const align=h.log[1];
 assert.deepEqual([align.mode,align.count,align.ticks,align.reason,align.retired],[3,0,1,1,0]);
 assert.notEqual(align.after10,before10,'precondition: finishing the store changes the watched byte');
 assert.ok(h.log.slice(2).every(c=>c.mode===2),'only single steps follow alignment');
 // The completing store is not reported. The first hit is the next store, measured from the aligned value.
 assert.equal(r.ended,false);
 const hit=r.sample.watchHit;
 assert.equal(r.sample.reason,'watchpoint');
 assert.equal(hit.address,WATCHED);
 assert.equal(hit.before,align.after10);
 assert.equal(hit.value,(align.after10+1)&255);
 assert.equal(hit.pc,LOOP);
 assert.equal(hit.nextPc,AFTER_STORE);
 assert.equal(h.m.ticks,FRAME+1+8);
});

test('[MOCK ABI] completing an already-started opcode invents no watch hit',()=>{
 const {h,clock}=midOpcodeMachine(STA_ZP);
 h.mem[WATCHED]=0xff; // Test poke: the completing store (A=0) would change it if baselined too early.
 const r=clock.frame([],0,[WATCHED],true);
 assert.equal(h.log[1].mode,3);
 assert.equal(h.log[1].after10,0,'the completing store did write');
 assert.deepEqual(r,{sample:null,ended:true},'later stores write the same value: no hit all frame');
});

test('[MOCK ABI] breakpoint at the landed pc is reported, not skipped',()=>{
 const {h,clock}=midOpcodeMachine(STX_ZP);
 const r=clock.frame([AFTER_STORE],0,[0x20],true);
 assert.equal(r.ended,false);
 assert.equal(r.sample.reason,'breakpoint');
 assert.equal(r.sample.pc,AFTER_STORE);
 assert.equal(r.sample.atInstruction,true);
 assert.deepEqual(h.log.slice(1).map(c=>c.mode),[3],'stopped straight after alignment, no step issued');
 assert.equal(h.m.ticks,FRAME+1);
 assert.equal(clock.safe,true);
 // Resuming steps off it once, then stops at it again one loop later (8 ticks).
 const again=clock.frame([AFTER_STORE],0,[0x20],true);
 assert.equal(again.sample.reason,'breakpoint');
 assert.equal(again.sample.pc,AFTER_STORE);
 assert.equal(h.m.ticks,FRAME+1+8);
});

test('[MOCK ABI] breakpoint after the landed pc stops after exactly the steps before it',()=>{
 const {h,clock}=midOpcodeMachine(STX_ZP);
 const r=clock.frame([AFTER_INX],0,[0x20],true);
 assert.equal(r.sample.reason,'breakpoint');
 assert.equal(r.sample.pc,AFTER_INX);
 assert.equal(h.m.ticks,FRAME+1+2);
});

test('[MOCK ABI] frame crossing is counted once and the overshoot carries to the next frame',()=>{
 const {h,clock}=midOpcodeMachine(STA_ZP);
 h.mem[WATCHED]=0xff;
 const r=clock.frame([],0,[WATCHED],true);
 assert.deepEqual(r,{sample:null,ended:true});
 assert.equal(clock.frames,2);
 assert.equal(h.keyboardFrames,2,'keyboard frame applied once per frame, not by alignment');
 // First boundary at or after tick 2*FRAME is 39313 for this program (2*FRAME falls mid-store).
 assert.equal(h.m.ticks,2*FRAME+1);
 assert.equal(h.m.ticks,39313);
 // The 1-tick overshoot shortens the next frame, so frame 3 ends exactly at 3*FRAME.
 assert.deepEqual(clock.frame([],0),{sample:null,ended:true});
 assert.equal(clock.frames,3);
 assert.equal(h.m.ticks,3*FRAME);
 assert.equal(h.keyboardFrames,3);
});
