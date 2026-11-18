import test from 'node:test';
import assert from 'node:assert/strict';
import { compileGameBoy } from '../src/compilers/browser-rgbds.js';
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
    terminate() {this.terminations++;if(options.terminateThrows)throw options.cleanupError;}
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
for(const mode of ['constructor','post'])for(const thrown of [null,undefined,false,0,'', 'failure']) {
 test(`Game Boy ${mode} throwing ${String(thrown)} rejects instead of false success`,async()=>harness(async h=>{
  const signal=new Signal();await assert.rejects(compileGameBoy('source',{signal}),error=>{assert.ok(error instanceof Error);assert.equal(error.message,typeof thrown==='string'?thrown:'The local compiler failed.');return true;});
  clean(h,signal);assert.equal(h.instances.length,mode==='constructor'?0:1);
 },{constructorThrows:mode==='constructor',postThrows:mode==='post',thrown}));
}
test('Game Boy preserves Error/DOMException identity and frozen error diagnostics',async()=>{
 for(const thrown of [new Error('build error'),new DOMException('cannot clone','DataCloneError'),Object.freeze(Object.assign(new Error('diagnostic'),{diagnostics:['line 3']}))])await harness(async h=>{
  const signal=new Signal();await assert.rejects(compileGameBoy('source',{signal}),error=>error===thrown);clean(h,signal);
 },{postThrows:true,thrown});
});
test('Game Boy abort stays DOMException without diagnostics, including before validation',async()=>harness(async h=>{
 const pre=new Signal();pre.abort();await assert.rejects(compileGameBoy(null,{signal:pre}),e=>e instanceof DOMException&&e.name==='AbortError');assert.equal(h.instances.length,0);
 const signal=new Signal(),p=compileGameBoy('source',{signal});signal.abort();await assert.rejects(p,e=>e instanceof DOMException&&e.name==='AbortError'&&!('diagnostics'in e));clean(h,signal);
}));
test('Game Boy accepts blank sources for compiler diagnostics and preserves result/late-event behavior',async()=>harness(async h=>{
 for(const source of ['', '  ']){
  const signal=new Signal(),p=compileGameBoy(source,{signal});const w=h.instances.at(-1),result={program:new Uint8Array([1]),diagnostics:[],debugInfo:{format:'symbols',symbols:'text'}};
  assert.ok(w.url.pathname.endsWith('/rgbds-worker.js'));assert.deepEqual(w.settings,{type:'module',name:'second-life-rgbds'});w.onmessage({data:{ok:true,result}});assert.equal(await p,result);w.onmessage({data:{ok:false,error:'late'}});clean(h,signal);
 }
}));
test('Game Boy source size errors and worker diagnostic messages remain unchanged',async()=>harness(async h=>{
 for(const source of [null,'x'.repeat(32769),'é'.repeat(16385)])await assert.rejects(compileGameBoy(source),{message:'Source must be a string no larger than 32 KiB.'});
 assert.equal(h.instances.length,0);const signal=new Signal(),p=compileGameBoy('source',{signal});h.instances[0].onmessage({data:{ok:false,error:'assembly error',diagnostics:['line 4']}});
 await assert.rejects(p,e=>e.message==='assembly error'&&e.diagnostics[0]==='line 4');clean(h,signal);
}));

test('Game Boy cleanup errors settle the promise and do not hide an original build error',async()=>{
 for(const failed of [false,true]) await harness(async h=>{
  const signal=new Signal(),p=compileGameBoy('source',{signal}),w=h.instances[0];
  assert.doesNotThrow(()=>w.onmessage({data:failed?{ok:false,error:'assembly error'}:{ok:true,result:{}}}));
  await assert.rejects(p,{message:failed?'assembly error':'termination failed'});clean(h,signal);
 },{terminateThrows:true,cleanupError:new Error('termination failed')});
});
test('Game Boy non-Error objects are not coerced or mistaken for success',async()=>harness(async h=>{
 const signal=new Signal();await assert.rejects(compileGameBoy('source',{signal}),{message:'The local compiler failed.'});clean(h,signal);
},{postThrows:true,thrown:{toString(){throw new Error('coercion must not run');}}}));
