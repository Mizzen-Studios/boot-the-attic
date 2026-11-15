// Independent observer-boundary review. [FAKE OBSERVER] tests use deferred,
// fabricated payloads ONLY for lifecycle assertions. [REAL NATIVE OBSERVER]
// tests compile bundled ca65/ld65 WASM, replay production JSNES, validate the
// result, and pass it through the real proof-view -> repair-view callbacks.
// All DOM is a double. None of these tests is browser/Worker-transport evidence.
import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import {createWorldNativeProofView} from '../src/world-native-proof-view.mjs';
import {createWorldRepairView} from '../src/world-repair-view.mjs';
import {createWorldRepairChallenge} from '../src/world-repair-challenge.mjs';
import {createWorld} from '../src/world-foundry-core.mjs';
import {proveWorldRoute} from '../src/world-native-proof.mjs';
import {validateWorldNativeResult} from '../src/world-native-proof-result.mjs';
import {compileInWorker} from '../src/compilers/cc65-core.mjs';
import {enumerateRepairs, independentCheckpoints} from './test_world_repair_helpers.mjs';
import {createRepairTestDocument, allNodes, byText, deferred} from './test_world_repair_dom.mjs';

const clone = value => structuredClone(value);
const hash = value => createHash('sha256').update(value).digest('hex');
const candidates = enumerateRepairs(createWorldRepairChallenge(0)).filter(candidate => candidate.route !== null);
assert.ok(candidates.length > 1, 'Seed zero provides genuinely different legal one-wall repairs');

function fakeProof(input) {
  const observations = independentCheckpoints(input.world, input.route).map((checkpoint, step) => {
    const state = {position:checkpoint.position, remaining:checkpoint.remaining, won:checkpoint.won, mapSha256:hash(Uint8Array.from(checkpoint.tiles))};
    return {step, direction:step ? input.route[step-1] : null, expected:{...state}, observed:{...state}, matched:true};
  });
  return {format:'second-life-world-native-proof', version:1, target:'nes', status:'matched', mismatch:null,
    ...clone(input), observations, totalMoves:input.route.length, comparedMoves:input.route.length,
    source:'FAKE OBSERVER PAYLOAD ONLY', program:new Uint8Array(40976), frame:new Uint8Array(245760), width:256, height:240,
    inputSha256:hash(JSON.stringify(input)), sourceSha256:'a'.repeat(64), binarySha256:'b'.repeat(64), frameSha256:'c'.repeat(64),
    compilerVersion:'FAKE OBSERVER PAYLOAD ONLY', runtimeVersion:'FAKE OBSERVER PAYLOAD ONLY'};
}

async function fixture({runProof, throws=false, candidate=candidates[0]}={}) {
  const document=createRepairTestDocument(), repairMount=document.createElement('div'), proofMount=document.createElement('div');
  const state={revision:0, available:true, busy:false, input:{world:createWorld(), pixels:Array(64).fill(1), route:[]}};
  const events=[], runs=[];
  const common={document,getInput:()=>state.input,getRevision:()=>state.revision,isAvailable:()=>state.available,isBusy:()=>state.busy};
  const repair=createWorldRepairView({...common,mount:repairMount,nextSeed:()=>0,replaceMap:world=>{
    state.input.world=clone(world);state.input.route=[];state.revision++;return true;
  }});
  await byText(repairMount,'New repair challenge').click();
  await byText(repairMount,'Use this challenge map').click();
  state.input.world=clone(candidate.world);state.input.route=[...candidate.route];state.revision++;repair.refresh();
  const proof=createWorldNativeProofView({...common,mount:proofMount,download:()=>assert.fail('Observer tests do not request exports'),
    runProof:runProof??((input,options)=>{const pending=deferred();runs.push({input,options,...pending});return pending.promise;}),
    onProofChanged:event=>{events.push(event);repair.acceptNativeProof(event);if(throws)throw Error('Injected observer failure');},
  });
  const status=allNodes(repairMount).find(node=>node.id==='worldRepairStatus');
  const nativeStatus=allNodes(proofMount).find(node=>node.getAttribute('role')==='status');
  const output=allNodes(proofMount).find(node=>node.className==='world-native-proof-output');
  return {state,events,runs,repair,proof,status,nativeStatus,output,repairMount,proofMount,
    start:()=>byText(proofMount,'Verify route on NES').click(),cancel:()=>byText(proofMount,'Cancel verification').click(),
    complete:()=>/^Repair verified\./.test(status.textContent)};
}

test('[FAKE OBSERVER] callback is clear-before-start, fresh-result, clear-on-invalidate',async()=>{
  const f=await fixture();assert.equal(f.complete(),false);assert.deepEqual(f.events,[]);
  const pending=f.start();assert.deepEqual(f.events,[null]);
  const run=f.runs[0];run.resolve(fakeProof(run.input));await pending;
  assert.equal(f.events.length,2);assert.equal(f.events[1].revision,f.state.revision);assert.deepEqual(f.events[1].input,run.input);assert.equal(f.complete(),true);
  f.proof.invalidate();assert.equal(f.events.at(-1),null);assert.equal(f.complete(),false);assert.equal(f.output.children.length,0);
});

test('[FAKE OBSERVER] observer exceptions cannot turn a matched result into failure or prevent clear',async()=>{
  const f=await fixture({throws:true}),pending=f.start();f.runs[0].resolve(fakeProof(f.runs[0].input));await pending;
  assert.equal(f.complete(),true);assert.match(f.nativeStatus.textContent,/Recorded route matched/);assert.ok(f.output.children.length);
  assert.doesNotThrow(()=>f.proof.invalidate());assert.equal(f.complete(),false);assert.equal(f.output.children.length,0);
});

for(const outcome of ['resolve','reject'])test('[FAKE OBSERVER] late '+outcome+' after cancellation cannot notify completion or overwrite status',async()=>{
  const f=await fixture(),pending=f.start(),run=f.runs[0];await f.cancel();const count=f.events.length,status=f.nativeStatus.textContent;
  assert.equal(run.options.signal.aborted,true);
  if(outcome==='resolve')run.resolve(fakeProof(run.input));else run.reject(Error('Obsolete failure'));
  await pending;assert.equal(f.events.length,count);assert.equal(f.nativeStatus.textContent,status);assert.equal(f.complete(),false);assert.equal(f.output.children.length,0);
});

for(const mutation of ['revision','unavailable','busy'])test('[FAKE OBSERVER] pending completion is discarded after '+mutation+' without an intermediate refresh',async()=>{
  const f=await fixture(),pending=f.start(),run=f.runs[0];
  if(mutation==='revision')f.state.revision++;else if(mutation==='unavailable')f.state.available=false;else f.state.busy=true;
  run.resolve(fakeProof(run.input));await pending;
  assert.equal(f.events.filter(Boolean).length,0);assert.equal(f.events.at(-1),null);assert.equal(f.complete(),false);assert.equal(f.output.children.length,0);
});

test('[FAKE OBSERVER] older completion cannot win over a fresh verification generation',async()=>{
  const f=await fixture(),first=f.start(),old=f.runs[0];await f.cancel();const second=f.start(),current=f.runs[1];
  old.resolve(fakeProof(old.input));await first;assert.equal(f.events.filter(Boolean).length,0);assert.equal(current.options.signal.aborted,false);
  current.resolve(fakeProof(current.input));await second;assert.equal(f.events.filter(Boolean).length,1);assert.equal(f.complete(),true);
});

for(const field of ['pixels','world','route'])test('[FAKE OBSERVER] repair observer rejects changed '+field+' even when host revision is unchanged',async()=>{
  const f=await fixture(),pending=f.start(),run=f.runs[0],captured=clone(run.input);
  if(field==='pixels')f.state.input.pixels[0]=2;else if(field==='world')f.state.input.world.tiles[candidates[0].index]=1;else f.state.input.route.pop();
  assert.deepEqual(run.input,captured,'Native runner has an immutable-by-copy input snapshot');
  run.resolve(fakeProof(run.input));await pending;assert.equal(f.complete(),false);
});

test('[FAKE OBSERVER] editing and restoring exact input never resurrects an explicitly invalidated completion',async()=>{
  const f=await fixture(),pending=f.start();f.runs[0].resolve(fakeProof(f.runs[0].input));await pending;assert.equal(f.complete(),true);
  f.proof.invalidate();f.state.input.pixels[0]=2;f.repair.refresh();f.state.input.pixels[0]=1;f.repair.refresh();
  assert.equal(f.complete(),false);assert.equal(f.output.children.length,0);
});

let wasmPromise;
const wasm=()=>wasmPromise??=Promise.all(['ca65','ld65'].map(async name=>[name,new Uint8Array(await readFile(new URL('../src/vendor/cc65/'+name+'.wasm',import.meta.url)))])).then(Object.fromEntries);
const identities=[];
async function realProof(input,options) {
  const raw=await proveWorldRoute(input,{...options,compile:async source=>compileInWorker(source,{wasmBinary:await wasm()})});
  return validateWorldNativeResult(raw,input,options);
}
for(const position of [0,candidates.length-1])test('[REAL NATIVE OBSERVER] distinct legal repair '+position+' completes only after actual validated native replay',{timeout:120000},async()=>{
  const candidate=candidates[position],f=await fixture({runProof:realProof,candidate});assert.equal(f.complete(),false);
  await f.start();assert.equal(f.complete(),true,f.nativeStatus.textContent);
  const p=f.events.find(Boolean)?.proof;assert.ok(p);assert.equal(p.status,'matched');assert.equal(p.observations.length,candidate.route.length+1);
  const final=p.observations.at(-1).observed;assert.equal(final.remaining,0);assert.equal(final.won,1);
  const oracle=independentCheckpoints(candidate.world,candidate.route);
  for(let step=0;step<oracle.length;step++){
    const actual=p.observations[step].observed,expected=oracle[step];
    assert.equal(actual.position,expected.position);assert.equal(actual.remaining,expected.remaining);assert.equal(actual.won,expected.won);assert.equal(actual.mapSha256,hash(Uint8Array.from(expected.tiles)));
  }
  identities.push(p.binarySha256);
  console.log('WORLD_REPAIR_OBSERVER_NATIVE '+JSON.stringify({seed:0,removedWall:candidate.index,attempts:p.totalMoves,checkpoints:p.observations.length,won:final.won,inputSha256:p.inputSha256,sourceSha256:p.sourceSha256,binarySha256:p.binarySha256,frameSha256:p.frameSha256,scope:'Real Node compiler/replay/result validator and production UI observer; DOM double, no browser Worker transport'}));
});
test('[REAL NATIVE OBSERVER] two accepted alternative repairs compile to distinct cartridges',()=>{
  assert.equal(identities.length,2);assert.notEqual(identities[0],identities[1]);
});
test('[REAL NATIVE OBSERVER] actual matched unfinished replay cannot award repair completion',{timeout:120000},async()=>{
  const candidate={...candidates[0],route:candidates[0].route.slice(0,1)},f=await fixture({runProof:realProof,candidate});
  await f.start();const p=f.events.find(Boolean)?.proof;assert.ok(p,f.nativeStatus.textContent);assert.equal(p.status,'matched');assert.equal(p.observations.at(-1).observed.won,0);assert.equal(f.complete(),false);
  assert.match(f.status.textContent,/Repair not completed/);
});
