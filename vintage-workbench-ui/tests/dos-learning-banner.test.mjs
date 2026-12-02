// Opt-in startup banner measurement for the dos-banner lesson (native adapter only).
// Two kinds of test live here and are labelled in their names:
//  - "fake worker": the production adapter and session with a scripted Worker. No CPU, DOS or NASM runs. These prove the
//    gating logic only (valid/stale/non-lesson/shell/paused/partial/abort/timeout/frame bound) and are NOT evidence of guest output.
//  - "native-node-v86": the production v86 Worker + FreeDOS + real NASM under Node worker_threads. Not a browser test.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {Worker} from 'node:worker_threads';
import {LEARNING_LESSONS,lessonVariant} from '../src/learning-catalog.mjs';
import {createBrowserDosAdapter,measureDosBanner,DOS_BANNER_MAX_FRAMES} from '../src/emulators/browser-dos.js';
import {createDosDataDisk} from '../src/emulators/dos-media.mjs';

const read=p=>readFile(new URL(p,import.meta.url)),wait=ms=>new Promise(resolve=>setTimeout(resolve,ms)),spin=()=>new Promise(resolve=>setImmediate(resolve));
async function waitFor(predicate,label,ms=20000){const end=Date.now()+ms;while(!predicate()){if(Date.now()>end)assert.fail('timed out: '+label);await spin();}}
const assetCache=new Map();
const fetchAsset=async name=>{if(!assetCache.has(name))assetCache.set(name,new Uint8Array(await read('../src/vendor/'+name)));return assetCache.get(name);};
const createCanvas=()=>({getContext:()=>({createImageData:(width,height)=>({data:new Uint8ClampedArray(width*height*4)}),putImageData(){}})});

// The two neighbour rows and prompt that KEYPROOF prints after the banner, as v86-screen publishes them (rows trimmed).
const TAIL='Full NASM compiler. Real v86 CPU. Your source.\nType a key to calculate its ASCII code.\n\n>';
const screenOf=banner=>banner+'\n'+TAIL;

test('measureDosBanner accepts only the complete KEYPROOF screen',()=>{
 assert.equal(measureDosBanner(screenOf('FAKE / SYNTHETIC ROW')),'FAKE / SYNTHETIC ROW');
 assert.equal(measureDosBanner(screenOf('  indented')),'  indented');
 for(const [label,text] of [
  ['not text',undefined],['empty',''],['boot shell','A:\\>'],['blank banner row',screenOf('')],['space-only banner row',screenOf('   ')],
  ['banner only (partial print)','FAKE / SYNTHETIC ROW'],
  ['one neighbour only','FAKE\nFull NASM compiler. Real v86 CPU. Your source.'],
  ['missing prompt','FAKE\nFull NASM compiler. Real v86 CPU. Your source.\nType a key to calculate its ASCII code.\n'],
  ['prompt still partial','FAKE\nFull NASM compiler. Real v86 CPU. Your source.\nType a key to calculate its ASCII code.\n\n'],
  ['typed key after prompt',screenOf('FAKE').replace(/>$/,'> A  ASCII = 0x41')],
  ['extra row after prompt',screenOf('FAKE')+'\nx'],
  ['shell row before banner','A:\\>\n'+screenOf('FAKE')],
  ['changed neighbour',screenOf('FAKE').replace('Your source','Your sauce')],
  ['banner wider than a screen row',screenOf('x'.repeat(80))],
  ['control character in banner',screenOf('FAKE\tROW')]
 ])assert.equal(measureDosBanner(text),null,label);
});

// ---- fake worker harness -------------------------------------------------------------------------------------------
const settle=promise=>promise.then(()=>null,error=>error);
const say=(worker,data)=>worker.onmessage({data});
const frame=()=>({type:'frame',width:1,height:1,rgba:new Uint8ClampedArray(4)});
function fakeGuest(){
 const workers=[];
 const createWorker=()=>{const worker={posted:[],terminated:false,postMessage(message){worker.posted.push(message.type);},terminate(){worker.terminated=true;}};workers.push(worker);return worker;};
 return{workers,createWorker,async worker(index=0){await waitFor(()=>workers[index]?.onmessage,'fake worker '+index+' created',5000);return workers[index];}};
}
// Program bytes are a decoy: the measurement must come from the screen text, never from these bytes.
const DECOY='DECOY SOURCE BANNER';
const decoyProgram=()=>Uint8Array.from([...new TextEncoder().encode(DECOY),0xc3]);
async function launch({start={},adapter:extra={}}={}){
 const guest=fakeGuest(),reports=[],out=[];
 const adapter=createBrowserDosAdapter({createWorker:guest.createWorker,fetchAsset,createCanvas,onOutput:text=>out.push(text),...extra});
 const outcome=settle(adapter.start({program:decoyProgram(),filename:'KEYPROOF.COM',onBanner:report=>reports.push(report),...start}));
 const worker=await guest.worker(0);
 return{adapter,guest,worker,reports,out,outcome};
}
async function withGuest(options,body){
 const guest=await launch(options);
 try{await body(guest);}finally{await guest.adapter.dispose();await guest.outcome;}
}
async function running(guest){say(guest.worker,{type:'ready'});assert.equal(await guest.outcome,null);assert.equal(guest.adapter.status.state,'running');}

test('fake worker: text before ready and before any painted frame is held, then reported once from the screen text',async()=>withGuest({},async guest=>{
 say(guest.worker,{type:'text',text:screenOf('FAKE / ONE')});
 assert.equal(guest.adapter.status.state,'loading');assert.equal(guest.adapter.status.frames,0);
 assert.equal(guest.reports.length,0,'nothing is reported until startup succeeds');
 await running(guest);
 assert.equal(guest.reports.length,1);
 const [report]=guest.reports;
 assert.equal(report.banner,'FAKE / ONE');assert.equal(report.screen,screenOf('FAKE / ONE'));assert.equal(report.frames,0);assert.equal(report.origin,'v86-vga-text');
 assert.notEqual(report.banner,DECOY);assert.ok(Object.isFrozen(report));
 say(guest.worker,{type:'text',text:screenOf('FAKE / TWO')});say(guest.worker,{type:'text',text:screenOf('FAKE / ONE')});
 assert.equal(guest.reports.length,1,'one report per start');
 assert.deepEqual(guest.out[0],'[VGA text screen]\n'+screenOf('FAKE / ONE')+'\n','ordinary text output is unchanged');
}));

test('fake worker: text arriving while running is reported once; shell and partial screens are not',async()=>withGuest({},async guest=>{
 await running(guest);say(guest.worker,frame());
 for(const text of ['A:\\>','FAKE / SYNTH','FAKE / SYNTHETIC ROW\nFull NASM compiler. Real v86 CPU. Your source.','FAKE / SYNTHETIC ROW\nFull NASM compiler. Real v86 CPU. Your source.\nType a key to calculate its ASCII code.\n'])
  say(guest.worker,{type:'text',text});
 assert.equal(guest.reports.length,0);
 say(guest.worker,{type:'text',text:screenOf('FAKE / SYNTHETIC ROW')});
 assert.equal(guest.reports.length,1);assert.equal(guest.reports[0].banner,'FAKE / SYNTHETIC ROW');assert.equal(guest.reports[0].frames,1);
 say(guest.worker,{type:'text',text:screenOf('FAKE / LATER')});assert.equal(guest.reports.length,1);
}));

test('fake worker: a screen that changed before startup finished is not reported',async()=>withGuest({},async guest=>{
 say(guest.worker,{type:'text',text:screenOf('FAKE / EARLY')});
 say(guest.worker,{type:'text',text:'A:\\>'});
 await running(guest);
 assert.equal(guest.reports.length,0);
}));

test('fake worker: non-lesson or changed output is never reported',async()=>{
 const screens=[
  'HELLO FROM SOME OTHER COM',
  screenOf('FAKE').replace('Your source','Your sauce'),
  screenOf('FAKE').replace(/>$/,'> A  ASCII = 0x41'),
  'A:\\>\n'+screenOf('FAKE'),
  screenOf('FAKE')+'\nA:\\>'
 ];
 await withGuest({},async guest=>{await running(guest);for(const text of screens)say(guest.worker,{type:'text',text});assert.equal(guest.reports.length,0);});
});

test('fake worker: shell, disk and non-function launches are ineligible',async t=>{
 for(const [label,start] of [
  ['empty shell',{program:undefined,shell:true}],
  ['mounted disk image',{program:undefined,diskImage:createDosDataDisk()}]
 ])await withGuest({start},async guest=>{
  await running(guest);say(guest.worker,{type:'text',text:screenOf('FAKE / SYNTHETIC ROW')});
  assert.equal(guest.reports.length,0,label);assert.equal(guest.out.length,1,label+': text output still works');
 });
 let ignored=0;
 await withGuest({start:{onBanner:'not a function'}},async guest=>{
  await running(guest);say(guest.worker,{type:'text',text:screenOf('FAKE')});ignored=guest.out.length;
 });
 assert.equal(ignored,1,'a non-function option is ignored and play proceeds');
});

test('fake worker: pause abandons the observation',async()=>withGuest({},async guest=>{
 await running(guest);
 guest.adapter.pause(true);assert.equal(guest.adapter.status.state,'paused');
 say(guest.worker,{type:'text',text:screenOf('FAKE / PAUSED')});
 guest.adapter.pause(false);assert.equal(guest.adapter.status.state,'running');
 say(guest.worker,{type:'text',text:screenOf('FAKE / RESUMED')});
 assert.equal(guest.reports.length,0);
}));

test('fake worker: a stale generation is not reported',async()=>{
 const guest=fakeGuest(),first=[],second=[];
 const adapter=createBrowserDosAdapter({createWorker:guest.createWorker,fetchAsset,createCanvas});
 try{
  const one=settle(adapter.start({program:decoyProgram(),filename:'KEYPROOF.COM',onBanner:report=>first.push(report)}));
  const oldWorker=await guest.worker(0);
  await adapter.stop();
  assert.equal((await one).name,'AbortError');
  const two=settle(adapter.start({program:decoyProgram(),filename:'KEYPROOF.COM',onBanner:report=>second.push(report)}));
  const newWorker=await guest.worker(1);
  say(oldWorker,{type:'text',text:screenOf('FAKE / STALE')});say(oldWorker,{type:'ready'});
  say(newWorker,{type:'ready'});assert.equal(await two,null);
  assert.equal(first.length+second.length,0,'the old run cannot report into the new one');
  say(newWorker,{type:'text',text:screenOf('FAKE / CURRENT')});
  assert.equal(first.length,0);assert.equal(second.length,1);assert.equal(second[0].banner,'FAKE / CURRENT');
 }finally{await adapter.dispose();}
});

test('fake worker: abort and startup timeout report nothing',async()=>{
 await withGuest({},async guest=>{
  say(guest.worker,{type:'text',text:screenOf('FAKE / PENDING')});
  await guest.adapter.stop();
  assert.equal((await guest.outcome).name,'AbortError');assert.equal(guest.reports.length,0);
  say(guest.worker,{type:'text',text:screenOf('FAKE / AFTER ABORT')});assert.equal(guest.reports.length,0);
 });
 // The startup timer starts before assets are verified; leave room for the fake Worker to be created first.
 await withGuest({adapter:{startupTimeoutMs:3000}},async guest=>{
  say(guest.worker,{type:'text',text:screenOf('FAKE / PENDING')});
  const error=await guest.outcome;
  assert.match(error?.message??'',/timed out/);assert.equal(guest.adapter.status.state,'error');assert.ok(guest.worker.terminated);
  say(guest.worker,{type:'ready'});say(guest.worker,{type:'text',text:screenOf('FAKE / AFTER TIMEOUT')});
  assert.equal(guest.reports.length,0);
 });
});

test('fake worker: observation ends after the painted-frame bound',async()=>{
 await withGuest({},async guest=>{
  await running(guest);
  for(let i=0;i<DOS_BANNER_MAX_FRAMES;i++)say(guest.worker,frame());
  assert.equal(guest.adapter.status.frames,DOS_BANNER_MAX_FRAMES);
  say(guest.worker,{type:'text',text:screenOf('FAKE / AT BOUND')});
  assert.equal(guest.reports.length,1,'a screen seen at the bound still counts');
 });
 await withGuest({},async guest=>{
  await running(guest);
  for(let i=0;i<=DOS_BANNER_MAX_FRAMES;i++)say(guest.worker,frame());
  say(guest.worker,{type:'text',text:screenOf('FAKE / PAST BOUND')});
  assert.equal(guest.reports.length,0);assert.equal(guest.adapter.status.state,'running','play is not stopped');
 });
});

test('fake worker: a throwing consumer cannot stop play',async t=>{
 t.mock.method(console,'error',()=>{});
 let calls=0;
 await withGuest({start:{onBanner:()=>{calls++;throw Error('consumer failure');}}},async guest=>{
  say(guest.worker,{type:'text',text:screenOf('FAKE / THROWS')});
  await running(guest);say(guest.worker,{type:'text',text:screenOf('FAKE / AGAIN')});
  assert.equal(calls,1);assert.equal(guest.adapter.status.state,'running');
 });
});

test('fake worker: ordinary runs add no timer, worker or message',async()=>{
 const realSetTimeout=globalThis.setTimeout;
 async function measure(onBanner){
  let timers=0;globalThis.setTimeout=(...args)=>{timers++;return realSetTimeout(...args);};
  try{
   let result;
   await withGuest({start:{onBanner}},async guest=>{
    say(guest.worker,{type:'text',text:screenOf('FAKE / COUNT')});await running(guest);say(guest.worker,frame());
    result={timers,workers:guest.guest.workers.length,posted:[...guest.worker.posted]};
   });
   return result;
  }finally{globalThis.setTimeout=realSetTimeout;}
 }
 const plain=await measure(undefined),observed=await measure(()=>{});
 assert.deepEqual(observed,plain);assert.equal(plain.workers,1);
});

// ---- native: production v86 worker, FreeDOS and real NASM under Node --------------------------------------------------
// Worker.terminate() is void in browsers but a promise in Node. Never overlap teardown of one v86 isolate with the next boot.
const nativeWorkers=[],liveWorkers=new Set();
const createNativeWorker=script=>{
 assert.equal(liveWorkers.size,0,'previous Node guest must fully exit before the next one boots');
 const thread=new Worker(new URL('./fixtures/v86-node-worker.mjs',import.meta.url),{workerData:{script:String(script)}});
 const record={thread,exit:null};nativeWorkers.push(record);liveWorkers.add(record);
 const wrapper={postMessage:(...args)=>thread.postMessage(...args),terminate(){if(!record.exit)record.exit=thread.terminate().then(()=>{liveWorkers.delete(record);});return record.exit;}};
 thread.on('message',data=>wrapper.onmessage?.({data}));thread.on('error',error=>wrapper.onerror?.(error));
 return wrapper;
};
const until=async(predicate,label,ms=30000)=>{const end=Date.now()+ms;while(!predicate()){if(Date.now()>end)assert.fail('timed out: '+label);await wait(20);}};
const settleNative=async()=>{await Promise.all(nativeWorkers.map(record=>record.exit).filter(Boolean));assert.equal(liveWorkers.size,0,'all Node guest exits are awaited');};

test('native-node-v86: original and edited dos-banner banners are measured from real guest VGA text',{timeout:240000},async t=>{
 const lesson=LEARNING_LESSONS.find(item=>item.id==='dos-banner');
 assert.ok(lesson&&lesson.machineId==='dos');
 const {createBrowserNasmCompiler}=await import('./fixtures/legacy-dos-nasm.mjs');
 const dependencies={createWorker:createNativeWorker,fetchAsset};
 const compiler=createBrowserNasmCompiler({...dependencies,fetchFile:async name=>new Uint8Array(await read('./fixtures/private-legacy-nasm/'+name))});
 const compile=async text=>{try{return await compiler.compile(text);}finally{await settleNative();}};
 try{
  const source=(await read('../src/programs/dos/KEYPROOF.asm')).toString();
  const original=await compile(source),edited=await compile(lessonVariant(lesson,source));
  assert.notEqual(original.binarySha256,edited.binarySha256);
  const measured=[];
  for(const [label,build,expected] of [['original',original,lesson.from],['edited',edited,lesson.to]]){
   const reports=[];let screen='';
   const adapter=createBrowserDosAdapter({...dependencies,createCanvas,onOutput:text=>{screen=text;}});
   try{
    await adapter.start({program:build.program,onBanner:report=>reports.push(report)});
    await until(()=>reports.length===1,label+' banner report');
    assert.equal(reports[0].banner,expected,label+' banner measured from the guest screen');
    assert.equal(reports[0].origin,'v86-vga-text');assert.ok(reports[0].screen.includes('Type a key to calculate its ASCII code.'));
    // Genuine later guest input must not produce a second report.
    adapter.key('ShiftLeft',true);adapter.key('KeyA',true);await wait(60);adapter.key('KeyA',false);adapter.key('ShiftLeft',false);
    await until(()=>screen.includes('0x41'),label+' key report');await wait(200);
    assert.equal(reports.length,1,label+' reports exactly once');
    measured.push({label,banner:reports[0].banner,frames:reports[0].frames,nativeSha256:build.binarySha256});
   }finally{await adapter.dispose();await settleNative();}
  }
  assert.notEqual(measured[0].banner,measured[1].banner);
  t.diagnostic(JSON.stringify({kind:'native-node-v86',scope:'production v86 Worker + FreeDOS + real NASM under Node; not a browser test',measured}));
 }finally{compiler.dispose();await settleNative();}
});
