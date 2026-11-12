// Real RGBDS and binjgb WASM integration. No browser/physical-hardware claim.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import vm from 'node:vm';
const ui = process.env.SECOND_LIFE_UI_ROOT ? pathToFileURL(resolve(process.env.SECOND_LIFE_UI_ROOT)+'/') : new URL('../',import.meta.url);
const {compileInWorker}=await import(new URL('src/compilers/rgbds-core.mjs',ui));
const {createBrowserGameBoyAdapter}=await import(new URL('src/emulators/browser-gameboy.js',ui));
const source=await readFile(new URL('../src/examples/library/unbricked.asm',import.meta.url),'utf8');
const hash=x=>createHash('sha256').update(x).digest('hex');
const wasmBinary={};
for(const [name,file] of Object.entries({rgbasm:'rgbasm-DJFpVymF.wasm',rgblink:'rgblink-w5-xozLA.wasm',rgbfix:'rgbfix-CIGuq3nM.wasm'}))wasmBinary[name]=await readFile(new URL('src/vendor/rgbds/'+file,ui));
const wrapper=await readFile(new URL('src/vendor/binjgb/binjgb.js',ui),'utf8');
const emulatorWasm=await readFile(new URL('src/vendor/binjgb/binjgb.wasm',ui));
function player(){
 const context=vm.createContext({console,WebAssembly,Uint8Array,Int8Array,Uint16Array,Int16Array,Uint32Array,Int32Array,Float32Array,Float64Array,ArrayBuffer,TextDecoder,TextEncoder,setTimeout,clearTimeout,performance,URL});vm.runInContext(wrapper,context);
 let callback,pixels,time=0,module,emulator;
 const adapter=createBrowserGameBoyAdapter({runtimeFactory:async options=>{module=await context.Binjgb({...options,wasmBinary:emulatorWasm});const create=module._emulator_new_simple;module._emulator_new_simple=(...args)=>(emulator=create(...args));return module;},requestFrame:cb=>{callback=cb;return 1;},cancelFrame:()=>{callback=null;},createCanvas:()=>({getContext:()=>({createImageData:()=>({data:new Uint8ClampedArray(92160)}),putImageData:image=>{pixels=image.data.slice();}})})});
 return {adapter,step(n=60){for(let i=0;i<n;i++){assert.ok(callback);const cb=callback;callback=null;cb(time);time+=1000/60;}},tap(key,n=2){adapter.key(key,true);this.step(n);adapter.key(key,false);this.step(2);},read(address){return module._emulator_read_mem(emulator,address);},write(address,value){module._emulator_write_mem(emulator,address,value);},get pixels(){return pixels;}};
}
function difference(a,b){let count=0;for(let i=0;i<a.length;i+=4)if(a[i]!==b[i]||a[i+1]!==b[i+1]||a[i+2]!==b[i+2])count++;return count;}
const evidence={evidence:'Node real RGBDS + binjgb WASM; no browser claim',checks:[]};
const frames={};
const built=await compileInWorker(source,{wasmBinary});
const symbols=Object.fromEntries(built.debugInfo.symbols.split('\n').flatMap(line=>{const m=line.match(/^\w{2}:([\da-f]{4}) (\w+)$/i);return m?[[m[2],parseInt(m[1],16)]]:[]}));
const state=p=>({state:p.read(symbols.wState),lives:p.read(symbols.wLives),bricks:p.read(symbols.wBricksLeft),score:p.read(symbols.wScore)});
test('Unbricked exact source builds a valid editable 32 KiB cartridge',()=>{
 assert.ok(Buffer.byteLength(source)<=32768);assert.doesNotMatch(source,/[^\x00-\x7f]/);assert.equal(built.program.length,32768);assert.equal(built.sourceSha256,hash(source));
 assert.match(source,/Copyright.*Eldred Habert/);assert.match(source,/444ae578d4c74fa5f1fe94730f6cf4620f1996ba/);assert.equal(built.program[0x147],0);assert.equal(built.program[0x148],0);assert.equal(built.program[0x149],0);
 let check=0;for(let i=0x134;i<=0x14c;i++)check=(check-built.program[i]-1)&255;assert.equal(built.program[0x14d],check);
 evidence.sourceSha256=built.sourceSha256;evidence.romSha256=built.binarySha256;evidence.compilerVersion=built.compilerVersion;evidence.sourceBytes=Buffer.byteLength(source);evidence.checks.push('Compile and cartridge header');
});
test('matched no-input control proves real directional input, launch and brick scoring',async()=>{
 const p=player(),control=player();try{
  await p.adapter.start({program:built.program});await control.adapter.start({program:built.program});p.step();control.step();
  frames.ready=p.pixels.slice();assert.equal(hash(p.pixels),hash(control.pixels));assert.deepEqual(state(p),{state:0,lives:3,bricks:33,score:0});
  p.adapter.key('ArrowRight',true);p.step(12);p.adapter.key('ArrowRight',false);p.step(2);control.step(14);
  frames.moved=p.pixels.slice();evidence.inputPixels=difference(p.pixels,control.pixels);assert.ok(evidence.inputPixels>0&&evidence.inputPixels<=256);assert.equal(state(control).state,0);
  p.tap('KeyZ');control.step(4);assert.equal(state(p).state,1);assert.equal(state(control).state,0);p.step(100);control.step(100);
  frames.play=p.pixels.slice();assert.ok(state(p).bricks<33);assert.ok(state(p).score>0);assert.equal(state(control).bricks,33);assert.ok(difference(p.pixels,control.pixels)>200);
  evidence.playState=state(p);evidence.controlState=state(control);evidence.checks.push('Matched no-input control: paddle, launch, brick removal, score');
 }finally{await p.adapter.stop();await control.adapter.stop();}
});
test('misses consume three lives, hold game over, and Start fully restores the board',async()=>{
 const p=player();try{
  await p.adapter.start({program:built.program});p.step();
  // Launch from far left then park the paddle there; the missed ball travels naturally.
  p.adapter.key('ArrowLeft',true);p.step(70);p.adapter.key('ArrowLeft',false);
  for(let remaining=2;remaining>=0;remaining--){p.tap('KeyZ');let elapsed=0;while(state(p).state===1&&elapsed++<2500)p.step(1);assert.ok(elapsed<2500,'Ball must resolve rather than escape playfield');assert.equal(state(p).lives,remaining);assert.equal(state(p).state,remaining?0:2);}
  frames.over=p.pixels.slice();const ended=state(p);p.step(180);assert.deepEqual(state(p),ended);p.tap('KeyZ');assert.equal(state(p).state,2);
  p.tap('Enter');p.step(60);assert.deepEqual(state(p),{state:0,lives:3,bricks:33,score:0});evidence.checks.push('Natural three misses, game-over hold, Start replay');
 }finally{await p.adapter.stop();}
});
test('winning last brick stops the ball (explicitly instrumented terminal-state coverage)',async()=>{
 const p=player();try{
  await p.adapter.start({program:built.program});p.step();p.tap('KeyZ');
  // Instrument only the remaining-count for deterministic branch coverage, not gameplay evidence.
  p.write(symbols.wBricksLeft,1);p.write(symbols.wScore,0x32);
  let elapsed=0;while(state(p).state===1&&elapsed++<500)p.step(1);assert.equal(state(p).state,3);assert.equal(state(p).bricks,0);assert.equal(state(p).score,0x33);
  p.step(2);frames.win=p.pixels.slice();const ended=state(p);p.step(60);assert.deepEqual(state(p),ended);evidence.checks.push('Instrumented last-brick win and terminal hold');
 }finally{await p.adapter.stop();}
});
test('visible palette source edit rebuilds different ROM; source and ROM reimport reproduce it',async()=>{
 const edited=source.replace('DEF SCREEN_PALETTE EQU $E4','DEF SCREEN_PALETTE EQU $1B');assert.notEqual(source,edited);
 const exported=new Blob([edited],{type:'text/plain'}),reimported=await exported.text();assert.equal(edited,reimported);
 const variant=await compileInWorker(reimported,{wasmBinary});assert.notEqual(variant.binarySha256,built.binarySha256);
 const p=player(),original=player();try{
  await p.adapter.start({program:variant.program});await original.adapter.start({program:built.program});p.step();original.step();frames.edited=p.pixels.slice();
  evidence.editPixels=difference(p.pixels,original.pixels);assert.ok(evidence.editPixels>20000);assert.deepEqual(state(p),state(original));
  const romExport=new Blob([variant.program]);const romReimport=new Uint8Array(await romExport.arrayBuffer());assert.equal(hash(romReimport),variant.binarySha256);
  await p.adapter.stop();await p.adapter.start({program:romReimport});p.step();assert.equal(hash(p.pixels),hash(frames.edited));
  evidence.editedSourceSha256=variant.sourceSha256;evidence.editedRomSha256=variant.binarySha256;evidence.checks.push('Visible source edit with matched state; source/ROM export-reimport');
 }finally{await p.adapter.stop();await original.adapter.stop();}
});
test('write reproducible evidence when explicitly requested',async()=>{
 if(process.env.GAME_LIBRARY_WRITE_EVIDENCE!=='1')return;
 const dir=new URL('../artifacts/game-library/unbricked/',import.meta.url);await mkdir(dir,{recursive:true});
 for(const [name,frame] of Object.entries(frames)){evidence[name+'FrameSha256']=hash(frame);await writeFile(new URL(name+'.rgba',dir),frame);}
 await writeFile(new URL('unbricked.gb',dir),built.program);await writeFile(new URL('verification.json',dir),JSON.stringify(evidence,null,2)+'\n');console.log(JSON.stringify(evidence,null,2));
});
