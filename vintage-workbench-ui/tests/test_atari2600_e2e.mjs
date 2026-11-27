// Real CPU/TIA/controller execution in Node Workers, with real ca65/ld65 WASM.
// Canvas is a pixel-capturing test double. This is NOT browser or WebGL QA.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile, writeFile, mkdir} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {Worker} from 'node:worker_threads';
import {deflateSync} from 'node:zlib';
import {compileAtari2600InWorker} from '../src/compilers/atari2600-compiler-core.mjs';
import {createBrowserAtari2600Adapter} from '../src/emulators/browser-atari2600.js';
import {ATARI2600_FRAMERATE} from '../src/emulators/atari2600-format.mjs';

const hash = bytes => createHash('sha256').update(bytes).digest('hex');
const source = await readFile(new URL('../src/examples/signal-garden.asm', import.meta.url), 'utf8');
const wasmBinary = {};
for (const name of ['ca65', 'ld65']) wasmBinary[name] = await readFile(new URL(`../src/vendor/cc65/${name}.wasm`, import.meta.url));
function player() {
  let callback = null, pixels = null, time = 0, frameDone = null, frameError = null, failure = null;
  const waiters = new Set();
  const workers = [], exits = [];
  const adapter = createBrowserAtari2600Adapter({
    workerFactory() {
      const worker = new Worker(new URL('./fixtures/atari2600-node-worker.mjs', import.meta.url));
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
      if (status.state === 'error') { failure = new Error(status.error); frameError?.(failure); }
      for (const waiter of [...waiters]) waiter(status);
    },
  });
  return {adapter, get pixels() { return pixels; }, get hasFrame() { return callback !== null; },
    // Event-driven, bounded wait on real adapter status notifications (no polling or fixed sleep).
    waitStatus(predicate, label, ms = 6000) {
      if (failure) return Promise.reject(failure);
      const current = adapter.status;
      if (predicate(current)) return Promise.resolve(current);
      return new Promise((resolve, reject) => {
        const timeout = setTimeout(() => { waiters.delete(waiter); reject(new Error(`Timed out waiting for ${label}: ${JSON.stringify(adapter.status)}`)); }, ms);
        const waiter = status => {
          if (status.state === 'error') { clearTimeout(timeout); waiters.delete(waiter); reject(new Error(status.error)); }
          else if (predicate(status)) { clearTimeout(timeout); waiters.delete(waiter); resolve(status); }
        };
        waiters.add(waiter);
      });
    },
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
function difference(a, b) {
  let pixels = 0; const coords = [];
  for (let i = 0; i < a.length; i += 4) if (a[i] !== b[i] || a[i + 1] !== b[i + 1] || a[i + 2] !== b[i + 2]) { pixels++; coords.push([i / 4 % 160, Math.floor(i / 4 / 160)]); }
  return {pixels, bounds: coords.length ? {left: Math.min(...coords.map(c => c[0])), top: Math.min(...coords.map(c => c[1])), right: Math.max(...coords.map(c => c[0])), bottom: Math.max(...coords.map(c => c[1]))} : null};
}
// Lossless PNG of exact RGBA framebuffer bytes, no retouching or simulated UI.
function png(rgba) {
  const crc = bytes => { let c = 0xffffffff; for (const byte of bytes) { c ^= byte; for (let bit = 0; bit < 8; bit++) c = (c >>> 1) ^ ((c & 1) ? 0xedb88320 : 0); } return (c ^ 0xffffffff) >>> 0; };
  const chunk = (type, data) => { const b = Buffer.alloc(data.length + 12); b.writeUInt32BE(data.length); b.write(type, 4); Buffer.from(data).copy(b, 8); b.writeUInt32BE(crc(b.subarray(4, -4)), b.length - 4); return b; };
  const header = Buffer.alloc(13); header.writeUInt32BE(160); header.writeUInt32BE(192, 4); header[8] = 8; header[9] = 6;
  const rows = Buffer.alloc(192 * (160 * 4 + 1)); for (let y = 0; y < 192; y++) Buffer.from(rgba.subarray(y * 640, (y + 1) * 640)).copy(rows, y * 641 + 1);
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', header), chunk('IDAT', deflateSync(rows)), chunk('IEND', Buffer.alloc(0))]);
}


test('real WASM compile, production Worker CPU/TIA frames, controls, pause, export/reimport and edited source', {timeout:30000}, async()=>{
 const original=await compileAtari2600InWorker(source,{wasmBinary}),p=player(),reopened=player();
 try {
  const originalHash=hash(original.program);
  await p.adapter.start({program:original.program,filename:'SIGNAL.A26'});await p.step(30);
  const initial=p.pixels.slice();assert.equal(hash(original.program),originalHash);assert.equal(initial.length,122880);
  for(let i=3;i<initial.length;i+=4)assert.equal(initial[i],255);
  await p.step(12);assert.equal(hash(p.pixels),hash(initial),'idle frames stay still');
  p.adapter.key('ArrowRight',true);await p.step(12);p.adapter.releaseKeys();await p.step(2);
  const moved=p.pixels.slice(),movedDelta=difference(initial,moved);assert.ok(movedDelta.pixels>0 && movedDelta.pixels<=128);
  p.adapter.key('Space',true);await p.step(3);const palette=p.pixels.slice(),paletteDelta=difference(moved,palette);assert.ok(paletteDelta.pixels>1000);
  await p.step(8);assert.equal(hash(p.pixels),hash(palette),'held fire does not retrigger');
  p.adapter.releaseKeys();await p.step(2);p.adapter.key('Space',true);await p.step(3);p.adapter.releaseKeys();await p.step(2);assert.equal(hash(p.pixels),hash(moved));
  assert.equal(p.adapter.key('ArrowRight',true),true);
  p.adapter.pause(true);assert.equal(p.adapter.status.state,'paused');
  assert.equal(p.hasFrame,false,'pause cancels the scheduled frame');
  assert.equal(p.adapter.key('ArrowRight',true),false);
  // Unbanked 4K acknowledges pause asynchronously; an early resume is ignored until debugBusy clears.
  const ackWait=p.waitStatus(s=>s.state==='paused'&&!s.debugBusy,'pause debug acknowledgement');
  p.adapter.pause(false);
  if(p.adapter.status.debugBusy)assert.equal(p.adapter.status.state,'paused','resume is refused while the debug ack is outstanding');
  const acked=await ackWait;
  assert.equal(acked.debug?.atInstruction,true,'worker stopped at an instruction boundary');
  assert.equal(p.hasFrame,false,'no frame is scheduled while paused');
  const pausedFrames=acked.frames;
  assert.equal(p.adapter.key('ArrowRight',true),false,'input is rejected while paused');
  p.adapter.pause(false);
  assert.equal(p.adapter.status.state,'running');assert.ok(p.hasFrame,'resume schedules a frame');
  assert.equal(p.adapter.status.frames,pausedFrames,'no frames advanced during pause');
  await p.step(3);
  assert.equal(p.adapter.status.frames,pausedFrames+3,'three real frames advanced after resume');
  assert.equal(hash(p.pixels),hash(moved),'key was released by pause');
  const imported=new Uint8Array(await new Blob([original.program]).arrayBuffer());assert.equal(hash(imported),original.binarySha256);await p.stop();
  await reopened.adapter.start({program:imported});await reopened.step(30);assert.equal(hash(reopened.pixels),hash(initial));await reopened.stop();
  const editedSource=source.replace('START_X = 64','START_X = 84');const editedBuild=await compileAtari2600InWorker(editedSource,{wasmBinary});
  assert.notEqual(editedBuild.binarySha256,original.binarySha256);assert.notEqual(editedBuild.sourceSha256,original.sourceSha256);
  await p.adapter.start({program:editedBuild.program});await p.step(30);const edited=p.pixels.slice(),editedDelta=difference(initial,edited);assert.ok(editedDelta.pixels>0 && editedDelta.pixels<=128);
  const evidence={evidence:'Node runs genuine ca65/ld65 WASM and the exact production 6502.ts module Worker. Canvas is a pixel-capturing test double. Browser, WebGL, mobile, audio output and physical hardware are UNVERIFIED.',emulator:{name:'6502.ts',commit:'9c59f7d01e316a290480dd432a41cbab4e0238a9',region:'NTSC',cartridge:'unbanked 4 KiB',width:160,height:192},compilerVersion:original.compilerVersion,sourceSha256:original.sourceSha256,romSha256:original.binarySha256,initialFrameSha256:hash(initial),movedFrameSha256:hash(moved),movedDelta,paletteFrameSha256:hash(palette),paletteDelta,editedSourceSha256:editedBuild.sourceSha256,editedRomSha256:editedBuild.binarySha256,editedFrameSha256:hash(edited),editedDelta,exportReimportIdentical:true,heldKeyReleasedOnPause:true,originalSourceAuthorship:'Assistant-authored, no Kiro requests or game ROMs'};
  if(process.env.ATARI2600_WRITE_EVIDENCE==='1'){
   const dir=new URL('../artifacts/browser-atari2600-mit/',import.meta.url);await mkdir(dir,{recursive:true});
   await writeFile(new URL('runtime-e2e.json',dir),JSON.stringify(evidence,null,2)+'\n');
   await writeFile(new URL('signal-garden.a26',dir),original.program);
   for(const [name,bytes] of Object.entries({initial,moved,palette,edited}))await writeFile(new URL(name+'.png',dir),png(bytes));
  }
  console.log(JSON.stringify(evidence,null,2));
 } finally {await p.stop();await reopened.stop();}
});
test('actual worker startup can be cancelled and a subsequent fresh runtime still executes', {timeout: 10000}, async () => {
  const result = await compileAtari2600InWorker(source, {wasmBinary}); const p = player();
  try {
    const start = p.adapter.start({program: result.program}); await p.stop(); await start;
    assert.equal(p.adapter.status.state, 'idle'); await p.adapter.start({program: result.program}); await p.step(5);
    assert.equal(p.adapter.status.frames, 5);
  } finally { await p.stop(); }
});

test('a genuinely blocked disposable Worker is terminated by the main-thread watchdog', {timeout: 10000}, async () => {
  const result = await compileAtari2600InWorker(source, {wasmBinary});
  let queued, worker, exit, errorSeen;
  const error = new Promise(resolve => { errorSeen = resolve; });
  const adapter = createBrowserAtari2600Adapter({
    workerFactory() {
      // Deliberately stalled ORIGINAL test transport, not emulator evidence.
      worker = new Worker(`const {parentPort} = require('node:worker_threads'); parentPort.on('message', m => { if (m.type === 'load') parentPort.postMessage({type:'ready'}); if (m.type === 'frame') for (;;) {} });`, {eval: true});
      exit = new Promise(resolve => worker.once('exit', resolve));
      const bridge = {postMessage: (data, transfer) => worker.postMessage(data, transfer), terminate: () => worker.terminate()};
      worker.on('message', data => bridge.onmessage?.({data}));
      worker.on('error', e => bridge.onerror?.({message: e.message, preventDefault() {}})); return bridge;
    },
    setTimer: (callback, ms) => setTimeout(callback, ms === 2000 ? 100 : ms),
    requestFrame: cb => { queued = cb; return 1; }, cancelFrame: () => { queued = null; },
    createCanvas: () => ({getContext: () => ({createImageData: () => ({data: new Uint8ClampedArray(122880)}), putImageData() { assert.fail('Stalled worker cannot render a frame.'); }})}),
    onStatus(status) { if (status.state === 'error') errorSeen(status); },
  });
  try {
    await adapter.start({program: result.program}); queued(0);
    const status = await error; assert.match(status.error, /frame timed out/); await exit;
    assert.equal(adapter.status.state, 'error'); assert.equal(adapter.status.frames, 0);
  } finally { await adapter.stop(); if (exit) await exit; }
});
