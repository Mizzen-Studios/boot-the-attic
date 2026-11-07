// Regression distilled from an independent source review. All pixels are emitted
// by the production cores, never fixture images. This is not browser/WebGL QA.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {LEARNING_LESSONS,lessonVariant} from '../src/learning-catalog.mjs';
import {compileInWorker as nes} from '../src/compilers/cc65-core.mjs';
import {compileC64InWorker as c64} from '../src/compilers/c64-compiler-core.mjs';
import {compileAtari2600InWorker as atari2600} from '../src/compilers/atari2600-compiler-core.mjs';
import {compileAtari800InWorker as atari} from '../src/compilers/atari800-compiler-core.mjs';
import {compileSpectrumInWorker as spectrum} from '../src/compilers/spectrum-compiler-core.mjs';
import {createNesCore} from '../src/emulators/nes-core.mjs';
import {createC64Core} from '../src/emulators/c64-core.mjs';
import {createSpectrumCore} from '../src/emulators/spectrum-core.mjs';
import {createAtari2600Core} from '../src/emulators/atari2600-core.mjs';
import {createAtari800Machine} from '../src/emulators/atari800-machine.mjs';
const wasmBinary=Object.fromEntries(await Promise.all(['ca65','ld65'].map(async name=>[name,await readFile(new URL('../src/vendor/cc65/'+name+'.wasm',import.meta.url))])));
const atariWasm=await readFile(new URL('../src/vendor/atari800/atari800.wasm',import.meta.url)),sha=value=>createHash('sha256').update(value).digest('hex');
const compilers={nes,c64,spectrum,atari2600,atari},cores={nes:createNesCore,c64:p=>createC64Core(p,{readAsset:readFile}),spectrum:createSpectrumCore,atari2600:createAtari2600Core,atari:p=>createAtari800Machine(p,{wasmBinary:atariWasm})};
const expected={spectrum:[64,[255,255,0,255],[255,0,0,255]],nes:[1917,[60,171,255,255],[188,25,0,255]],c64:[61713,[0,0,0,255],[46,44,155,255]],atari:[8,[235,215,126,255],[132,55,63,255]],atari2600:[18292,[50,132,50,255],[45,50,184,255]]};
const results=[];
for(const lesson of LEARNING_LESSONS.filter(item=>['spectrum-attributes','nes-palette','c64-background','atari-colour','atari2600-colour'].includes(item.id)))test(lesson.id+': the documented palette effect reaches real framebuffer pixels',async()=>{
 const sample=await readFile(new URL('../src/examples/'+lesson.sample,import.meta.url),'utf8'),variant=lessonVariant(lesson,sample);
 const original=await compilers[lesson.machineId](sample,{wasmBinary}),edited=await compilers[lesson.machineId](variant,{wasmBinary});
 const a=await cores[lesson.machineId](original.program),b=await cores[lesson.machineId](edited.program);
 try{
  let before,after;for(let frame=0;frame<60;frame++){before=a.frame();after=b.frame();}
  let changed=0,first=null;for(let i=0;i<before.rgba.length;i+=4)if(before.rgba[i]!==after.rgba[i]||before.rgba[i+1]!==after.rgba[i+1]||before.rgba[i+2]!==after.rgba[i+2]){changed++;first??={original:[...before.rgba.slice(i,i+4)],edited:[...after.rgba.slice(i,i+4)]};}
  const [count,oldColour,newColour]=expected[lesson.machineId];assert.equal(changed,count);assert.deepEqual(first.original,oldColour);assert.deepEqual(first.edited,newColour);
  const result={lessonId:lesson.id,emulatedFrames:60,changedPixels:changed,firstChangedColour:first,originalFrameSha256:sha(before.rgba),editedFrameSha256:sha(after.rgba)};
  if(lesson.machineId==='nes'){a.key('KeyZ',true);for(let n=0;n<3;n++)before=a.frame();assert.equal(sha(before.rgba),sha(after.rgba));result.originalAButtonMatchesEdited=true;}
  results.push(result);
 }finally{a.dispose();b.dispose();}
});
test.after(async()=>{if(process.env.LEARNING_WRITE_EVIDENCE==='1'){const dir=new URL('../artifacts/learning/',import.meta.url);await mkdir(dir,{recursive:true});await writeFile(new URL('palette-evidence.json',dir),JSON.stringify({scope:'Production assemblers and cores at frame 60. No browser, physical hardware or live Kiro claim.',results},null,2)+'\n');}});
