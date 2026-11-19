'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),{Worker}=require('node:worker_threads'),path=require('node:path');
const {ready,respond,until,flush}=require('./test_room_ui.cjs');
async function setup(mode){
 const {createBrowserC64Adapter}=await import('../src/emulators/browser-c64.js');
 const e=await ready(false,{c64Ready:true});e.machine('c64').click();respond(e.requests.at(-1),'.segment "CODE"\nloop: jmp loop');await flush();
 e.e.c64Engine.value='vice';e.e.c64Engine.fire('change');await flush();
 for(const [id,size]of [['c64BasicRom',8192],['c64KernalRom',8192],['c64CharRom',4096],['c64DriveRom',16384]])e.e[id].files=[{size,arrayBuffer:async()=>new Uint8Array(size).buffer}];
 e.e.c64ApplyFirmware.click();await until(()=>!e.value('c64Workbench.busy'));
 const original=new Uint8Array(174848);original[100]=47;
 e.e.programFile.fire('change',{target:{files:[{name:'LOCAL.d64',size:original.length,arrayBuffer:async()=>original.buffer}],value:'file'}});
 await until(()=>e.value('lastBuild?.filename')==='LOCAL.d64');e.e.c64DiskWritable.checked=true;
 assert.equal(e.value('C64_VICE_DISK_WRITES_SUPPORTED'),true);assert.equal(e.value('c64Workbench.settings(true).diskWritable'),true);
 const workers=[],exits=[],queued=new Map(),timers=new Map();let serial=0,runtime;
 e.ctx.adapters.c64=callbacks=>(runtime=createBrowserC64Adapter({...callbacks,
  workerFactory:()=>{const native=new Worker(path.resolve(__dirname,'fixtures/c64-controlled-worker.mjs'),{workerData:{mode}});
   const w={terminated:0,held:[],postMessage:(m,t)=>native.postMessage(m,t),terminate(){this.terminated++;exits.push(native.terminate());}};
   native.on('message',data=>{if(mode==='late'&&data.type==='disk'&&!w.released)w.held.push(data);else w.onmessage?.({data});});native.on('error',error=>w.onerror?.({message:error.message}));workers.push(w);return w;},
  requestFrame:fn=>{const id=++serial;queued.set(id,fn);return id;},cancelFrame:id=>queued.delete(id),
  setTimer:fn=>{const id=++serial;timers.set(id,fn);return id;},clearTimer:id=>timers.delete(id),
  createCanvas:()=>({getContext:()=>({createImageData:(w,h)=>({data:new Uint8ClampedArray(w*h*4)}),putImageData(){}})})
 }));
 try{await e.value('startSession(true)');assert.equal(runtime.status.state,'running');assert.equal(runtime.status.disk.writable,true);}
 catch(error){await Promise.all(workers.map(worker=>worker.terminate()));await Promise.all(exits);throw error;}
 return {e,original,runtime,workers,queued,timers,async finish(){await e.value('stopSession(false,{discardDisk:true})');await Promise.all(exits);}};
}

test('actual Node Worker VICE frame failure preserves changed D64 through room recovery export and guards',{timeout:10000},async()=>{
 const h=await setup('fatal'),{e,runtime,original,workers,queued}=h;
 try{
  const source=e.e.source.value;const [id,frame]=queued.entries().next().value;queued.delete(id);frame(0);
  await until(()=>runtime.status.state==='error');assert.equal(workers[0].terminated,1);assert.equal(runtime.status.disk.recovered,true);
  assert.equal(e.e.c64DiskDownload.disabled,false);
  e.e.c64Engine.value='chips';e.e.c64Engine.fire('change');assert.equal(e.value('c64Workbench.engine'),'chips');
  assert.equal(e.e.c64DiskDownload.disabled,false,'changing the next engine must not hide retained disk recovery');assert.equal(e.window.fire('beforeunload').prevented,true);
  const recovered=await runtime.captureDisk();assert.equal(recovered.bytes[100],91);recovered.bytes[100]=0;assert.equal((await runtime.captureDisk()).bytes[100],91);
  e.value('globalThis.savedDisk=null; URL.createObjectURL=blob=>(savedDisk=blob,"blob:recovered")');
  e.e.c64DiskDownload.click();await until(()=>e.value('savedDisk')!==null&&!e.value('c64Workbench.busy'));
  const expected=original.slice();expected[100]=91;assert.deepEqual([...new Uint8Array(await e.value('savedDisk').arrayBuffer())],[...expected]);
  assert.equal(e.document.downloads.at(-1).download,'LOCAL-current.d64');assert.equal(e.e.source.value,source);
  assert.deepEqual([...e.value('nativePrograms.get("c64").program')],[...original]);
  e.setConfirm(false);e.e.stopBtn.click();await flush();assert.equal(e.value('adapter'),runtime);
  e.machine('dos').click();await flush();assert.equal(e.value('controller.current'),'c64');assert.equal(e.value('adapter'),runtime);
  assert.equal((await runtime.captureDisk()).bytes[100],91);assert.equal(h.timers.size,0);assert.equal(queued.size,0);
 }finally{await h.finish();}
});

test('actual Node Worker disk flush failure keeps paused VICE session available for successful retry',{timeout:10000},async()=>{
 const h=await setup('retry'),{e,runtime,original,workers}=h;
 try{
  const [id,frame]=h.queued.entries().next().value;h.queued.delete(id);frame(0);await until(()=>runtime.status.frames===1);
  e.e.c64DiskDownload.click();await until(()=>!e.value('c64Workbench.busy'));
  assert.match(e.e.status.textContent,/flush failed/);assert.equal(runtime.status.state,'paused');assert.equal(workers[0].terminated,0);assert.equal(e.document.downloads.length,0);
  e.value('globalThis.savedDisk=null; URL.createObjectURL=blob=>(savedDisk=blob,"blob:retry")');
  e.e.c64DiskDownload.click();await until(()=>e.value('savedDisk')!==null&&!e.value('c64Workbench.busy'));
  const expected=original.slice();expected[100]=73;assert.deepEqual([...new Uint8Array(await e.value('savedDisk').arrayBuffer())],[...expected]);assert.deepEqual([...e.value('nativePrograms.get("c64").program')],[...original]);assert.equal(runtime.status.state,'paused');assert.equal(workers[0].terminated,0);
  e.setConfirm(false);e.e.stopBtn.click();await flush();assert.equal(e.value('adapter'),runtime);
 }finally{await h.finish();}
});


test('late actual Worker capture reply clears timeout without downloading until explicit retry',{timeout:10000},async()=>{
 const h=await setup('late'),{e,runtime,workers,timers,original}=h;
 try{
  e.e.c64DiskDownload.click();await until(()=>workers[0].held.length===1);
  assert.equal(runtime.status.capturePending,true);const [id,timeout]=timers.entries().next().value;timers.delete(id);timeout();
  await until(()=>!e.value('c64Workbench.busy'));assert.match(e.e.status.textContent,/taking too long/);
  assert.equal(runtime.status.state,'paused');assert.equal(workers[0].terminated,0);assert.equal(e.document.downloads.length,0);
  await assert.rejects(runtime.captureDisk(),/already pending/);
  const worker=workers[0];worker.released=true;worker.onmessage({data:worker.held.shift()});
  assert.equal(runtime.status.capturePending,false);assert.equal(runtime.status.captureStalled,false);assert.equal(e.document.downloads.length,0);
  e.value('globalThis.savedDisk=null; URL.createObjectURL=blob=>(savedDisk=blob,"blob:late-retry")');
  e.e.c64DiskDownload.click();await until(()=>e.value('savedDisk')!==null&&!e.value('c64Workbench.busy'));
  assert.deepEqual([...new Uint8Array(await e.value('savedDisk').arrayBuffer())],[...original]);assert.equal(e.document.downloads.length,1);assert.equal(runtime.status.state,'paused');
 }finally{await h.finish();}
});
