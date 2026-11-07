// Production CPU/video cores and assemblers, hosted by Node. No browser/device claim.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import vm from 'node:vm';
import {lessonById,lessonVariant} from '../src/learning-catalog.mjs';
import {compileInWorker as gameboy} from '../src/compilers/rgbds-core.mjs';
import {compileInWorker as nes} from '../src/compilers/cc65-core.mjs';
import {compileC64InWorker as c64} from '../src/compilers/c64-compiler-core.mjs';
import {compileAtari800InWorker as atari} from '../src/compilers/atari800-compiler-core.mjs';
import {compileAtari2600InWorker as atari2600} from '../src/compilers/atari2600-compiler-core.mjs';
import {compileSpectrumInWorker as spectrum} from '../src/compilers/spectrum-compiler-core.mjs';
import {createBrowserGameBoyAdapter} from '../src/emulators/browser-gameboy.js';
import {createNesCore} from '../src/emulators/nes-core.mjs';
import {createC64Core} from '../src/emulators/c64-core.mjs';
import {createAtari800Machine} from '../src/emulators/atari800-machine.mjs';
import {createAtari2600Core} from '../src/emulators/atari2600-core.mjs';
import {createSpectrumCore} from '../src/emulators/spectrum-core.mjs';
const read=p=>readFile(new URL(p,import.meta.url)),sha=v=>createHash('sha256').update(v).digest('hex');
const wasmBinary=Object.fromEntries(await Promise.all(['ca65','ld65'].map(async name=>[name,await read('../src/vendor/cc65/'+name+'.wasm')])));
const rgbWasm=Object.fromEntries(await Promise.all(Object.entries({rgbasm:'rgbasm-DJFpVymF.wasm',rgblink:'rgblink-w5-xozLA.wasm',rgbfix:'rgbfix-CIGuq3nM.wasm'}).map(async([name,path])=>[name,await read('../src/vendor/rgbds/'+path)])));
const atariWasm=await read('../src/vendor/atari800/atari800.wasm'),gbWrapper=(await read('../src/vendor/binjgb/binjgb.js')).toString(),gbWasm=await read('../src/vendor/binjgb/binjgb.wasm');
async function gbCore(program){
 const context=vm.createContext({console,WebAssembly,Uint8Array,Int8Array,Uint16Array,Int16Array,Uint32Array,Int32Array,Float32Array,Float64Array,ArrayBuffer,TextDecoder,TextEncoder,setTimeout,clearTimeout,performance,URL});vm.runInContext(gbWrapper,context);
 let callback,rgba,time=0;
 const adapter=createBrowserGameBoyAdapter({runtimeFactory:options=>context.Binjgb({...options,wasmBinary:gbWasm}),requestFrame:fn=>{callback=fn;return 1;},cancelFrame:()=>{callback=null;},createCanvas:()=>({getContext:()=>({createImageData:()=>({data:new Uint8ClampedArray(92160)}),putImageData:image=>{rgba=image.data.slice();}})})});
 await adapter.start({program});
 return {frame(){assert.ok(callback);callback(time);time+=1000/60;return {rgba};},key:(...args)=>adapter.key(...args),releaseKeys:()=>{for(const code of ['ArrowUp','ArrowDown','ArrowLeft','ArrowRight','KeyZ','KeyX','Enter','ShiftRight'])adapter.key(code,false);},dispose:()=>adapter.stop()};
}
const compilers={gameboy:s=>gameboy(s,{wasmBinary:rgbWasm}),nes,c64,atari,atari2600,spectrum};
const cores={gameboy:gbCore,nes:createNesCore,c64:p=>createC64Core(p,{readAsset:readFile}),atari:p=>createAtari800Machine(p,{wasmBinary:atariWasm}),atari2600:createAtari2600Core,spectrum:createSpectrumCore};
const results=[];
const frames=(core,n=30)=>{let last;for(let i=0;i<n;i++)last=core.frame();return last;};
const difference=(a,b)=>{let count=0;for(let i=0;i<a.length;i+=4)if(a[i]!==b[i]||a[i+1]!==b[i+1]||a[i+2]!==b[i+2])count++;return count;};
async function pair(id,work){
 const lesson=lessonById(id),source=(await read('../src/examples/'+lesson.sample)).toString();
 const original=await compilers[lesson.machineId](source,{wasmBinary}),edited=await compilers[lesson.machineId](lessonVariant(lesson,source),{wasmBinary});
 const a=await cores[lesson.machineId](original.program),b=await cores[lesson.machineId](edited.program);
 try{const before=frames(a),after=frames(b);const detail=await work(a,b,before,after);results.push({lessonId:id,originalNativeSha256:original.binarySha256,editedNativeSha256:edited.binarySha256,...detail});}finally{await a.dispose();await b.dispose();}
}
// Startup graphics exercises require a real pixel difference and a stable native
// pixel count where the exact change is independent of palette configuration.
const staticCases={
 'ghost-height':[1,128], 'gameboy-tiles':[2,2],
 'nes-position':[1,128], 'nes-tile-choice':[1,64], 'nes-stars':[1,4096], 'nes-sprite-flip':[1,64],
 'c64-position':[1,1008], 'c64-star-tile':[1,4096], 'c64-sprite-art':[2,2],
 'atari-position':[1,64], 'atari-background':[1000,384*240], 'atari-ripples':[1,16384], 'atari-beacon-shape':[4,4],
 'atari2600-position':[1,128], 'atari2600-height':[1,128], 'atari2600-playfield':[1,160*192], 'atari2600-bitmap':[2,2],
 'spectrum-cell':[128,128], 'spectrum-bitmap':[32,32], 'spectrum-brightness':[64,64],
};
for(const [id,[min,max]] of Object.entries(staticCases))test(id+': documented startup edit reaches the production framebuffer',()=>pair(id,async(a,b,before,after)=>{
 const changedPixels=difference(before.rgba,after.rgba);assert.ok(changedPixels>=min&&changedPixels<=max,`${id}: ${changedPixels} changed pixels`);
 if(id==='nes-position'){assert.equal(a.inspect(0x203,1).ram[0],112);assert.equal(b.inspect(0x203,1).ram[0],144);}
 if(id==='nes-tile-choice')assert.equal(b.inspect(0x201,1).ram[0],3);
 if(id==='nes-sprite-flip')assert.equal(b.inspect(0x206,1).ram[0],0x40);
 if(id==='atari-position'){assert.equal(b.inspect().memory[0x82],24);b.key('Enter',true);frames(b,3);b.releaseKeys();frames(b,3);assert.equal(b.inspect().memory[0x82],20);}
 if(id==='atari-beacon-shape'){const m=b.inspect().memory;assert.equal(m[m[0x80]+256*m[0x81]],0xf0);}
 if(id==='atari2600-position')assert.equal(b.read(0x80),80);
 if(id==='atari2600-height')assert.equal(b.read(0x81),104);
 if(id==='spectrum-cell')assert.equal(b.inspect().memory[0x59af],70);
 if(id==='spectrum-bitmap')assert.equal(b.inspect().memory[0x4000],170);
 if(id==='spectrum-brightness')assert.equal(b.inspect().memory[0x598f],6);
 return {changedPixels,originalFrameSha256:sha(before.rgba),editedFrameSha256:sha(after.rgba),scope:'production framebuffer and specified read-only state checks'};
}));

for(const [id,key] of [['gameboy-palette','KeyZ'],['c64-fire-colour','Space'],['atari2600-fire-mask','Space'],['spectrum-fire-border','Space']])test(id+': actual input reveals the change and release/repress behaves as documented',()=>pair(id,async(a,b,before,after)=>{
 assert.equal(sha(before.rgba),sha(after.rgba),'input-triggered edits must not claim an initial change');
 a.key(key,true);b.key(key,true);const pressedA=frames(a,8),pressedB=frames(b,8);const changedPixels=difference(pressedA.rgba,pressedB.rgba);assert.ok(changedPixels>1000);
 const heldB=frames(b,8);assert.equal(sha(heldB.rgba),sha(pressedB.rgba),'holding does not repeatedly toggle');
 if(id==='atari2600-fire-mask')assert.equal(b.read(0x82),0x84);
 if(id==='spectrum-fire-border')assert.equal(b.inspect().border,2);
 a.releaseKeys();b.releaseKeys();const releasedA=frames(a,8),releasedB=frames(b,8);
 if(id==='spectrum-fire-border'){assert.equal(b.inspect().border,0);assert.equal(sha(releasedB.rgba),sha(after.rgba));}
 else {assert.equal(sha(releasedB.rgba),sha(pressedB.rgba));a.key(key,true);b.key(key,true);assert.equal(sha(frames(a,8).rgba),sha(before.rgba));assert.equal(sha(frames(b,8).rgba),sha(after.rgba));}
 return {changedPixels,inputKey:key,heldStable:true,releaseAndSecondPressVerified:true};
}));

for(const id of ['gameboy-boundary','nes-boundary','c64-boundary','atari-boundary'])test(id+': held input reaches the new bound and can move away',()=>pair(id,async(a,b,before,after)=>{
 assert.equal(sha(before.rgba),sha(after.rgba));
 a.key('ArrowRight',true);b.key('ArrowRight',true);const rightA=frames(a,200),rightB=frames(b,200);assert.notEqual(sha(rightA.rgba),sha(rightB.rgba));assert.equal(sha(frames(b,20).rgba),sha(rightB.rgba),'bound remains stable under held Right');
 if(id==='nes-boundary'){assert.equal(a.inspect(0x203,1).ram[0],240);assert.equal(b.inspect(0x203,1).ram[0],176);}
 if(id==='atari-boundary'){assert.equal(a.inspect().memory[0x82],39);assert.equal(b.inspect().memory[0x82],28);}
 b.releaseKeys();b.key('ArrowLeft',true);const left=frames(b,8);assert.notEqual(sha(left.rgba),sha(rightB.rgba));
 return {heldRightFrames:200,stableAtBound:true,movesAway:true,originalBoundFrameSha256:sha(rightA.rgba),editedBoundFrameSha256:sha(rightB.rgba)};
}));

test('spectrum-delay: real CPU loops reduce updates under the same emulated time',()=>pair('spectrum-delay',async(a,b)=>{
 const firstA=a.inspect().state.l,firstB=b.inspect().state.l;
 a.key('ArrowRight',true);b.key('ArrowRight',true);frames(a,20);frames(b,20);
 const movedA=a.inspect().state.l-firstA,movedB=b.inspect().state.l-firstB;
 assert.ok(movedA>movedB&&movedB>0,`original ${movedA}, edited ${movedB}`);
 assert.ok(movedA/movedB>=1.6&&movedA/movedB<=2.4);
 return {emulatedFrames:20,originalCellUpdates:movedA,editedCellUpdates:movedB,scope:'actual Z80 CPU updates, not wall-clock/browser speed'};
}));

test.after(async()=>{if(process.env.LEARNING_EXPANSION_WRITE_EVIDENCE==='1'){const dir=new URL('../artifacts/learning-expansion/',import.meta.url);await mkdir(dir,{recursive:true});await writeFile(new URL('runtime-evidence.json',dir),JSON.stringify({scope:'Node-hosted production cores; no browser/mobile/physical acceptance or live Kiro claim.',results},null,2)+'\n');}});
