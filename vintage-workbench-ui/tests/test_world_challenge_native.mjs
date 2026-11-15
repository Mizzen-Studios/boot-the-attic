// REAL bundled ca65/ld65 WASM compilation and production JSNES replay.
// This suite needs the exact runtime assets. It never skips missing assets and
// does not stand in for browser, hosted-CSP, download or physical-device QA.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createWorldChallenge,parseWorldChallenge,serializeWorldChallenge,summarizeWorldChallenge} from '../src/world-challenge.mjs';
import {proveWorldRoute} from '../src/world-native-proof.mjs';
import {compileInWorker} from '../src/compilers/cc65-core.mjs';

const wasmBinary=Object.fromEntries(await Promise.all(['ca65','ld65'].map(async name=>[
  name,new Uint8Array(await readFile(new URL('../src/vendor/cc65/'+name+'.wasm',import.meta.url)))
])));
let compiles=0;
const compile=source=>{compiles++;return compileInWorker(source,{wasmBinary});};
const captured=capsule=>({world:capsule.world,pixels:capsule.pixels,route:capsule.route});
const identities=proof=>Object.fromEntries(['inputSha256','sourceSha256','binarySha256','frameSha256','compilerVersion','runtimeVersion'].map(key=>[key,proof[key]]));
function challenge(){
  const tiles=Array(192).fill(1);
  for(const i of [17,33,34,35])tiles[i]=0;
  tiles[18]=3; // Adjacent exit stays locked until the player detours for signal.
  tiles[19]=2;
  return createWorldChallenge({title:'Locked exit, signal and victory',world:{tiles,start:17},pixels:Array(64).fill(1),route:['right','down','right','right','up','left']});
}
let basePromise;
const base=()=>basePromise??=(async()=>{const capsule=challenge();return {capsule,proof:await proveWorldRoute(captured(capsule),{compile})};})();

test('saved capsule freshly recompiles/replays locked exit, signal collection and victory with identical identities',{timeout:120000},async()=>{
  const {capsule,proof}=await base(),saved=serializeWorldChallenge(capsule),restored=parseWorldChallenge(saved);
  const before=compiles,fresh=await proveWorldRoute(captured(restored),{compile});
  assert.equal(compiles,before+1,'Reopening must run the actual compiler again, not reuse a receipt');
  assert.deepEqual(summarizeWorldChallenge(restored),{attempts:6,successfulMoves:5,blockedAttempts:1,remainingSignals:0,won:true});
  for(const result of [proof,fresh]){
    assert.equal(result.status,'matched');assert.equal(result.totalMoves,6);assert.equal(result.comparedMoves,6);assert.equal(result.observations.length,7);assert.equal(result.mismatch,null);
    assert.ok(result.observations.every(step=>step.matched));
    assert.equal(result.observations[1].direction,'right');assert.equal(result.observations[1].observed.position,17);assert.equal(result.observations[1].observed.remaining,1);assert.equal(result.observations[1].observed.won,0);
    assert.equal(result.observations[5].observed.position,19);assert.equal(result.observations[5].observed.remaining,0);assert.equal(result.observations[6].observed.position,18);assert.equal(result.observations[6].observed.won,1);
    assert.equal(result.program.length,40976);assert.equal(result.frame.length,256*240*4);
  }
  assert.deepEqual(identities(fresh),identities(proof));assert.deepEqual(fresh.program,proof.program);assert.deepEqual(fresh.frame,proof.frame);
  console.log('CAPSULE_NATIVE_ROUNDTRIP '+JSON.stringify({attempts:6,checkpoints:7,exitReached:true,identicalFreshReplay:true,...identities(fresh)}));
});
test('changed valid drawing gets new input/source/native identity, never imported verification',{timeout:120000},async()=>{
  const {capsule,proof}=await base(),pixels=[...capsule.pixels];pixels[0]=2;
  const changed=parseWorldChallenge(serializeWorldChallenge(createWorldChallenge({title:capsule.title,world:capsule.world,pixels,route:capsule.route})));
  const result=await proveWorldRoute(captured(changed),{compile});assert.equal(result.status,'matched');assert.equal(result.observations.at(-1).observed.won,1);
  for(const field of ['inputSha256','sourceSha256','binarySha256'])assert.notEqual(result[field],proof[field],field);
  console.log('CAPSULE_NATIVE_CHANGED_DRAWING '+JSON.stringify({exitReached:true,...identities(result)}));
});
test('incomplete locked-exit route can match without being described as a win',{timeout:120000},async()=>{
  const original=challenge(),capsule=parseWorldChallenge(serializeWorldChallenge(createWorldChallenge({title:'Unfinished route',world:original.world,pixels:original.pixels,route:['right']})));
  const result=await proveWorldRoute(captured(capsule),{compile});
  assert.equal(result.status,'matched');assert.equal(result.totalMoves,1);assert.equal(result.observations.length,2);assert.equal(result.observations.at(-1).observed.position,17);assert.equal(result.observations.at(-1).observed.remaining,1);assert.equal(result.observations.at(-1).observed.won,0);assert.equal(summarizeWorldChallenge(capsule).won,false);
  console.log('CAPSULE_NATIVE_INCOMPLETE '+JSON.stringify({attempts:1,checkpoints:2,exitReached:false,...identities(result)}));
});
test('forged proof fields are rejected before any native compilation',{timeout:10000},()=>{
  const value=JSON.parse(serializeWorldChallenge(challenge())),before=compiles;
  for(const [field,payload]of [['proof',{status:'matched'}],['status','matched'],['binarySha256','a'.repeat(64)],['observations',[]]])assert.throws(()=>parseWorldChallenge(JSON.stringify({...value,[field]:payload})));
  assert.equal(compiles,before);
});
