// Full production v86 save/restore with a pending PS/2 interrupt and make/break.
// Real local WASM/FreeDOS and Worker, not browser or device acceptance.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {Worker} from 'node:worker_threads';
import {createDosSession} from '../src/emulators/v86-dos-session.js';
import {createDosConfig,createDosMachineConfig} from '../src/emulators/browser-dos.js';
const delay=ms=>new Promise(resolve=>setTimeout(resolve,ms));
function inputState(bytes){
 const length=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength).getUint32(12,true);
 const metadata=JSON.parse(new TextDecoder().decode(bytes.subarray(16,16+length))),found=[];
 function visit(value){if(!Array.isArray(value))return;if(value[0]==='second-life-ps2-v1')found.push(value);else for(const item of value)visit(item);}
 visit(metadata.state);assert.equal(found.length,1);return found[0];
}
test('pending keyboard interrupt survives full machine restore and delivers one character',{timeout:60000},async()=>{
 const exits=[];let session=null,text='',created=0,terminated=0;
 const make=()=>createDosSession({
  fetchAsset:async name=>new Uint8Array(await readFile(new URL('../src/vendor/'+name,import.meta.url))),
  createWorker(script){created++;const thread=new Worker(new URL('./fixtures/v86-node-worker.mjs',import.meta.url),{workerData:{script:script.href}});let exit=null;
   const worker={postMessage:(...args)=>thread.postMessage(...args),terminate(){if(!exit){exit=thread.terminate().then(()=>terminated++);exits.push(exit);}return exit;}};
   thread.on('message',data=>worker.onmessage?.({data}));thread.on('error',error=>worker.onerror?.(error));return worker;
  },onText:value=>text=value,
 });
 const until=async(predicate,label)=>{const end=performance.now()+15000;while(performance.now()<end){if(predicate())return;await delay(20);}assert.fail(label+': '+text);};
 const boot=async(files,options)=>{let timer;try{await Promise.race([session.boot(files,options),new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error('DOS startup timed out in PS/2 restore test.')),20000);})]);}finally{clearTimeout(timer);}};
 const stop=async()=>{session?.terminate();session=null;await Promise.all(exits);};
 const file=(name,value)=>({name,contents:new TextEncoder().encode(value)});
 try{
  session=make();await boot([file('FDCONFIG.SYS',createDosMachineConfig()),file('AUTOEXEC.BAT',createDosConfig(null))]);
  await until(()=>text.trimEnd().endsWith('A:\\>'),'initial shell prompt');
  // The production Worker processes these commands in order. The paused guest
  // cannot consume the bytes before the full machine snapshot is captured.
  session.pause(true);session.key([0x12,0x92]);
  const saved=await session.saveState(),expected=['second-life-ps2-v1',true,false,[0x12,0x92],[]];
  assert.deepEqual(inputState(saved.state),expected);
  await stop();text='';session=make();await boot([],{diskImage:saved.disk,machineState:saved});
  const restored=await session.saveState();assert.deepEqual(inputState(restored.state),expected);
  session.pause(false);await until(()=>text.trimEnd().endsWith('A:\\>e'),'exactly one restored e');
  assert(!text.includes('A:\\>ee'),'restoring the pending interrupt must not duplicate input');
 }finally{await stop();assert.equal(created,terminated);}
});
