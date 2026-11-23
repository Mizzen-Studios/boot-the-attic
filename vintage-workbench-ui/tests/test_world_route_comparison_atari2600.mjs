import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {compileAtari2600InWorker} from '../src/compilers/atari2600-compiler-core.mjs';
import {createAtari2600Core} from '../src/emulators/atari2600-core.mjs';
import {generateWorldSource} from '../src/world-foundry-core.mjs';
import {compareWorldRoutes} from '../src/world-route-comparison.mjs';

test('Atari 2600: alternate move changes the selected packed playfield bits', async()=>{
 const tiles=Array(192).fill(0);
 tiles[18]=tiles[34]=2;tiles[20]=3;
 const source=generateWorldSource('atari2600',Array(64).fill(3),{tiles,start:17}).source;
 const wasmBinary=Object.fromEntries(await Promise.all(['ca65','ld65'].map(async name=>[
   name,await readFile(new URL('../src/vendor/cc65/'+name+'.wasm',import.meta.url)),
 ])));
 const build=await compileAtari2600InWorker(source,{wasmBinary});
 const packed=[];
 const adapter={async boot(media){
   assert.deepEqual(media,build.program);
   const core=createAtari2600Core(media);
   try{for(let i=0;i<20;i++)core.frame();}catch(error){core.dispose();throw error;}
   return {
     move(direction){const key=direction==='right'?'ArrowRight':'ArrowLeft';core.key(key,true);try{core.frame(3);}finally{core.releaseKeys();}core.frame(3);},
     read(cell){
       assert.equal(cell,18);
       // Cell 18 (row 1, col 2): playfield + row stride 6 + PF1 offset 1.
       const bits=core.read(0x94)&0x0c;packed.push(bits);
       assert.ok(bits===0||bits===0x04,'valid floor or signal encoding');
       return {tile:bits===0x04?2:0,position:core.read(0x80),remaining:core.read(0x81)};
     },
     dispose:()=>core.dispose(),
   };
 }};
 const {baseline,alternate}=await compareWorldRoutes({media:build.program,route:['right'],attempt:1,alternate:'left',cell:18,adapter});
 assert.deepEqual(baseline.reading,{tile:0,position:18,remaining:1});
 assert.deepEqual(alternate.reading,{tile:2,position:16,remaining:2});
 assert.deepEqual(packed,[0,0x04]);
});
