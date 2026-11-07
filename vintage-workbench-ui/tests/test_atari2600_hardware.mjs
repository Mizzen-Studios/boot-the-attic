import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createAtari2600Core} from '../src/emulators/atari2600-core.mjs';
import {compileAtari2600InWorker} from '../src/compilers/atari2600-compiler-core.mjs';
const source=await readFile(new URL('../src/examples/signal-garden.asm',import.meta.url),'utf8');
const wasmBinary={};for(const n of ['ca65','ld65'])wasmBinary[n]=await readFile(new URL(`../src/vendor/cc65/${n}.wasm`,import.meta.url));
const {program}=await compileAtari2600InWorker(source,{wasmBinary});
test('real RIOT and TIA ports receive every supported switch and release restores them',()=>{
 const c=createAtari2600Core(program);
 try {
  c.frame(3); // Boot-time RAM clearing is not part of the stable NTSC video loop.
  for(let i=0;i<30;i++)assert.equal(c.frame().scanlines,262,'sample emits exact NTSC frame scanlines');
  for(const [code,mask] of [['ArrowUp',0x10],['ArrowDown',0x20],['ArrowLeft',0x40],['ArrowRight',0x80]]) {
   assert.ok(c.read(0x280)&mask);c.key(code,true);assert.equal(c.read(0x280)&mask,0);c.key(code,false);assert.ok(c.read(0x280)&mask);
  }
  for(const [code,mask] of [['Enter',1],['ShiftRight',2]]){assert.ok(c.read(0x282)&mask);c.key(code,true);assert.equal(c.read(0x282)&mask,0);c.key(code,false);assert.ok(c.read(0x282)&mask);}
  c.key('Space',true);assert.equal(c.read(0x0c)&0x80,0);c.releaseKeys();assert.equal(c.read(0x0c)&0x80,0x80);
  const x=c.read(0x80),y=c.read(0x81);c.key('ArrowRight',true);c.frame(3);c.releaseKeys();assert.equal(c.read(0x80),x+3);
  c.key('ArrowLeft',true);c.frame(3);c.releaseKeys();assert.equal(c.read(0x80),x);
  c.key('ArrowDown',true);c.frame(3);c.releaseKeys();assert.equal(c.read(0x81),y+3);
  c.key('ArrowUp',true);c.frame(3);c.releaseKeys();assert.equal(c.read(0x81),y);
  c.key('ArrowRight',true);c.frame(3);c.releaseKeys();c.key('Enter',true);c.frame();c.releaseKeys();c.frame(3);assert.equal(c.read(0x80),64);
  assert.equal(c.key('KeyQ',true),false);assert.throws(()=>c.key('Space',1),/boolean/);
  for(const n of [0,4,-1,1.5,NaN])assert.throws(()=>c.frame(n),/between/);
 }finally{c.dispose();c.dispose();assert.throws(()=>c.frame(),/disposed/);}
});
test('a cartridge without VSYNC cannot create unbounded CPU work in one frame',()=>{
 const bytes=program.slice();bytes.set([0x4c,0,0xf0],0);const c=createAtari2600Core(bytes);
 try {assert.equal(c.frame().scanlines,300);}finally{c.dispose();}
});
