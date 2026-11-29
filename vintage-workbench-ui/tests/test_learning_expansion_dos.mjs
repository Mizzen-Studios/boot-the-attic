// Real NASM in FreeDOS/v86 and actual guest keyboard/video output. No mock compiler.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {Worker} from 'node:worker_threads';
import {LEARNING_LESSONS,lessonVariant} from '../src/learning-catalog.mjs';
import {createBrowserNasmCompiler} from './fixtures/legacy-dos-nasm.mjs';
import {createBrowserDosAdapter} from '../src/emulators/browser-dos.js';
const read=p=>readFile(new URL(p,import.meta.url)),wait=ms=>new Promise(resolve=>setTimeout(resolve,ms)),results=[];
const source=(await read('../src/programs/dos/KEYPROOF.asm')).toString();
// Browser Worker.terminate() returns void, while Node's bridge returns an exit
// promise. The production compiler may resolve before that promise settles.
// Never overlap teardown of one v86 isolate with boot of the next test guest.
const workers=[],liveWorkers=new Set();let exitedWorkers=0,maxLiveWorkers=0;
const trace=message=>{if(process.env.LEARNING_DOS_TRACE==='1')console.log('[learning-dos] '+message);};
const createWorker=script=>{
 assert.equal(liveWorkers.size,0,'previous Node guest must fully exit before the next one boots');
 const thread=new Worker(new URL('./fixtures/v86-node-worker.mjs',import.meta.url),{workerData:{script:String(script)}});
 const record={thread,exit:null};workers.push(record);liveWorkers.add(record);maxLiveWorkers=Math.max(maxLiveWorkers,liveWorkers.size);
 const wrapper={postMessage:(...args)=>thread.postMessage(...args),terminate(){
  if(!record.exit){trace(`terminating worker ${workers.indexOf(record)+1}`);record.exit=thread.terminate().then(()=>{liveWorkers.delete(record);exitedWorkers++;trace(`exited worker ${workers.indexOf(record)+1}`);});}
  return record.exit;
 }};
 thread.on('message',data=>wrapper.onmessage?.({data}));thread.on('error',error=>wrapper.onerror?.(error));
 return wrapper;
};
async function settleWorkers(){await Promise.all(workers.map(record=>record.exit).filter(Boolean));assert.equal(liveWorkers.size,0,'all Node guest exits are awaited');}

const dependencies={createWorker,fetchAsset:async name=>new Uint8Array(await read('../src/vendor/'+name))};
const compiler=createBrowserNasmCompiler({...dependencies,fetchFile:async name=>new Uint8Array(await read('./fixtures/private-legacy-nasm/'+name))});
let original;
async function compileAndSettle(text){try{return await compiler.compile(text);}finally{await settleWorkers();}}
async function until(predicate,label){for(let n=0;n<750&&!predicate();n++)await wait(20);assert.ok(predicate(),label);}
for(const lesson of LEARNING_LESSONS.filter(item=>item.machineId==='dos'))test(lesson.id+': compiles and produces the documented guest behaviour',{timeout:180000},async()=>{
 trace(`${lesson.id}: compiling`);
 original??=await compileAndSettle(source);
 const build=await compileAndSettle(lessonVariant(lesson,source));assert.notEqual(build.binarySha256,original.binarySha256);
 let screen='',frameCount=0;
 const adapter=createBrowserDosAdapter({...dependencies,onOutput:text=>{screen=text;},onFrame:()=>frameCount++,createCanvas:()=>({getContext:()=>({createImageData:(width,height)=>({data:new Uint8ClampedArray(width*height*4)}),putImageData(){}})})});
 const type=async(code,shift=false)=>{if(shift)adapter.key('ShiftLeft',true);adapter.key(code,true);await wait(60);adapter.key(code,false);if(shift)adapter.key('ShiftLeft',false);};
 try{
  trace(`${lesson.id}: starting guest`);await adapter.start({program:build.program});await until(()=>screen.includes('Type a key'),'guest banner appears');
  if(lesson.id==='dos-lowercase-hex'){await type('Slash',true);await until(()=>screen.includes('0x3f'),'lowercase hexadecimal nibble');}
  else {await type('KeyA',true);const expected=lesson.id==='dos-letter-mask'?'0x61':'0x41';await until(()=>screen.includes(expected),`${lesson.id}: ${expected}`);}
  if(lesson.id==='dos-banner')assert.match(screen,/MY FIRST \/ BROWSER-BUILT DOS/);
  if(lesson.id==='dos-noecho'){assert.match(screen,/>\s+ASCII = 0x41/);assert.ok(!screen.includes('> A'),'no separate A echo');}
  if(lesson.id==='dos-linebreaks'){assert.match(screen,/ASCII = 0x41[^\n]*\n[ \t]*\n>/);await type('KeyB',true);await until(()=>screen.includes('0x42'),'second unchanged ASCII report');}
  if(lesson.id==='dos-letter-mask'){assert.match(screen,/> A\s+ASCII = 0x61/);await type('KeyZ',true);await until(()=>screen.includes('0x7A'),'Z maps to z');}
  if(lesson.id==='dos-exit'){await type('KeyQ');await until(()=>/A:\\>/.test(screen),'guest returns to A drive DOS prompt');assert.ok(!screen.includes('0x71'),'quit key does not get a hex report');assert.equal(adapter.status.state,'running','guest termination is not host emulator termination');}
  assert.ok(frameCount>0);
  results.push({lessonId:lesson.id,compilerVersion:build.compilerVersion,originalNativeSha256:original.binarySha256,editedNativeSha256:build.binarySha256,sourceSha256:build.sourceSha256,nativeBytes:build.program.length,frames:frameCount,observedGuestScreen:screen,scope:'actual NASM/v86 compile and keyboard-driven FreeDOS output'});
 }finally{await adapter.dispose();await settleWorkers();trace(`${lesson.id}: guest exit settled`);}
});
test.after(async()=>{compiler.dispose();await settleWorkers();assert.equal(workers.length,exitedWorkers);assert.equal(maxLiveWorkers,1);if(process.env.LEARNING_EXPANSION_WRITE_EVIDENCE==='1'){const dir=new URL('../artifacts/learning-expansion/',import.meta.url);await mkdir(dir,{recursive:true});await writeFile(new URL('dos-evidence.json',dir),JSON.stringify({scope:'Node-hosted production v86/NASM/FreeDOS; no browser/device claim.',workerLifecycle:{created:workers.length,exited:exitedWorkers,maxLive:maxLiveWorkers},results},null,2)+'\n');}});
