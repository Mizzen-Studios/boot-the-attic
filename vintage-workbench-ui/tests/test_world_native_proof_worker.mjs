// Actual production Worker in worker_threads with a file-only asset transport shim.
// Genuine bundled compiler + JSNES, not browser/CSP or device acceptance.
import test from 'node:test';
import assert from 'node:assert/strict';
import {Worker} from 'node:worker_threads';
import {createWorld} from '../src/world-foundry-core.mjs';
import {createFoundryPixels} from '../src/sprite-foundry-core.mjs';
import {validateWorldNativeResult} from '../src/world-native-proof-result.mjs';
const entry=new URL('../src/world-native-proof-worker.js',import.meta.url).href;
const fixture=()=>{const tiles=Array(192).fill(1);for(const i of [17,18,19,20,33,34,35])tiles[i]=0;tiles[18]=3;tiles[19]=tiles[35]=2;return {world:{tiles,start:17},pixels:createFoundryPixels(),route:['left','right','down','right','right','up','left']};};
async function start(mode){
  const worker=new Worker(new URL('./helpers/world-native-worker-host.mjs',import.meta.url),{workerData:{entry,mode}}),messages=[];let failure,notify;
  worker.on('message',data=>{messages.push(data);notify?.();});worker.on('error',error=>{failure=error;notify?.();});
  const until=async predicate=>{const deadline=Date.now()+30000;while(!predicate()){if(failure)throw failure;if(Date.now()>deadline)throw Error('Native Worker timed out.');await new Promise(resolve=>{const timer=setTimeout(resolve,50);notify=()=>{clearTimeout(timer);resolve();};});}};
  await until(()=>messages.some(m=>m.ready));return {worker,messages,until};
}
test('production Worker compiles/replays local assets, transfers actual bytes and accepts one request',{timeout:30000},async()=>{
  const {worker,messages,until}=await start();const input=fixture();
  try{
    worker.postMessage(input);worker.postMessage(input);await until(()=>messages.some(m=>m.audit));const terminal=messages.filter(m=>Object.hasOwn(m,'ok'));assert.equal(terminal.length,1);assert.equal(terminal[0].ok,true,terminal[0].error);
    const result=await validateWorldNativeResult(terminal[0].result,input);assert.equal(result.status,'matched');assert.equal(result.observations.at(-1).observed.won,1);
    const audit=messages.find(m=>m.audit).audit;assert.deepEqual(audit.lengths,[40976,245760]);assert.deepEqual(audit.detached,[0,0]);assert.ok(audit.requests.some(p=>p.endsWith('/ca65.wasm')));assert.ok(audit.requests.some(p=>p.endsWith('/ld65.wasm')));assert.ok(audit.requests.every(p=>p.startsWith(new URL('../src/',import.meta.url).href)));
    worker.postMessage(input);await new Promise(r=>setTimeout(r,30));assert.equal(messages.filter(m=>Object.hasOwn(m,'ok')).length,1);
  }finally{await worker.terminate();}
});
test('maximum 256-attempt route stays bounded and passes complete result audit',{timeout:30000},async()=>{
  const {worker,messages,until}=await start();const input={world:createWorld(),pixels:createFoundryPixels(),route:Array(256).fill('left')};
  try{worker.postMessage(input);await until(()=>messages.some(m=>m.audit));const terminal=messages.find(m=>Object.hasOwn(m,'ok'));assert.equal(terminal.ok,true,terminal.error);const result=await validateWorldNativeResult(terminal.result,input);assert.equal(result.comparedMoves,256);assert.equal(result.observations.length,257);assert.equal(result.observations.at(-1).observed.won,0);}finally{await worker.terminate();}
});
for(const mode of ['missing','corrupt','invalid'])test('production Worker fails closed: '+mode,{timeout:30000},async()=>{
  const {worker,messages,until}=await start(mode);const input=fixture();if(mode==='invalid')input.route=[];
  try{worker.postMessage(input);await until(()=>messages.some(m=>m.audit));const terminal=messages.find(m=>Object.hasOwn(m,'ok'));assert.equal(terminal.ok,false);assert.equal(terminal.result,undefined);assert.deepEqual(messages.find(m=>m.audit).audit.lengths,[]);}finally{await worker.terminate();}
});
