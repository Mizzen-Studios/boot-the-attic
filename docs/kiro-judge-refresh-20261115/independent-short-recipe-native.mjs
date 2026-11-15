// Independent native check of the documentation's exact default-map four-Right recipe.
// Usage: node --wasm-num-compilation-tasks=0 --no-wasm-tier-up independent-short-recipe-native.mjs /path/to/vintage-workbench-ui
import assert from 'node:assert/strict';
import {pathToFileURL} from 'node:url';
import {resolve} from 'node:path';
assert.ok(process.argv[2], 'Supply the hash-verified vintage-workbench-ui directory.');
const base=pathToFileURL(resolve(process.argv[2])+'/').href;
const {createWorld,generateWorldSource}=await import(base+'src/world-foundry-core.mjs');
const {createFoundryPixels}=await import(base+'src/sprite-foundry-core.mjs');
const {proveWorldRoute}=await import(base+'src/world-native-proof.mjs');
const {validateWorldNativeResult}=await import(base+'src/world-native-proof-result.mjs');
const {traceWorldCell,compileWorldWithDebug}=await import(base+'src/world-cell-trace.mjs');
const {validateWorldCellTrace}=await import(base+'src/world-cell-trace-result.mjs');
const {captureCellPrediction,evaluateCellPrediction}=await import(base+'src/cell-prediction.mjs');
const {compileDebugFixture,wasmAssets}=await import(base+'tests/test_world_cell_helpers.mjs');
const input={world:createWorld(),pixels:createFoundryPixels(),route:Array(4).fill('right')};
const source=generateWorldSource('nes',input.pixels,input.world).source;
const proof=await validateWorldNativeResult(await proveWorldRoute(input,{compile:compileDebugFixture}),input);
const reference=Object.fromEntries(['inputSha256','sourceSha256','binarySha256','frameSha256'].map(key=>[key,proof[key]]));
const request={input,cellIndex:37,reference};
const raw=await traceWorldCell(request,{compile:async s=>{assert.equal(s,source);return compileWorldWithDebug(s,{wasmBinary:await wasmAssets()});}});
const trace=await validateWorldCellTrace(raw,request);
const prediction=value=>evaluateCellPrediction(captureCellPrediction({cellIndex:37,step:4,value,routeLength:4,reference}),trace);
assert.equal(proof.status,'matched');assert.equal(proof.observations.at(-1).observed.remaining,2);assert.equal(proof.observations.at(-1).observed.won,0);
assert.equal(trace.sourceToken,'$02');assert.equal(trace.sourceLineNumber,292);assert.equal(trace.tokenColumn,27);assert.equal(trace.romOffset,0x255);assert.equal(trace.cpuAddress,0x8245);assert.equal(trace.ramAddress,0x325);assert.equal(trace.romValue,2);assert.equal(trace.checkpoints[4].frame,92);assert.equal(trace.checkpoints[4].observedValue,0);assert.equal(prediction(2).matched,false);assert.equal(prediction(0).matched,true);
console.log('INDEPENDENT_SHORT_RECIPE_NATIVE '+JSON.stringify({scope:'Exact 42110aee source; Node real compiler and production NES core. No browser, download, launch or hosted acceptance.',cellIndex:37,attempts:4,signalsRemaining:2,won:false,sourceToken:trace.sourceToken,sourceLineNumber:trace.sourceLineNumber,tokenColumn:trace.tokenColumn,romOffset:trace.romOffset,cpuAddress:trace.cpuAddress,ramAddress:trace.ramAddress,romValue:trace.romValue,observedRAM:0,frame:92,signalGuessMatched:false,floorGuessMatched:true,...reference}));
