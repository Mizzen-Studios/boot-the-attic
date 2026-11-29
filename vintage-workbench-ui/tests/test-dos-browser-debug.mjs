import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {Worker} from 'node:worker_threads';
import {createBrowserNasmCompiler} from './fixtures/legacy-dos-nasm.mjs';
import {createBrowserDosAdapter} from '../src/emulators/browser-dos.js';

function createWorker(url){
 const worker=new Worker(new URL('./fixtures/library-v86-node-worker.mjs',import.meta.url),{workerData:{script:url.href}});
 const port={postMessage:(...args)=>worker.postMessage(...args),terminate:()=>{void worker.terminate();}};
 worker.on('message',data=>port.onmessage?.({data}));
 worker.on('error',error=>port.onerror?.(error));
 worker.on('messageerror',error=>port.onmessageerror?.(error));
 return port;
}
const fetchAsset=async path=>new Uint8Array(await readFile(new URL('../src/vendor/'+path,import.meta.url)));
const compiler=createBrowserNasmCompiler({createWorker,fetchAsset,fetchFile:async name=>new Uint8Array(await readFile(new URL('./fixtures/private-legacy-nasm/'+name,import.meta.url)))});
// Includes a real BIOS call and HLT, not only ordinary opcodes.
const source='bits 16\ncpu 8086\norg 100h\n mov ax,3\n int 0x10\n mov ax,0x1234\n inc ax\n loopback: jmp loopback\n cli\n hlt\n';
const haltSource='bits 16\ncpu 8086\norg 100h\n cli\n hlt\n nop\n';
const build=await compiler.compile(process.argv.includes('--halt')?haltSource:source,{debug:true,timeoutMs:30000});
compiler.dispose();
assert.ok(build.debugInfo?.locations.length);
let frames=0;
const adapter=createBrowserDosAdapter({fetchAsset,createWorker,onFrame(){frames++;},
 createCanvas:()=>({getContext:()=>({createImageData:(w,h)=>({data:new Uint8ClampedArray(w*h*4)}),putImageData(){}})})});
async function paused(predicate){
 for(let i=0;i<1500;i++){
  const s=adapter.status;if(s.state==='error')throw Error(s.error);
  if(s.state==='paused'&&!s.debugBusy&&s.debug&&predicate(s.debug))return s.debug;
  await new Promise(resolve=>setTimeout(resolve,12));
 }
 assert.fail('DOS did not produce an acknowledged pause: '+JSON.stringify(adapter.status));
}
try{
 await adapter.start({program:build.program,debug:true});
 const entry=await paused(s=>s.reason==='entry');
 assert.equal(entry.pc,0x100);
 assert.ok(entry.cs>0&&entry.code);
 assert.equal(adapter.debugCommand('step'),true);
 if(process.argv.includes('--halt')){
  const cli=await paused(s=>s.pc===0x101);
  assert.equal((cli.count-entry.count)>>>0,1);
  assert.equal(adapter.debugCommand('step'),true);
  const halted=await paused(s=>s.reason==='halted');
  assert.equal(halted.pc,0x102);assert.equal(halted.atInstruction,false);
  assert.equal((halted.count-cli.count)>>>0,1);
  console.log('DOS HLT is reported as idle, not a fake executable source stop.');
 }else{
  const mov=await paused(s=>s.pc===0x103);
  assert.equal(mov.ax,3);assert.equal((mov.count-entry.count)>>>0,1);
  const stop=build.debugInfo.locations.find(([,line])=>line===7)[0];
  assert.equal(adapter.setDebugBreakpoints([stop]),true);
  adapter.pause(false);
  const afterInt=await paused(s=>s.reason==='breakpoint'&&s.pc===stop);
  assert.equal(afterInt.ax,0x1234);assert.equal(afterInt.cs,entry.cs);
  assert.equal(adapter.debugCommand('step'),true);
  const jump=await paused(s=>s.pc===stop+1);
  assert.equal(jump.ax,0x1235);
  assert.equal(adapter.debugCommand('step'),true);
  const same=await paused(s=>s.pc===jump.pc&&s.count!==jump.count);
  assert.equal((same.count-jump.count)>>>0,1);
  assert.equal(adapter.debugCommand('inspect',0),true);
  const psp=await paused(s=>s.address===0);
  assert.deepEqual(psp.memory.slice(0,2),[0xcd,0x20]);
  adapter.pause(false);
  await new Promise(resolve=>setTimeout(resolve,200));
  assert.ok(frames>0);
  adapter.pause(true);
  assert.equal((await paused(s=>s.reason==='pause')).cs,entry.cs);
  console.log('Real NASM, DOS adapter, Worker, native v86, BIOS interrupt, VGA, segment breakpoint, stepping, and COM RAM.');
 }
}finally{await adapter.dispose();}
