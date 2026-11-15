// REAL NATIVE: bundled ca65/ld65 WASM + production JSNES and trace/result APIs.
// Fault-injection cases are identified explicitly. No browser, actual Worker
// transport, CSP, UI, downloads or physical-hardware acceptance is implied.
import test from 'node:test';
import assert from 'node:assert/strict';
import {traceWorldCell,compileWorldWithDebug} from '../src/world-cell-trace.mjs';
import {captureCellTraceRequest,validateWorldCellTrace} from '../src/world-cell-trace-result.mjs';
import {proveWorldRoute} from '../src/world-native-proof.mjs';
import {validateWorldNativeResult} from '../src/world-native-proof-result.mjs';
import {createNesCore} from '../src/emulators/nes-core.mjs';
import {independentCheckpoints} from './test_world_repair_helpers.mjs';
import {makeCellFixture,wasmAssets,hash} from './test_world_cell_helpers.mjs';
const cases=new Map();
async function fixture(seed=0,variant=0){
 const key=seed+':'+variant;
 if(!cases.has(key))cases.set(key,(async()=>{
  const f=await makeCellFixture(seed,variant);
  const prior=await validateWorldNativeResult(await proveWorldRoute(f.input,{compile:async source=>{assert.equal(source,f.source);return f.baseline;}}),f.input);
  assert.equal(prior.status,'matched');
  const reference=Object.fromEntries(['inputSha256','sourceSha256','binarySha256','frameSha256'].map(key=>[key,prior[key]]));
  const requestFor=cellIndex=>({input:structuredClone(f.input),cellIndex,reference:{...reference}});
  return {...f,prior,reference,requestFor};
 })());
 return cases.get(key);
}
async function compile(source){return compileWorldWithDebug(source,{wasmBinary:await wasmAssets()});}
let seedZeroTrace;
async function signalTrace(){
 return seedZeroTrace??=(async()=>{const f=await fixture(),request=f.requestFor(f.input.world.tiles.indexOf(2)),raw=await traceWorldCell(request,{compile}),summary=await validateWorldCellTrace(raw,request);return {f,request,raw,summary};})();
}

for(const [variant,seed]of [0,1,0x12345678,0xFFFFFFFF].entries())test('[REAL NATIVE] source, linked ROM and measured signal mutation seed '+seed,{timeout:120000},async()=>{
 const f=await fixture(seed,variant),cellIndex=f.input.world.tiles.indexOf(2),request=f.requestFor(cellIndex);let compiles=0,cores=0,disposals=0;
 const raw=await traceWorldCell(request,{compile:async source=>{compiles++;assert.equal(source,f.source);return compile(source);},createCore:program=>{
  cores++;assert.deepEqual(program,f.prior.program);const core=createNesCore(program);return {...core,dispose(){disposals++;core.dispose();}};
 }});
 const summary=await validateWorldCellTrace(raw,request),expected=independentCheckpoints(f.input.world,f.input.route);
 assert.equal(compiles,1);assert.equal(cores,1);assert.equal(disposals,1);assert.deepEqual(raw.proof.program,f.prior.program);assert.equal(raw.proof.source,f.prior.source);
 for(const key of Object.keys(f.reference))assert.equal(raw.proof[key],f.reference[key]);
 assert.equal(raw.proof.version,1);assert.equal(Object.hasOwn(raw.proof.observations[0].observed,'mapBytes'),false,'Existing proof schema remains unchanged');
 assert.equal(summary.romValue,2);assert.equal(summary.sourceToken,'$02');assert.equal(summary.checkpoints[0].observedValue,2);assert.equal(summary.checkpoints.at(-1).observedValue,0);
 assert.equal(raw.proof.program[summary.romOffset],2,'Immutable cartridge retains the initial signal after collection');
 assert.equal(raw.mapSnapshots.length,expected.length);assert.equal(raw.frameCounts.length,expected.length);
 for(let i=0;i<expected.length;i++){
  assert.equal(raw.frameCounts[i],60+8*i);assert.deepEqual(Array.from(raw.mapSnapshots[i]),expected[i].tiles);
  assert.equal(hash(raw.mapSnapshots[i]),raw.proof.observations[i].observed.mapSha256);
  assert.equal(summary.checkpoints[i].observedValue,raw.mapSnapshots[i][cellIndex]);assert.equal(summary.checkpoints[i].expectedValue,expected[i].tiles[cellIndex]);
 }
 assert.equal(summary.checkpoints.at(-1).won,1);assert.ok(Object.isFrozen(summary));assert.ok(Object.isFrozen(summary.checkpoints));assert.ok(summary.checkpoints.every(Object.isFrozen));
 assert.equal(f.prior.program.byteLength,40976,'Original proof remains available and undetached');assert.equal(hash(f.prior.program),f.reference.binarySha256);
 console.log('WORLD_CELL_TRACE_REAL_NATIVE '+JSON.stringify({seed,cellIndex,romOffset:summary.romOffset,ramAddress:summary.ramAddress,romValue:2,initialRam:2,finalRam:0,checkpoints:raw.mapSnapshots.length,...f.reference,scope:'Node real bundled compiler, production JSNES and validator; no browser or Worker-transport acceptance'}));
});

test('[REAL NATIVE] repaired floor is measured as zero at boot and every replay checkpoint',{timeout:120000},async()=>{
 const f=await fixture(),request=f.requestFor(f.repair.index),raw=await traceWorldCell(request,{compile}),summary=await validateWorldCellTrace(raw,request);
 assert.equal(summary.tileValue,0);assert.equal(summary.sourceToken,'$00');assert.equal(summary.romValue,0);assert.ok(summary.checkpoints.every(item=>item.observedValue===0&&item.expectedValue===0));
 assert.equal(summary.ramAddress,0x300+f.repair.index);assert.equal(summary.romOffset-summary.tableRomOffset,f.repair.index);
});

test('[REAL NATIVE] result snapshots are copied immediately before any asynchronous hash',{timeout:120000},async()=>{
 const f=await fixture(),request=f.requestFor(f.input.world.tiles.indexOf(2));let mutated=0,disposed=0;
 const raw=await traceWorldCell(request,{compile,createCore:program=>{
  const core=createNesCore(program);return {...core,inspect(address,length){const desc=core.inspect(address,length);if(address===0x300&&length===192)queueMicrotask(()=>{desc.ram.fill(255);mutated++;});return desc;},dispose(){disposed++;core.dispose();}};
 }});
 const summary=await validateWorldCellTrace(raw,request);assert.equal(mutated,raw.mapSnapshots.length);assert.equal(disposed,1);assert.equal(summary.checkpoints[0].observedValue,2);assert.equal(summary.checkpoints.at(-1).observedValue,0);assert.ok(raw.mapSnapshots.every(bytes=>!bytes.includes(255)));
});

for(const which of ['inputSha256','sourceSha256','binarySha256','frameSha256'])test('reject changed reference identity '+which,async()=>{
 const {request,raw}=await signalTrace(),changed=structuredClone(request);changed.reference[which]='0'.repeat(64);
 await assert.rejects(validateWorldCellTrace(raw,changed));
});

for(const [name,mutate]of [
 ['selected cell',r=>{r.cellIndex=(r.cellIndex+1)%192;}],
 ['missing snapshot',r=>{r.mapSnapshots.pop();}],
 ['extra snapshot',r=>{r.mapSnapshots.push(r.mapSnapshots.at(-1).slice());}],
 ['short snapshot',r=>{r.mapSnapshots[0]=r.mapSnapshots[0].slice(0,-1);}],
 ['ordinary array snapshot',r=>{r.mapSnapshots[0]=Array.from(r.mapSnapshots[0]);}],
 ['snapshot extra property',r=>{r.mapSnapshots[0].extra=1;}],
 ['unselected snapshot byte',r=>{r.mapSnapshots[0][191]^=1;}],
 ['selected snapshot byte',r=>{r.mapSnapshots[0][r.cellIndex]^=1;}],
 ['missing frame',r=>{r.frameCounts.pop();}],
 ['wrong boot frame',r=>{r.frameCounts[0]=59;}],
 ['wrong later frame',r=>{r.frameCounts[1]++;}],
 ['string frame',r=>{r.frameCounts[0]='60';}],
 ['old source',r=>{r.proof.source+='; stale';}],
 ['changed cartridge',r=>{r.proof.program[32000]^=1;}],
 ['wrong proof verdict',r=>{r.proof.status='mismatch';}],
 ['wrong debug linkage',r=>{r.debugText=r.debugText.replace('name="WorldData"','name="NoWorldData"');}],
 ['unexpected outer field',r=>{r.inferred=true;}],
 ])test('validator fails closed on '+name,async()=>{
 const {request,raw}=await signalTrace(),changed=structuredClone(raw);mutate(changed);await assert.rejects(validateWorldCellTrace(changed,request));
});

test('validator copies incoming snapshots before asynchronous proof verification',async()=>{
 const {request,raw}=await signalTrace(),copy=structuredClone(raw),pending=validateWorldCellTrace(copy,request);for(const bytes of copy.mapSnapshots)bytes.fill(255);
 const result=await pending;assert.equal(result.checkpoints[0].observedValue,2);assert.equal(result.checkpoints.at(-1).observedValue,0);
});

test('abort before compilation does no compiler or runtime work',async()=>{
 const f=await fixture(),request=f.requestFor(0),controller=new AbortController();controller.abort();let compiled=0,created=0;
 await assert.rejects(traceWorldCell(request,{signal:controller.signal,compile:()=>{compiled++;throw Error('Unexpected compile');},createCore:()=>{created++;throw Error('Unexpected runtime');}}),{name:'AbortError'});
 assert.equal(compiled,0);assert.equal(created,0);
});

test('abort after compilation and before core acquisition cannot replay',async()=>{
 const f=await fixture(),request=f.requestFor(0),controller=new AbortController();let created=0;
 await assert.rejects(traceWorldCell(request,{signal:controller.signal,compile:async source=>{const built=await compile(source);controller.abort();return built;},createCore:()=>{created++;throw Error('Unexpected runtime');}}),{name:'AbortError'});
 assert.equal(created,0);
});

for(const stage of ['core acquisition','boot','first map inspection','later replay'])test('[REAL CORE, FAULT INJECTION] abort at '+stage+' disposes exactly once',async()=>{
 const f=await fixture(),request=f.requestFor(0),controller=new AbortController();let disposed=0,frames=0,inspections=0;
 await assert.rejects(traceWorldCell(request,{signal:controller.signal,compile,createCore:async program=>{
  const core=createNesCore(program);if(stage==='core acquisition')controller.abort();
  return {...core,frame(count){const result=core.frame(count);frames++;if(stage==='boot'&&frames===10||stage==='later replay'&&frames===65)controller.abort();return result;},inspect(address,length){const desc=core.inspect(address,length);if(address===0x300&&length===192){inspections++;if(stage==='first map inspection')controller.abort();}return desc;},dispose(){disposed++;core.dispose();}};
 }}),{name:'AbortError'});
 assert.equal(disposed,1);if(stage==='core acquisition')assert.equal(frames,0);if(stage==='first map inspection')assert.equal(inspections,1);
});

for(const failure of ['inspect throws','bad map length','bad frame count','native mismatch'])test('[REAL CORE, FAULT INJECTION] '+failure+' rejects and disposes once',async()=>{
 const f=await fixture(),request=f.requestFor(0);let disposed=0;
 await assert.rejects(traceWorldCell(request,{compile,createCore:program=>{
  const core=createNesCore(program);return {...core,inspect(address,length){const desc=core.inspect(address,length);if(address===0x300&&length===192){if(failure==='inspect throws')throw Error('Injected inspect failure');if(failure==='bad map length')return {...desc,ram:desc.ram.slice(1)};if(failure==='bad frame count')return {...desc,frames:NaN};if(failure==='native mismatch'){desc.ram[0]^=1;}}return desc;},dispose(){disposed++;core.dispose();}};
 }}));assert.equal(disposed,1);
});

test('mismatched freshly compiled cartridge is rejected before core construction',async()=>{
 const f=await fixture(),request=f.requestFor(0);let cores=0;
 await assert.rejects(traceWorldCell(request,{compile:async source=>{const result=await compile(source);result.program[32000]^=1;result.binarySha256=hash(result.program);return result;},createCore:()=>{cores++;throw Error('Must not execute a different cartridge');}}));assert.equal(cores,0);
});

test('already-aborted validation rejects even a valid complete trace',async()=>{
 const {request,raw}=await signalTrace(),controller=new AbortController();controller.abort();await assert.rejects(validateWorldCellTrace(raw,request,{signal:controller.signal}),{name:'AbortError'});
});

test('trace request capture rejects accessors and sparse route data without invoking accessors',async()=>{
 const f=await fixture(),request=f.requestFor(0);let reads=0;Object.defineProperty(request,'cellIndex',{get(){reads++;return 0;},enumerable:true});assert.throws(()=>captureCellTraceRequest(request));assert.equal(reads,0);
 const sparse=f.requestFor(0);delete sparse.input.route[0];assert.throws(()=>captureCellTraceRequest(sparse));
});

test('[REAL NATIVE] full256-attempt boundary carries exactly257 copied map snapshots',{timeout:120000},async()=>{
 const f=await fixture(),input=structuredClone(f.input);
 while(input.route.length<256)input.route.push('left');
 const prior=await validateWorldNativeResult(await proveWorldRoute(input,{compile:async source=>{assert.equal(source,f.source);return f.baseline;}}),input);
 const request={input,cellIndex:input.world.tiles.indexOf(2),reference:Object.fromEntries(['inputSha256','sourceSha256','binarySha256','frameSha256'].map(key=>[key,prior[key]]))};
 const raw=await traceWorldCell(request,{compile}),summary=await validateWorldCellTrace(raw,request);
 assert.equal(raw.mapSnapshots.length,257);assert.equal(raw.mapSnapshots.reduce((n,bytes)=>n+bytes.byteLength,0),49344);
 assert.equal(summary.checkpoints.length,257);assert.equal(summary.checkpoints.at(-1).frame,2108);assert.equal(summary.checkpoints.at(-1).won,1);
});

test('validator rejects oversize, sparse and accessor snapshot arrays without invoking accessors',async()=>{
 const {request,raw}=await signalTrace();
 const tooMany=structuredClone(raw);tooMany.mapSnapshots=Array.from({length:258},()=>new Uint8Array(192));await assert.rejects(validateWorldCellTrace(tooMany,request));
 const sparse=structuredClone(raw);delete sparse.mapSnapshots[0];await assert.rejects(validateWorldCellTrace(sparse,request));
 const accessor=structuredClone(raw);let reads=0;Object.defineProperty(accessor.mapSnapshots,'0',{get(){reads++;return new Uint8Array(192);},enumerable:true,configurable:true});await assert.rejects(validateWorldCellTrace(accessor,request));assert.equal(reads,0);
});
