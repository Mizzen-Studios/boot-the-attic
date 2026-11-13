// Real bundled ca65/ld65 -> production JSNES CPU. Not browser/device acceptance.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {proveWorldRoute,captureWorldRoute} from '../src/world-native-proof.mjs';
import {validateWorldNativeResult} from '../src/world-native-proof-result.mjs';
import {createFoundryPixels} from '../src/sprite-foundry-core.mjs';
import {compileInWorker} from '../src/compilers/cc65-core.mjs';
import {createNesCore} from '../src/emulators/nes-core.mjs';
const wasmBinary=Object.fromEntries(await Promise.all(['ca65','ld65'].map(async k=>[k,await readFile(new URL('../src/vendor/cc65/'+k+'.wasm',import.meta.url))])));
const compile=source=>compileInWorker(source,{wasmBinary});
const sha=value=>createHash('sha256').update(value).digest('hex');
function fixture(){const tiles=Array(192).fill(1);for(const i of [17,18,19,20,33,34,35])tiles[i]=0;tiles[18]=3;tiles[19]=tiles[35]=2;return {world:{tiles,start:17},pixels:createFoundryPixels(),route:['left','right','down','right','right','up','left']};}
let measured;
async function winning(){return measured??=(await proveWorldRoute(fixture(),{compile}));}
test('actual compiled user map and seven-attempt route match all native states and victory',{timeout:30000},async()=>{
  const input=fixture(),proof=await winning();
  assert.equal(proof.status,'matched');assert.equal(proof.comparedMoves,7);assert.equal(proof.totalMoves,7);assert.equal(proof.observations.length,8);
  assert.deepEqual(proof.observations.map(x=>x.observed.position),[17,17,17,33,34,35,19,18]);
  assert.deepEqual(proof.observations.map(x=>x.observed.remaining),[2,2,2,2,2,1,0,0]);assert.equal(proof.observations.at(-1).observed.won,1);
  assert.equal(proof.program.length,40976);assert.equal(proof.frame.length,245760);
  assert.equal(proof.sourceSha256,sha(proof.source));assert.equal(proof.binarySha256,sha(proof.program));assert.equal(proof.frameSha256,sha(proof.frame));
  const validated=await validateWorldNativeResult(proof,input);assert.deepEqual(validated.program,proof.program);
  const rebuild=await compile(proof.source);assert.deepEqual(rebuild.program,proof.program,'exact exported source regenerates exact exported cartridge');
  console.log(JSON.stringify({target:'nes',routeAttempts:7,checkpoints:8,status:proof.status,sourceSha256:proof.sourceSha256,binarySha256:proof.binarySha256,frameSha256:proof.frameSha256,scope:'Node-hosted genuine ca65/ld65/JSNES; exact source recompilation; not browser/device'}));
});
test('a real incomplete route matches without claiming victory; input is captured before compile awaits',{timeout:30000},async()=>{
  const input=fixture();input.route=['left','right','down'];const captured=captureWorldRoute(input);let release;
  const gate=new Promise(resolve=>release=resolve);const pending=proveWorldRoute(input,{compile:async source=>{await gate;return compile(source);}});
  input.route[0]='up';input.world.tiles[18]=0;input.pixels.fill(2);release();
  const proof=await pending;assert.equal(proof.status,'matched');assert.equal(proof.observations.at(-1).observed.won,0);assert.equal(proof.observations.at(-1).observed.position,33);assert.deepEqual(proof.route,['left','right','down']);await validateWorldNativeResult(proof,captured);
});
test('custom sixteen-signal open map preserves real edge semantics and authored artwork',{timeout:30000},async()=>{
  const tiles=Array(192).fill(0);for(let i=16;i<32;i++)tiles[i]=2;tiles[191]=3;
  const input={world:{tiles,start:0},pixels:Array.from({length:64},(_,i)=>i%4),route:['left','up','down',...Array(15).fill('right'),'up','right','left']};
  const proof=await proveWorldRoute(input,{compile});assert.equal(proof.status,'matched');assert.equal(proof.observations[1].observed.position,0);assert.equal(proof.observations[2].observed.position,0);
  assert.equal(proof.observations[18].observed.remaining,0);assert.equal(proof.observations[20].observed.position,15);assert.equal(proof.observations.at(-1).observed.won,0);await validateWorldNativeResult(proof,input);
});
test('fault-injected actual native map read reports exact first mismatch and disposes runtime',{timeout:30000},async()=>{
  let disposed=false;
  const proof=await proveWorldRoute(fixture(),{compile,createCore:program=>{const core=createNesCore(program);return {...core,inspect(address,length){const result=core.inspect(address,length);if(address===0x300)result.ram[44]^=1;return result;},dispose(){disposed=true;core.dispose();}};}});
  assert.equal(disposed,true);assert.equal(proof.status,'mismatch');assert.equal(proof.comparedMoves,0);assert.deepEqual(proof.mismatch,{step:0,field:'map[44]',expected:1,observed:0});await validateWorldNativeResult(proof,fixture());
});
test('fault-injected real victory byte2 is rejected as a mismatch, never accepted as true',{timeout:30000},async()=>{
  const proof=await proveWorldRoute(fixture(),{compile,createCore:program=>{const core=createNesCore(program);return {...core,inspect(address,length){const result=core.inspect(address,length);if(address===4&&result.ram[0]===1)result.ram[0]=2;return result;}};}});
  assert.equal(proof.status,'mismatch');assert.deepEqual(proof.mismatch,{step:7,field:'won',expected:1,observed:2});await validateWorldNativeResult(proof,fixture());
});
test('main-thread result audit refuses changed bytes, source, route, claims and getters',{timeout:30000},async()=>{
  const original=await winning();
  for(const mutate of [p=>p.program[100]^=1,p=>p.frame[100]^=1,p=>p.source+='\n; altered',p=>p.route[0]='up',p=>p.observations[0].expected.position++,p=>p.observations[0].matched=false,p=>p.comparedMoves--,p=>p.runtimeVersion='unknown']){
    const damaged=structuredClone(original);mutate(damaged);await assert.rejects(validateWorldNativeResult(damaged,fixture()));
  }
  const damaged=structuredClone(original);let invoked=false;Object.defineProperty(damaged,'source',{get(){invoked=true;throw Error('getter called');},enumerable:true});await assert.rejects(validateWorldNativeResult(damaged,fixture()),/accessor/);assert.equal(invoked,false);
});
