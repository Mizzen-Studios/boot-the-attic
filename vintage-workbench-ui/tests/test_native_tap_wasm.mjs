// Production tap controller + native cores with explicit scheduler/Canvas doubles.
// Not Chrome, browser timing, WebGL, screen-reader or physical-device acceptance.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {Worker} from 'node:worker_threads';
import vm from 'node:vm';
import {createHash} from 'node:crypto';
import {createNativeTapController} from '../src/native-tap.mjs';
import {compileInWorker} from '../src/compilers/rgbds-core.mjs';
import {createBrowserGameBoyAdapter} from '../src/emulators/browser-gameboy.js';
import {createBrowserDosAdapter} from '../src/emulators/browser-dos.js';
const src=new URL('../src/',import.meta.url),file=path=>readFileSync(new URL(path,src)),hash=bytes=>createHash('sha256').update(bytes).digest('hex');
const sample=file('examples/ghost-garden.asm').toString();
const binaries=Object.fromEntries(Object.entries({rgbasm:'rgbasm-DJFpVymF.wasm',rgblink:'rgblink-w5-xozLA.wasm',rgbfix:'rgbfix-CIGuq3nM.wasm'}).map(([name,path])=>[name,file('vendor/rgbds/'+path)]));
test('real Game Boy click-only input crosses delayed native ticks, moves, and then stabilizes',{timeout:30000},async()=>{
 const build=await compileInWorker(sample,{wasmBinary:binaries});
 const context=vm.createContext({console,WebAssembly,Uint8Array,Int8Array,Uint16Array,Int16Array,Uint32Array,Int32Array,Float32Array,Float64Array,ArrayBuffer,TextDecoder,TextEncoder,setTimeout,clearTimeout,performance,URL});
 vm.runInContext(file('vendor/binjgb/binjgb.js').toString(),context);
 let callback,pixels,copies=0,now=0;const timers=new Map();let timerId=0;const warnings=[],pressed=[];
 let taps;const adapter=createBrowserGameBoyAdapter({runtimeFactory:options=>context.Binjgb({...options,wasmBinary:file('vendor/binjgb/binjgb.wasm')}),requestFrame:fn=>{callback=fn;return 1},cancelFrame:()=>{callback=null},onFrame:()=>{copies++;taps?.frame();},createCanvas:()=>({getContext:()=>({createImageData:()=>({data:new Uint8ClampedArray(160*144*4)}),putImageData:image=>{pixels=image.data.slice();}})})});
 taps=createNativeTapController({getSession:()=>({...adapter.status,runtime:adapter,epoch:1,machineId:'gameboy'}),press:(code)=>adapter.key(code,true),release:(code)=>adapter.key(code,false),onUnconfirmed:()=>warnings.push('unconfirmed'),setTimer:(fn,ms)=>{timers.set(++timerId,{fn,ms});return timerId;},clearTimer:id=>timers.delete(id)});
 const tick=()=>{assert(callback);const fn=callback;callback=null;fn(now+=1000);};
 try{
  await adapter.start({program:build.program});for(let i=0;i<8;i++)tick();const baseline=hash(pixels);
  // The old timer-only behavior can vanish entirely between these 1s ticks.
  adapter.key('ArrowRight',true);adapter.key('ArrowRight',false);for(let i=0;i<4;i++)tick();assert.equal(hash(pixels),baseline);
  const owner={};assert(taps.activate('ArrowRight',owner,value=>pressed.push(value)));assert.equal(timers.size,1);
  tick();assert.deepEqual(pressed,[true],'one delivered batch does not release early');assert.equal(timers.size,1);
  tick();assert.deepEqual(pressed,[true,false]);assert.equal(timers.size,0);
  // Flush the source CopyOAM/ReadInput/UpdateShadowOAM pipeline after release.
  tick();tick();const after=hash(pixels);assert.notEqual(after,baseline);
  tick();tick();assert.equal(hash(pixels),after,'continued native frames no longer move');assert.equal(warnings.length,0);
  console.log('NATIVE_TAP_GAMEBOY='+JSON.stringify({binaryHash:hash(build.program),before:baseline,after,presentationCopies:copies,nativeFrames:adapter.status.frames,scope:'Real RGBDS/binjgb; injected 1s scheduler and Canvas double'}));
 }finally{taps.cancelAll();await adapter.stop();}
});
test('real DOS consumes one queued make/break tap exactly once without video acknowledgment',{timeout:30000},async()=>{
 let text='',workers=0,terminated=0;const timers=new Map();
 const createWorker=script=>{workers++;const thread=new Worker(new URL('./fixtures/v86-node-worker.mjs',import.meta.url),{workerData:{script:script.href}});let stopped=false;const wrapper={postMessage:(...args)=>thread.postMessage(...args),terminate(){if(!stopped){stopped=true;terminated++;thread.terminate();}}};thread.on('message',data=>wrapper.onmessage?.({data}));thread.on('error',error=>wrapper.onerror?.(error));return wrapper;};
 const adapter=createBrowserDosAdapter({fetchAsset:async name=>new Uint8Array(file('vendor/'+name)),createWorker,createCanvas:()=>({getContext:()=>({createImageData:(w,h)=>({data:new Uint8ClampedArray(w*h*4)}),putImageData(){}})}),onOutput:value=>{if(value.startsWith('[VGA text screen]'))text=value;},startupTimeoutMs:15000});
 const taps=createNativeTapController({getSession:()=>({...adapter.status,runtime:adapter,epoch:1,machineId:'dos'}),press:code=>adapter.key(code,true),release:code=>adapter.key(code,false),setTimer:(fn,ms)=>{timers.set(1,{fn,ms});return 1},clearTimer:id=>timers.delete(id)});
 const until=async check=>{for(let i=0;i<300;i++){if(check())return;if(adapter.status.state==='error')throw Error(adapter.status.error);await new Promise(r=>setTimeout(r,20));}throw Error('DOS guest timeout: '+text);};
 const count=code=>(text.match(new RegExp('ASCII = 0x'+code,'g'))||[]).length;
 try{
  await adapter.start({program:new Uint8Array(file('programs/dos/KEYPROOF.COM'))});await until(()=>text.includes('SECOND LIFE'));
  assert(taps.activate('KeyA',{}));assert.equal(timers.size,0);await until(()=>count('61')===1);
  assert(taps.activate('KeyB',{}));await until(()=>count('62')===1);assert.equal(count('61'),1);
  // Separate rapid activations remain distinct ordered edges, not a long hold.
  const owner={};assert(taps.activate('KeyA',owner));assert(taps.activate('KeyA',owner));assert(taps.activate('KeyC',{}));await until(()=>count('63')===1);assert.equal(count('61'),3);assert.equal(count('62'),1);
  console.log('NATIVE_TAP_DOS='+JSON.stringify({aCharacters:count('61'),bCharacters:count('62'),cCharacters:count('63'),videoFrames:adapter.status.frames,scope:'Real unchanged v86 Worker/FreeDOS; Node Worker bridge and Canvas double'}));
 }finally{taps.cancelAll();await adapter.dispose();assert.equal(workers,terminated);}
});
