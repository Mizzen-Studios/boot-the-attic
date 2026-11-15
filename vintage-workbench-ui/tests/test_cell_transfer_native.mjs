// REAL NATIVE: guided question selection followed by independent fresh bundled
// ca65/ld65 + JSNES traces. No browser, physical NES or learning-transfer claim.
import test from 'node:test';
import assert from 'node:assert/strict';
import {chooseCellTransfer} from '../src/cell-transfer.mjs';
import {captureCellPrediction,evaluateCellPrediction} from '../src/cell-prediction.mjs';
import {createWorld,generateWorldSource} from '../src/world-foundry-core.mjs';
import {proveWorldRoute} from '../src/world-native-proof.mjs';
import {validateWorldNativeResult} from '../src/world-native-proof-result.mjs';
import {traceWorldCell,compileWorldWithDebug} from '../src/world-cell-trace.mjs';
import {validateWorldCellTrace} from '../src/world-cell-trace-result.mjs';
import {createNesCore} from '../src/emulators/nes-core.mjs';
import {compileDebugFixture,wasmAssets} from './test_world_cell_helpers.mjs';

test('[REAL NATIVE] collected cell 37 guides a blank new question at cell 147, then a fresh replay supplies its answer',{timeout:30000},async()=>{
  const input={world:createWorld(),pixels:Array.from({length:64},(_,i)=>i%4),route:Array(4).fill('right')},before=structuredClone(input),source=generateWorldSource('nes',input.pixels,input.world).source;
  const built=await compileDebugFixture(source),proof=await validateWorldNativeResult(await proveWorldRoute(input,{compile:async()=>built}),input);assert.equal(proof.status,'matched');
  const reference=Object.fromEntries(['inputSha256','sourceSha256','binarySha256','frameSha256'].map(key=>[key,proof[key]]));let compiles=0,cores=0,disposals=0;
  async function fresh(cellIndex){
    const request={input,cellIndex,reference},measured=[];
    const raw=await traceWorldCell(request,{compile:async text=>{compiles++;assert.equal(text,source);return compileWorldWithDebug(text,{wasmBinary:await wasmAssets()});},createCore:program=>{
      cores++;assert.deepEqual(program,proof.program);const core=createNesCore(program);return {...core,inspect(address,length){const result=core.inspect(address,length);if(address===0x300&&length===192)measured.push(result.ram[cellIndex]);return result;},dispose(){disposals++;core.dispose();}};
    }});
    const summary=await validateWorldCellTrace(raw,request);assert.deepEqual(summary.checkpoints.map(point=>point.observedValue),measured);return {raw,request,summary,measured};
  }
  const first=await fresh(37);assert.deepEqual(first.measured,[2,2,2,2,0]);assert.equal(first.summary.romValue,2);
  const firstPrediction=captureCellPrediction({cellIndex:37,step:4,value:0,routeLength:4,reference}),firstFeedback=evaluateCellPrediction(firstPrediction,first.summary);assert.equal(firstFeedback.matched,true);
  const chosen=chooseCellTransfer({world:input.world,route:input.route,seenCells:[37],previousCell:37,previousObservedValue:firstFeedback.observedValue});
  assert.deepEqual(chosen,{cellIndex:147,step:4});assert.deepEqual(Reflect.ownKeys(chosen),['cellIndex','step']);assert.equal(compiles,1);assert.equal(cores,1);assert.equal(disposals,1);
  // Selection alone supplied no answer and performed no fresh native run.
  const guess=captureCellPrediction({...chosen,value:2,routeLength:4,reference}),second=await fresh(chosen.cellIndex),feedback=evaluateCellPrediction(guess,second.summary);
  assert.deepEqual(second.measured,[2,2,2,2,2]);assert.equal(feedback.observedValue,2);assert.equal(feedback.matched,true);assert.equal(evaluateCellPrediction({...guess,value:0},second.summary).matched,false);
  assert.equal(compiles,2);assert.equal(cores,2);assert.equal(disposals,2);assert.notEqual(second.summary,first.summary);assert.notEqual(second.summary.cellIndex,first.summary.cellIndex);
  for(const key of Object.keys(reference))assert.equal(second.summary.identities[key],reference[key]);assert.deepEqual(input,before);
  const next=chooseCellTransfer({world:input.world,route:input.route,seenCells:[37,147],previousCell:147,previousObservedValue:feedback.observedValue});assert.deepEqual(next,{cellIndex:174,step:4});assert.equal(compiles,2);
  const corrupted=structuredClone(second.raw);corrupted.mapSnapshots[4][147]=0;await assert.rejects(validateWorldCellTrace(corrupted,second.request));
  console.log('CELL_TRANSFER_REAL_NATIVE',JSON.stringify({first:{cellIndex:37,step:4,observedValue:firstFeedback.observedValue},second:{...chosen,observedValue:feedback.observedValue},compiles,cores,disposals,...reference,scope:'Two actual local traces; guided next practice, not educational-effectiveness or physical-hardware evidence.'}));
});
