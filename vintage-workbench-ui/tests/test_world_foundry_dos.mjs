// Real production NASM/FreeDOS/v86 build and guest keyboard/framebuffer proof.
// Node Worker bridge and Canvas capture only; no browser, GPU or physical PC claim.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile, writeFile, mkdir} from 'node:fs/promises';
import {Worker} from 'node:worker_threads';
import {createHash} from 'node:crypto';
import {generateWorldSource} from '../src/world-foundry-core.mjs';
import {generateDOSWorld} from '../src/world-foundry-dos.mjs';
import {createBrowserNasmCompiler} from './fixtures/legacy-dos-nasm.mjs';
import {createBrowserDosAdapter} from '../src/emulators/browser-dos.js';
import {runWorldReplay,createWorldReplayAdapter} from '../src/world-replay-native.mjs';
import {captureWorldReplay,validateWorldReplay} from '../src/world-replay-contract.mjs';
const wait=ms=>new Promise(r=>setTimeout(r,ms));
const tiles=Array(192).fill(0);tiles[16]=1;tiles[18]=3;tiles[33]=2;tiles[34]=2;
const options={world:{tiles,start:17},signalCount:2,exit:18,tilePixels:[0,1,2,1,2,3].map(c=>Array(64).fill(c))};
test('validates portable world and tile data',()=>{
 assert.throws(()=>generateDOSWorld({...options,signalCount:1}),/Signal/);
 assert.throws(()=>generateDOSWorld({...options,exit:19}),/Exit/);
 assert.throws(()=>generateDOSWorld({...options,world:{tiles,start:16}}),/floor/);
 assert.throws(()=>generateDOSWorld({...options,tilePixels:[]}),/six/);
 assert.match(generateDOSWorld(options),/cpu 8086/);
});
test('real DOS generated game: collision, all signals, exit, freeze and restart',{timeout:180000},async()=>{
 const records=[];let live=0,maxLive=0,frames=0,last=null;
 const createWorker=script=>{
  assert.equal(live,0,'guests must not overlap');live++;maxLive=Math.max(maxLive,live);
  const thread=new Worker(new URL('./fixtures/v86-node-worker.mjs',import.meta.url),{workerData:{script:String(script)}});
  const record={exit:null};records.push(record);
  const worker={postMessage:(...args)=>thread.postMessage(...args),terminate(){return record.exit??=(thread.terminate().then(()=>{live--;}));}};
  thread.on('message',data=>worker.onmessage?.({data}));thread.on('error',error=>worker.onerror?.(error));return worker;
 };
 const settle=async()=>{await Promise.all(records.map(r=>r.exit).filter(Boolean));assert.equal(live,0);};
 const read=async path=>new Uint8Array(await readFile(new URL(path,import.meta.url)));
 const deps={createWorker,fetchAsset:name=>read('../src/vendor/'+name)};
 const compiler=createBrowserNasmCompiler({...deps,fetchFile:name=>read('./fixtures/private-legacy-nasm/'+name)});
 let build;
 try{build=await compiler.compile(generateWorldSource('dos',Array(64).fill(3),options.world).source,{timeoutMs:60000});}finally{compiler.dispose();await settle();}
 const canvas={width:0,height:0,getContext:()=>({createImageData:(w,h)=>({data:new Uint8ClampedArray(w*h*4)}),putImageData:image=>{last=image.data.slice();}})};
 const adapter=createBrowserDosAdapter({...deps,createCanvas:()=>canvas,onFrame:()=>frames++});
 const pixel=(x,y)=>last&&canvas.width===320&&canvas.height===200?[...last.slice((y*320+x)*4,(y*320+x)*4+3)]:null;
 const at=index=>pixel(32+(index%16)*16+6,Math.floor(index/16)*16+8);
 const white=[255,255,255],black=[0,0,0],green=[87,255,87];
 const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
 const until=async(predicate,label)=>{for(let i=0;i<750;i++){if(predicate())return;await wait(20);}assert.fail(label+JSON.stringify({player17:at(17),player18:at(18),player33:at(33),player34:at(34),strip:pixel(32,192)}));};
 const press=async code=>{adapter.key(code,true);await wait(65);adapter.key(code,false);await wait(160);};
 const observations=[];
 const check=async(label,fn)=>{await until(fn,label);observations.push(label);};
 try{
  await adapter.start({program:build.program});
  await check('player starts at portable start',()=>same(at(17),white));
  await press('ArrowLeft');await check('wall blocks movement',()=>same(at(17),white));
  await press('ArrowRight');await check('locked exit blocks movement',()=>same(at(17),white));
  await press('ArrowDown');await check('first signal collected',()=>same(at(33),white)&&same(pixel(48,192),black));
  await press('ArrowUp');await press('ArrowRight');await check('exit remains locked with one signal left',()=>same(at(17),white));
  await press('ArrowDown');await press('ArrowRight');
  await check('all signals collected, exit visibly opens',()=>same(at(34),white)&&same(at(18),black)&&same(pixel(32,192),black));
  await press('ArrowUp');await check('entering open exit wins',()=>same(at(18),white)&&same(pixel(32,192),white));
  await press('ArrowRight');await check('win freezes movement',()=>same(at(18),white)&&same(at(19),black));
  await press('KeyZ');await check('restart restores player and both signals',()=>same(at(17),white)&&same(at(33),green)&&same(at(34),green)&&same(pixel(48,192),green));
  await press('ArrowUp');await check('top edge reachable',()=>same(at(1),white));
  await press('ArrowUp');await check('top edge blocks movement',()=>same(at(1),white));
  await press('ArrowLeft');await check('top left reachable',()=>same(at(0),white));
  await press('ArrowLeft');await check('left edge does not wrap',()=>same(at(0),white));
  await adapter.stop();await settle();
  const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
  const replay=captureWorldReplay({target:'dos',world:options.world,pixels:Array(64).fill(3),route:['down','right'],attempt:2,alternate:'up',cell:0});
  const result=await runWorldReplay(replay,{
   compilerFor:()=>async()=>build,
   adapterFor:async()=>{
    const adapter=await createWorldReplayAdapter('dos',replay.world,{dosDependencies:deps});
    // This Node bridge must await the termination acknowledgment; Worker.terminate is synchronous at the browser API boundary.
    return {async boot(media,signal){
      const lane=await adapter.boot(media,signal);
      return {...lane,async dispose(){await lane.dispose();await settle();}};
    }};
   },
  });
  const comparison=validateWorldReplay(result,replay);
  assert.deepEqual(comparison.baseline.reading,{tile:null,position:null,remaining:0});
  assert.deepEqual(comparison.alternate.reading,{tile:null,position:null,remaining:1});
  observations.push('DOS same-COM replay: VGA counter differs, zero versus one');
  await settle();
  assert.equal(sha(build.program),build.binarySha256);
 }finally{await adapter.dispose();await settle();}
 const report={passed:true,scope:'Actual production NASM in FreeDOS/v86, then generated COM running in a fresh v86 guest. Canvas capture under Node, not browser/device QA.',binarySha256:build.binarySha256,sourceSha256:build.sourceSha256,nativeBytes:build.program.length,frames,workerLifecycle:{created:records.length,maxLive,remaining:live},observations,keyboard:'BIOS typematic repeat is accepted as additional steps; Z restarts.',unverified:['browser presentation','physical DOS PC'],timestamp:new Date().toISOString()};
 if(process.env.WORLD_FOUNDRY_WRITE_EVIDENCE==='1'){const dir=new URL('../artifacts/world-foundry-dos/',import.meta.url);await mkdir(dir,{recursive:true});await writeFile(new URL('native-evidence.json',dir),JSON.stringify(report,null,2)+'\n');}
 console.log(JSON.stringify(report));
});
