import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createBrowserGameBoyAdapter} from '../src/emulators/browser-gameboy.js';
import {createGameBoyDebugModule} from '../src/emulators/gameboy-debug-module.mjs';

// Same setup as gameboy-debug-session.test.mjs: real binjgb debug sidecar WASM, no mocks.
const cartridge=(opcodes,patches=[])=>{
 const rom=new Uint8Array(32768);
 rom.set(opcodes,0x100);
 for(const [offset,bytes] of patches)rom.set(bytes,offset);
 let checksum=0;
 for(let i=0x134;i<=0x14c;i++)checksum=(checksum-rom[i]-1)&255;
 rom[0x14d]=checksum;return rom;
};
function setup(){
 let tick;
 const adapter=createBrowserGameBoyAdapter({
  debugFactory:()=>createGameBoyDebugModule({readAsset:readFile}),
  requestFrame(fn){tick=fn;return 1;},cancelFrame(){tick=null;},
  createCanvas:()=>({getContext:()=>({createImageData:(w,h)=>({data:new Uint8ClampedArray(w*h*4)}),putImageData(){}})}),
 });
 return {adapter,frame:time=>tick(time)};
}
const dbg=a=>a.status.debug;
const byte=(a,address)=>a.inspectDebug(address).ram[0];
function runToBreakpoint(adapter,frame,pc){
 assert.equal(adapter.setDebugBreakpoints([pc]),true);
 adapter.pause(false);frame(16);
 assert.equal(adapter.status.state,'paused');
 assert.equal(dbg(adapter).reason,'breakpoint');assert.equal(dbg(adapter).pc,pc);
 assert.equal(adapter.setDebugBreakpoints([]),true);
}

// Exact synthetic IRQ fixture:
// 0100: JP 0150
// 0040: CALL 0170; RETI           (VBlank vector)
// 0150: DI; LD SP,CFF0; LD A,1; LD (FFFF),A; LDH (0F),A; EI; CALL 0170 (015C); JR -2 (015F)
// 0170: LD HL,C100; INC (HL); RET
const irqRom=()=>cartridge([0xc3,0x50,0x01],[
 [0x40,[0xcd,0x70,0x01,0xd9]],
 [0x150,[0xf3,0x31,0xf0,0xcf,0x3e,0x01,0xea,0xff,0xff,0xe0,0x0f,0xfb,0xcd,0x70,0x01,0x18,0xfe]],
 [0x170,[0x21,0x00,0xc1,0x34,0xc9]],
]);

test('IRQ fixture: Step Over the CALL at 015C reaches 015F with SP CFF0 and runs the helper twice',async t=>{
 const {adapter,frame}=setup();
 try{
  await adapter.start({program:irqRom(),debug:true});
  runToBreakpoint(adapter,frame,0x15c);
  assert.equal(dbg(adapter).sp,0xcff0);
  const before=byte(adapter,0xc100);
  const ok=adapter.debugCommand('over');
  const d=dbg(adapter);
  t.diagnostic?.(`over from 015C: ok=${ok} reason=${d.reason} pc=${d.pc.toString(16)} sp=${d.sp.toString(16)} refused=${adapter.status.debugRefused} c100 delta=${(byte(adapter,0xc100)-before)&255}`);
  assert.equal(ok,true);
  assert.equal(adapter.status.state,'paused');
  assert.equal(adapter.status.debugRefused,undefined);
  assert.equal(d.reason,'over');assert.equal(d.pc,0x15f);assert.equal(d.sp,0xcff0);
  // One helper call from the ISR (vector 0040) and one from the interrupted main-line CALL.
  assert.equal((byte(adapter,0xc100)-before)&255,2);
 }finally{await adapter.stop();}
});

test('IRQ fixture: Step Into the CALL at 015C then tracked Step Out returns to 015F/CFF0 (not via RETI)',async t=>{
 const {adapter,frame}=setup();
 try{
  await adapter.start({program:irqRom(),debug:true});
  runToBreakpoint(adapter,frame,0x15c);
  const before=byte(adapter,0xc100);
  assert.equal(adapter.debugCommand('step'),true);
  let d=dbg(adapter);
  t.diagnostic?.(`step into from 015C: reason=${d.reason} pc=${d.pc.toString(16)} sp=${d.sp.toString(16)}`);
  assert.equal(d.reason,'step');assert.equal(d.pc,0x170);assert.equal(d.sp,0xcfee);
  const ok=adapter.debugCommand('out');
  d=dbg(adapter);
  t.diagnostic?.(`out: ok=${ok} reason=${d.reason} pc=${d.pc.toString(16)} sp=${d.sp.toString(16)} refused=${adapter.status.debugRefused}`);
  assert.equal(ok,true);
  assert.equal(adapter.status.debugRefused,undefined);
  assert.equal(d.reason,'out');assert.equal(d.pc,0x15f);assert.equal(d.sp,0xcff0);
  // One helper call from the ISR and one from the main-line CALL.
  assert.equal((byte(adapter,0xc100)-before)&255,2);
 }finally{await adapter.stop();}
});

test('IRQ fixture: Step Into the same helper under the ISR, Step Out stops at 0043 with SP CFEC, before RETI',async()=>{
 const {adapter,frame}=setup();
 try{
  await adapter.start({program:irqRom(),debug:true});
  runToBreakpoint(adapter,frame,0x40);
  let d=dbg(adapter);
  assert.equal(d.sp,0xcfec);assert.equal(d.fetchBytes[0],0xcd);
  const before=byte(adapter,0xc100);
  assert.equal(adapter.debugCommand('step'),true);
  d=dbg(adapter);
  assert.equal(d.reason,'step');assert.equal(d.pc,0x170);assert.equal(d.sp,0xcfea);
  assert.equal(adapter.debugCommand('out'),true);
  d=dbg(adapter);
  assert.equal(d.reason,'out');assert.equal(d.pc,0x43);assert.equal(d.sp,0xcfec);
  assert.equal(d.fetchBytes[0],0xd9,'stopped on the RETI, which has not executed');
  assert.equal((byte(adapter,0xc100)-before)&255,1);
 }finally{await adapter.stop();}
});

// Non-IRQ ROM: LD SP,CFF0; DI; CALL 0110 (0104); LD A,7 (0107); JR -2 (0109)
// 0110: LD HL,C100; INC (HL); INC (HL); RET
const callRom=()=>cartridge([0x31,0xf0,0xcf,0xf3,0xcd,0x10,0x01,0x3e,0x07,0x18,0xfe],[
 [0x110,[0x21,0x00,0xc1,0x34,0x34,0xc9]],
]);
async function atCall(){
 const env=setup();
 await env.adapter.start({program:callRom(),debug:true});
 env.adapter.debugCommand('step');env.adapter.debugCommand('step');
 assert.equal(dbg(env.adapter).pc,0x104);assert.equal(dbg(env.adapter).sp,0xcff0);
 return env;
}
test('non-IRQ: Step Over runs the whole call and lands after it',async()=>{
 const {adapter}=await atCall();
 try{
  const before=byte(adapter,0xc100);
  assert.equal(adapter.debugCommand('over'),true);
  const d=dbg(adapter);
  assert.equal(d.reason,'over');assert.equal(d.pc,0x107);assert.equal(d.sp,0xcff0);
  assert.equal((byte(adapter,0xc100)-before)&255,2);
 }finally{await adapter.stop();}
});
test('non-IRQ: Step Into enters the callee and Step Out returns to the caller with the pre-call SP',async()=>{
 const {adapter}=await atCall();
 try{
  const before=byte(adapter,0xc100);
  assert.equal(adapter.debugCommand('step'),true);
  let d=dbg(adapter);
  assert.equal(d.reason,'step');assert.equal(d.pc,0x110);assert.equal(d.sp,0xcfee);
  assert.equal(adapter.debugCommand('out'),true);
  d=dbg(adapter);
  assert.equal(d.reason,'out');assert.equal(d.pc,0x107);assert.equal(d.sp,0xcff0);
  assert.equal((byte(adapter,0xc100)-before)&255,2);
 }finally{await adapter.stop();}
});
test('non-IRQ: Step Out without a tracked call frame is refused and leaves the core alone',async()=>{
 const {adapter}=await atCall();
 try{
  assert.equal(adapter.debugCommand('out'),false);
  assert.equal(adapter.status.debugRefused,'no-frame');
  assert.equal(dbg(adapter).pc,0x104);assert.equal(dbg(adapter).sp,0xcff0);
 }finally{await adapter.stop();}
});

// Watch ROM: LD SP,CFF0; DI; LD A,5; LD (C200),A (0106); LD (C200),A (0109, same value);
// LD A,6 (010C); LD (C200),A (010E, changed); JR -2 (0111)
const watchRom=()=>cartridge([0x31,0xf0,0xcf,0xf3,0x3e,0x05,0xea,0x00,0xc2,0xea,0x00,0xc2,0x3e,0x06,0xea,0x00,0xc2,0x18,0xfe]);
test('WRAM watch ignores a same-value write, stops on a changed value, and a restore re-baselines without a false hit',async()=>{
 const {adapter,frame}=setup();
 try{
  await adapter.start({program:watchRom(),debug:true});
  // Baseline is explicit: stop after the first write, so C200 is 5.
  runToBreakpoint(adapter,frame,0x109);
  assert.equal(byte(adapter,0xc200),5);
  assert.equal(adapter.setDebugWatches([0xc200]),true);
  assert.deepEqual(adapter.status.debugWatches,[{address:0xc200,value:5}]);
  // Armed run across the same-value write at 0109 must not stop for the watch.
  runToBreakpoint(adapter,frame,0x10c);
  assert.equal(dbg(adapter).watch,undefined);
  assert.equal(byte(adapter,0xc200),5);
  assert.deepEqual(adapter.status.debugWatches,[{address:0xc200,value:5}]);
  const handle=await adapter.capturePlayState();
  // The changed value stops at the next instruction boundary after the write.
  adapter.pause(false);frame(16);
  assert.equal(adapter.status.state,'paused');
  let d=dbg(adapter);
  assert.equal(d.reason,'watch');assert.equal(d.pc,0x111);
  assert.deepEqual(d.watch,[{address:0xc200,before:5,after:6}]);
  assert.deepEqual(adapter.status.debugWatches,[{address:0xc200,value:6}]);
  // Restore returns to 010C with the baseline re-read from the restored core (5), no hit reported.
  assert.equal(await adapter.restorePlayState(handle),true);
  d=dbg(adapter);
  assert.equal(d.reason,'pause');assert.equal(d.pc,0x10c);assert.equal(d.watch,undefined);
  assert.equal(byte(adapter,0xc200),5);
  assert.deepEqual(adapter.status.debugWatches,[{address:0xc200,value:5}]);
  // The same change fires again from the restored state.
  adapter.pause(false);frame(16);
  d=dbg(adapter);
  assert.equal(d.reason,'watch');assert.deepEqual(d.watch,[{address:0xc200,before:5,after:6}]);
  // With the baseline now 6 and the loop rewriting nothing, further play gives no false hit.
  adapter.pause(false);frame(32);frame(48);
  assert.equal(adapter.status.state,'running');
  adapter.pause(true);
  assert.equal(dbg(adapter).reason,'pause');assert.equal(dbg(adapter).watch,undefined);
  assert.deepEqual(adapter.status.debugWatches,[{address:0xc200,value:6}]);
 }finally{await adapter.stop();}
});
