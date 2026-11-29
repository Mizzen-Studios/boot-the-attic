import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createBrowserGameBoyAdapter} from '../src/emulators/browser-gameboy.js';
import {createGameBoyDebugModule} from '../src/emulators/gameboy-debug-module.mjs';

const cartridge=opcodes=>{
 const rom=new Uint8Array(32768);
 rom.set(opcodes,0x100);let checksum=0;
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
test('real Game Boy Wasm steps the current opcode, including a same-PC branch, and resumes to a breakpoint',async()=>{
 const {adapter,frame}=setup();
 try{
  // DI; LD A,5; LD ($C000),A; INC A; JR -2.
  await adapter.start({program:cartridge([0xf3,0x3e,5,0xea,0,0xc0,0x3c,0x18,0xfe]),debug:true});
  assert.equal(adapter.status.debug.pc,0x100);
  assert.equal(adapter.setDebugBreakpoints([0x106]),true);
  adapter.debugCommand('step');assert.equal(adapter.status.debug.pc,0x101);
  adapter.debugCommand('step');assert.equal(adapter.status.debug.a,5);
  adapter.pause(false);frame(16);
  assert.equal(adapter.status.debug.reason,'breakpoint');assert.equal(adapter.status.debug.pc,0x106);
  assert.equal(adapter.status.debug.ram[0],5);assert.equal(adapter.status.debug.a,5);
  adapter.debugCommand('step');assert.equal(adapter.status.debug.pc,0x107);assert.equal(adapter.status.debug.a,6);
  for(let n=0;n<3;n++){adapter.debugCommand('step');assert.equal(adapter.status.debug.reason,'step');assert.equal(adapter.status.debug.pc,0x107);}
 }finally{await adapter.stop();}
});
test('HALT can retire but idle time is not reported as a retired opcode',async()=>{
 const {adapter}=setup();
 try{
  await adapter.start({program:cartridge([0xf3,0x76,0x3c]),debug:true});
  adapter.debugCommand('step');adapter.debugCommand('step');
  assert.equal(adapter.status.debug.pc,0x102);assert.equal(adapter.status.debug.reason,'step');
  const before=adapter.status.debug.a;
  adapter.debugCommand('step');
  assert.equal(adapter.status.debug.reason,'halted');assert.equal(adapter.status.debug.pc,0x102);assert.equal(adapter.status.debug.a,before);
 }finally{await adapter.stop();}
});
test('the sidecar matches the original binjgb frames and CPU for the same ROM and tick budget',async()=>{
 const vm=await import('node:vm');
 const vendor=name=>new URL('../src/vendor/binjgb/'+name,import.meta.url);
 const context=vm.createContext({console,WebAssembly,Uint8Array,Int8Array,Uint16Array,Int16Array,Uint32Array,Int32Array,
   Float32Array,Float64Array,ArrayBuffer,TextDecoder,TextEncoder,setTimeout,clearTimeout,performance,URL});
 vm.runInContext(await readFile(vendor('binjgb.js'),'utf8'),context);
 const pinned=await context.Binjgb({wasmBinary:await readFile(vendor('binjgb.wasm'))});
 const sidecar=await createGameBoyDebugModule({readAsset:readFile});
 const program=cartridge([0xf3,0x3e,0x91,0xe0,0x40,0x3e,0xe4,0xe0,0x47,0x3c,0xea,0,0xc0,0x18,0xfa]);
 const handles=[pinned,sidecar].map(m=>{
  const rom=m._malloc(program.length);m.HEAPU8.set(program,rom);
  const em=m._emulator_new_simple(rom,program.length,48000,4096,2);
  assert.ok(em);
  m._emulator_set_builtin_palette(em,79);
  return {m,rom,em};
 });
 const data=({m,em},target)=>{
  let count=0;
  for(let i=0;i<24;i++){
   const event=m._emulator_run_until_f64(em,target);
   if(event&1)count++;
   if(event&4){
    const ptr=m._get_frame_buffer_ptr(em);
    return {count,pc:m._emulator_get_PC(em),a:m._emulator_get_A(em),ticks:m._emulator_get_ticks_f64(em),
     ram:m._emulator_read_mem(em,0xc000),pixels:Buffer.from(m.HEAPU8.subarray(ptr,ptr+160*144*4))};
   }
  }
  throw Error('frame budget exhausted');
 };
 try{
  for(let frame=1;frame<=4;frame++)assert.deepEqual(data(handles[0],frame*70224),data(handles[1],frame*70224));
 }finally{for(const {m,em,rom}of handles){m._emulator_delete(em);m._free(rom);}}
});

// --- Binary debugger checkpoints (real WASM, no mocks) ---
// The shared capturePlayState/restorePlayState API delegates to the ABI v2 debug
// checkpoint when the session is a paused debug session.
function setupShown(extra={}){
 let tick;const shown={data:null};
 const adapter=createBrowserGameBoyAdapter({
  debugFactory:()=>createGameBoyDebugModule({readAsset:readFile}),
  requestFrame(fn){tick=fn;return 1;},cancelFrame(){tick=null;},
  createCanvas:()=>({getContext:()=>({createImageData:(w,h)=>({data:new Uint8ClampedArray(w*h*4)}),
   putImageData(image){shown.data=Uint8ClampedArray.from(image.data);}})}),
  ...extra,
 });
 return {adapter,shown,frame:time=>tick(time)};
}
async function pinnedFactory(){
 const vm=await import('node:vm');
 const vendor=name=>new URL('../src/vendor/binjgb/'+name,import.meta.url);
 const context=vm.createContext({console,WebAssembly,Uint8Array,Int8Array,Uint16Array,Int16Array,Uint32Array,Int32Array,
   Float32Array,Float64Array,ArrayBuffer,TextDecoder,TextEncoder,setTimeout,clearTimeout,performance,URL});
 vm.runInContext(await readFile(vendor('binjgb.js'),'utf8'),context);
 const wasmBinary=await readFile(vendor('binjgb.wasm'));
 return ()=>context.Binjgb({wasmBinary});
}
test('debugger checkpoint restores exact PC/RAM/frame, repeats breakpoints, and keeps only the latest slot',async()=>{
 const {adapter,shown,frame}=setupShown();
 try{
  // DI; LD A,0; loop: INC A; LD ($C000),A; JR loop.  Breakpoint 0x107 is the JR.
  const program=cartridge([0xf3,0x3e,0x00,0x3c,0xea,0,0xc0,0x18,0xfa]);
  await adapter.start({program,debug:true});
  assert.equal(adapter.status.debugCheckpointSupported,true,'debug sidecar must be ABI v2');
  assert.equal(adapter.setDebugBreakpoints([0x107]),true);
  const hit=(a,pc=0x107)=>{
   assert.equal(adapter.status.state,'paused');assert.equal(adapter.status.debug.reason,'breakpoint');
   assert.equal(adapter.status.debug.pc,pc);assert.equal(adapter.status.debug.a,a);
  };
  const resume=()=>{adapter.pause(false);frame(16);};
  adapter.pause(false);
  await assert.rejects(adapter.capturePlayState(),/paused/);
  frame(16);hit(1);assert.equal(adapter.status.debug.ram[0],1);
  const h1=await adapter.capturePlayState();
  assert.ok(Object.isFrozen(h1));
  const frames1=adapter.status.frames,shown1=Uint8ClampedArray.from(shown.data);
  resume();hit(2);resume();hit(3);assert.equal(adapter.status.debug.ram[0],3);
  // Breakpoints are the current definitions, not the ones inside the checkpoint.
  assert.equal(adapter.setDebugBreakpoints([0x103]),true);
  assert.equal(await adapter.restorePlayState(h1),true);
  assert.equal(adapter.status.state,'paused');assert.equal(adapter.status.debug.reason,'pause');
  assert.equal(adapter.status.debug.pc,0x107);assert.equal(adapter.status.debug.a,1);
  assert.equal(adapter.status.debug.ram[0],1);assert.equal(adapter.status.frames,frames1);
  assert.deepEqual(Array.from(adapter.status.debug.fetchBytes.slice(0,2)),[0x18,0xfa]);
  assert.deepEqual(shown.data,shown1);
  resume();hit(1,0x103);
  assert.equal(adapter.setDebugBreakpoints([0x107]),true);
  resume();hit(2);resume();hit(3);assert.equal(adapter.status.debug.ram[0],3);
  // Only the newest handle is valid; failed restores leave the live core untouched.
  const h2=await adapter.capturePlayState();
  await assert.rejects(adapter.restorePlayState(h1),/not the latest/);
  await assert.rejects(adapter.restorePlayState(Object.freeze(Object.create(null))),/does not belong/);
  await assert.rejects(adapter.restorePlayState({}),/does not belong/);
  await assert.rejects(adapter.restorePlayState(null),/does not belong/);
  hit(3);
  resume();hit(4);
  assert.equal(await adapter.restorePlayState(h2),true);
  assert.equal(adapter.status.debug.a,3);assert.equal(adapter.status.debug.ram[0],3);
  assert.equal(await adapter.restorePlayState(h2),true);
  // A handle dies with its run, including a new run of the same ROM.
  await adapter.start({program,debug:true});
  await assert.rejects(adapter.restorePlayState(h2),/does not belong/);
  await adapter.stop();
  await assert.rejects(adapter.restorePlayState(h2),/does not belong/);
 }finally{await adapter.stop();}
});
test('normal-play snapshots through the public API are unchanged and ignore debug checkpoints',async()=>{
 const factory=await pinnedFactory();
 const {adapter,shown,frame}=setupShown({runtimeFactory:()=>factory()});
 let clock=0;const advance=n=>{for(let i=0;i<n;i++)frame(clock+=17);};
 try{
  await adapter.start({program:cartridge([0xf3,0x3e,0x91,0xe0,0x40,0x3e,0xe4,0xe0,0x47,0x3c,0xea,0,0xc0,0x18,0xfa])});
  assert.equal(adapter.status.debugSupported,undefined);assert.equal(adapter.status.debugCheckpointSupported,undefined);
  assert.equal(adapter.status.playStateSupported,true);
  for(let i=0;i<12&&adapter.status.frames<2;i++)advance(1);
  assert.ok(adapter.status.frames>=2);
  await assert.rejects(adapter.capturePlayState(),/paused/);
  await assert.rejects(adapter.saveDebugCheckpoint(),/paused debug session/);
  adapter.pause(true);
  const handle=await adapter.capturePlayState();
  const observe=()=>({frames:adapter.status.frames,state:adapter.status.state,cpu:adapter.inspectDebug(0xc000),pixels:Uint8ClampedArray.from(shown.data)});
  const captured=observe();
  adapter.pause(false);advance(8);adapter.pause(true);
  const first=observe();
  assert.ok(first.frames>captured.frames);assert.notDeepEqual(first.cpu,captured.cpu);
  assert.equal(await adapter.restorePlayState(handle),true);
  assert.deepEqual(observe(),captured);
  await assert.rejects(adapter.restoreDebugCheckpoint(handle),/does not belong/);
  // The restored core replays the same emulated time to the same CPU, RAM and pixels.
  adapter.pause(false);advance(8);adapter.pause(true);
  assert.deepEqual(observe(),first);
 }finally{await adapter.stop();}
});
test('native ABI v2 checkpoint of a mid-frame palette switch resumes identically in a twin module',async()=>{
 const modules=await Promise.all([createGameBoyDebugModule({readAsset:readFile}),createGameBoyDebugModule({readAsset:readFile})]);
 for(const m of modules)assert.equal(m._attic_debug_abi(),2,'debug sidecar must be ABI v2');
 // Original ROM code. BGP=$00 (every colour index is shade 0), LCD on, run nine LY wrap passes,
 // wait for LY==60 of the next frame, write BGP=$FF (colour index 0 becomes shade 3), then spin.
 // Measured native trace: BGP=$00 at tick 24, and the first display frame event arrives at tick 346568
 // (LY 144), so four guest frame passes switch before tick 316112, ahead of any display frame event.
 // Nine passes ensure at least four actual display frame events precede the switch.
 // Lines 0-59 of the switch frame keep the old shade; lines 60-143 get the new one. BGP is written once.
 const LY=0xff44,SWITCH_LINE=60,SPIN_PC=0x124;
 const program=cartridge([
  0xf3,0x3e,0x00,0xe0,0x47,0x3e,0x91,0xe0,0x40,0x06,9,
  // nine times: wait for LY==144, then for LY==0 (one guest frame pass each)
  0xf0,0x44,0xfe,0x90,0x20,0xfa,
  0xf0,0x44,0xfe,0x00,0x20,0xfa,
  0x05,0x20,0xf1,
  0xf0,0x44,0xfe,SWITCH_LINE,0x20,0xfa,
  0x3e,0xff,0xe0,0x47,0x18,0xfe]);
 const [A,B]=modules,PIXELS=160*144*4;
 const make=m=>{
  const rom=m._malloc(program.length);m.HEAPU8.set(program,rom);
  const em=m._emulator_new_simple(rom,program.length,48000,4096,2);
  assert.ok(em);m._emulator_set_builtin_palette(em,79);return {m,rom,em};
 };
 const a=make(A),b=make(B);
 const ticks=({m,em})=>m._emulator_get_ticks_f64(em);
 const ly=({m,em})=>m._emulator_read_mem(em,LY);
 const pixels=({m,em})=>{const p=m._get_frame_buffer_ptr(em);return Buffer.from(m.HEAPU8.slice(p,p+PIXELS));};
 const audio=({m,em})=>{
  if(typeof m._get_audio_buffer_ptr!=='function')return null;
  const p=m._get_audio_buffer_ptr(em);return Buffer.from(m.HEAPU8.slice(p,p+8192));
 };
 const runToFrame=h=>{
  for(let i=0;i<64;i++){const ev=h.m._emulator_run_until_f64(h.em,ticks(h)+2e6);assert.equal(ev&16,0);if(ev&1)return ticks(h);}
  throw Error('no frame');
 };
 const runTo=(h,target)=>{
  for(let i=0;i<256&&ticks(h)<target;i++)assert.equal(h.m._emulator_run_until_f64(h.em,target)&16,0);
  assert.ok(ticks(h)>=target);
 };
 const trace=h=>{
  const log=[];let audioFull=0;
  for(let i=0;i<400&&audioFull<2;i++){
   const ev=h.m._emulator_run_until_f64(h.em,ticks(h)+2e6);
   assert.equal(ev&16,0);
   const entry={ev,ticks:ticks(h),pc:h.m._emulator_get_PC(h.em),a:h.m._emulator_get_A(h.em),ly:ly(h),bgp:h.m._emulator_read_mem(h.em,0xff47),pixels:undefined};
   if(ev&1)entry.pixels=pixels(h);
   if(ev&2){audioFull++;entry.audio=audio(h);}
   log.push(entry);
  }
  assert.equal(audioFull,2);return log;
 };
 try{
  // The host drives the core one scanline at a time. Every delivered frame event must still show
  // BGP=$00; its pixels become the last complete image. The guest only writes BGP=$FF after nine
  // guest frame passes (at least four display frame events), so the loop ends mid-frame, a few lines
  // after the switch, and never at a frame event.
  let lastComplete=null,frames=0;
  for(let i=0;i<5000;i++){
   const ev=a.m._emulator_run_until_f64(a.em,ticks(a)+456);
   assert.equal(ev&16,0);
   if(ev&1){
    assert.equal(A._emulator_read_mem(a.em,0xff47),0x00,'delivered frame '+(frames+1)+' precedes the palette switch');
    assert.ok(ly(a)>=144);
    lastComplete=pixels(a);frames++;
   }
   if(A._emulator_read_mem(a.em,0xff47)===0xff)break;
  }
  assert.ok(frames>=4,'at least four full frames were delivered before the switch, got '+frames);
  assert.ok(lastComplete,'a complete image precedes the switch');
  assert.equal(A._emulator_read_mem(a.em,0xff47),0xff);
  // Move several lines past the switch, still before VBlank.
  runTo(a,ticks(a)+6*456);
  const partialLy=ly(a);
  assert.ok(partialLy>=SWITCH_LINE+4&&partialLy<144,'stopped several lines after the switch and before VBlank, LY='+partialLy);
  assert.equal(A._emulator_get_PC(a.em),SPIN_PC);
  assert.equal(A._emulator_read_mem(a.em,0xff47),0xff);
  const size=A._attic_debug_checkpoint_size(a.em);
  assert.ok(Number.isInteger(size)&&size>0);
  let ptr=A._malloc(size);assert.ok(ptr);
  assert.equal(A._attic_debug_checkpoint_write(a.em,ptr,size),1);
  const bytes=A.HEAPU8.slice(ptr,ptr+size);
  assert.equal(A._attic_debug_checkpoint_write(a.em,ptr,size),1);
  assert.deepEqual(A.HEAPU8.slice(ptr,ptr+size),bytes,'writing a checkpoint does not disturb the core');
  A._free(ptr);
  assert.equal(B._attic_debug_checkpoint_size(b.em),size);
  ptr=B._malloc(size);assert.ok(ptr);B.HEAPU8.set(bytes,ptr);
  assert.equal(B._attic_debug_checkpoint_read(b.em,ptr,size),1);
  B._free(ptr);
  // The restored twin matches the source before either advances.
  assert.equal(ticks(b),ticks(a));
  assert.equal(ly(b),partialLy);
  assert.equal(B._emulator_get_PC(b.em),A._emulator_get_PC(a.em));
  assert.equal(B._emulator_get_A(b.em),A._emulator_get_A(a.em));
  assert.equal(B._emulator_get_SP(b.em),A._emulator_get_SP(a.em));
  assert.equal(B._emulator_read_mem(b.em,0xff47),0xff);
  const partialA=pixels(a),partialB=pixels(b);
  assert.deepEqual(partialB,partialA,'native partial framebuffer survives the checkpoint');
  assert.notDeepEqual(partialA,lastComplete,'partial frame already shows new-colour lines');
  const atCheckpoint=ticks(a);
  const logA=trace(a),logB=trace(b);
  assert.deepEqual(logB,logA);
  const done=logA.find(e=>e.ev&1);
  assert.ok(done,'a frame completed after the checkpoint');
  assert.notDeepEqual(done.pixels,partialA,'checkpoint was taken before the frame completed');
  assert.notDeepEqual(done.pixels,lastComplete,'the new frame differs from the previous complete frame');
  assert.deepEqual(logB.find(e=>e.ev&1).pixels,done.pixels);
  const fulls=logA.filter(e=>e.ev&2);
  // The first audio buffer fills early because the checkpoint carried a partly filled one.
  assert.ok(fulls[0].ticks-atCheckpoint<fulls[1].ticks-fulls[0].ticks);
  assert.equal(fulls[0].ticks,logB.filter(e=>e.ev&2)[0].ticks);
 }finally{for(const {m,em,rom}of[a,b]){m._emulator_delete(em);m._free(rom);}}
});

test('inspector captures genuine DMG VRAM without timing or bus restrictions',async()=>{
 const {adapter}=setup();
 try{
  // Stop LCD, write a glyph byte directly in tile 1, then inspect.
  await adapter.start({program:cartridge([0xaf,0xe0,0x40,0x3e,0x80,0xea,0x10,0x80,0x00]),debug:true});
  const before=adapter.status.debug.patternBytes;
  assert.equal(before.length,6144);
  assert.equal(before[0x10],0);
  assert.deepEqual(Array.from(adapter.status.debug.fetchBytes.slice(0,3)),[0xaf,0xe0,0x40]);
  for(let i=0;i<4;i++)assert.equal(adapter.debugCommand('step'),true);
  assert.equal(adapter.status.debug.patternBytes[0x10],0x80);
  assert.equal(before[0x10],0);
 }finally{await adapter.stop();}
});
