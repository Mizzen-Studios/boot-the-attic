'use strict';
// Actual Atari adapter and room orchestration; workers/canvas/timers are controlled doubles.
// Synthetic disk bytes are never executed by a native core.
const test=require('node:test'),assert=require('node:assert/strict');
const {ready,respond,until}=require('./test_room_ui.cjs');
async function setup(){
 const {createBrowserAtari800Adapter}=await import('../src/emulators/browser-atari800.js');
 const e=await ready(false);e.machine('atari').click();respond(e.requests.at(-1),'.segment "CODE"\nloop: jmp loop');await until(()=>e.e.source.value.includes('loop: jmp loop'));
 const original=new Uint8Array(16+4*128);original.set([0x96,2,32,0,128,0]);
 e.e.programFile.fire('change',{target:{files:[{name:'recover.atr',size:original.length,arrayBuffer:async()=>original.buffer}],value:'file'}});
 await until(()=>e.value('lastBuild?.filename')==='recover.atr');e.e.atariDiskWritable.checked=true;
 const workers=[],runtimes=[],timers=new Map(),frames=new Map();let next=0;
 e.ctx.adapters.atari=callbacks=>{
  const runtime=createBrowserAtari800Adapter({...callbacks,
   workerFactory:()=>{const w={messages:[],terminations:0,postMessage(m){this.messages.push(m);},terminate(){this.terminations++;},emit(data){this.onmessage?.({data});}};workers.push(w);return w;},
   setTimer:(fn)=>{const id=++next;timers.set(id,fn);return id;},clearTimer:id=>timers.delete(id),
   requestFrame:fn=>{const id=++next;frames.set(id,fn);return id;},cancelFrame:id=>frames.delete(id),
   createCanvas:()=>({getContext:()=>({createImageData:()=>({data:new Uint8ClampedArray(384*240*4)}),putImageData(){}})})
  });runtimes.push(runtime);return runtime;
 };
 return {e,original,workers,runtimes,timers,frames};
}

// Execute production machine-wrapper and worker dispatch using a benign module stub.
// The stub writes one marker and reports a controlled frame failure; no CPU runs.
async function failedBootThroughWorker(worker){
 const {createAtari800Machine}=await import('../src/emulators/atari800-machine.mjs');
 const fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
 const messages=[],stats={shutdown:0,frames:0,copies:0};let disk;
 const module={HEAPU8:new Uint8Array(4096),_malloc:()=>64,_free(){},_a8_init:()=>0,
  _a8_mount_atr(pointer,length){disk=this.HEAPU8.slice(pointer,pointer+length);return 0;},
  _a8_frame(){stats.frames++;disk[160]=91;return 2;},
  _a8_disk_size:()=>disk.length,_a8_disk_writable:()=>1,
  _a8_disk_copy(pointer,length){stats.copies++;module.HEAPU8.set(disk,pointer);return length;},
  _a8_shutdown(){stats.shutdown++;disk.fill(0);}
 };
 const self={postMessage(message){messages.push(message);worker.emit(message);}};
 const source=fs.readFileSync(path.resolve(__dirname,'../src/emulators/browser-atari800-worker.js'),'utf8').replace(/^import .*;\n/m,'');
 const context=vm.createContext({self,createAtari800Machine:(bytes,options)=>createAtari800Machine(bytes,{...options,moduleFactory:async()=>module})});
 vm.runInContext(source,context);self.onmessage({data:worker.messages.find(m=>m.type==='load')});
 await vm.runInContext('queue',context);
 assert.equal(messages.length,1);assert.equal(messages[0].type,'error');assert.match(messages[0].error,/frame execution failed/);
 assert.deepEqual(stats,{shutdown:1,frames:1,copies:1});assert.equal(messages[0].disk.bytes[160],91);
 return messages[0];
}

test('startup error with current ATR retains exact recovery bytes through export, cancel and retry',{timeout:10000},async()=>{
 const {e,original,workers,runtimes,timers,frames}=await setup(),source=e.e.source.value;
 const launch=e.value('startSession(true)');await until(()=>workers.length===1);
 const worker=workers[0],stale=worker.onmessage,changed=original.slice();changed[160]=91;
 const failure=await failedBootThroughWorker(worker);assert.deepEqual([...failure.disk.bytes],[...changed]);
 await launch;const runtime=runtimes[0];
 assert.equal(runtime.status.state,'error');assert.equal(worker.terminations,1);assert.equal(timers.size,0);assert.equal(frames.size,0);
 assert.equal(e.value('adapter'),runtime);assert.equal(e.e.atariDiskExport.disabled,false);assert.equal(e.e.source.value,source);
 const snapshot=await runtime.captureDisk();assert.deepEqual([...snapshot.bytes],[...changed]);snapshot.bytes[160]=0;
 assert.equal((await runtime.captureDisk()).bytes[160],91);
 e.value('globalThis.recoveryBlob=null; URL.createObjectURL=blob=>(recoveryBlob=blob,"blob:recovery")');
 e.e.atariDiskExport.click();await until(()=>e.value('recoveryBlob')!==null&&!e.value('diskBusy'));
 assert.deepEqual([...new Uint8Array(await e.value('recoveryBlob').arrayBuffer())],[...changed]);
 assert.equal(e.document.downloads.at(-1).download,'recover-current.atr');
 assert.deepEqual([...e.value('nativePrograms.get("atari").program')],[...original]);
 // Export is a backup, not permission to discard changed runtime bytes.
 e.e.stopBtn.click();await until(()=>e.e.atariDiscardDialog.open);
 e.e.atariDiscardCancel.click();await until(()=>!e.value('diskGuard'));assert.equal(e.value('adapter'),runtime);
 const retry=e.value('startSession(true)');await until(()=>e.e.atariDiscardDialog.open);
 e.e.atariDiscardCancel.click();await retry;assert.equal(workers.length,1);assert.equal((await runtime.captureDisk()).bytes[160],91);
 const approvedRetry=e.value('startSession(true)');await until(()=>e.e.atariDiscardDialog.open);
 e.e.atariDiscardContinue.click();await until(()=>workers.length===2);
 const second=workers[1];second.emit({type:'ready',disk:{byteLength:original.length,writable:true}});await approvedRetry;
 assert.equal(e.value('adapter'),runtimes[1]);assert.equal(runtimes[1].status.state,'running');assert.equal(e.e.source.value,source);
 const status=e.e.status.textContent;
 stale({data:{type:'ready'}});stale({data:{type:'error',error:'late failure',disk:{bytes:changed,writable:true}}});
 assert.equal(e.e.status.textContent,status);assert.equal(e.value('adapter'),runtimes[1]);assert.equal(second.terminations,0);
 await e.value('stopSession(false,{discardDisk:true})');assert.equal(second.terminations,1);assert.equal(timers.size,0);assert.equal(frames.size,0);
});

test('startup failure without recovery never exports cached ATR and requires explicit discard',{timeout:10000},async()=>{
 const {e,original,workers,runtimes}=await setup();const launch=e.value('startSession(true)');await until(()=>workers.length===1);
 workers[0].emit({type:'error',error:'synthetic boot failure'});await launch;
 const runtime=runtimes[0];assert.equal(runtime.status.state,'error');
 e.e.atariDiskExport.click();await until(()=>!e.value('diskBusy'));
 assert.equal(e.document.downloads.length,0);assert.match(e.e.status.textContent,/Recovery|recovery/);
 const stopping=e.value('stopSession()');await until(()=>e.e.atariDiscardDialog.open);
 assert.equal(e.value('diskGuard.bytes'),null);e.e.atariDiscardExport.click();await until(()=>!e.value('diskBusy'));
 assert.equal(e.document.downloads.length,0);assert.equal(e.e.atariDiscardDialog.open,true);assert.ok(e.e.atariDiscardError.textContent);
 e.e.atariDiscardCancel.click();assert.equal(await stopping,false);assert.equal(e.value('adapter'),runtime);
 assert.deepEqual([...e.value('nativePrograms.get("atari").program')],[...original]);
 const discard=e.value('stopSession()');await until(()=>e.e.atariDiscardDialog.open);e.e.atariDiscardContinue.click();assert.equal(await discard,true);
 assert.equal(e.value('adapter'),null);
});
