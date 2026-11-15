// Independent boundary tests. One actual bundled-compiler/JSNES fixture; mutation
// cases below are fault injection, not evidence that arbitrary JSON is authentic.
import test from 'node:test';
import assert from 'node:assert/strict';
import {captureCellTraceRequest,validateWorldCellTrace} from '../src/world-cell-trace-result.mjs';
import {traceWorldCell} from '../src/world-cell-trace.mjs';
import {proveWorldRoute} from '../src/world-native-proof.mjs';
import {compileDebugFixture} from './test_world_cell_helpers.mjs';
import {generateWorldSource} from '../src/world-foundry-core.mjs';

const input=()=>{const tiles=Array(192).fill(0);tiles[18]=2;tiles[19]=3;return {world:{tiles,start:17},pixels:Array(64).fill(1),route:['right','right']};};
const request=()=>({input:input(),cellIndex:18,reference:Object.fromEntries(['inputSha256','sourceSha256','binarySha256','frameSha256'].map(k=>[k,'a'.repeat(64)]))});
let saved;
async function fixture(){return saved??=(async()=>{
  const data=input(),built=await compileDebugFixture(generateWorldSource('nes',data.pixels,data.world).source);
  const proof=await proveWorldRoute(data,{compile:async()=>built});
  const captured={input:data,cellIndex:18,reference:Object.fromEntries(Object.keys(request().reference).map(k=>[k,proof[k]]))};
  const raw=await traceWorldCell(captured,{compile:async()=>built});return {request:captured,raw};
})();}

test('request capture takes deep immutable copies without retaining writable arrays',()=>{
  const source=request(),result=captureCellTraceRequest(source);source.input.world.tiles[18]=0;source.input.pixels.fill(3);source.input.route[0]='left';source.reference.frameSha256='b'.repeat(64);
  assert.equal(result.input.world.tiles[18],2);assert.equal(result.input.pixels[0],1);assert.equal(result.input.route[0],'right');assert.equal(result.reference.frameSha256,'a'.repeat(64));
  for(const value of [result,result.input,result.input.world,result.input.world.tiles,result.input.pixels,result.input.route,result.reference])assert.ok(Object.isFrozen(value));
});

for(const [name,mutate]of [
  ['extra outer field',r=>{r.untrusted=true;}],['symbol outer field',r=>{r[Symbol('x')]=0;}],
  ['nonplain request',r=>Object.setPrototypeOf(r,null)],['missing reference field',r=>delete r.reference.frameSha256],
  ['extra reference field',r=>{r.reference.extra='a'.repeat(64);}],['nonplain reference',r=>Object.setPrototypeOf(r.reference,null)],
  ['uppercase digest',r=>{r.reference.inputSha256='A'.repeat(64);}],['short digest',r=>{r.reference.sourceSha256='a'.repeat(63);}],
  ['negative cell',r=>{r.cellIndex=-1;}],['negative zero cell',r=>{r.cellIndex=-0;}],['outside cell',r=>{r.cellIndex=192;}],
  ['fractional cell',r=>{r.cellIndex=1.5;}],['string cell',r=>{r.cellIndex='18';}],['NaN cell',r=>{r.cellIndex=NaN;}],
  ['empty route',r=>{r.input.route=[];}],['sparse route',r=>delete r.input.route[0]],
])test('request rejects '+name,()=>{const value=request();mutate(value);assert.throws(()=>captureCellTraceRequest(value));});

test('request and reference accessors are rejected without execution',()=>{
  for(const [path,key]of [['outer','cellIndex'],['reference','sourceSha256']]){
    const value=request();let reads=0;Object.defineProperty(path==='outer'?value:value.reference,key,{enumerable:true,get(){reads++;throw Error('getter executed');}});
    assert.throws(()=>captureCellTraceRequest(value));assert.equal(reads,0);
  }
});

test('[REAL FIXTURE] summary derives source/ROM/RAM fields and exports no executable bytes',{timeout:30000},async()=>{
  const f=await fixture(),summary=await validateWorldCellTrace(f.raw,f.request);
  assert.equal(summary.format,'second-life-world-cell-trace-summary');assert.equal(summary.sourceToken,'$02');assert.equal(summary.romValue,2);assert.equal(summary.ramAddress,0x312);
  assert.deepEqual(summary.checkpoints.map(p=>[p.frame,p.expectedValue,p.observedValue]),[[60,2,2],[68,0,0],[76,0,0]]);
  assert.equal(summary.checkpoints.at(-1).won,1);assert.equal(Object.hasOwn(summary,'program'),false);assert.equal(Object.hasOwn(summary,'mapSnapshots'),false);
  assert.match(summary.scope,/Not arbitrary assembly, physical hardware, a learning grade or a signed attestation/);
  for(const value of [summary,summary.identities,summary.checkpoints,...summary.checkpoints])assert.ok(Object.isFrozen(value));
});

for(const [name,mutate]of [
  ['unknown outer field',r=>{r.extra=1;}],['symbol outer field',r=>{r[Symbol('x')]=0;}],['nonplain outer record',r=>Object.setPrototypeOf(r,null)],
  ['nonenumerable outer field',r=>Object.defineProperty(r,'cellIndex',{enumerable:false})],['wrong version',r=>{r.version=2;}],
  ['oversize UTF-8 metadata',r=>{r.debugText='é'.repeat(65537);}],['nonstring metadata',r=>{r.debugText={};}],
  ['snapshot array extra key',r=>{r.mapSnapshots.x=0;}],['snapshot array symbol',r=>{r.mapSnapshots[Symbol('x')]=0;}],
  ['snapshot array subclass',r=>Object.setPrototypeOf(r.mapSnapshots,Object.create(Array.prototype))],
  ['frame array hole',r=>delete r.frameCounts[0]],['frame array extra key',r=>{r.frameCounts.x=0;}],
  ['frame array subclass',r=>Object.setPrototypeOf(r.frameCounts,Object.create(Array.prototype))],
  ['258 frames',r=>{r.frameCounts=Array(258).fill(60);}],['nonenumerable frame entry',r=>Object.defineProperty(r.frameCounts,'0',{enumerable:false})],
  ['DataView snapshot',r=>{r.mapSnapshots[0]=new DataView(new ArrayBuffer(192));}],
  ['clamped snapshot',r=>{r.mapSnapshots[0]=new Uint8ClampedArray(r.mapSnapshots[0]);}],
  ['subclass snapshot',r=>{r.mapSnapshots[0]=new(class extends Uint8Array{})(r.mapSnapshots[0]);}],
  ['snapshot symbol',r=>{r.mapSnapshots[0][Symbol('x')]=1;}],['snapshot own slice',r=>{r.mapSnapshots[0].slice=()=>new Uint8Array(192);}],
  ['detached snapshot',r=>structuredClone(r.mapSnapshots[0].buffer,{transfer:[r.mapSnapshots[0].buffer]})],
  ['noninteger later frame',r=>{r.frameCounts[1]=68.5;}],['infinite frame',r=>{r.frameCounts[1]=Infinity;}],
])test('result rejects '+name,async()=>{const f=await fixture(),raw=structuredClone(f.raw);mutate(raw);await assert.rejects(validateWorldCellTrace(raw,f.request));});

test('result, nested proof and array accessors never run',async()=>{
  const f=await fixture();
  for(const path of ['outer','snapshot','frames','proof','observation']){
    const raw=structuredClone(f.raw);let reads=0;
    const [object,key]=path==='outer'?[raw,'proof']:path==='snapshot'?[raw.mapSnapshots,'0']:path==='frames'?[raw.frameCounts,'0']:path==='proof'?[raw.proof,'source']:[raw.proof.observations[0].observed,'position'];
    Object.defineProperty(object,key,{enumerable:true,get(){reads++;throw Error('getter executed');}});
    await assert.rejects(validateWorldCellTrace(raw,f.request));assert.equal(reads,0,path);
  }
});

test('all payload and request copies are captured before the first asynchronous hash',async()=>{
  const f=await fixture(),raw=structuredClone(f.raw),captured=structuredClone(f.request),pending=validateWorldCellTrace(raw,captured);
  raw.mapSnapshots.forEach(bytes=>bytes.fill(255));raw.frameCounts.fill(999);raw.proof.program.fill(0);raw.proof.frame.fill(0);raw.proof.observations[0].observed.position=0;raw.debugText='changed';
  captured.input.world.tiles.fill(0);captured.input.route[0]='left';captured.reference.sourceSha256='0'.repeat(64);
  const result=await pending;assert.equal(result.checkpoints[0].observedValue,2);assert.equal(result.checkpoints[1].observedValue,0);assert.equal(result.checkpoints[0].frame,60);assert.equal(result.checkpoints[0].position,17);
});

for(const shared of [false,true])test((shared?'SharedArrayBuffer':'shared ArrayBuffer')+' subviews are copied into independent validated snapshots',async()=>{
  const f=await fixture(),raw=structuredClone(f.raw),backing=shared?new SharedArrayBuffer(64+192*raw.mapSnapshots.length):new ArrayBuffer(64+192*raw.mapSnapshots.length);
  raw.mapSnapshots=raw.mapSnapshots.map((bytes,i)=>{const view=new Uint8Array(backing,64+i*192,192);view.set(bytes);return view;});
  const pending=validateWorldCellTrace(raw,f.request);new Uint8Array(backing).fill(255);
  const result=await pending;assert.deepEqual(result.checkpoints.map(p=>p.observedValue),[2,0,0]);
});

test('aborting during asynchronous result validation rejects instead of exposing partial summary',async()=>{
  const f=await fixture(),controller=new AbortController(),pending=validateWorldCellTrace(f.raw,f.request,{signal:controller.signal});controller.abort();await assert.rejects(pending,{name:'AbortError'});
});
