import assert from 'node:assert/strict';
import {Worker} from 'node:worker_threads';
import {createBrowserAtari800Adapter} from '../src/emulators/browser-atari800.js';

// Bridge only DOM APIs; run the production Worker and genuine Wasm sidecar.
const runner=new URL('../src/emulators/browser-atari800-debug-worker.js',import.meta.url);
const wrapper=`const {parentPort}=require('node:worker_threads');global.self=global;
self.postMessage=(message,transfer)=>parentPort.postMessage(message,transfer);
import(${JSON.stringify(runner.href)}).then(()=>parentPort.on('message',data=>self.onmessage({data}))).catch(error=>{throw error;});
`;
const workerFactory=()=>{
  const worker=new Worker(wrapper,{eval:true});
  const client={postMessage:(...args)=>worker.postMessage(...args),terminate:()=>worker.terminate()};
  worker.on('message',data=>client.onmessage?.({data}));
  worker.on('error',error=>client.onerror?.({message:error.message}));
  return client;
};
// 2000 LDA #$10; 2002 STA $4000; 2005 STA $4100; 2008 STA $4000 (same value);
// 200B INC $4000; 200E INC $4100; 2011 JMP $2011; RUNAD $2000.
const program=Uint8Array.from([0xff,0xff,0x00,0x20,0x13,0x20,
  0xa9,0x10,0x8d,0x00,0x40,0x8d,0x00,0x41,0x8d,0x00,0x40,0xee,0x00,0x40,0xee,0x00,0x41,0x4c,0x11,0x20,
  0xe0,0x02,0xe1,0x02,0x00,0x20]);

let frames=0;
const adapter=createBrowserAtari800Adapter({debugWorkerFactory:workerFactory,
  requestFrame:fn=>setTimeout(()=>fn(performance.now()),2),cancelFrame:clearTimeout,
  onFrame(){frames++;},createCanvas:()=>({getContext:()=>({createImageData:(w,h)=>({data:new Uint8ClampedArray(w*h*4)}),putImageData(){}})}),
});
async function waitFor(f){
  for(let retry=0;retry<300;retry++){
    const status=adapter.status;
    if(status.state==='error')throw new Error(status.error);
    if(f(status))return status;
    await new Promise(resolve=>setTimeout(resolve,8));
  }
  assert.fail('Atari800 worker did not reach expected state');
}
const pausedAt=pc=>waitFor(s=>s.state==='paused'&&!s.debugBusy&&s.debug?.pc===pc).then(s=>s.debug);
// Acknowledgement: paused, not busy, and a sample carrying exactly this watch list.
const watchAck=list=>waitFor(s=>s.state==='paused'&&!s.debugBusy&&Array.isArray(s.debug?.watchValues)&&
  s.debug.watchValues.length===list.length&&s.debug.watchValues.every((entry,i)=>entry.address===list[i])).then(s=>s.debug);

async function launchAtBreakpoint2008(){
  await adapter.start({program,filename:'WATCH.XEX',debug:true});
  assert.equal((await pausedAt(0x2000)).reason,'entry');
  assert.equal(adapter.status.debugWatchesSupported,true,'worker must advertise watch support');
  assert.equal(adapter.setDebugBreakpoints([0x2008]),true);
  assert.equal(adapter.debugCommand('resume'),true);
  const stop=await pausedAt(0x2008);
  assert.equal(stop.reason,'breakpoint');
  assert.equal(stop.watchHit,undefined);
  return stop;
}

try{
  // Session 1: watch-only stops.
  await launchAtBreakpoint2008();
  assert.equal(adapter.setDebugBreakpoints([]),true);

  assert.equal(adapter.setDebugWatches([0x4000]),true);
  assert.equal(adapter.status.debugBusy,true);
  // A second request while the first is unacknowledged is rejected without replacing it.
  assert.equal(adapter.setDebugWatches([0x4100]),false);
  let ack=await watchAck([0x4000]);
  assert.deepEqual(ack.watchValues,[{address:0x4000,value:0x10}]);
  assert.equal(ack.pc,0x2008);
  assert.equal(ack.watchHit,undefined);

  assert.equal(adapter.debugCommand('inspect',0x2000),true);
  let inspected=await pausedAt(0x2008);
  assert.equal(inspected.reason,'inspect');
  assert.equal(inspected.address,0x2000);
  assert.equal(inspected.memory[0],0xa9);
  assert.deepEqual(inspected.watchValues,[{address:0x4000,value:0x10}]);

  // The same-value STA at 2008 is ignored; the INC at 200B is the first change.
  assert.equal(adapter.debugCommand('resume'),true);
  let hit=await pausedAt(0x200e);
  assert.equal(hit.reason,'watch');
  assert.deepEqual(hit.watchHit,{address:0x4000,before:0x10,after:0x11});
  assert.deepEqual(hit.watchValues,[{address:0x4000,value:0x11}]);

  // Replace the watch while the frame is suspended. The INC $4100 at 200E has not run yet.
  assert.equal(adapter.setDebugWatches([0x4100]),true);
  ack=await watchAck([0x4100]);
  assert.deepEqual(ack.watchValues,[{address:0x4100,value:0x10}]);
  assert.equal(ack.pc,0x200e);

  // Invalid inputs return false and leave the installed list and paused state untouched.
  const invalid=[undefined,null,0x4000,'4000',[0x1fff],[0xc000],[-1],[1.5],['0x4000'],[0x4000,0x4000],
    Array.from({length:9},(_,i)=>0x4000+i),[0x4000,NaN]];
  for(const value of invalid){
    assert.equal(adapter.setDebugWatches(value),false,`rejects ${String(value)}`);
    const status=adapter.status;
    assert.equal(status.state,'paused');
    assert.equal(status.debugBusy,false);
    assert.deepEqual(status.debug.watchValues,[{address:0x4100,value:0x10}]);
  }

  assert.equal(adapter.debugCommand('inspect',0x4000),true);
  inspected=await pausedAt(0x200e);
  assert.equal(inspected.reason,'inspect');
  assert.equal(inspected.address,0x4000);
  assert.equal(inspected.memory[0],0x11);
  assert.deepEqual(inspected.watchValues,[{address:0x4100,value:0x10}],'invalid calls must not alter the watch list');

  // The very next INC changes 4100; $4000 is no longer watched.
  assert.equal(adapter.debugCommand('resume'),true);
  hit=await pausedAt(0x2011);
  assert.equal(hit.reason,'watch');
  assert.deepEqual(hit.watchHit,{address:0x4100,before:0x10,after:0x11});
  assert.deepEqual(hit.watchValues,[{address:0x4100,value:0x11}]);
  await adapter.stop();

  // Session 2: a breakpoint on the instruction after the changing write keeps the fresh hit.
  await launchAtBreakpoint2008();
  assert.equal(adapter.setDebugBreakpoints([0x2011]),true);
  assert.equal(adapter.setDebugWatches([0x4100]),true);
  await watchAck([0x4100]);
  assert.equal(adapter.debugCommand('resume'),true);
  hit=await pausedAt(0x2011);
  assert.equal(hit.reason,'breakpoint');
  assert.deepEqual(hit.watchHit,{address:0x4100,before:0x10,after:0x11});
  assert.deepEqual(hit.watchValues,[{address:0x4100,value:0x11}]);

  console.log('Production adapter + Worker + Wasm: watch ack, same-value STA ignored, hit 4000 10->11 at 200E, live watch replace, invalid inputs, hit 4100 10->11 at 2011, breakpoint+hit.');
}finally{await adapter.stop();}
