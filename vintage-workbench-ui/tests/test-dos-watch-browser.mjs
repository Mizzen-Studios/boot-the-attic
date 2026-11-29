import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {Worker} from 'node:worker_threads';
import {createBrowserDosAdapter} from '../src/emulators/browser-dos.js';

// Real adapter, real Worker, real v86 + FreeDOS. No mocked VM. Same worker fixture as test-dos-browser-debug.mjs.
function createWorker(url){
 const worker=new Worker(new URL('./fixtures/library-v86-node-worker.mjs',import.meta.url),{workerData:{script:url.href}});
 const port={postMessage:(...args)=>worker.postMessage(...args),terminate:()=>{void worker.terminate();}};
 worker.on('message',data=>port.onmessage?.({data}));
 worker.on('error',error=>port.onerror?.(error));
 worker.on('messageerror',error=>port.onmessageerror?.(error));
 return port;
}
const fetchAsset=async path=>new Uint8Array(await readFile(new URL('../src/vendor/'+path,import.meta.url)));
const sleep=ms=>new Promise(resolve=>setTimeout(resolve,ms));

// Scenario 1: raw original COM using segment aliasing.
//  0100 8C C8           mov ax,cs
//  0102 40              inc ax
//  0103 8E D8           mov ds,ax            ; DS=CS+1, so DS:0200 is CS:0210
//  0105 C6 06 00 02 31  mov byte [0200],31  ; decoy write to CS:0210, must not trip a watch on CS:0200
//  010A C6 06 F0 01 42  mov byte [01F0],42  ; DS:01F0 is CS:0200, 00 -> 42, next IP 010F
//  010F 2E C6 06 00 02 57 mov byte cs:[0200],57 ; 42 -> 57, next IP 0115
//  0115 EB FE           jmp $
const aliasCode=[0x8C,0xC8,0x40,0x8E,0xD8,0xC6,0x06,0x00,0x02,0x31,0xC6,0x06,0xF0,0x01,0x42,0x2E,0xC6,0x06,0x00,0x02,0x57,0xEB,0xFE];
// File offset 0110 is CS:0210, so the file must reach it. Length 0111h, zero padded.
const aliasProgram=new Uint8Array(0x111);aliasProgram.set(aliasCode);

// Scenario 2: guest DOS call writes the current (root) directory string into DS:0200.
//  0100 0E          push cs
//  0101 1F          pop ds
//  0102 31 D2       xor dx,dx       ; default drive
//  0104 BE 00 02    mov si,0200
//  0107 B4 47       mov ah,47
//  0109 CD 21       int 21          ; root directory is the empty string, so DS:0200 becomes 00
//  010B EB FE       jmp $
const dirCode=[0x0E,0x1F,0x31,0xD2,0xBE,0x00,0x02,0xB4,0x47,0xCD,0x21,0xEB,0xFE];
// Zero body, then A5 at file offsets 0100..013F (CS:0200..023F). Length 0140h.
const dirProgram=new Uint8Array(0x140);dirProgram.set(dirCode);dirProgram.fill(0xA5,0x100,0x140);

const adapter=createBrowserDosAdapter({fetchAsset,createWorker,
 createCanvas:()=>({getContext:()=>({createImageData:(w,h)=>({data:new Uint8ClampedArray(w*h*4)}),putImageData(){}})})});

async function paused(predicate,what){
 for(let i=0;i<2500;i++){
  const s=adapter.status;if(s.state==='error')throw Error(s.error);
  if(s.state==='paused'&&!s.debugBusy&&s.debug&&predicate(s.debug))return s.debug;
  await sleep(12);
 }
 assert.fail('DOS did not produce an acknowledged pause for '+what+': '+JSON.stringify(adapter.status));
}
// The adapter serializes a watch install, and debugCommand('inspect') returns false while busy, so no inspect
// is issued during the install. The Worker sends a fresh sample once the watches are set; wait (paused() requires
// !debugBusy) for watchValues matching the requested addresses, then inspect to confirm the address.
async function ackWatches(addresses,before){
 assert.equal(adapter.setDebugWatches(addresses),true,'setDebugWatches refused '+JSON.stringify(addresses));
 await paused(x=>Array.isArray(x.watchValues)&&x.watchValues.length===addresses.length&&
  addresses.every((a,j)=>x.watchValues[j].address===a),'watch install');
 assert.equal(adapter.debugCommand('inspect',addresses[0]),true);
 const sample=await paused(x=>x.address===addresses[0],'watch address confirm');
 assert.deepEqual(sample.watchValues.map(w=>w.address),addresses);
 assert.equal(sample.debugWatchesSupported,true);
 assert.equal(sample.count,before.count);assert.equal(sample.pc,before.pc);assert.equal(sample.cs,before.cs);
 return sample;
}
async function inspect(address){
 assert.equal(adapter.debugCommand('inspect',address),true);
 return paused(s=>s.address===address,'inspect '+address.toString(16));
}
const watchedValue=(sample,address)=>sample.watchValues.find(item=>item.address===address)?.value;

try{
 // ---------- Scenario 1: DS=CS+1 decoy, two real writers ----------
 await adapter.start({program:aliasProgram,debug:true});
 const entry=await paused(s=>s.reason==='entry','alias entry');
 assert.equal(entry.pc,0x100);assert.ok(entry.cs>0&&entry.code);
 // Position before the actual writer: no hit is claimed at entry.
 assert.deepEqual(entry.watchHits??[],[]);
 const armed=await ackWatches([0x200],entry);
 assert.equal(watchedValue(armed,0x200),0x00);
 assert.deepEqual(armed.watchHits??[],[]);
 assert.equal(armed.pc,0x100);

 assert.equal(adapter.debugCommand('resume'),true);
 // The decoy write to DS:0200 (CS:0210) comes first and must be skipped; the first stop is the real writer.
 const first=await paused(s=>s.reason==='watch','first watch hit');
 assert.equal(first.pc,0x10F,'Stopped at the wrong instruction (decoy not skipped?)');
 assert.equal(first.cs,entry.cs);assert.equal(first.ds,(entry.cs+1)&0xffff);
 assert.deepEqual(first.watchHits,[{address:0x200,before:0x00,after:0x42}]);
 assert.deepEqual(first.watchValues,[{address:0x200,value:0x42}]);
 assert.equal((first.count-entry.count)>>>0,5);
 // Both memory addresses: the decoy landed at CS:0210, the watched byte at CS:0200.
 const w1=await inspect(0x200);assert.equal(w1.memory[0],0x42);assert.equal(w1.ds,first.ds);
 const d1=await inspect(0x210);assert.equal(d1.memory[0],0x31);assert.equal(d1.ds,first.ds);
 assert.equal(d1.count,first.count);

 // Save play state at the first true watch stop, once at least one frame has been rendered.
 for(let i=0;i<2500&&!((adapter.status.frames??adapter.status.debug?.frames)>0);i++)await sleep(12);
 assert.ok((adapter.status.frames??adapter.status.debug?.frames)>0,'No frame before capture: '+JSON.stringify(adapter.status));
 const saved=await adapter.capturePlayState();
 assert.ok(saved,'capturePlayState returned nothing');

 assert.equal(adapter.debugCommand('resume'),true);
 const second=await paused(s=>s.reason==='watch','second watch hit');
 assert.equal(second.pc,0x115);
 assert.equal(second.cs,entry.cs);assert.equal(second.ds,(entry.cs+1)&0xffff);
 assert.deepEqual(second.watchHits,[{address:0x200,before:0x42,after:0x57}]);
 assert.deepEqual(second.watchValues,[{address:0x200,value:0x57}]);
 assert.equal((second.count-first.count)>>>0,1);
 const w2=await inspect(0x200);assert.equal(w2.memory[0],0x57);assert.equal(w2.ds,second.ds);
 const d2=await inspect(0x210);assert.equal(d2.memory[0],0x31,'Decoy byte changed');assert.equal(d2.ds,second.ds);
 console.log('DOS watch: DS=CS+1 decoy skipped, hits at 010F (00->42) and 0115 (42->57).');

 // Restore the first-hit state: paused at 010F, marker 42, watch kept, and no hit invented by the restore.
 await adapter.restorePlayState(saved);
 const restored=await paused(s=>s.pc===0x10F&&Array.isArray(s.watchValues)&&s.watchValues.length===1,'restored first hit');
 assert.equal(restored.cs,entry.cs);
 assert.deepEqual(restored.watchValues,[{address:0x200,value:0x42}]);
 assert.deepEqual(restored.watchHits??[],[],'Restore invented a watch hit');
 const rm=await inspect(0x200);assert.equal(rm.memory[0],0x42);assert.equal(rm.pc,0x10F);
 assert.deepEqual(rm.watchValues.map(w=>w.address),[0x200]);
 assert.deepEqual(rm.watchHits??[],[],'Inspect after restore invented a watch hit');

 assert.equal(adapter.debugCommand('resume'),true);
 const again=await paused(s=>s.reason==='watch','watch hit after restore');
 assert.equal(again.pc,0x115);
 assert.deepEqual(again.watchHits,[{address:0x200,before:0x42,after:0x57}]);
 assert.deepEqual(again.watchValues,[{address:0x200,value:0x57}]);
 console.log('DOS watch: restored first-hit state at 010F (marker 42), resume hit 0115 42->57 again.');

 // Second restore: change the watch list while paused at 0115, then restore the same first-hit checkpoint.
 const at115=await inspect(0x200);assert.equal(at115.pc,0x115);
 await ackWatches([0x210,0x200],at115);
 await adapter.restorePlayState(saved);
 const list2=[0x210,0x200];
 const restored2=await paused(s=>s.pc===0x10F&&Array.isArray(s.watchValues)&&s.watchValues.length===2,'second restore');
 assert.equal(restored2.cs,entry.cs);
 assert.deepEqual(restored2.watchValues.map(w=>w.address),list2,'Restore replaced the current watch list');
 assert.equal(watchedValue(restored2,0x210),0x31);assert.equal(watchedValue(restored2,0x200),0x42);
 assert.deepEqual(restored2.watchHits??[],[],'Second restore invented a watch hit');
 assert.equal(restored2.reason==='watch',false,'Restore left a stale watch reason');

 assert.equal(adapter.setDebugBreakpoints([0x115]),true);
 assert.equal(adapter.debugCommand('resume'),true);
 const bp=await paused(s=>s.reason==='breakpoint','breakpoint after second restore');
 assert.equal(bp.pc,0x115);
 assert.deepEqual(bp.watchHits,[{address:0x200,before:0x42,after:0x57}]);
 console.log('DOS watch: second restore kept list [0210,0200] (31,42); breakpoint 0115 reports watch hit 42->57.');

 // ---------- Scenario 2: fresh COM, guest directory query overwrites A5 ----------
 await adapter.stop();
 assert.equal(adapter.status.state,'idle');
 await adapter.start({program:dirProgram,debug:true});
 const dirEntry=await paused(s=>s.reason==='entry','directory entry');
 assert.equal(dirEntry.pc,0x100);assert.deepEqual(dirEntry.watchHits??[],[]);
 const dirArmed=await ackWatches([0x200],dirEntry);
 assert.equal(watchedValue(dirArmed,0x200),0xA5);
 assert.deepEqual(dirArmed.watchHits??[],[]);
 assert.equal(dirArmed.pc,0x100);

 assert.equal(adapter.debugCommand('resume'),true);
 const dir=await paused(s=>s.reason==='watch','directory watch hit');
 assert.equal(dir.pc,0x10B);
 assert.equal(dir.cs,dirEntry.cs);assert.equal(dir.ds,dirEntry.cs);
 assert.equal(dir.flags&1,0,'Carry set: DOS directory query failed');
 assert.deepEqual(dir.watchHits,[{address:0x200,before:0xA5,after:0x00}]);
 assert.deepEqual(dir.watchValues,[{address:0x200,value:0x00}]);
 const root=await inspect(0x200);assert.equal(root.memory[0],0x00);
 // Neighbouring pattern bytes were not touched by the root (empty) path.
 assert.equal(root.memory[1],0xA5);
 console.log('DOS watch: fresh COM directory query reports A5->00 at 010B with carry clear.');
}finally{await adapter.dispose();}
