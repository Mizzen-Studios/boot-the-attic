import test from 'node:test';
import assert from 'node:assert/strict';
import {createWorld,validateWorld,generateWorldSource,parseWorldDrawing,serializeWorldDrawing} from '../src/world-foundry-core.mjs';
import {createFoundryPixels} from '../src/sprite-foundry-core.mjs';
test('seed world has reachable signals, one exit, and no external source dependency',()=>{
 const world=createWorld();assert.deepEqual(validateWorld(world),world);
 for(const target of ['gameboy','nes']){const r=generateWorldSource(target,createFoundryPixels(),world);assert.ok(r.source.length<32768);assert.equal(r.signalCount,3);assert.match(r.source,/WORLD FOUNDRY/);assert.match(r.source,/No Kiro execution/);assert.doesNotMatch(r.source,/\.include|\.incbin|INCBIN/);world.tiles[0]=0;assert.equal(r.world.tiles[0],1);world.tiles[0]=1;}
});
test('unreachable signals, locked-exit dependencies, missing and duplicate exits fail closed',()=>{
 const world=createWorld();world.tiles[20]=2;for(const i of [19,21,4,36])world.tiles[i]=1;assert.throws(()=>validateWorld(world),/reachable/);
 const locked={tiles:Array(192).fill(1),start:17};locked.tiles[17]=0;locked.tiles[18]=3;locked.tiles[19]=2;assert.throws(()=>validateWorld(locked),/without crossing/);
 for(const count of [0,2]){const w=createWorld();w.tiles=w.tiles.map(v=>v===3?0:v);for(let i=0;i<count;i++)w.tiles[18+i]=3;assert.throws(()=>validateWorld(w),/exactly one exit/);}
 const w=createWorld();w.tiles=w.tiles.map(v=>v===2?0:v);assert.throws(()=>validateWorld(w),/between 1 and 16/);w.tiles.fill(2);w.start=0;w.tiles[0]=0;w.tiles[1]=3;assert.throws(()=>validateWorld(w),/between 1 and 16/);
});
test('maps, pixels and imports reject getters, holes, extra properties and invalid bounds',()=>{
 const w=createWorld();delete w.tiles[2];assert.throws(()=>validateWorld(w));
 const getter=createWorld();let calls=0;Object.defineProperty(getter.tiles,'2',{get(){calls++;return 0;},enumerable:true});assert.throws(()=>validateWorld(getter));assert.equal(calls,0);
 assert.throws(()=>validateWorld({...createWorld(),start:192}));assert.throws(()=>validateWorld({...createWorld(),extra:1}));
 assert.throws(()=>generateWorldSource('unregistered',createFoundryPixels(),createWorld()));assert.throws(()=>generateWorldSource('nes',Array(64).fill(0),createWorld()),/visible/);
 for(const text of ['{',' '.repeat(8193),'{"format":"second-life-world","version":2}'])assert.throws(()=>parseWorldDrawing(text));
});
test('world file roundtrip preserves intentionally unfinished maps and original art',()=>{
 const w=createWorld();w.tiles=w.tiles.map(v=>v===3?0:v);const pixels=createFoundryPixels();
 assert.deepEqual(parseWorldDrawing(serializeWorldDrawing(w,pixels)),{world:w,pixels});assert.throws(()=>generateWorldSource('gameboy',pixels,w),/exit/);
});
