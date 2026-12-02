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
import {createBrowserDosAdapter,measureDosBanner,DOS_BANNER_MAX_FRAMES,measureDosPosition,DOS_POSITION_MAX_FRAMES} from '../src/emulators/browser-dos.js';
import {dosPositionFromScreen,DOS_POSITION_MAX_FRAMES as LEARNING_POSITION_MAX_FRAMES} from '../src/learning-workbench.mjs';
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

// ==================================================================================================================
// DOS @ position witness (dos-position lesson, opt-in start option onPosition). Labelled the same way as above:
//  - "measureDosPosition" and "fake worker": pure parser and the production adapter with a scripted Worker. No CPU, DOS or NASM
//    runs, so these prove strictness and gating only. They are NOT evidence of what a real guest prints.
//  - "native-node-v86": production v86 Worker + FreeDOS + real NASM under Node worker_threads. Not a browser test.
// The banner tests above are unchanged (legacy banner behaviour). Fixture columns are arbitrary and differ from the lesson's.
// ==================================================================================================================
const CAPTION=['Compare the yellow @ with the ^ marker.','Edit START_X and rebuild to move the @.'];
const positionRows=column=>{const rows=Array(16).fill('');rows[10]=' '.repeat(column)+'@';rows[11]=' '.repeat(20)+'^';rows[14]=CAPTION[0];rows[15]=CAPTION[1];return rows;};
const positionScreen=column=>positionRows(column).join('\n');
const withRow=(index,value)=>positionRows(7).map((row,at)=>at===index?value:row).join('\n');
const plain=value=>value===null?null:{...value};

test('measureDosPosition accepts only the complete dos-move screen and agrees with the learning panel re-check',()=>{
 for(const column of [0,1,7,20,36,52,79])assert.deepEqual(plain(measureDosPosition(positionScreen(column))),{column,row:10,markerColumn:20,markerRow:11},String(column));
 assert.ok(Object.isFrozen(measureDosPosition(positionScreen(7))));
 const bad=[
  ['not text',undefined],['empty',''],['boot shell','A:\\>'],['banner program screen',screenOf('FAKE / SYNTHETIC ROW')],
  ['caption row 15 missing',positionRows(7).slice(0,15).join('\n')],['caption row 15 cut short',withRow(15,CAPTION[1].slice(0,-1))],
  ['only the marker drawn',positionRows(7).slice(0,12).map((row,at)=>at===10?'':row).join('\n')],
  ['@ row blank',withRow(10,'')],['two @',withRow(10,' '.repeat(7)+'@@')],['text before @',withRow(10,'x'.repeat(7)+'@')],['text after @',withRow(10,' '.repeat(7)+'@x')],
  ['@ beyond column 79',withRow(10,' '.repeat(80)+'@')],['tab before @',withRow(10,'\t@')],
  ['marker at column 21',withRow(11,' '.repeat(21)+'^')],['marker row blank',withRow(11,'')],['marker character changed',withRow(11,' '.repeat(20)+'v')],
  ['stray text in row 0',withRow(0,'x')],['stray text in row 9',withRow(9,'x')],['stray text in row 12',withRow(12,'x')],['space-only row 13',withRow(13,' ')],
  ['caption row 14 changed',withRow(14,CAPTION[0].replace('yellow','green'))],['caption row 15 padded',withRow(15,CAPTION[1]+' ')],
  ['extra row after caption',positionScreen(7)+'\nx'],['trailing newline',positionScreen(7)+'\n'],['shell prompt after caption',positionScreen(7)+'\nA:\\>'],
  ['rows shifted up',positionRows(7).slice(1).join('\n')],['rows shifted down','\n'+positionScreen(7)],['carriage returns',positionScreen(7).replace(/\n/g,'\r\n')],
  ['screen longer than the bound',withRow(15,CAPTION[1]+' '.repeat(5000))]
 ];
 for(const [label,text] of bad){
  assert.equal(measureDosPosition(text),null,label);
  assert.equal(dosPositionFromScreen(text),null,'learning re-check: '+label);
 }
 // The adapter and the panel hold separate copies of the layout. They must give the same answer on every fixture.
 for(const text of [positionScreen(0),positionScreen(79),positionScreen(20),...bad.map(([,value])=>value)])
  assert.deepEqual(plain(measureDosPosition(text)),plain(dosPositionFromScreen(text)));
});

test('legacy banner and position measurements never accept each other\'s screens',()=>{
 assert.equal(measureDosBanner(positionScreen(7)),null);
 assert.equal(measureDosBanner(positionScreen(36)),null);
 assert.equal(measureDosPosition(screenOf('FAKE / SYNTHETIC ROW')),null);
 assert.equal(measureDosPosition(screenOf('@')),null);
 assert.equal(dosPositionFromScreen(screenOf('@')),null);
 // The legacy banner measurement is unchanged by the position witness.
 assert.equal(measureDosBanner(screenOf('FAKE / SYNTHETIC ROW')),'FAKE / SYNTHETIC ROW');
 assert.equal(measureDosBanner(screenOf('  indented')),'  indented');
 assert.equal(DOS_POSITION_MAX_FRAMES,DOS_BANNER_MAX_FRAMES);
 assert.equal(LEARNING_POSITION_MAX_FRAMES,DOS_POSITION_MAX_FRAMES);
});

// Program bytes are a decoy: the column must come from the screen text, never from these bytes.
const decoyPosition=()=>Uint8Array.from([...new TextEncoder().encode('START_X equ 99'),0xc3]);
async function launchPosition({start={},adapter:extra={}}={}){
 const guest=fakeGuest(),reports=[],banners=[],out=[];
 const adapter=createBrowserDosAdapter({createWorker:guest.createWorker,fetchAsset,createCanvas,onOutput:text=>out.push(text),...extra});
 const outcome=settle(adapter.start({program:decoyPosition(),filename:'PROGRAM.COM',onPosition:report=>reports.push(report),...start}));
 const worker=await guest.worker(0);
 return{adapter,guest,worker,reports,banners,out,outcome};
}
async function withPosition(options,body){
 const guest=await launchPosition(options);
 try{await body(guest);}finally{await guest.adapter.dispose();await guest.outcome;}
}

test('fake worker: a complete position screen before ready and before any frame is held, then reported once with provenance',async()=>withPosition({},async guest=>{
 say(guest.worker,{type:'text',text:positionScreen(7)});
 assert.equal(guest.adapter.status.state,'loading');assert.equal(guest.adapter.status.frames,0);
 assert.equal(guest.reports.length,0,'nothing is reported until startup succeeds');
 await running(guest);
 assert.equal(guest.reports.length,1);
 const [report]=guest.reports;
 assert.deepEqual(plain(report),{column:7,row:10,markerColumn:20,markerRow:11,screen:positionScreen(7),frames:0,origin:'v86-vga-text'});
 assert.notEqual(report.column,99,'never read from the program bytes');assert.ok(Object.isFrozen(report));
 say(guest.worker,{type:'text',text:positionScreen(30)});say(guest.worker,{type:'text',text:positionScreen(7)});
 assert.equal(guest.reports.length,1,'one report per start');
 assert.deepEqual(guest.out[0],'[VGA text screen]\n'+positionScreen(7)+'\n','ordinary text output is unchanged');
}));

test('fake worker: a screen completed while running is reported once; partial, shell and wrong screens are not',async()=>withPosition({},async guest=>{
 await running(guest);say(guest.worker,frame());
 for(const text of ['A:\\>',positionRows(7).slice(0,12).join('\n'),positionRows(7).slice(0,15).join('\n'),withRow(15,CAPTION[1].slice(0,-1)),withRow(11,''),withRow(10,''),
  screenOf('FAKE / SYNTHETIC ROW'),positionScreen(7)+'\nA:\\>',positionScreen(7).replace('^','v')])
  say(guest.worker,{type:'text',text});
 assert.equal(guest.reports.length,0);
 say(guest.worker,{type:'text',text:positionScreen(52)});
 assert.equal(guest.reports.length,1);assert.equal(guest.reports[0].column,52);assert.equal(guest.reports[0].frames,1);
 say(guest.worker,{type:'text',text:positionScreen(8)});assert.equal(guest.reports.length,1);
}));

test('fake worker: a screen that changed before startup finished is not reported',async()=>withPosition({},async guest=>{
 say(guest.worker,{type:'text',text:positionScreen(7)});say(guest.worker,{type:'text',text:'A:\\>'});
 await running(guest);
 assert.equal(guest.reports.length,0);
}));

test('fake worker: each witness reports only its own program, and both can be armed together',async()=>{
 const banners=[];
 await withPosition({start:{onBanner:report=>banners.push(report)}},async guest=>{
  await running(guest);
  say(guest.worker,{type:'text',text:screenOf('FAKE / SYNTHETIC ROW')});
  assert.equal(guest.reports.length,0,'a banner screen is not a position');assert.equal(banners.length,1,'the legacy banner witness still reports');
  assert.equal(banners[0].banner,'FAKE / SYNTHETIC ROW');
 });
 const second=[];
 await withPosition({start:{onBanner:report=>second.push(report)}},async guest=>{
  await running(guest);
  say(guest.worker,{type:'text',text:positionScreen(36)});
  assert.equal(guest.reports.length,1,'a position screen is a position');assert.equal(guest.reports[0].column,36);
  assert.equal(second.length,0,'a position screen is not a banner');
 });
});

test('fake worker: position shell, disk and non-function launches are ineligible',async()=>{
 for(const [label,start] of [
  ['empty shell',{program:undefined,shell:true}],
  ['mounted disk image',{program:undefined,diskImage:createDosDataDisk()}]
 ])await withPosition({start},async guest=>{
  await running(guest);say(guest.worker,{type:'text',text:positionScreen(7)});
  assert.equal(guest.reports.length,0,label);assert.equal(guest.out.length,1,label+': text output still works');
 });
 let output=0;
 await withPosition({start:{onPosition:'not a function'}},async guest=>{
  await running(guest);say(guest.worker,{type:'text',text:positionScreen(7)});output=guest.out.length;
 });
 assert.equal(output,1,'a non-function option is ignored and play proceeds');
});

test('fake worker: position pause abandons the observation',async()=>withPosition({},async guest=>{
 await running(guest);
 guest.adapter.pause(true);assert.equal(guest.adapter.status.state,'paused');
 say(guest.worker,{type:'text',text:positionScreen(7)});
 guest.adapter.pause(false);assert.equal(guest.adapter.status.state,'running');
 say(guest.worker,{type:'text',text:positionScreen(9)});
 assert.equal(guest.reports.length,0);
}));

test('fake worker: a stale generation is not reported as a position',async()=>{
 const guest=fakeGuest(),first=[],second=[];
 const adapter=createBrowserDosAdapter({createWorker:guest.createWorker,fetchAsset,createCanvas});
 try{
  const one=settle(adapter.start({program:decoyPosition(),filename:'PROGRAM.COM',onPosition:report=>first.push(report)}));
  const oldWorker=await guest.worker(0);
  await adapter.stop();
  assert.equal((await one).name,'AbortError');
  const two=settle(adapter.start({program:decoyPosition(),filename:'PROGRAM.COM',onPosition:report=>second.push(report)}));
  const newWorker=await guest.worker(1);
  say(oldWorker,{type:'text',text:positionScreen(11)});say(oldWorker,{type:'ready'});
  say(newWorker,{type:'ready'});assert.equal(await two,null);
  assert.equal(first.length+second.length,0,'the old run cannot report into the new one');
  say(newWorker,{type:'text',text:positionScreen(12)});
  assert.equal(first.length,0);assert.equal(second.length,1);assert.equal(second[0].column,12);
 }finally{await adapter.dispose();}
});

test('fake worker: position abort and startup timeout report nothing',async()=>{
 await withPosition({},async guest=>{
  say(guest.worker,{type:'text',text:positionScreen(7)});
  await guest.adapter.stop();
  assert.equal((await guest.outcome).name,'AbortError');assert.equal(guest.reports.length,0);
  say(guest.worker,{type:'text',text:positionScreen(8)});assert.equal(guest.reports.length,0);
 });
 await withPosition({adapter:{startupTimeoutMs:3000}},async guest=>{
  say(guest.worker,{type:'text',text:positionScreen(7)});
  const error=await guest.outcome;
  assert.match(error?.message??'',/timed out/);assert.equal(guest.adapter.status.state,'error');assert.ok(guest.worker.terminated);
  say(guest.worker,{type:'ready'});say(guest.worker,{type:'text',text:positionScreen(9)});
  assert.equal(guest.reports.length,0);
 });
});

test('fake worker: position observation ends after the painted-frame bound',async()=>{
 await withPosition({},async guest=>{
  await running(guest);
  for(let i=0;i<DOS_POSITION_MAX_FRAMES;i++)say(guest.worker,frame());
  say(guest.worker,{type:'text',text:positionScreen(7)});
  assert.equal(guest.reports.length,1,'a screen seen at the bound still counts');assert.equal(guest.reports[0].frames,DOS_POSITION_MAX_FRAMES);
 });
 await withPosition({},async guest=>{
  await running(guest);
  for(let i=0;i<=DOS_POSITION_MAX_FRAMES;i++)say(guest.worker,frame());
  say(guest.worker,{type:'text',text:positionScreen(7)});
  assert.equal(guest.reports.length,0);assert.equal(guest.adapter.status.state,'running','play is not stopped');
 });
});

test('fake worker: a throwing position consumer cannot stop play',async t=>{
 t.mock.method(console,'error',()=>{});
 let calls=0;
 await withPosition({start:{onPosition:()=>{calls++;throw Error('consumer failure');}}},async guest=>{
  say(guest.worker,{type:'text',text:positionScreen(7)});
  await running(guest);say(guest.worker,{type:'text',text:positionScreen(8)});
  assert.equal(calls,1);assert.equal(guest.adapter.status.state,'running');
 });
});

test('fake worker: ordinary runs add no timer, worker or message when a position witness is armed',async()=>{
 const realSetTimeout=globalThis.setTimeout;
 async function measure(onPosition){
  let timers=0;globalThis.setTimeout=(...args)=>{timers++;return realSetTimeout(...args);};
  try{
   let result;
   await withPosition({start:{onPosition}},async guest=>{
    say(guest.worker,{type:'text',text:positionScreen(7)});await running(guest);say(guest.worker,frame());
    result={timers,workers:guest.guest.workers.length,posted:[...guest.worker.posted]};
   });
   return result;
  }finally{globalThis.setTimeout=realSetTimeout;}
 }
 const unarmed=await measure(undefined),armed=await measure(()=>{});
 assert.deepEqual(armed,unarmed);assert.equal(unarmed.workers,1);
});

test('native-node-v86: original and edited dos-position @ columns are measured from real guest VGA text, 16 columns apart',{timeout:240000},async t=>{
 const lesson=LEARNING_LESSONS.find(item=>item.id==='dos-position');
 assert.ok(lesson&&lesson.machineId==='dos'&&lesson.dedicatedSample===true);
 // The expected columns come from the catalog's own edit text, as an independent oracle. The measurement never reads it.
 const startOf=text=>Number(/START_X equ (\d+)$/.exec(text)?.[1]);
 const expected={original:startOf(lesson.from),edited:startOf(lesson.to)};
 assert.ok(Number.isInteger(expected.original)&&Number.isInteger(expected.edited));
 assert.equal(expected.edited-expected.original,16);
 const {createBrowserNasmCompiler}=await import('./fixtures/legacy-dos-nasm.mjs');
 const dependencies={createWorker:createNativeWorker,fetchAsset};
 const compiler=createBrowserNasmCompiler({...dependencies,fetchFile:async name=>new Uint8Array(await read('./fixtures/private-legacy-nasm/'+name))});
 const compile=async text=>{try{return await compiler.compile(text);}finally{await settleNative();}};
 try{
  const source=(await read('../src/examples/dos-move.asm')).toString();
  assert.equal(source.split(lesson.from).length,2,'the starting line occurs once');
  const changedSource=lessonVariant(lesson,source);
  assert.ok(changedSource.includes(lesson.to)&&!changedSource.includes(lesson.from));
  const original=await compile(source),changed=await compile(changedSource);
  assert.notEqual(original.binarySha256,changed.binarySha256);
  const measured=[];
  for(const [label,build] of [['original',original],['edited',changed]]){
   const reports=[],banners=[];
   const adapter=createBrowserDosAdapter({...dependencies,createCanvas});
   try{
    await adapter.start({program:build.program,onPosition:report=>reports.push(report),onBanner:report=>banners.push(report)});
    await until(()=>reports.length===1,label+' position report');
    const [report]=reports;
    assert.equal(report.column,expected[label],label+' column measured from the guest screen');
    assert.deepEqual([report.row,report.markerColumn,report.markerRow,report.origin],[10,20,11,'v86-vga-text']);
    assert.ok(report.screen.includes(CAPTION[1]));
    assert.equal(dosPositionFromScreen(report.screen).column,report.column,'the panel re-check agrees with the adapter');
    // The program waits for a key and ignores it. Genuine later input must not produce a second report.
    adapter.key('KeyA',true);await wait(60);adapter.key('KeyA',false);await wait(300);
    assert.equal(reports.length,1,label+' reports exactly once');
    assert.equal(banners.length,0,'the banner witness stays silent for this program');
    measured.push({label,column:report.column,frames:report.frames,nativeSha256:build.binarySha256});
   }finally{await adapter.dispose();await settleNative();}
  }
  assert.equal(measured[1].column-measured[0].column,16);
  t.diagnostic(JSON.stringify({kind:'native-node-v86',scope:'production v86 Worker + FreeDOS + real NASM under Node; not a browser test',lesson:'dos-position',measured}));
 }finally{compiler.dispose();await settleNative();}
});
