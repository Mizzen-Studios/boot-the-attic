// SPDX-License-Identifier: MIT
// Actual ca65/ld65 WASM and Atari800 7.2.1 WASM execution; no browser/device claim.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {generateWorldSource} from '../src/world-foundry-core.mjs';
import {generateAtariWorld} from '../src/world-foundry-atari.mjs';
import {compileAtari800InWorker} from '../src/compilers/atari800-compiler-core.mjs';
import {createAtari800Machine} from '../src/emulators/atari800-machine.mjs';
import {compareWorldRoutes} from '../src/world-route-comparison.mjs';
const wasmBinary=Object.fromEntries(await Promise.all(['ca65','ld65'].map(async n=>[n,await readFile(new URL('../src/vendor/cc65/'+n+'.wasm',import.meta.url))])));
const machineWasm=await readFile(new URL('../src/vendor/atari800/atari800.wasm',import.meta.url));
const tilePixels=Array.from({length:6},(_,t)=>Array.from({length:64},(_,i)=>(t+i%8+Math.floor(i/8))%4));
const tiles=Array(192).fill(0); tiles[1]=2;tiles[2]=3;tiles[16]=1;tiles[18]=2;
const options={target:'atari800',world:{tiles,start:0},tilePixels,signalCount:2,exit:2};
const tick=(m,n=8)=>{let f;for(let i=0;i<n;i++)f=m.frame();return f;};
const state=m=>Array.from(m.inspect().memory.slice(0x80,0x83));
const press=(m,k)=>{m.key(k,true);tick(m);m.key(k,false);tick(m);};
test('Atari 800: alternate move reads native RAM from the same executable',async()=>{
 const source=generateWorldSource('atari',tilePixels[5],options.world).source;
 const build=await compileAtari800InWorker(source,{wasmBinary});
 const keys={left:'ArrowLeft',right:'ArrowRight',up:'ArrowUp',down:'ArrowDown'};
 const adapter={async boot(media){
   assert.deepEqual(media,build.program);
   const machine=await createAtari800Machine(media,{wasmBinary:machineWasm});
   try{tick(machine,20);}catch(error){machine.dispose();throw error;}
   return {move:direction=>press(machine,keys[direction]),
     read(cell){const {memory}=machine.inspect();return {tile:memory[0x7000+cell],position:memory[0x80],remaining:memory[0x81]};},
     dispose:()=>machine.dispose()};
 }};
 const {baseline,alternate}=await compareWorldRoutes({media:build.program,route:['right'],attempt:1,alternate:'down',cell:1,adapter});
 assert.deepEqual(baseline.reading,{tile:0,position:1,remaining:1});
 assert.deepEqual(alternate.reading,{tile:2,position:0,remaining:2});
});
test('Atari800 generated world: real assembly and mature machine collect, lock, win, freeze and restart',async()=>{
 const source=generateWorldSource('atari',tilePixels[5],options.world).source;
 const built=await compileAtari800InWorker(source,{wasmBinary});
 const m=await createAtari800Machine(built.program,{wasmBinary:machineWasm});
 try {
 tick(m,20);assert.deepEqual(state(m),[0,2,0]);
 const initial=tick(m).rgba.slice();
 press(m,'ArrowDown');assert.deepEqual(state(m),[0,2,0],'wall blocks');
 m.key('ArrowRight',true);tick(m,20);assert.deepEqual(state(m),[1,1,0],'held direction only steps once');
 m.key('ArrowRight',false);tick(m);
 press(m,'ArrowRight');assert.deepEqual(state(m),[1,1,0],'locked exit blocks');
 press(m,'ArrowDown');press(m,'ArrowRight');assert.deepEqual(state(m),[18,0,0]);
 press(m,'ArrowUp');assert.deepEqual(state(m),[2,0,1]);
 assert.notDeepEqual(tick(m).rgba,initial);
 press(m,'ArrowLeft');assert.deepEqual(state(m),[2,0,1],'won freezes');
 press(m,'Space');assert.deepEqual(state(m),[0,2,0]);
 press(m,'ArrowLeft');press(m,'ArrowUp');assert.deepEqual(state(m),[0,2,0],'top/left boundaries');
 } finally {m.dispose();}
});
test('Atari800 renders exact authored two-bit tile pixels and preserves lower/right boundaries',async()=>{
 const map=Array(192).fill(0);map[0]=3;for(let i=1;i<=16;i++)map[i]=2;
 const world={tiles:map,start:191};
 const source=generateAtariWorld({target:'atari800',world,tilePixels});
 const first=await compileAtari800InWorker(source,{wasmBinary});
 const second=await compileAtari800InWorker(source,{wasmBinary});
 assert.deepEqual(first.program,second.program,'deterministic native XEX bytes');
 const m=await createAtari800Machine(first.program,{wasmBinary:machineWasm});
 try {
 tick(m,20);assert.deepEqual(state(m),[191,16,0]);
 const ram=m.inspect().memory;
 for(let cell=0;cell<192;cell++){
   const glyph=cell===191?5:map[cell];
   for(let y=0;y<8;y++)for(let x=0;x<8;x++){
     const address=0x6000+Math.floor(cell/16)*256+(cell%16)*2+y*32+Math.floor(x/4);
     assert.equal((ram[address]>>(6-(x%4)*2))&3,tilePixels[glyph][y*8+x]);
   }
 }
 press(m,'ArrowRight');press(m,'ArrowDown');assert.deepEqual(state(m),[191,16,0]);
 // A native framebuffer must contain the hardware palette, not just changed RAM.
 const frame=tick(m).rgba,colors=new Set();
 for(let i=0;i<frame.length;i+=4)colors.add(frame.slice(i,i+3).join(','));
 assert.ok(colors.size>=4,'real ANTIC framebuffer contains four authored palette indices');
 }finally{m.dispose();}
});
test('Atari world validation rejects mismatched maps and unsupported console',()=>{
 assert.throws(()=>generateAtariWorld({...options,target:'atari2600'}));
 assert.throws(()=>generateAtariWorld({...options,signalCount:3}));
 assert.throws(()=>generateAtariWorld({...options,exit:3}));
 assert.throws(()=>generateAtariWorld({...options,tilePixels:[]}));
});
