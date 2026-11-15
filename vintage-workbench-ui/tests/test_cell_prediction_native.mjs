// REAL NATIVE: actual bundled ca65/ld65 WASM, production JSNES, fresh trace and
// trace validator feed the pure prediction helper. No browser/Worker transport,
// keyboard, download, physical NES or educational-effectiveness claim is made.
import test from 'node:test';
import assert from 'node:assert/strict';
import {captureCellPrediction,evaluateCellPrediction} from '../src/cell-prediction.mjs';
import {traceWorldCell,compileWorldWithDebug} from '../src/world-cell-trace.mjs';
import {validateWorldCellTrace} from '../src/world-cell-trace-result.mjs';
import {proveWorldRoute} from '../src/world-native-proof.mjs';
import {validateWorldNativeResult} from '../src/world-native-proof-result.mjs';
import {generateWorldSource} from '../src/world-foundry-core.mjs';
import {createNesCore} from '../src/emulators/nes-core.mjs';
import {compileDebugFixture,wasmAssets} from './test_world_cell_helpers.mjs';

const referenceKeys=['inputSha256','sourceSha256','binarySha256','frameSha256'];
let saved;
async function fixture(){return saved??=(async()=>{
  const tiles=Array(192).fill(0);tiles[0]=1;tiles[16]=1;tiles[18]=2;tiles[19]=3;tiles[191]=1;
  const input={world:{tiles,start:17},pixels:Array.from({length:64},(_,i)=>i%4),route:['left','right','right','down']};
  const source=generateWorldSource('nes',input.pixels,input.world).source,built=await compileDebugFixture(source);
  const proof=await validateWorldNativeResult(await proveWorldRoute(input,{compile:async value=>{assert.equal(value,source);return built;}}),input);
  assert.equal(proof.status,'matched');const reference=Object.fromEntries(referenceKeys.map(key=>[key,proof[key]]));
  return {input,source,proof,reference};
})();}
const commitment=(f,cellIndex,step,value)=>captureCellPrediction({cellIndex,step,value,routeLength:f.input.route.length,reference:f.reference});
async function fresh(f,cellIndex){
  const request={input:f.input,cellIndex,reference:f.reference},readings=[];let compiles=0,cores=0,disposed=0;
  const raw=await traceWorldCell(request,{compile:async source=>{compiles++;assert.equal(source,f.source);return compileWorldWithDebug(source,{wasmBinary:await wasmAssets()});},createCore:program=>{
    cores++;assert.deepEqual(program,f.proof.program);const core=createNesCore(program);
    return {...core,inspect(address,length){const reading=core.inspect(address,length);if(address===0x300&&length===192)readings.push(reading.ram[cellIndex]);return reading;},dispose(){disposed++;core.dispose();}};
  }});
  const summary=await validateWorldCellTrace(raw,request);
  assert.equal(compiles,1);assert.equal(cores,1);assert.equal(disposed,1);assert.deepEqual(summary.checkpoints.map(point=>point.observedValue),readings);
  for(const key of referenceKeys)assert.equal(summary.identities[key],f.proof[key]);
  return {raw,summary,request,readings};
}

test('[REAL NATIVE] one committed prediction distinguishes blocked move, collected signal and final exit',{timeout:30000},async()=>{
  const f=await fixture(),before=structuredClone(f.input),capture=commitment(f,18,2,0),{summary,readings}=await fresh(f,18);
  assert.deepEqual(readings,[2,2,0,0,0]);assert.equal(summary.romValue,2);assert.equal(summary.sourceToken,'$02');assert.equal(summary.checkpoints[1].position,17);
  assert.equal(summary.checkpoints[3].won,1);assert.equal(summary.checkpoints[4].position,19);
  const correct=evaluateCellPrediction(capture,summary),incorrect=evaluateCellPrediction(commitment(f,18,2,2),summary);
  assert.equal(correct.matched,true);assert.equal(correct.predictedValue,0);assert.equal(correct.observedValue,0);assert.equal(correct.frame,76);
  assert.equal(incorrect.matched,false);assert.equal(incorrect.predictedValue,2);assert.equal(incorrect.observedValue,0);
  assert.equal(evaluateCellPrediction(commitment(f,18,1,2),summary).matched,true);assert.equal(evaluateCellPrediction(commitment(f,18,0,0),summary).matched,false);
  assert.deepEqual(f.input,before);console.log('CELL_PREDICTION_REAL_NATIVE',JSON.stringify({cellIndex:18,step:2,predictedValue:0,observedValue:correct.observedValue,romValue:summary.romValue,frame:correct.frame,checkpoints:summary.checkpoints.length,...f.reference,scope:'Actual local ca65/ld65, JSNES and validators; one prediction, not a learning grade.'}));
});

for(const [cellIndex,value]of [[0,1],[17,0],[19,3],[191,1]])test('[REAL NATIVE] prediction measures tile '+value+' at cell '+cellIndex+' without borrowing the selected signal result',{timeout:30000},async()=>{
  const f=await fixture(),capture=commitment(f,cellIndex,4,value),{summary}=await fresh(f,cellIndex);
  assert.ok(summary.checkpoints.every(point=>point.observedValue===value));assert.equal(evaluateCellPrediction(capture,summary).matched,true);
  const wrong=evaluateCellPrediction(commitment(f,cellIndex,4,(value+1)%4),summary);assert.equal(wrong.matched,false);assert.equal(wrong.observedValue,value);
});

test('[REAL NATIVE, FAULT INJECTION] changed snapshot cannot become checked prediction feedback',{timeout:30000},async()=>{
  const f=await fixture(),capture=commitment(f,18,2,0),{raw,request}=await fresh(f,18),changed=structuredClone(raw);changed.mapSnapshots[2][18]=2;
  let evaluations=0;await assert.rejects(async()=>{const validated=await validateWorldCellTrace(changed,request);evaluations++;return evaluateCellPrediction(capture,validated);});assert.equal(evaluations,0);
});

test('[REAL NATIVE] changed proof identities and changed selected cell fail after a fresh successful trace',{timeout:30000},async()=>{
  const f=await fixture(),{summary}=await fresh(f,18);
  for(const key of referenceKeys){const raw={cellIndex:18,step:2,value:0,routeLength:4,reference:{...f.reference,[key]:'0'.repeat(64)}};assert.throws(()=>evaluateCellPrediction(captureCellPrediction(raw),summary));}
  assert.throws(()=>evaluateCellPrediction(commitment(f,17,2,0),summary));
});
