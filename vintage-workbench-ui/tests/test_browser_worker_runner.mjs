import test from 'node:test';
import assert from 'node:assert/strict';
import { compileNes } from '../src/compilers/browser-cc65.js';
import { compileC64 } from '../src/compilers/browser-c64-compiler.js';
import { compileAtari2600 } from '../src/compilers/browser-atari2600-compiler.js';
import { compileAtari800 } from '../src/compilers/browser-atari800-compiler.js';
import { compileSpectrum } from '../src/compilers/browser-spectrum-compiler.js';

const targets = [
  {compile:compileNes, target:'NES', workerFile:'cc65-worker.js', name:'second-life-ca65', size:65536, empty:'Enter NES ca65 assembly source.', failed:'NES compilation failed.'},
  {compile:compileC64, target:'C64', stem:'c64', name:'second-life-ca65-c64', size:65536, empty:'Enter C64 ca65 assembly source.', failed:'C64 compilation failed.'},
  {compile:compileAtari2600, target:'Atari 2600', stem:'atari2600', name:'second-life-ca65-atari2600', size:65536, empty:'Enter Atari 2600 ca65 assembly source.', failed:'Atari2600 compilation failed.'},
  {compile:compileAtari800, target:'Atari800', stem:'atari800', name:'second-life-ca65-atari800', size:65536, empty:'Enter Atari800 ca65 assembly source.', failed:'Atari800 compilation failed.'},
  {compile:compileSpectrum, target:'Spectrum', stem:'spectrum', name:'second-life-z80-spectrum', size:32768, empty:'Enter Spectrum z80 assembly source.', failed:'Spectrum compilation failed.'},
];
class Signal {
  aborted = false; listeners = new Set(); additions = 0; removals = 0;
  addEventListener(type, callback) { assert.equal(type,'abort'); this.additions++; this.listeners.add(callback); }
  removeEventListener(type, callback) { assert.equal(type,'abort'); this.removals++; this.listeners.delete(callback); }
  abort() { this.aborted=true; for(const cb of this.listeners) cb(); }
}
async function harness(run, options={}) {
  const saved={Worker:globalThis.Worker,setTimeout:globalThis.setTimeout,clearTimeout:globalThis.clearTimeout};
  const instances=[],timers=new Map(),delays=[];let timerId=0;
  class WorkerDouble {
    terminations=0; posts=[];
    constructor(url, settings) {if(options.constructorThrows)throw options.thrown;this.url=url;this.settings=settings;instances.push(this);options.duringConstruction?.();}
    postMessage(value) {this.posts.push(value);if(options.postThrows)throw options.thrown;}
    terminate() {this.terminations++;}
  }
  globalThis.Worker=WorkerDouble;
  globalThis.setTimeout=(cb,delay)=>{const id=++timerId;timers.set(id,cb);delays.push(delay);return id;};
  globalThis.clearTimeout=id=>{timers.delete(id);};
  try {await run({instances,timers,delays,tick:()=>{for(const [id,cb]of [...timers]){timers.delete(id);cb();}}});}
  finally {Object.assign(globalThis,saved);}
}
function clean(h,signal) {
  assert.equal(h.timers.size,0);
  assert.equal(signal.listeners.size,0);
  for(const worker of h.instances) assert.equal(worker.terminations,1);
}
function rejection(promise,message,name='Error',diagnostics=[message]) {
  return assert.rejects(promise,error=>{assert.equal(error.message,message);assert.equal(error.name,name);assert.deepEqual(error.diagnostics,diagnostics);return true;});
}
for(const t of targets) {
 test(`${t.target}: abort precedes validation; no worker for invalid/oversize source`,async()=>harness(async h=>{
  const signal=new Signal();signal.abort();
  for(const source of [null,42,'',' '.repeat(t.size+1)])await rejection(t.compile(source,{signal}),'Build cancelled.','AbortError');
  for(const source of [null,42,' '])await rejection(t.compile(source),t.empty);
  for(const source of ['x'.repeat(t.size+1),'é'.repeat(t.size/2+1)])await rejection(t.compile(source),`Source exceeds the ${t.size/1024} KiB limit.`);
  assert.equal(h.instances.length,0);assert.equal(h.timers.size,0);
 }));
 test(`${t.target}: exact cap, worker factory and result unchanged; late events harmless`,async()=>harness(async h=>{
  const signal=new Signal(),source='x'.repeat(t.size),promise=t.compile(source,{signal});const w=h.instances[0];
  assert.ok(w.url.pathname.endsWith(`/${t.workerFile || `${t.stem}-compiler-worker.js`}`));assert.deepEqual(w.settings,{type:'module',name:t.name});assert.deepEqual(w.posts,[{source}]);
  const result={program:new Uint8Array([1,2]),diagnostics:[]};w.onmessage({data:{ok:true,result}});assert.equal(await promise,result);
  w.onmessage({data:{ok:false,error:'late'}});w.onmessageerror();signal.abort();clean(h,signal);
 }));
 for(const reason of [null,undefined,'custom failure',new Error('clone failed')]) {
  test(`${t.target}: postMessage throwing ${String(reason)} always cleans up`,async()=>harness(async h=>{
    const signal=new Signal(),promise=t.compile('source',{signal});const message=reason instanceof Error?reason.message:typeof reason==='string'?reason:'The local compiler failed.';
    await rejection(promise,message);clean(h,signal);assert.equal(signal.removals,1);
  },{postThrows:true,thrown:reason}));
 }
 test(`${t.target}: constructor null throw is normalized without resource leak`,async()=>harness(async h=>{
  const signal=new Signal();await rejection(t.compile('source',{signal}),'The local compiler failed.');assert.equal(h.instances.length,0);clean(h,signal);
 },{constructorThrows:true,thrown:null}));
 test(`${t.target}: abort during construction and in-flight abort each clean once`,async()=>{
  const signal=new Signal();await harness(async h=>{await rejection(t.compile('source',{signal}),'Build cancelled.','AbortError');assert.equal(h.instances[0].posts.length,0);clean(h,signal);},{duringConstruction:()=>signal.abort()});
  await harness(async h=>{const signal=new Signal(),p=t.compile('source',{signal});signal.abort();await rejection(p,'Build cancelled.','AbortError');h.instances[0].onmessage({data:{ok:true,result:{}}});clean(h,signal);});
 });
 for(const mode of ['failure','load','unreadable','timeout','malformed'])test(`${t.target}: ${mode} settles with diagnostics and cleanup`,async()=>harness(async h=>{
  const signal=new Signal(),p=t.compile('source',{signal}),w=h.instances[0];let expected,diagnostics;
  if(mode==='failure'){expected='assembler error';diagnostics=['line 4'];w.onmessage({data:{ok:false,error:expected,diagnostics}});}
  if(mode==='load'){expected=`The local ${t.target} compiler could not load.`;let prevented=false;w.onerror({message:'',preventDefault(){prevented=true;}});assert.equal(prevented,true);}
  if(mode==='unreadable'){expected=`The local ${t.target} compiler returned an unreadable result.`;w.onmessageerror();}
  if(mode==='timeout'){expected='Compilation timed out. Simplify the source and try again.';h.tick();}
  if(mode==='malformed'){expected=t.failed;w.onmessage({data:{ok:false,error:{private:'object'},diagnostics:[42]}});}
  await rejection(p,expected,'Error',diagnostics||[expected]);clean(h,signal);
 }));
 test(`${t.target}: timeout coercion/clamping remains unchanged`,async()=>{
  for(const [timeoutMs,expected]of [[undefined,15000],[0,15000],[NaN,15000],[-1,100],[99,100],[101,101],[Infinity,30000],[40000,30000]])await harness(async h=>{
    const p=t.compile('source',{timeoutMs});assert.deepEqual(h.delays,[expected]);h.instances[0].onmessage({data:{ok:true,result:{}}});await p;assert.equal(h.timers.size,0);
  });
 });
}
