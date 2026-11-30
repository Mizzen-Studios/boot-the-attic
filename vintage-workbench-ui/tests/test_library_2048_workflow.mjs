// Uses the baseline adapter harness with real production workers and captured pixels.
// Not browser, Canvas/WebGL, mobile or audible sound QA.
import assert from 'node:assert/strict';
import {Worker} from 'node:worker_threads';
import {readFile,writeFile} from 'node:fs/promises';
import {resolve,dirname} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {createHash} from 'node:crypto';
import {baseline,buildAll,evidenceRoot} from '../docs/game-library/2048-2600/build.mjs';
const hash=b=>createHash('sha256').update(b).digest('hex');
const {createBrowserAtari2600Adapter}=await import(pathToFileURL(resolve(baseline,'src/emulators/browser-atari2600.js')));
const {ATARI2600_FRAMERATE}=await import(pathToFileURL(resolve(baseline,'src/emulators/atari2600-format.mjs')));
const {compileAtari2600}=await import(pathToFileURL(resolve(baseline,'src/compilers/browser-atari2600-compiler.js')));
function player() {
  let callback = null, pixels = null, time = 0, frameDone = null, frameError = null;
  const workers = [], exits = [], statusWaiters = new Set();
  // Resolves when predicate(status) holds. Checks the current status first, then each onStatus notification.
  const waitForStatus = (predicate, label, ms = 6000) => new Promise((resolve, reject) => {
    const finish = fn => value => { clearTimeout(timeout); statusWaiters.delete(check); fn(value); };
    const done = finish(resolve), fail = finish(reject);
    const timeout = setTimeout(() => fail(new Error(`Timed out waiting for ${label}.`)), ms);
    const check = status => {
      if (status.state === 'error') fail(new Error(status.error));
      else if (predicate(status)) done(status);
    };
    statusWaiters.add(check); check(adapter.status);
  });
  const adapter = createBrowserAtari2600Adapter({
    workerFactory() {
      const worker = new Worker(pathToFileURL(resolve(baseline,'tests/fixtures/atari2600-node-worker.mjs')));
      const bridge = {postMessage: (message, transfer) => worker.postMessage(message, transfer), terminate: () => worker.terminate()};
      worker.on('message', data => bridge.onmessage?.({data}));
      worker.on('error', error => bridge.onerror?.({message: error.message, preventDefault() {}}));
      exits.push(new Promise(resolve => worker.once('exit', resolve))); workers.push(worker); return bridge;
    },
    requestFrame: cb => { assert.equal(callback, null, 'at most one RAF'); callback = cb; return 1; },
    cancelFrame: () => { callback = null; },
    createCanvas: () => ({getContext: () => ({createImageData: () => ({data: new Uint8ClampedArray(160 * 192 * 4)}), putImageData(image) { pixels = image.data.slice(); }})}),
    onFrame() { frameDone?.(); },
    onStatus(status) {
      if (status.state === 'error') frameError?.(new Error(status.error));
      for (const check of [...statusWaiters]) check(status);
    },
  });
  return {adapter, get pixels() { return pixels; },
    // Production pause(true) is async: wait for the worker's paused debug snapshot before resuming.
    waitUntilPaused: () => waitForStatus(s => s.state === 'paused' && s.debugBusy === false && !!s.debug, 'paused debug snapshot'),
    async step(n = 1) {
      for (let i = 0; i < n; i++) {
        assert.ok(callback, `RAF exists in ${adapter.status.state}`); const cb = callback; callback = null;
        await new Promise((resolve, reject) => {
          const timeout = setTimeout(() => reject(new Error('No actual Atari 2600 frame arrived.')), 6000);
          frameDone = () => { clearTimeout(timeout); frameDone = frameError = null; resolve(); };
          frameError = error => { clearTimeout(timeout); frameDone = frameError = null; reject(error); };
          cb(time); time += 1000 / ATARI2600_FRAMERATE;
        });
      }
    },
    async stop() { await adapter.stop(); await Promise.all(exits); assert.equal(callback, null); },
  };
}
const {source,original,edited}=await buildAll();
const originalWorker=globalThis.Worker,exits=[];
class CompilerBridge {
 constructor(){
  this.worker=new Worker(pathToFileURL(resolve(baseline,'tests/fixtures/atari2600-compiler-worker.mjs')));
  this.worker.on('message',data=>this.onmessage?.({data}));
  this.worker.on('error',error=>this.onerror?.({message:error.message,preventDefault(){}}));
  exits.push(new Promise(resolve=>this.worker.once('exit',resolve)));
 }
 postMessage(data){this.worker.postMessage(data);}
 terminate(){return this.worker.terminate();}
}
globalThis.Worker=CompilerBridge;
try{
 const rebuilt=await compileAtari2600(source);
 assert.deepEqual(rebuilt.program,original.program);
 assert.equal(rebuilt.binarySha256,original.binarySha256);
 await assert.rejects(compileAtari2600(source.replace('sei','bad_opcode')), /Error:/);
}finally{globalThis.Worker=originalWorker;await Promise.all(exits);}
const p=player(),q=player();
let titleHash,startedHash,editedHash;
try{
 await p.adapter.start({program:original.program,filename:'2048.A26'});await p.step(120);
 assert.equal(p.adapter.status.frames,120);titleHash=hash(p.pixels);
 p.adapter.key('Space',true);await p.step(2);p.adapter.releaseKeys();
 assert.equal(p.adapter.status.frames,122);startedHash=hash(p.pixels);assert.notEqual(startedHash,titleHash);
 const beforePause=p.adapter.status.frames;
 p.adapter.key('ArrowRight',true);p.adapter.pause(true);
 assert.equal(p.adapter.status.state,'paused');assert.equal(p.adapter.status.frames,beforePause);
 assert.equal(p.adapter.key('ArrowRight',true),false);
 await p.waitUntilPaused();assert.equal(p.adapter.status.frames,beforePause);
 p.adapter.pause(false);assert.equal(p.adapter.status.state,'running');await p.step(30);
 assert.equal(hash(p.pixels),startedHash,'pause releases held movement key');
 await p.stop();
 const exported=new Uint8Array(await new Blob([original.program]).arrayBuffer());assert.equal(hash(exported),original.binarySha256);
 await q.adapter.start({program:exported,filename:'2048.A26'});await q.step(120);assert.equal(hash(q.pixels),titleHash);await q.stop();
 await p.adapter.start({program:edited.program});await p.step(120);editedHash=hash(p.pixels);assert.notEqual(editedHash,titleHash);
 const runtime=JSON.parse(await readFile(resolve(evidenceRoot,'runtime.json'),'utf8'));
 assert.equal(titleHash,runtime.images.title120.framebufferSha256);
 assert.equal(startedHash,runtime.images.started122.framebufferSha256);
 assert.equal(editedHash,runtime.images.editedTitle120.framebufferSha256);
}finally{await p.stop();await q.stop();}
const evidence={actualCompilerWrapperAndProductionWorker:true,compilerDiagnosticsTest:true,actualRuntimeAdapterAndProductionWorker:true,exportReimportIdentical:true,pauseReleasesHeldKeys:true,stoppedWorkersTerminated:true,titleFrame:120,titleHash,startedFrame:122,startedHash,editedFrame:120,editedHash,browserCanvasWebGLMobileAudioPhysicalHardwareVerified:false};
await writeFile(resolve(evidenceRoot,'workflow.json'),JSON.stringify(evidence,null,2)+'\n');console.log(JSON.stringify(evidence,null,2));
