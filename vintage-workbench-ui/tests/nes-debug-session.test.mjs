import test from 'node:test';
import assert from 'node:assert/strict';
import {Worker} from 'node:worker_threads';
import {createBrowserNesAdapter} from '../src/emulators/browser-nes.js';
import {createNesCore} from '../src/emulators/nes-core.mjs';

function rom(){
  const bytes=new Uint8Array(16+16384+8192);
  bytes.set([0x4e,0x45,0x53,0x1a,1,1]);
  // SEI; LDA #5; INX; STA $20; JMP $8000. Reset/NMI/IRQ vectors to $8000.
  bytes.set([0x78,0xa9,5,0xe8,0x85,0x20,0x4c,0,0x80],16);
  bytes.set([0,0x80,0,0x80,0,0x80],16+0x3ffa);
  return bytes;
}
function createWorker(){
  const url=new URL('../src/emulators/browser-nes-worker.js',import.meta.url);
  const source=`
    import {parentPort} from 'node:worker_threads';
    globalThis.self={postMessage:(message,transfer)=>parentPort.postMessage(message,transfer)};
    await import(${JSON.stringify(url.href)});
    parentPort.on('message',data=>self.onmessage({data}));
  `;
  const worker=new Worker(new URL('data:text/javascript,'+encodeURIComponent(source)));
  const client={terminate:()=>worker.terminate(),postMessage:(...args)=>worker.postMessage(...args)};
  worker.on('message',data=>client.onmessage?.({data}));worker.on('error',error=>client.onerror?.(error));
  return client;
}

test('real browser worker entry runs, hits before LDA, steps, reads RAM, and re-hits on continue',async()=>{
  let queued,lastStatus,notify;
  function waitFor(pred){
    if(pred(lastStatus))return Promise.resolve(lastStatus);
    return new Promise((resolve,reject)=>{
      const timer=setTimeout(()=>{notify=null;reject(Error('Debug session timed out: '+JSON.stringify(lastStatus)));},3000);
      notify=status=>{if(pred(status)||status.state==='error'){
        clearTimeout(timer);notify=null;if(status.state==='error')reject(Error(status.error));else resolve(status);
      }};
    });
  }
  const adapter=createBrowserNesAdapter({workerFactory:createWorker,onStatus(status){lastStatus=status;notify?.(status);},
    createCanvas:()=>({getContext:()=>({createImageData:()=>({data:new Uint8ClampedArray(256*240*4)}),putImageData(){}})}),
    requestFrame(fn){queued=time=>{queued=null;fn(time);};return 1;},cancelFrame(){queued=null;}});
  try{
    await adapter.start({program:rom()});
    assert.equal(adapter.status.debugSupported,true);
    assert.equal(adapter.setDebugBreakpoints([0x8001]),true);
    assert.equal(adapter.debugCommand('step',0),false);
    queued(0);
    let status=await waitFor(s=>s.debug?.reason==='breakpoint');
    assert.equal(status.state,'paused');assert.equal(status.debug.pc,0x8001);assert.notEqual(status.debug.a,5);
    assert.equal(adapter.debugCommand('step',0x20),true);
    assert.equal(adapter.debugCommand('step',0x20),false);
    status=await waitFor(s=>s.debug?.reason==='step'&&!s.debugBusy);
    assert.equal(status.debug.pc,0x8003);assert.equal(status.debug.a,5);
    assert.equal(adapter.debugCommand('inspect',0x20),true);
    status=await waitFor(s=>s.debug?.reason==='paused');assert.equal(status.debug.address,0x20);assert.equal(status.debug.ram.length,16);
    adapter.pause(false);queued(20);
    status=await waitFor(s=>s.debug?.reason==='breakpoint');
    assert.equal(status.debug.pc,0x8001);assert.equal(status.debug.x,1);
    assert.equal(adapter.debugCommand('inspect',0x20),true);
    status=await waitFor(s=>s.debug?.reason==='paused');assert.equal(status.debug.ram[0],5);
  }finally{await adapter.stop();}
  assert.equal(adapter.status.debug,undefined);
  assert.equal(queued,null);
});

test('running an instrumented NROM without breakpoints after step yields stock video',()=>{
  const plain=createNesCore(rom()), debug=createNesCore(rom());
  try {
    assert.deepEqual(debug.frame(3),plain.frame(3));
    assert.equal(debug.debug('step',0).debug.reason,'step');
    const actual=debug.frame(1),expected=plain.frame(1);
    assert.equal(actual.frames,expected.frames);assert.deepEqual(actual.rgba,expected.rgba);
    assert.throws(()=>debug.debug('inspect',0x2002),/internal RAM/);
  }finally{debug.dispose();plain.dispose();}
});
