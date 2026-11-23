import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {generateWorldSource} from '../src/world-foundry-core.mjs';
import {createProject,serializeProject,parseProject} from '../src/project-state.js';
import {generateTargetWorld,WORLD_NATIVE_TARGETS} from '../src/world-foundry-platforms.mjs';
import {compileSpectrumInWorker} from '../src/compilers/spectrum-compiler-core.mjs';
import {createSpectrumCore} from '../src/emulators/spectrum-core.mjs';
import {compileC64InWorker} from '../src/compilers/c64-compiler-core.mjs';
import {createC64Core} from '../src/emulators/c64-core.mjs';
import {compareWorldRoutes} from '../src/world-route-comparison.mjs';
assert.ok(WORLD_NATIVE_TARGETS.includes('spectrum')&&WORLD_NATIVE_TARGETS.includes('c64'));
const hash=x=>createHash('sha256').update(x).digest('hex');
const wasmBinary={};for(const name of ['ca65','ld65'])wasmBinary[name]=await readFile(new URL(`../src/vendor/cc65/${name}.wasm`,import.meta.url));
const pixels=Array.from({length:64},(_,i)=>i%8===0||i%8===7||Math.floor(i/8)===0?3:0);
const tilePixels=[Array(64).fill(0),Array(64).fill(2),Array.from({length:64},(_,i)=>i===27||i===28||i===35||i===36?3:0),Array.from({length:64},(_,i)=>i%8===1||i%8===6?2:0),Array.from({length:64},(_,i)=>i%8===1?2:0),pixels];
const make=(edge=false)=>{const tiles=Array(192).fill(0);tiles[edge?1:16]=3;tiles[edge?16:33]=2;if(!edge){tiles[18]=1;tiles[34]=2;}return {tiles,start:edge?0:17};};
const compile=async target=>{const world=make(),source=generateWorldSource(target,pixels,world).source;return {source,result:target==='spectrum'?compileSpectrumInWorker(source):await compileC64InWorker(source,{wasmBinary})};};
const load=async(target,program)=>target==='spectrum'?createSpectrumCore(program):await createC64Core(program,{readAsset:async url=>new Uint8Array(await readFile(url))});
const state=(target,c)=>{if(target==='spectrum')return [...c.inspect().memory.slice(0xf000,0xf006)];return [...c.inspect(0xc000,6).ram.slice(0,6)];};
const advance=c=>{let frame;for(let i=0;i<8;i++)frame=c.frame();return frame.rgba;};
const press=(c,key)=>{c.key(key,true);const frame=advance(c);c.key(key,false);advance(c);return frame;};
for(const target of ['spectrum','c64'])test(`${target}: alternate move reads native RAM from the same build`,{timeout:30000},async()=>{
 const {result}=await compile(target);
 const keys={left:'ArrowLeft',right:'ArrowRight',up:'ArrowUp',down:'ArrowDown'};
 const adapter={async boot(media){
   assert.equal(hash(media),hash(result.program));
   const core=await load(target,media);
   try{advance(core);}catch(error){await core.dispose();throw error;}
   return {move:direction=>{press(core,keys[direction]);},
     read(cell){
       const memory=target==='spectrum'?core.inspect().memory:null;
       const tile=memory?memory[0xf100+cell]:core.inspect(0xc100+cell,1).ram[0];
       const [position,,remaining]=state(target,core);
       return {tile,position,remaining};
     },dispose:()=>core.dispose()};
 }};
 const {baseline,alternate}=await compareWorldRoutes({media:result.program,route:['down','right'],attempt:2,alternate:'up',cell:34,adapter});
 assert.deepEqual(baseline.reading,{tile:0,position:34,remaining:0});
 assert.deepEqual(alternate.reading,{tile:2,position:17,remaining:1});
});
for(const target of ['spectrum','c64'])test(`${target}: actual native wall, locked exit, signals, victory, held inputs, restart and import`,{timeout:30000},async()=>{
 const {source,result}=await compile(target);const core=await load(target,result.program);let imported;
 try{
  const initial=advance(core);
  const expectedRows=Array.from({length:8},(_,y)=>pixels.slice(y*8,y*8+8).reduce((v,n)=>v*2+(n?1:0),0));
  if(target==='c64')assert.deepEqual([...core.inspect(0x2028,8).ram],expectedRows,'native character memory contains exact authored silhouette');
  else {const memory=core.inspect().memory,base=0x4000+7*32+9;assert.deepEqual(expectedRows.map((_,y)=>memory[base+y*256]),expectedRows,'native ULA bitmap contains exact authored silhouette');}
  assert.equal(state(target,core)[0],17);assert.equal(state(target,core)[2],2);
  press(core,'ArrowRight');assert.equal(state(target,core)[0],17,'wall');
  press(core,'ArrowLeft');assert.equal(state(target,core)[0],17,'locked exit');
  press(core,'ArrowDown');assert.equal(state(target,core)[0],33);assert.equal(state(target,core)[2],1);
  core.key('ArrowRight',true);const moved=advance(core);advance(core);assert.equal(state(target,core)[0],34,'hold moves only once');assert.equal(state(target,core)[2],0);core.key('ArrowRight',false);advance(core);
  press(core,'ArrowUp');assert.equal(state(target,core)[0],34,'wall from below');
  press(core,'ArrowLeft');press(core,'ArrowUp');press(core,'ArrowLeft');assert.equal(state(target,core)[0],16);assert.equal(state(target,core)[3],1,'victory');
  const won=advance(core);press(core,'ArrowDown');assert.equal(state(target,core)[0],16,'victory frozen');
  core.key('Space',true);advance(core);assert.deepEqual([state(target,core)[0],state(target,core)[2],state(target,core)[3]],[17,2,0]);
  core.key('ArrowDown',true);advance(core);assert.equal(state(target,core)[0],33,'held fire does not repeat reset');core.releaseKeys();advance(core);
  press(core,'Space');const restarted=advance(core);assert.equal(hash(restarted),hash(initial),'complete native frame restoration');
  assert.notEqual(hash(moved),hash(initial));assert.notEqual(hash(won),hash(initial));
  imported=await load(target,result.program.slice());assert.equal(hash(advance(imported)),hash(initial),'native artifact round trip');
  console.log(JSON.stringify({target,sourceSha256:hash(source),nativeSha256:hash(result.program),nativeBytes:result.program.length,initialFrameSha256:hash(initial),movedFrameSha256:hash(moved),wonFrameSha256:hash(won),evidence:'Real compiler and native CPU/video execution. Node-hosted, not browser/device acceptance.'}));
 }finally{core.dispose();imported?.dispose();}
});
for(const target of ['spectrum','c64'])test(`${target}: native map edge bounds and source-authored silhouette`,{timeout:30000},async()=>{
 const world=make(true),args={target,world,pixels,signalCount:1,exit:1,tilePixels};
 const source=generateTargetWorld(args),result=target==='spectrum'?compileSpectrumInWorker(source):await compileC64InWorker(source,{wasmBinary});const core=await load(target,result.program);
 try{advance(core);press(core,'ArrowLeft');press(core,'ArrowUp');assert.equal(state(target,core)[0],0);press(core,'ArrowDown');press(core,'ArrowUp');press(core,'ArrowRight');assert.equal(state(target,core)[3],1);
 const changed=generateTargetWorld({...args,tilePixels:[...tilePixels.slice(0,5),Array(64).fill(1)]});assert.notEqual(changed,source);const built=target==='spectrum'?compileSpectrumInWorker(changed):await compileC64InWorker(changed,{wasmBinary});assert.notEqual(hash(built.program),hash(result.program));
 }finally{core.dispose();}
});

for(const target of ['spectrum','c64'])test(`${target}: native bottom/right map edges never wrap`,{timeout:30000},async()=>{
 const world={tiles:Array(192).fill(0),start:191};world.tiles[175]=2;world.tiles[190]=3;
 const source=generateTargetWorld({target,world,pixels,signalCount:1,exit:190,tilePixels});
 const result=target==='spectrum'?compileSpectrumInWorker(source):await compileC64InWorker(source,{wasmBinary});const core=await load(target,result.program);
 try{advance(core);press(core,'ArrowRight');press(core,'ArrowDown');assert.equal(state(target,core)[0],191);press(core,'ArrowUp');assert.equal(state(target,core)[2],0);press(core,'ArrowDown');press(core,'ArrowLeft');assert.equal(state(target,core)[3],1);}finally{core.dispose();}
});

test('all registered target sources survive strict source-project export/import',()=>{
 for(const target of WORLD_NATIVE_TARGETS){
 const source=generateWorldSource(target,pixels,make()).source;
 assert.match(source,/^[\x20-\x7e\t\r\n]+$/,'printable ASCII source: '+target);
 assert.equal(parseProject(serializeProject(createProject(target,source))).source,source,target);
 }
});
