import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createC64ViceCore} from '../src/emulators/c64-vice-core.mjs';
const readAsset=async url=>new Uint8Array(await readFile(url));
const firmware=Object.fromEntries(await Promise.all(Object.entries({basic:'basic_generic.rom',kernal:'kernal_generic.rom',chargen:'chargen_openroms.rom'}).map(async([k,n])=>[k,await readAsset(new URL('../src/vendor/open-roms/'+n,import.meta.url))])));
const screen=c=>Array.from({length:1000},(_,i)=>{const n=c.peek(1024+i)&127;return String.fromCharCode(n<32?n+64:n);}).join('');
const tick=(c,n=1)=>{let f;for(let i=0;i<n;i++)f=c.frame();return f;};
async function core(program,options={}){return createC64ViceCore(program,{firmware,readAsset,...options});}

test('real ROM-free VICE x64sc boots lawful replacement firmware in PAL and NTSC',async()=>{
 for(const region of ['pal','ntsc']){
  const c=await core(undefined,{region});try{
   assert.match(screen(c),/READY\./);assert.equal(c.status.engine,'vice');assert.equal(c.status.region,region);
   const f=c.frame(3);assert.equal(f.frames,3);assert.equal(f.rgba.length,f.width*f.height*4);
   assert.equal(f.sampleRate,44100);assert.ok(f.audio.length>2000&&f.audio.length<3000);
   assert.ok(f.audio.every(x=>Number.isFinite(x)&&x>=-1&&x<=1));
   assert.ok(region==='pal'?f.frameRate>50&&f.frameRate<51:f.frameRate>59&&f.frameRate<61);
  }finally{c.dispose();}assert.throws(()=>c.frame(),/disposed/);
 }
});
test('actual VICE 6510 executes arbitrary-address PRG through firmware SYS',async()=>{
 const prg=new Uint8Array([0,16,0xa9,7,0x8d,0,4,0x4c,0,16]);
 const c=await core(prg,{launch:'sys',entryAddress:4096});try{tick(c,60);assert.equal(c.peek(1024),7);assert.equal(c.status.launch,'sys');}finally{c.dispose();}
});
test('VICE real keyboard input reaches firmware and release/disposal are bounded',async()=>{
 const c=await core(undefined,{inputMode:'keyboard'});try{
  c.key('KeyA',true);tick(c,4);c.key('KeyA',false);tick(c,4);
  assert.match(screen(c),/READY\..*A/s);assert.equal(c.key('NoKey',true),false);
  c.releaseKeys();c.setInputMode('joystick');c.setJoystickPort(1);c.reset();tick(c,160);assert.match(screen(c),/READY\./);
  assert.throws(()=>c.frame(4),/between/);assert.throws(()=>c.saveState(),/not available/);
 }finally{c.dispose();}
});
test('VICE real SID register program produces PCM and joystick ports affect CIA reads',async()=>{
 // Original 6510 program: sawtooth SID, then repeatedly sample CIA joystick port 2.
 const code=[0x78,0xa9,15,0x8d,0x18,0xd4,0xa9,0x20,0x8d,1,0xd4,0xa9,0xf0,0x8d,6,0xd4,0xa9,0x21,0x8d,4,0xd4,
 0xa9,0,0x8d,2,0xdc,0x8d,3,0xdc,0xad,0,0xdc,0x8d,1,4,0xad,1,0xdc,0x8d,2,4,0x4c,29,16];
 const c=await core(new Uint8Array([0,16,...code]),{launch:'sys',entryAddress:4096});try{
  tick(c,80);const f=c.frame();assert.ok(f.audio.some(x=>Math.abs(x)>0.001));
  const before=c.peek(1025);c.key('ArrowUp',true);tick(c,4);assert.equal(c.peek(1025)&1,0);c.key('ArrowUp',false);tick(c,4);assert.equal(c.peek(1025)&1,before&1);
  c.setJoystickPort(1);c.key('Space',true);tick(c,4);assert.equal(c.peek(1026)&16,0);c.releaseKeys();tick(c,4);assert.equal(c.peek(1026)&16,16);
 }finally{c.dispose();}
});
test('missing firmware, wrong region and disk without a drive ROM reject before loading a module',async()=>{
 const fail=async()=>{throw Error('must not load');};
 await assert.rejects(createC64ViceCore(undefined,{readAsset:fail}),/ROM files/);
 await assert.rejects(createC64ViceCore(undefined,{firmware,readAsset:fail,region:'bad'}),/region/);
 await assert.rejects(createC64ViceCore(new Uint8Array(174848),{firmware,readAsset:fail,filename:'test.d64'}),/1541/);
});
test('original 8 KiB CRT executes through VICE cartridge mapping and real firmware cold-start',async()=>{
 const bytes=new Uint8Array(64+16+8192),view=new DataView(bytes.buffer);
 bytes.set(new TextEncoder().encode('C64 CARTRIDGE   '));view.setUint32(16,64);view.setUint16(20,0x100);bytes[24]=0;bytes[25]=1;
 bytes.set(new TextEncoder().encode('CHIP'),64);view.setUint32(68,8208);view.setUint16(76,0x8000);view.setUint16(78,8192);
 // Original CBM80 header + 6510 cold start: SEI; LDA #$42; STA $0400; JMP $8009.
 bytes.set([9,128,9,128,0xc3,0xc2,0xcd,0x38,0x30,0x78,0xa9,0x42,0x8d,0,4,0x4c,9,128],80);
 const c=await core(bytes,{filename:'ORIGINAL.CRT'});try{assert.equal(c.peek(1024),0x42);tick(c,5);assert.equal(c.peek(1024),0x42);assert.equal(c.status.diskReadOnly,true);}finally{c.dispose();}
});
test('real ca65 source output executes in VICE and joystick changes VIC output',async()=>{
 const {compileC64InWorker}=await import('../src/compilers/c64-compiler-core.mjs');
 const wasmBinary=Object.fromEntries(await Promise.all(['ca65','ld65'].map(async n=>[n,await readAsset(new URL('../src/vendor/cc65/'+n+'.wasm',import.meta.url))])));
 const source=await readFile(new URL('../src/examples/firefly-field.asm',import.meta.url),'utf8');
 const build=await compileC64InWorker(source,{wasmBinary});const original=build.program.slice();
 const c=await core(build.program,{filename:'FIREFLY.PRG'});try{
  tick(c,60);assert.equal(c.status.launch,'run');assert.equal(c.peek(1024),9);const before=c.frame().rgba;
  c.key('ArrowRight',true);const moved=tick(c,15).rgba;c.key('ArrowRight',false);assert.notDeepEqual(moved,before);
  assert.deepEqual(build.program,original);
 }finally{c.dispose();}
});
