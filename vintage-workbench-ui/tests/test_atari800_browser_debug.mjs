import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {compileAtari800InWorker} from '../src/compilers/atari800-compiler-core.mjs';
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
const source='.segment "CODE"\n lda #5\n sta $4000\n inc $4000\n sta $D40A\nloop: jmp loop\n.segment "RODATA"\n .byte 2\n';
const wasmBinary=Object.fromEntries(await Promise.all(['ca65','ld65'].map(async name=>
  [name,await readFile(new URL('../src/vendor/cc65/'+name+'.wasm',import.meta.url))])));
const {program,debugInfo}=await compileAtari800InWorker(source,{wasmBinary});
assert.equal(debugInfo.format,'ld65-a8-xex-lines-v1');
assert.deepEqual(debugInfo.locations,[[0x2000,2,2],[0x2002,3,3],[0x2005,4,3],[0x2008,5,3],[0x200b,6,3]]);
assert.deepEqual(program,Uint8Array.from([0xff,0xff,0,0x20,0x0e,0x20,
  0xa9,5,0x8d,0,0x40,0xee,0,0x40,0x8d,0x0a,0xd4,0x4c,0x0b,0x20,2,0xe0,0x02,0xe1,0x02,0,0x20]));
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
try{
  await adapter.start({program,filename:'TEST.XEX',debug:true});
  const entry=await pausedAt(0x2000);
  assert.equal(entry.reason,'entry');
  assert.deepEqual(entry.instruction,[0xa9,5,0x8d]);
  await assert.rejects(()=>adapter.captureDisk(),/mounting or saving a disk/);
  assert.equal(await adapter.warmReset(),false);
  assert.equal(adapter.debugCommand('step'),true);
  assert.equal((await pausedAt(0x2002)).a,5);
  assert.equal(adapter.setDebugBreakpoints([0x2008]),true);
  adapter.pause(false);
  assert.equal((await pausedAt(0x2008)).memory[0],6);
  assert.equal(adapter.setDebugBreakpoints([]),true);
  assert.equal(adapter.debugCommand('step'),true);
  assert.equal((await pausedAt(0x200b)).reason,'step');
  assert.equal(adapter.debugCommand('step'),true);
  assert.equal((await pausedAt(0x200b)).reason,'step');
  assert.equal(adapter.debugCommand('inspect',0xfffe),true);
  assert.equal((await pausedAt(0x200b)).address,0xfff0);
  adapter.pause(false);
  await waitFor(s=>s.state==='running'&&frames>1);
  adapter.pause(true);
  assert.equal((await pausedAt(0x200b)).reason,'pause');
  console.log('Production adapter + Worker + Wasm: launch, step, live breakpoint edits, WSYNC, same-PC step, RAM, playback, pause.');

  // Second session: real ca65/ld65 program exercising the ANTIC DMA inspector.
  await adapter.stop();
  const anticLines=['.segment "CODE"',' sei',' lda #$00',' sta $D40E',' lda #$00',' sta $D400',
    'Off: nop',' lda #$42',' sta $27FF',' lda #$41',' sta $2400',' lda #$40',' sta $2401',
    ' lda #$FF',' sta $D402',' lda #$27',' sta $D403',' lda #$44',' sta $D409',' lda #$22',' sta $D400',
    'Enabled: nop',' lda #$55',' sta $2400','Changed: nop','Done: jmp Done',''];
  const anticCompiled=await compileAtari800InWorker(anticLines.join('\n'),{wasmBinary});
  const labelPc=name=>{
    const line=anticLines.findIndex(text=>text.startsWith(name+':'))+1;
    assert.ok(line>0,name);
    const location=anticCompiled.debugInfo.locations.find(entry=>entry[1]===line);
    assert.ok(location,'no location for '+name);
    return location[0];
  };
  const offPc=labelPc('Off'),enabledPc=labelPc('Enabled'),changedPc=labelPc('Changed');
  await adapter.start({program:anticCompiled.program,filename:'ANTIC.XEX',debug:true});
  assert.equal(adapter.status.debugAnticSupported,true);
  await pausedAt(0x2000);
  assert.equal(adapter.setDebugBreakpoints([offPc,enabledPc,changedPc]),true);
  adapter.pause(false);
  const off=await pausedAt(offPc);
  assert.equal(off.antic,null);
  adapter.pause(false);
  const enabled=await pausedAt(enabledPc);
  assert.equal(enabled.antic.cursor,0x27ff);
  assert.deepEqual(Array.from(enabled.antic.bytes.slice(0,3)),[0x42,0x41,0x40]);
  assert.equal(enabled.antic.dmactl,0x22);
  assert.equal(enabled.antic.chbase,0x44);
  const packet=structuredClone(enabled.antic);
  assert.equal(adapter.debugCommand('inspect',0x2400),true);
  const inspected=await waitFor(s=>s.state==='paused'&&!s.debugBusy&&s.debug?.pc===enabledPc&&s.debug?.address===0x2400);
  assert.deepEqual(inspected.debug.antic,packet);
  adapter.pause(false);
  const changed=await pausedAt(changedPc);
  assert.equal(changed.antic.bytes[1],0x55);
  assert.equal(enabled.antic.bytes[1],0x41);
  console.log('Production adapter + Worker + Wasm: ca65 ANTIC DMA inspector off/enabled/wrap/inspect/change.');
}finally{await adapter.stop();}
