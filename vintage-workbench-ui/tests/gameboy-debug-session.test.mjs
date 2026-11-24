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
