// Production assemblers and binjgb, with Node-hosted WASM. No live Kiro or browser claim.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {Worker} from 'node:worker_threads';
import vm from 'node:vm';
import {LEARNING_LESSONS,lessonVariant} from '../src/learning-catalog.mjs';
import {createLearningState} from '../src/learning-state.mjs';
import {createProject,ProjectStore} from '../src/project-state.js';
import {prepareWorkspaceBuild} from '../src/workspace-source.mjs';
import {compileInWorker as rgbds} from '../src/compilers/rgbds-core.mjs';
import {compileInWorker as nes} from '../src/compilers/cc65-core.mjs';
import {compileC64InWorker as c64} from '../src/compilers/c64-compiler-core.mjs';
import {compileAtari2600InWorker as atari2600} from '../src/compilers/atari2600-compiler-core.mjs';
import {compileAtari800InWorker as atari} from '../src/compilers/atari800-compiler-core.mjs';
import {compileSpectrumInWorker as spectrum} from '../src/compilers/spectrum-compiler-core.mjs';
import {createBrowserDosAdapter} from '../src/emulators/browser-dos.js';
import {createBrowserNasmCompiler} from './fixtures/legacy-dos-nasm.mjs';
import {createAtari800Machine} from '../src/emulators/atari800-machine.mjs';
import {createBrowserGameBoyAdapter} from '../src/emulators/browser-gameboy.js';
const read=path=>readFile(new URL(path,import.meta.url)),sha=value=>createHash('sha256').update(value).digest('hex');
const rgbWasm=Object.fromEntries(await Promise.all(Object.entries({rgbasm:'rgbasm-DJFpVymF.wasm',rgblink:'rgblink-w5-xozLA.wasm',rgbfix:'rgbfix-CIGuq3nM.wasm'}).map(async([name,path])=>[name,await read('../src/vendor/rgbds/'+path)])));
const ccWasm=Object.fromEntries(await Promise.all(['ca65','ld65'].map(async name=>[name,await read('../src/vendor/cc65/'+name+'.wasm')])));
const wrappers={gameboy:s=>rgbds(s,{wasmBinary:rgbWasm}),nes:s=>nes(s,{wasmBinary:ccWasm}),c64:s=>c64(s,{wasmBinary:ccWasm}),atari2600:s=>atari2600(s,{wasmBinary:ccWasm}),atari:s=>atari(s,{wasmBinary:ccWasm}),spectrum};
const evidence=[];
for(const lesson of LEARNING_LESSONS.filter(item=>item.machineId!=='dos'))test(lesson.id+': documented edit compiles into different real native bytes',async()=>{
 const sample=(await read('../src/examples/'+lesson.sample)).toString('utf8'),variant=lessonVariant(lesson,sample);
 const a=await wrappers[lesson.machineId](sample);let source=variant,prepared=null;
 if(lesson.requiresWorkspace){
  const line=variant.split('\n').find(line=>line.startsWith(lesson.to));
  const store=new ProjectStore(createProject('gameboy'));
  store.edit({files:[{id:'main',path:'GARDEN.ASM',source:variant.replace(line,'INCLUDE "config.inc"')},{id:'config',path:'config.inc',source:line}],entryFileId:'main',activeFileId:'config'});
  prepared=prepareWorkspaceBuild(store.snapshot,'GARDEN.ASM');source=prepared.source;assert.equal(source,variant);assert.equal(prepared.dependencies.length,2);
 }
 const b=await wrappers[lesson.machineId](source);assert.notEqual(sha(a.program),sha(b.program));
 evidence.push({lessonId:lesson.id,machineId:lesson.machineId,sourceSha256:sha(source),originalNativeSha256:sha(a.program),editedNativeSha256:sha(b.program),nativeBytes:b.program.length,dependencies:prepared?.dependencies.length||1,scope:'real assembler; runtime not asserted by this test'});
});
test('DOS lesson: genuine NASM/v86 compiles original and edited banner',{timeout:180000},async()=>{
 const threads=[];
 const createWorker=script=>{const thread=new Worker(new URL('./fixtures/v86-node-worker.mjs',import.meta.url),{workerData:{script:String(script)}});threads.push(thread);const wrapper={postMessage:(...args)=>thread.postMessage(...args),terminate:()=>thread.terminate()};thread.on('message',data=>wrapper.onmessage?.({data}));thread.on('error',error=>wrapper.onerror?.(error));return wrapper;};
 const compiler=createBrowserNasmCompiler({createWorker,fetchAsset:async name=>new Uint8Array(await read('../src/vendor/'+name)),fetchFile:async name=>new Uint8Array(await read('./fixtures/private-legacy-nasm/'+name))});
 try{const lesson=LEARNING_LESSONS.find(item=>item.machineId==='dos'),sample=(await read('../src/programs/dos/KEYPROOF.asm')).toString('utf8'),source=lessonVariant(lesson,sample),a=await compiler.compile(sample),b=await compiler.compile(source);assert.notEqual(a.binarySha256,b.binarySha256);assert.ok(Buffer.from(b.program).includes(Buffer.from('MY FIRST / BROWSER-BUILT DOS')));let stdout='',frameCount=0;const adapter=createBrowserDosAdapter({createWorker,fetchAsset:async name=>new Uint8Array(await read('../src/vendor/'+name)),onOutput:text=>{stdout+=text;},onFrame:()=>frameCount++,createCanvas:()=>({getContext:()=>({createImageData:(width,height)=>({data:new Uint8ClampedArray(width*height*4)}),putImageData(){}})})});
  const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms));
  try{await adapter.start({program:b.program});for(let n=0;n<500&&!stdout.includes('MY FIRST / BROWSER-BUILT DOS');n++)await wait(20);assert.ok(stdout.includes('MY FIRST / BROWSER-BUILT DOS'));adapter.key('ShiftLeft',true);adapter.key('KeyA',true);await wait(40);adapter.key('KeyA',false);adapter.key('ShiftLeft',false);for(let n=0;n<500&&!stdout.includes('0x41');n++)await wait(20);assert.ok(stdout.includes('0x41'),'Shift+A reaches the actual DOS program as ASCII 0x41');assert.ok(frameCount>0);}finally{await adapter.dispose();}
  evidence.push({lessonId:lesson.id,machineId:'dos',sourceSha256:sha(source),originalNativeSha256:a.binarySha256,editedNativeSha256:b.binarySha256,nativeBytes:b.program.length,scope:'real NASM and actual v86 runtime',observedBanner:'MY FIRST / BROWSER-BUILT DOS',observedShiftA:'0x41',frames:frameCount});}finally{compiler.dispose();await Promise.all(threads.map(thread=>thread.terminate()));}
});
test('flagship: actual lesson model + RGBDS + binjgb move the sprite exactly 16 pixels',{timeout:60000},async()=>{
 const lesson=LEARNING_LESSONS[0],sample=(await read('../src/examples/'+lesson.sample)).toString('utf8'),variant=lessonVariant(lesson,sample),model=createLearningState();
 model.observe('sample',{machineId:'gameboy',source:sample});model.select(lesson.id);model.predict(lesson.prediction.answer);
 const wrapper=await read('../src/vendor/binjgb/binjgb.js'),wasm=await read('../src/vendor/binjgb/binjgb.wasm');
 async function run(source,epoch){
  const build={...await wrappers.gameboy(source),source,kind:'compiled'};
  const context=vm.createContext({console,WebAssembly,Uint8Array,Int8Array,Uint16Array,Int16Array,Uint32Array,Int32Array,Float32Array,Float64Array,ArrayBuffer,TextDecoder,TextEncoder,setTimeout,clearTimeout,performance,URL});vm.runInContext(wrapper.toString('utf8'),context);
  let callback,pixels;
  const adapter=createBrowserGameBoyAdapter({runtimeFactory:options=>context.Binjgb({...options,wasmBinary:wasm}),requestFrame:fn=>{callback=fn;return 1;},cancelFrame:()=>{callback=null;},onFrame:()=>model.observe('frame',{machineId:'gameboy',build,epoch}),createCanvas:()=>({getContext:()=>({createImageData:()=>({data:new Uint8ClampedArray(92160)}),putImageData:image=>{pixels=image.data.slice();}})})});
  try{await adapter.start({program:build.program});model.observe('started',{machineId:'gameboy',build,epoch});for(let n=0;n<60;n++){assert.ok(callback);callback(n*1000/60);}return {build,pixels};}finally{await adapter.stop();}
 }
 const lines=variant.split('\n'),startIndexes=lines.flatMap((text,index)=>/^[ \t]*(?:DEF[ \t]+)?START_X\b/.test(text)?[index]:[]);
 assert.equal(startIndexes.length,1,'exactly one START_X directive line in the prescribed variant');
 const eol=lines[startIndexes[0]].endsWith('\r')?'\r':'';lines[startIndexes[0]]='\tDEF START_X\tEQU   96 ; learner comment'+eol;
 const formatted=lines.join('\n');assert.notEqual(formatted,variant);
 lines.forEach((text,index)=>{if(index!==startIndexes[0])assert.equal(text,variant.split('\n')[index]);});
 const original=await run(sample,1),edited=await run(formatted,2),prescribed=await wrappers.gameboy(variant);
 assert.equal(Buffer.compare(Buffer.from(edited.build.program),Buffer.from(prescribed.program)),0,'formatted START_X line assembles to byte-identical native output as the prescribed exact variant');
 const current={machineId:'gameboy',source:formatted,build:edited.build,buildCurrent:true};
 assert.equal(model.snapshot(current).step,5);
 let changed=0;for(let y=0;y<144;y++)for(let x=0;x<160;x++){const i=(y*160+x)*4;if(original.pixels[i]!==edited.pixels[i]){changed++;assert.ok(y>=56&&y<64&&((x>=72&&x<80)||(x>=88&&x<96)));}}
 assert.ok(changed>0&&changed<=128);for(let y=56;y<64;y++)for(let x=72;x<80;x++)assert.deepEqual(original.pixels.slice((y*160+x)*4,(y*160+x)*4+4),edited.pixels.slice((y*160+x+16)*4,(y*160+x+16)*4+4));
 model.inspect(current);assert.equal(model.snapshot(current).complete,false,'pixels verified by this test never silently tick the learner self-report');
 model.reflect({observed:true,answer:lesson.answer},current);assert.equal(model.snapshot(current).complete,true);
 evidence.push({lessonId:lesson.id,scope:'real RGBDS + binjgb + production lesson model; test supplies the explicitly labeled learner answer',changedPixels:changed,horizontalMovementPixels:16,originalFrameSha256:sha(original.pixels),editedFrameSha256:sha(edited.pixels)});
});
test('Atari lesson changes the persistent beacon colour in the production Atari800 core',async()=>{
 const lesson=LEARNING_LESSONS.find(item=>item.machineId==='atari'),sample=(await read('../src/examples/'+lesson.sample)).toString('utf8'),variant=lessonVariant(lesson,sample);
 const wasmBinary=await read('../src/vendor/atari800/atari800.wasm');
 async function frames(source){const built=await wrappers.atari(source),machine=await createAtari800Machine(built.program,{wasmBinary});try{const images=[];for(let i=0;i<12;i++)images.push(machine.frame().rgba);machine.key('Space',true);const fire=machine.frame(3).rgba;machine.releaseKeys();const released=machine.frame(3).rgba;return {built,images,fire,released};}finally{machine.dispose();}}
 const original=await frames(sample),edited=await frames(variant);
 // A startup-only edit is overwritten before the displayed loop. Preserve the
 // regression so a compiling-but-invisible challenge cannot return unnoticed.
 const overwritten=await frames(sample.replace('lda #$2e\n  sta $d018','lda #$46\n  sta $d018'));
 assert.notEqual(original.built.binarySha256,overwritten.built.binarySha256);
 for(let i=0;i<12;i++){assert.equal(sha(original.images[i]),sha(overwritten.images[i]));if(i>0)assert.notEqual(sha(original.images[i]),sha(edited.images[i]));}
 assert.equal(sha(edited.released),sha(edited.images.at(-1)),'releasing fire restores the edited normal colour');assert.notEqual(sha(edited.fire),sha(edited.released));
 let changed=0;const before=original.images.at(-1),after=edited.images.at(-1);for(let i=0;i<before.length;i+=4)if(before[i]!==after[i]||before[i+1]!==after[i+1]||before[i+2]!==after[i+2])changed++;
 assert.ok(changed>0&&changed<=32,'only the small beacon region changes');
 evidence.push({lessonId:lesson.id,scope:'production Atari800 7.2.1 WASM; 12 frames per original and changed native program',changedPixels:changed,originalFrameSha256:sha(before),editedFrameSha256:sha(after),fireReleaseRestoresEditedColour:true,startupOnlyChangeVerifiedInvisible:true});
});
test.after(async()=>{if(process.env.LEARNING_WRITE_EVIDENCE==='1'){const dir=new URL('../artifacts/learning/',import.meta.url);await mkdir(dir,{recursive:true});await writeFile(new URL('native-evidence.json',dir),JSON.stringify({scope:'Node-hosted production assembler/runtime tests. No browser, physical hardware, account or live Kiro claim.',results:evidence},null,2)+'\n');}});
