// Genuine native compiler / CPU / PPU integration. Not browser or hardware QA.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import vm from 'node:vm';
import {generateWorldSource} from '../src/world-foundry-core.mjs';
import {createFoundryPixels,encodeFoundryTile} from '../src/sprite-foundry-core.mjs';
import {createProject,serializeProject,parseProject} from '../src/project-state.js';
import {compileInWorker as compileGameBoy} from '../src/compilers/rgbds-core.mjs';
import {compileInWorker as compileNes} from '../src/compilers/cc65-core.mjs';
import {parseRGBDSSymbols} from '../src/compilers/rgbds-symbols.mjs';
import {createNesCore} from '../src/emulators/nes-core.mjs';
import {compareWorldRoutes,splitReplayRoutes} from '../src/world-route-comparison.mjs';
const read=p=>readFile(new URL(p,import.meta.url));
const sha=v=>createHash('sha256').update(v).digest('hex');
const rgbWasm=Object.fromEntries(await Promise.all(Object.entries({rgbasm:'rgbasm-DJFpVymF.wasm',rgblink:'rgblink-w5-xozLA.wasm',rgbfix:'rgbfix-CIGuq3nM.wasm'}).map(async([k,n])=>[k,await read('../src/vendor/rgbds/'+n)])));
const ccWasm=Object.fromEntries(await Promise.all(['ca65','ld65'].map(async k=>[k,await read('../src/vendor/cc65/'+k+'.wasm')])));
const wrapper=(await read('../src/vendor/binjgb/binjgb.js')).toString(),wasm=await read('../src/vendor/binjgb/binjgb.wasm');
async function gameboyCore(program){
 const context=vm.createContext({console,WebAssembly,Uint8Array,Int8Array,Uint16Array,Int16Array,Uint32Array,Int32Array,Float32Array,Float64Array,ArrayBuffer,TextDecoder,TextEncoder,setTimeout,clearTimeout,performance,URL});
 vm.runInContext(wrapper,context);const m=await context.Binjgb({wasmBinary:wasm,print(){},printErr(){}});
 const rom=m._malloc(program.length);m.HEAPU8.set(program,rom);
 const e=m._emulator_new_simple(rom,program.length,48000,4096,2),j=m._joypad_new();assert.ok(e&&j);
 m._emulator_set_default_joypad_callback(e,j);m._emulator_set_builtin_palette(e,79);
 const keys={ArrowLeft:'left',ArrowRight:'right',ArrowUp:'up',ArrowDown:'down',KeyZ:'A'};
 return {frame(){
   const target=m._emulator_get_ticks_f64(e)+70224;let reached=false;
   for(let i=0;i<128;i++){const event=m._emulator_run_until_f64(e,target);assert.equal(event&16,0,'no invalid native instruction');if(event&4){reached=true;break;}}
   assert.ok(reached);const ptr=m._get_frame_buffer_ptr(e);return {rgba:m.HEAPU8.slice(ptr,ptr+160*144*4)};
 },key(code,down){m['_set_joyp_'+keys[code]](e,down?1:0);},releaseKeys(){for(const key of Object.values(keys))m['_set_joyp_'+key](e,0);},
 inspect(address,length=1){return {ram:Uint8Array.from({length},(_,i)=>m._emulator_read_mem(e,address+i))};},
 dispose(){m._emulator_delete(e);m._joypad_delete(j);m._free(rom);}};
}
const frames=(core,n=4)=>{let rgba;for(let i=0;i<n;i++)rgba=core.frame().rgba;return rgba;};
const press=(core,key)=>{core.key(key,true);frames(core);core.releaseKeys();return frames(core);};
const targetSpecs=[{id:'gameboy',compile:s=>compileGameBoy(s,{wasmBinary:rgbWasm}),core:gameboyCore,state:0xc000,remaining:0xc003,won:0xc004,map:0xc100,bytes:32768},{id:'nes',compile:s=>compileNes(s,{wasmBinary:ccWasm}),core:createNesCore,state:0,remaining:3,won:4,map:0x300,bytes:40976}];
const fixture=()=>{const tiles=Array(192).fill(1);for(const i of [17,18,19,20,33,34,35])tiles[i]=0;tiles[18]=3;tiles[19]=tiles[35]=2;return {tiles,start:17};};
for(const spec of targetSpecs)test(`${spec.id}: one alternate move on the same cartridge reads real emulator RAM`,{timeout:30000},async()=>{
 const build=await spec.compile(generateWorldSource(spec.id,createFoundryPixels(),fixture()).source);
 const codes={up:'ArrowUp',down:'ArrowDown',left:'ArrowLeft',right:'ArrowRight'};
 const mediaHashes=[];
 const adapter={async boot(media){
   mediaHashes.push(sha(media));
   const core=await spec.core(media);
   try{frames(core,60);}catch(error){await core.dispose();throw error;}
   const byte=address=>core.inspect(address).ram[0];
   return {move:direction=>{press(core,codes[direction]);},
     read:cell=>({tile:byte(spec.map+cell),position:byte(spec.state),remaining:byte(spec.remaining)}),
     dispose:()=>core.dispose()};
 }};
 const options={media:build.program,route:['down','right','right'],attempt:3,cell:35,adapter};
 const result=await compareWorldRoutes({...options,alternate:'left'});
 assert.deepEqual(result.baseline.reading,{tile:0,position:35,remaining:1});
 assert.deepEqual(result.alternate.reading,{tile:2,position:33,remaining:2});
 const equal=await compareWorldRoutes({...options,route:['left'],attempt:1,alternate:'right'});
 assert.deepEqual(equal.baseline.reading,equal.alternate.reading,'two blocked routes are allowed to agree');
 assert.deepEqual(mediaHashes,Array(4).fill(build.binarySha256));
 assert.equal(sha(build.program),build.binarySha256);
});
test('comparison rejects invalid routes and disposes a cancelled core without booting lane two',async()=>{
 assert.throws(()=>splitReplayRoutes(['right'],1,'right'));
 assert.throws(()=>splitReplayRoutes(Array(1),1,'right'));
 assert.throws(()=>splitReplayRoutes(['right'],2,'left'));
 const controller=new AbortController();let boots=0,disposed=0;
 await assert.rejects(compareWorldRoutes({media:new Uint8Array([1]),route:['right'],attempt:1,alternate:'left',cell:0,signal:controller.signal,
   adapter:{async boot(){boots++;return {move(){controller.abort();},read(){assert.fail('cancelled lane read');},dispose(){disposed++;}};}},
 }),{name:'AbortError'});
 assert.deepEqual([boots,disposed],[1,1]);
});
for(const spec of targetSpecs)test(`${spec.id}: actual cartridge collision, held input, two pickups, locked exit, victory, restart and reimport`,{timeout:30000},async()=>{
 const pixels=createFoundryPixels();pixels[0]=3;pixels[63]=1;
 const generated=generateWorldSource(spec.id,pixels,fixture());
 const project=parseProject(serializeProject(createProject(spec.id,generated.source)));
 assert.equal(project.source,generated.source);
 const build=await spec.compile(generated.source);assert.equal(build.program.length,spec.bytes);assert.equal(build.sourceSha256,sha(generated.source));assert.equal(build.binarySha256,sha(build.program));
 const core=await spec.core(build.program),value=address=>core.inspect(address).ram[0];
 try{
   const initial=frames(core,60);assert.equal(value(spec.state),17);assert.equal(value(spec.remaining),2);assert.equal(value(spec.won),0);
   if(spec.id==='gameboy'){const offset=parseRGBDSSymbols(build.debugInfo.symbols).symbols.TileData.address+80;assert.deepEqual(build.program.slice(offset,offset+16),encodeFoundryTile(pixels,spec.id));}
   else assert.deepEqual(build.program.slice(16+32768+80,16+32768+96),encodeFoundryTile(pixels,spec.id));
   assert.equal(sha(press(core,'ArrowLeft')),sha(initial),'wall blocks without visual changes');assert.equal(value(spec.state),17);
   assert.equal(sha(press(core,'ArrowRight')),sha(initial),'locked exit blocks without visual changes');assert.equal(value(spec.state),17);
   core.key('ArrowDown',true);frames(core,16);assert.equal(value(spec.state),33,'held D-pad takes exactly one step');core.releaseKeys();frames(core);
   assert.notEqual(sha(frames(core)),sha(initial),'actual framebuffer reflects player movement');
   press(core,'ArrowRight');assert.equal(value(spec.state),34);press(core,'ArrowRight');assert.equal(value(spec.state),35);assert.equal(value(spec.remaining),1);assert.equal(value(spec.map+35),0,'collected tile cleared in native RAM');
   press(core,'ArrowUp');assert.equal(value(spec.state),19);assert.equal(value(spec.remaining),0);assert.equal(value(spec.map+19),0);
   const unlocked=frames(core);press(core,'ArrowLeft');assert.equal(value(spec.state),18);assert.equal(value(spec.won),1);const won=frames(core);assert.notEqual(sha(won),sha(unlocked));
   press(core,'ArrowRight');assert.equal(value(spec.state),18,'victory freezes movement until restart');
   core.key('KeyZ',true);frames(core,20);assert.equal(value(spec.state),17);assert.equal(value(spec.remaining),2);assert.equal(value(spec.won),0);core.releaseKeys();assert.equal(sha(frames(core)),sha(initial),'restart restores complete native framebuffer');
   press(core,'ArrowDown');assert.equal(value(spec.state),33,'play remains functional after held restart');
   const reopened=await spec.core(new Uint8Array(await new Blob([build.program]).arrayBuffer()));
   try{assert.equal(sha(frames(reopened,60)),sha(initial),'download bytes reimport identically');}finally{await reopened.dispose();}
   console.log(JSON.stringify({target:spec.id,sourceSha256:build.sourceSha256,nativeSha256:build.binarySha256,initialFrameSha256:sha(initial),winFrameSha256:sha(won),checks:['walls','locked exit','held input','two collectibles','victory','held restart','native reimport'],scope:'Node-hosted real compiler/CPU/PPU; not browser or device acceptance'}));
 }finally{await core.dispose();}
});
for(const spec of targetSpecs)test(`${spec.id}: map edges do not wrap in native code`,{timeout:30000},async()=>{
 const tiles=Array(192).fill(0);tiles[16]=2;tiles[1]=3;
 const build=await spec.compile(generateWorldSource(spec.id,createFoundryPixels(),{tiles,start:0}).source),core=await spec.core(build.program);
 try{frames(core,60);press(core,'ArrowLeft');press(core,'ArrowUp');assert.equal(core.inspect(spec.state).ram[0],0);press(core,'ArrowDown');assert.equal(core.inspect(spec.state).ram[0],16);press(core,'ArrowUp');press(core,'ArrowRight');assert.equal(core.inspect(spec.won).ram[0],1);}finally{await core.dispose();}
});
