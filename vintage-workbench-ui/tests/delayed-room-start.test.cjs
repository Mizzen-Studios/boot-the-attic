'use strict';
// Room orchestration with a cancellation-aware delayed-start double, not native memory evidence.
const test=require('node:test'),assert=require('node:assert/strict');
const {ready,respond,start,until}=require('./test_room_ui.cjs');
for(const action of ['stop','switch','rebuild','pagehide'])for(const outcome of ['resolve','reject']){
 test(`pending adapter start: ${action} followed by late ${outcome} cannot revive or replace a session`,{timeout:10000},async()=>{
  const e=await ready(false),factory=e.ctx.adapters.gameboy;let complete,fail,record;
  const gate=new Promise((resolve,reject)=>{complete=resolve;fail=reject;});
  e.ctx.adapters.gameboy=callbacks=>{
   const runtime=factory(callbacks),originalStart=runtime.start,originalStop=runtime.stop;
   record={runtime,callbacks,releases:0,cancelled:false};
   runtime.start=async function(args){this.status.state='loading';callbacks.onStatus(this.status);await gate;if(!record.cancelled)await originalStart.call(this,args);};
   runtime.dispose=async function(){record.cancelled=true;record.releases++;await originalStop.call(this);};
   return runtime;
  };
  const pending=e.value('startSession()');await until(()=>e.builds.length===1);
  e.builds[0].resolve({program:new Uint8Array([1,2,3]),diagnostics:[]});
  await until(()=>record&&e.value('adapter')===record.runtime&&record.runtime.status.state==='loading');
  const source=e.e.source.value,old=record;let current=null;
  if(action==='pagehide')e.window.fire('pagehide');
  else if(action==='switch'){
   const requests=e.requests.length;e.machine('dos').click();
   for(const request of e.requests.slice(requests))respond(request,'DOS source');
  }else e.e.stopBtn.click();
  await until(()=>e.value('adapter')===null&&!e.value('starting')&&!e.value('stopping'));
  assert.equal(old.runtime.status.state,'idle');assert.ok(old.releases>=1);
  if(action==='switch'||action==='rebuild'){
   // A fresh factory prevents the newer start sharing the obsolete gate.
   e.ctx.adapters.gameboy=factory;current=await start(e);
  }
  const before={status:e.e.status.textContent,diagnostics:e.e.diagnostics.textContent,output:e.e.runtimeOutput.textContent,frames:e.frames.length,draws:e.draws.length,source:e.e.source.value};
  if(outcome==='resolve')complete();else fail(new Error('obsolete startup failure'));
  await pending;
  old.callbacks.onFrame({width:160,height:144});old.callbacks.onStatus({state:'error',error:'obsolete callback'});old.callbacks.onOutput('obsolete output');
  assert.equal(e.value('adapter'),current);assert.equal(old.runtime.status.state,'idle');
  assert.deepEqual({status:e.e.status.textContent,diagnostics:e.e.diagnostics.textContent,output:e.e.runtimeOutput.textContent,frames:e.frames.length,draws:e.draws.length,source:e.e.source.value},before);
  assert.equal(e.value('starting'),false);assert.equal(e.value('stopping'),false);assert.equal(e.value('keyboard'),false);
  if(action!=='switch')assert.equal(e.e.source.value,source);
  if(current){assert.equal(current.status.state,'running');assert.equal(current.stops,0);e.e.stopBtn.click();await until(()=>e.value('adapter')===null&&!e.value('stopping'));}
 });
}

for(const outcome of ['resolve','reject'])test(`actual Game Boy adapter held factory: room Stop then late ${outcome} allocates nothing`,{timeout:10000},async()=>{
 const fs=require('node:fs'),path=require('node:path');
 const filename=path.resolve(__dirname,'../src/emulators/browser-gameboy.js');
 const source=fs.readFileSync(filename,'utf8').replaceAll('import.meta.url',JSON.stringify(require('node:url').pathToFileURL(filename).href));
 const {createBrowserGameBoyAdapter}=await import('data:text/javascript;base64,'+Buffer.from(source).toString('base64'));
 const e=await ready(false);let resolve,reject,runtime,entered=false,moduleReads=0,canvasCalls=0,frameCalls=0;
 const gate=new Promise((yes,no)=>{resolve=yes;reject=no;});
 e.ctx.adapters.gameboy=callbacks=>(runtime=createBrowserGameBoyAdapter({...callbacks,
  runtimeFactory:()=>{entered=true;return gate;},
  createCanvas:()=>{canvasCalls++;throw Error('cancelled startup must not create canvas');},
  requestFrame:()=>{frameCalls++;throw Error('cancelled startup must not schedule frames');}
 }));
 // Valid synthetic header, solely to reach the held module-factory boundary.
 const bytes=new Uint8Array(32768);let sum=0;for(let i=0x134;i<=0x14c;i++)sum=(sum-bytes[i]-1)&255;bytes[0x14d]=sum;
 const pending=e.value('startSession()');await until(()=>e.builds.length===1);
 e.builds[0].resolve({program:bytes,diagnostics:[]});await until(()=>entered);
 assert.equal(runtime.status.state,'loading');e.e.stopBtn.click();
 await until(()=>e.value('adapter')===null&&!e.value('stopping'));
 const status=e.e.status.textContent;
 if(outcome==='resolve')resolve(new Proxy({}, {get(_target,key){if(key==='then')return undefined;moduleReads++;throw Error('cancelled startup must not access module');}}));
 else reject(new Error('late factory failure'));
 await pending;
 assert.equal(moduleReads,0);assert.equal(canvasCalls,0);assert.equal(frameCalls,0);assert.equal(runtime.status.state,'idle');assert.equal(e.value('adapter'),null);
 assert.equal(e.e.status.textContent,status);assert.equal(e.value('starting'),false);assert.equal(e.e.source.value,'example source');
});

test('writable ATR pending startup survives hidden pagehide and finishes paused with recovery bytes intact',{timeout:10000},async()=>{
 const e=await ready(false);e.machine('atari').click();respond(e.requests.at(-1),'.segment "CODE"\nloop: jmp loop');
 await until(()=>e.e.source.value.includes('loop: jmp loop'));
 // Small valid ATR; this fixture is never run by a native emulator.
 const bytes=new Uint8Array(16+4*128);bytes.set([0x96,2,32,0,128,0]);
 const prior=e.value('lastBuild');
 e.e.programFile.fire('change',{target:{files:[{name:'pending.atr',size:bytes.length,arrayBuffer:async()=>bytes.buffer}],value:'file'}});
 await until(()=>e.value('lastBuild')!==prior&&e.value('lastBuild?.filename')==='pending.atr');
 e.e.atariDiskWritable.checked=true;
 const factory=e.ctx.adapters.atari;let complete,runtime,releases=0;
 const gate=new Promise(resolve=>{complete=resolve;});
 e.ctx.adapters.atari=callbacks=>{
  runtime=factory(callbacks);const originalStart=runtime.start,originalStop=runtime.stop;
  runtime.start=async function(args){this.status.state='loading';callbacks.onStatus(this.status);await gate;await originalStart.call(this,args);this.disk.bytes[160]=67;};
  runtime.dispose=async function(){releases++;await originalStop.call(this);};
  return runtime;
 };
 const pending=e.value('startSession(true)');
 await until(()=>runtime?.status.state==='loading'&&e.value('atariDisk?.mayHaveWrites'));
 const source=e.e.source.value;
 e.document.hidden=true;e.document.fire('visibilitychange');e.window.fire('pagehide');
 assert.equal(runtime.status.state,'loading','pause while loading is deliberately a no-op');
 assert.equal(releases,0);assert.equal(e.value('adapter'),runtime);
 assert.equal(e.window.fire('beforeunload').prevented,true);
 complete();await pending;
 assert.equal(runtime.status.state,'paused');assert.equal(releases,0);assert.equal(runtime.stops,0);
 assert.equal(e.value('adapter'),runtime);assert.equal(e.value('starting'),false);assert.equal(e.value('keyboard'),false);
 assert.equal(runtime.disk.bytes[160],67);assert.equal(e.value('atariDisk.mayHaveWrites'),true);
 assert.deepEqual([...e.value('nativePrograms.get("atari").program')],[...bytes]);
 assert.equal(e.e.source.value,source);assert.equal(e.window.fire('beforeunload').prevented,true);
 // Explicit synthetic-fixture teardown only after all preservation assertions.
 await e.value('stopSession(false,{discardDisk:true})');assert.equal(releases,1);
});
