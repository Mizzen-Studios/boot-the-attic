// The exact seed-map recipe in JUDGE-START-HERE.md, using real bundled native tools.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createWorld} from '../src/world-foundry-core.mjs';
import {createFoundryPixels} from '../src/sprite-foundry-core.mjs';
import {createWorldChallenge,serializeWorldChallenge,parseWorldChallenge,summarizeWorldChallenge} from '../src/world-challenge.mjs';
import {proveWorldRoute} from '../src/world-native-proof.mjs';
import {compileInWorker} from '../src/compilers/cc65-core.mjs';
test('documented seed-map journey wins, saves, freshly recompiles and replays identical native bytes',{timeout:120000},async()=>{
 const expected=JSON.parse(await readFile(new URL('./fixtures/judge-winning-replay.json',import.meta.url),'utf8'));
 assert.equal(expected.schemaVersion,1);
 const pixels=createFoundryPixels('spark');pixels[0]=3;
 const route=['left',...Array(4).fill('right'),...Array(7).fill('down'),...Array(2).fill('left'),'down',...Array(10).fill('right'),'up','down','right'];
 const capsule=createWorldChallenge({title:'My first native quest',world:createWorld(),pixels,route});
 assert.deepEqual(summarizeWorldChallenge(capsule),{attempts:28,successfulMoves:27,blockedAttempts:1,remainingSignals:0,won:true});
 const wasmBinary=Object.fromEntries(await Promise.all(['ca65','ld65'].map(async name=>[name,new Uint8Array(await readFile(new URL('../src/vendor/cc65/'+name+'.wasm',import.meta.url)))])));
 let compiles=0;const compile=source=>{compiles++;return compileInWorker(source,{wasmBinary});};
 const input=c=>({world:c.world,pixels:c.pixels,route:c.route});
 const proof=await proveWorldRoute(input(capsule),{compile}),reopened=parseWorldChallenge(serializeWorldChallenge(capsule));
 assert.equal(Object.hasOwn(reopened,'proof'),false);
 const fresh=await proveWorldRoute(input(reopened),{compile});assert.equal(compiles,2);
 for(const p of [proof,fresh]){
  assert.equal(p.status,'matched');assert.equal(p.observations.length,29);assert.equal(p.comparedMoves,28);
  assert.equal(p.observations[1].observed.position,33);assert.equal(p.observations[1].observed.remaining,3);
  assert.equal(p.observations.at(-1).observed.position,174);assert.equal(p.observations.at(-1).observed.remaining,0);assert.equal(p.observations.at(-1).observed.won,1);
  assert.ok(p.observations.every(o=>o.matched));
 }
 for(const k of ['inputSha256','sourceSha256','binarySha256','frameSha256']){
  assert.match(expected[k],/^[0-9a-f]{64}$/);
  assert.equal(proof[k],expected[k],`documented first run: ${k}`);
  assert.equal(fresh[k],expected[k],`documented reopened run: ${k}`);
 }
 assert.deepEqual(proof.program,fresh.program);assert.deepEqual(proof.frame,fresh.frame);
 console.log('JUDGE_JOURNEY_NATIVE '+JSON.stringify({scope:'Node production ca65/ld65 and JSNES; not browser/download/playback acceptance',attempts:28,checkpoints:29,signalsRemaining:0,exitReached:true,freshCompiles:compiles,...Object.fromEntries(['inputSha256','sourceSha256','binarySha256','frameSha256','compilerVersion','runtimeVersion'].map(k=>[k,fresh[k]]))}));
});
