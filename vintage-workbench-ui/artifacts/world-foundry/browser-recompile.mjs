import assert from 'node:assert/strict';
import {readFile,writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
const base=new URL('../../',import.meta.url).href;
const read=path=>readFile(new URL(path,base));const sha=v=>createHash('sha256').update(v).digest('hex');
const {generateWorldSource,createWorld,serializeWorldDrawing}=await import(base+'src/world-foundry-core.mjs');
const {createFoundryPixels}=await import(base+'src/sprite-foundry-core.mjs');
const {compileInWorker:gb}=await import(base+'src/compilers/rgbds-core.mjs');
const {compileInWorker:nes}=await import(base+'src/compilers/cc65-core.mjs');
const rgbWasm=Object.fromEntries(await Promise.all(Object.entries({rgbasm:'rgbasm-DJFpVymF.wasm',rgblink:'rgblink-w5-xozLA.wasm',rgbfix:'rgbfix-CIGuq3nM.wasm'}).map(async([k,n])=>[k,await read('src/vendor/rgbds/'+n)])));
const ccWasm=Object.fromEntries(await Promise.all(['ca65','ld65'].map(async k=>[k,await read('src/vendor/cc65/'+k+'.wasm')])));
const world=createWorld();world.tiles[34]=1;const pixels=createFoundryPixels();const results=[];
for(const [id,compile,wasmBinary,ext] of [['gameboy',gb,rgbWasm,'gb'],['nes',nes,ccWasm,'nes']]){
 const source=generateWorldSource(id,pixels,world).source;const build=await compile(source,{wasmBinary});const downloaded=await read('artifacts/world-foundry/browser-export.'+ext);assert.deepEqual(Buffer.from(build.program),downloaded);
 results.push({target:id,bytes:downloaded.length,binarySha256:sha(downloaded),recompiledGeneratedSourceSha256:sha(source),exactBrowserDownloadRecompiled:true});
}
const project=JSON.parse((await read('artifacts/world-foundry/browser-export.second-life.json')).toString());const exportedBuild=await nes(project.source,{wasmBinary:ccWasm});assert.equal(exportedBuild.binarySha256,results[1].binarySha256);
await writeFile(new URL('artifacts/world-foundry/browser-world.world.json',base),serializeWorldDrawing(world,pixels)+'\n');
await writeFile(new URL('artifacts/world-foundry/browser-smoke.json',base),JSON.stringify({date:'2026-11-08',surface:'Existing Box Chrome desktop; real localhost UI and production Worker/runtime paths',observed:['Opened Create and selected playable world','Painted row3 column3 wall and retained it across target change','Reviewed and explicitly applied full native assembly','Built and ran real Game Boy and NES world','Observed corresponding native frame and down-step via touch control','Triggered restart and stop','Downloaded native programs; verified files exist with exact bytes','Exported NES source project; exact recompile matches native export'],results,exportedNesSourceSha256:sha(project.source),limits:['Not a physical-console test','No mobile viewport acceptance','WebGL unavailable; fallback only','Browser victory path not completed; full victory/restart covered by actual native CPU/PPU tests','Playwright acceptance script not run because module not installed','Recorded artifacts are limited to this isolated local smoke run'],scope:'Observed manual desktop smoke plus independent real-compiler byte comparison; not full browser acceptance'},null,2)+'\n');
console.log(JSON.stringify(results));
