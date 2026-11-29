import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {createBrowserSpectrumAdapter, validateSpectrumSNA} from '../src/emulators/browser-spectrum.js';
import {SPECTRUM_KEYS, makeSpectrumSNA} from '../src/emulators/spectrum-format.mjs';
// Deliberately trivial SNAs below test transport/lifecycle, not CPU execution.
function fixture() { return makeSpectrumSNA(Uint8Array.of(0xc3,0,0x80)); }
function harness(options = {}) {
  const workers = [], queued = new Map(), timers = new Map(), statuses = [], outputs = [];
  let next = 0, pixels = null, frames = 0;
  const workerFactory = () => {
    const worker = {messages: [], terminated: false,
      postMessage(message) { if (options.postError) throw new Error('post failure'); this.messages.push(message); },
      terminate() { this.terminated = true; },
      emit(data) { this.onmessage?.({data}); },
      ready() { this.emit({type: 'ready'}); },
      frame() {
        const msg = this.messages.findLast(m => m.type === 'frame');
        assert.ok(msg); this.total = (this.total || 0) + msg.count;
        this.emit({type: 'frame', id: msg.id, frames: this.total, rgba: new Uint8ClampedArray(320 * 240 * 4)});
      },
    }; workers.push(worker); return worker;
  };
  const adapter = createBrowserSpectrumAdapter({
    workerFactory, requestFrame: cb => { queued.set(++next, cb); return next; },
    cancelFrame: id => queued.delete(id), setTimer: (cb, ms) => { timers.set(++next, {cb, ms}); return next; },
    clearTimer: id => timers.delete(id),
    createCanvas: () => ({getContext: () => ({createImageData: () => ({data: new Uint8ClampedArray(320 * 240 * 4)}), putImageData(image) { pixels = image.data.slice(); }})}),
    onFrame: () => { frames++; }, onStatus: s => statuses.push(s), onOutput: text => outputs.push(text),
    ...options,
  });
  return {adapter, workers, queued, timers, statuses, outputs, get pixels() { return pixels; }, get frameCalls() { return frames; },
    async start(program = fixture()) { const p = adapter.start({program}); workers.at(-1).ready(); await p; },
    step(time = 0) { const [id, cb] = queued.entries().next().value; queued.delete(id); cb(time); },
    timeout() { const [id, value] = timers.entries().next().value; timers.delete(id); value.cb(); },
  };
}

test('frames, status snapshots, all keys, deduplication, release and repeated cleanup', async () => {
  const h = harness(); await h.start(); const w = h.workers[0]; h.step(); w.frame();
  assert.equal(h.adapter.status.frames, 1); assert.equal(h.frameCalls, 1); assert.equal(h.pixels.length, 307200);
  const snapshot = h.adapter.status; snapshot.frames = -1; assert.equal(h.adapter.status.frames, 1);
  for (const code of Object.keys(SPECTRUM_KEYS)) {
    assert.equal(h.adapter.key(code, true), true); assert.equal(h.adapter.key(code, true), true);
    assert.equal(h.adapter.key(code, false), true);
  }
  assert.equal(w.messages.filter(m => m.type === 'key').length, Object.keys(SPECTRUM_KEYS).length * 2);
  assert.equal(h.adapter.key('Unmapped', true), false); assert.equal(h.adapter.key('MetaLeft', true), false);
  assert.throws(() => h.adapter.key('KeyZ', 1), TypeError); assert.throws(() => h.adapter.pause('false'), TypeError);
  h.adapter.releaseKeys(); assert.equal(w.messages.at(-1).type, 'release');
  await h.adapter.stop(); await h.adapter.dispose();
  assert.equal(w.terminated, true); assert.equal(h.queued.size, 0); assert.equal(h.timers.size, 0); assert.equal(h.adapter.status.state, 'idle');
});
test('frame batches are bounded, one is in flight, and high-refresh RAF does not speed the Spectrum up', async () => {
  const h = harness(); await h.start(); const w = h.workers[0]; h.step(0);
  assert.equal(h.queued.size, 0); assert.equal(w.messages.at(-1).count, 1); w.frame();
  h.step(1000 / 144); assert.equal(h.queued.size, 1); assert.equal(w.messages.filter(m => m.type === 'frame').length, 1);
  h.step(1000 / 72); assert.equal(w.messages.filter(m => m.type === 'frame').length, 1);
  h.step(1000 / 48); assert.equal(w.messages.at(-1).count, 1); w.frame();
  h.step(999999); assert.equal(w.messages.at(-1).count, 3); w.frame();
  assert.equal(h.adapter.status.frames, 5); await h.adapter.stop();
});
test('pause releases input, drops pending rendering, and resume never accumulates a hidden-tab backlog', async () => {
  const h = harness(); await h.start(); const w = h.workers[0]; h.step(0); h.adapter.key('KeyZ', true);
  h.adapter.pause(true); assert.equal(w.messages.at(-1).type, 'release'); assert.equal(h.queued.size, 0);
  assert.equal(h.adapter.key('ArrowRight', true), false); w.frame(); assert.equal(h.frameCalls, 0);
  h.adapter.pause(false); h.step(999999); assert.equal(w.messages.at(-1).count, 1); w.frame();
  assert.equal(h.frameCalls, 1); await h.adapter.stop();
});
test('stop during load resolves startup, terminates the worker and ignores late messages', async () => {
  const h = harness(); const pending = h.adapter.start({program: fixture()}); const w = h.workers[0];
  const stale = w.onmessage; await h.adapter.stop(); await pending;
  stale({data: {type: 'ready'}}); assert.equal(h.adapter.status.state, 'idle');
  assert.equal(w.terminated, true); assert.equal(h.queued.size, 0); assert.equal(h.timers.size, 0);
});
test('newest start wins and stopped callbacks cannot revive an earlier session', async () => {
  const h = harness(); const first = h.adapter.start({program: fixture()}); const old = h.workers[0];
  const oldMessage = old.onmessage; const second = h.adapter.start({program: fixture(1)});
  h.workers[1].ready(); await Promise.all([first, second]); oldMessage({data: {type: 'ready'}});
  assert.equal(old.terminated, true); assert.equal(h.queued.size, 1); assert.equal(h.adapter.status.state, 'running');
  await h.adapter.stop();
});
test('startup and frame watchdogs terminate instead of leaving a stalled core alive', async () => {
  const h = harness(); const starting = h.adapter.start({program: fixture()});
  assert.equal([...h.timers.values()][0].ms, 10000); const rejected = assert.rejects(starting, /startup timed out/); h.timeout(); await rejected;
  assert.equal(h.workers[0].terminated, true); assert.equal(h.adapter.status.state, 'error');
  await h.start(); h.step(); assert.equal([...h.timers.values()][0].ms, 2000); h.timeout();
  assert.equal(h.workers[1].terminated, true); assert.equal(h.adapter.status.state, 'error'); assert.equal(h.queued.size, 0);
  await h.adapter.stop();
});
test('bad frames and worker errors fail closed and release all owned scheduling', async () => {
  for (const response of [{type: 'nonsense'}, {type: 'error', error: 'Invalid opcode'},
    {type: 'frame', id: 999, frames: 1, rgba: new Uint8ClampedArray(307200)},
    {type: 'frame', id: 1, frames: 1, rgba: new Uint8ClampedArray(4)},
    {type: 'frame', id: 1, frames: 10, rgba: new Uint8ClampedArray(307200)}]) {
    const h = harness(); await h.start(); h.step(); h.workers[0].emit(response);
    assert.equal(h.adapter.status.state, 'error'); assert.equal(h.workers[0].terminated, true);
    assert.equal(h.queued.size, 0); assert.equal(h.timers.size, 0);
  }
  for (const kind of ['onerror', 'onmessageerror']) {
    const h = harness(); const p = h.adapter.start({program: fixture()});
    const rejected = assert.rejects(p); h.workers[0][kind]({message: 'module load failed'}); await rejected;
    assert.equal(h.workers[0].terminated, true);
  }
});
test('validation, Canvas and synchronous transport failures never leak a worker or rejection', async () => {
  const invalid = harness(); await assert.rejects(invalid.adapter.start({program: new Uint8Array(1)})); assert.equal(invalid.workers.length, 0);
  const canvas = harness({createCanvas: () => ({getContext: () => null})}); await assert.rejects(canvas.adapter.start({program: fixture()}), /Canvas2D/); assert.equal(canvas.workers.length, 0);
  const transport = harness({postError: true}); await assert.rejects(transport.adapter.start({program: fixture()}), /post failure/); assert.equal(transport.workers[0].terminated, true);
});
test('consumer exceptions and reentrant stop from callbacks cannot leak or restart a session', async () => {
  const h = harness({onFrame() { throw new Error('UI failed'); }, onStatus() { throw new Error('UI failed'); }, onOutput() { throw new Error('UI failed'); }});
  await h.start(); h.step(); h.workers[0].frame(); assert.equal(h.adapter.status.state, 'running'); await h.adapter.stop();
  let a; const stopped = harness({onStatus(s) { if (s.state === 'loading') a.stop(); }}); a = stopped.adapter;
  await a.start({program: fixture()}); assert.equal(a.status.state, 'idle'); assert.equal(stopped.workers.length, 0);
  let b; const reentrant = harness({onFrame() { b.stop(); }}); b = reentrant.adapter;
  await reentrant.start(); reentrant.step(); reentrant.workers[0].frame(); assert.equal(b.status.state, 'idle'); assert.equal(reentrant.queued.size, 0);
});

async function startSupported(h) {
  const p = h.adapter.start({program: fixture()}); const w = h.workers.at(-1);
  w.emit({type: 'ready', playStateSupported: true}); await p; return w;
}
test('callback Stop while finishing a paused supported frame stays Idle', async () => {
  let a; let mode = 'stop'; let h;
  h = harness({onFrame() { if (mode === 'stop') a.stop(); else if (mode === 'start') { mode = 'none'; a.start({program: fixture(2)}).catch(() => {}); } }});
  a = h.adapter; mode = 'none';
  const w = await startSupported(h); h.step(); a.pause(true); assert.equal(a.status.debugBusy, true);
  mode = 'stop'; h.statuses.length = 0;
  w.frame();
  assert.equal(a.status.state, 'idle'); assert.equal(a.status.debugBusy, undefined);
  assert.equal(h.statuses.some(s => s.state === 'paused'), false); assert.equal(w.terminated, true);
  assert.equal(h.queued.size, 0); assert.equal(h.timers.size, 0);
  // A callback that starts another run must keep that run's loading state and flags.
  const h2 = harness({onFrame() { if (mode === 'start') { mode = 'none'; b.start({program: fixture(2)}).catch(() => {}); } }}); const b = h2.adapter;
  mode = 'none'; const w2 = await startSupported(h2); h2.step(); b.pause(true); mode = 'start'; h2.statuses.length = 0;
  w2.frame();
  assert.equal(b.status.state, 'loading'); assert.equal(h2.workers.length, 2);
  assert.equal(h2.statuses.some(s => s.state === 'paused'), false); assert.equal(w2.terminated, true);
  h2.workers[1].emit({type: 'ready'}); await b.stop();
});
test('non-advertising fake still finishes a paused frame without painting', async () => {
  const h = harness(); await h.start(); const w = h.workers[0]; h.step(); h.adapter.pause(true); w.frame();
  assert.equal(h.adapter.status.state, 'paused'); assert.equal(h.adapter.status.debugBusy, false); assert.equal(h.frameCalls, 0);
  await h.adapter.stop();
});
test('snapshot capture cancelled by Stop rejects and ignores the late worker reply', async () => {
  const h = harness(); const w = await startSupported(h); h.step(); w.frame(); h.adapter.pause(true);
  const late = w.onmessage; const pending = h.adapter.capturePlayState();
  const request = w.messages.findLast(m => m.type === 'capture'); assert.ok(request);
  const rejected = assert.rejects(pending, /cancelled/);
  await h.adapter.stop(); await rejected;
  late({data: {type: 'capture', id: request.id, ok: true, frames: 1, token: 'late'}});
  assert.equal(h.adapter.status.state, 'idle'); assert.equal(h.adapter.status.debugBusy, undefined);
  await assert.rejects(h.adapter.capturePlayState(), /paused, drained/);
});

test('firmware and Z80 transport copy input bytes and retain their real format',async()=>{
 const h=harness(),rom=new Uint8Array(16384);rom[0]=0x76;
 let starting=h.adapter.start({rom});h.workers[0].ready();await starting;const message=h.workers[0].messages[0];assert.equal(message.program,undefined);assert.notEqual(message.rom,rom);assert.equal(message.rom[0],0x76);rom[0]=0;assert.equal(message.rom[0],0x76);await h.adapter.stop();
 const z80=new Uint8Array(49182);z80[7]=128;z80[29]=1;
 starting=h.adapter.start({program:z80,filename:'program.Z80'});h.workers[1].ready();await starting;assert.equal(h.workers[1].messages[0].format,'z80');assert.notEqual(h.workers[1].messages[0].program,z80);await h.adapter.stop();
 await assert.rejects(h.adapter.start({rom:new Uint8Array(16383)}),/16,384/);assert.equal(h.workers.length,2);
});
test('beeper is opt-in, bounded, releases scheduled sounds on pause/mute/stop, and cannot unmute after stop',async()=>{
 let made=0,played=0,cleared=0,disposed=0;let resolveResume;
 const h=harness({audioFactory:()=>{made++;return {resume:()=>Promise.resolve(),play(){played++;},silence(){cleared++;},dispose(){disposed++;}};}});await h.start();assert.equal(made,0);assert.equal(h.adapter.status.muted,true);
 await h.adapter.setMuted(false);assert.equal(made,1);assert.equal(h.adapter.status.muted,false);
 const w=h.workers[0];h.step();const id=w.messages.at(-1).id;w.emit({type:'frame',id,frames:1,rgba:new Uint8ClampedArray(307200),audio:new Float32Array(881),sampleRate:44100});assert.equal(played,1);
 h.adapter.pause(true);assert.equal(cleared,1);h.adapter.pause(false);await h.adapter.setMuted(true);assert.equal(cleared,2);await h.adapter.stop();assert.equal(disposed,1);
 const late=harness({audioFactory:()=>({resume:()=>new Promise(resolve=>resolveResume=resolve),silence(){},dispose(){disposed++;}})});await late.start();const enabling=late.adapter.setMuted(false);await late.adapter.stop();resolveResume();assert.equal(await enabling,false);assert.equal(late.adapter.status.state,'idle');
});
test('a newer mute wins over a pending audio resume and audio setup failures leave CPU running',async()=>{
 let resolveResume;const h=harness({audioFactory:()=>({resume:()=>new Promise(resolve=>resolveResume=resolve),silence(){},dispose(){}})});await h.start();const pending=h.adapter.setMuted(false);await h.adapter.setMuted(true);resolveResume();assert.equal(await pending,false);assert.equal(h.adapter.status.muted,true);await h.adapter.stop();
 const failed=harness({audioFactory:()=>{throw Error('audio denied');}});await failed.start();assert.equal(await failed.adapter.setMuted(false),false);assert.equal(failed.adapter.status.state,'running');assert.match(failed.outputs.at(-1),/audio denied/);await failed.adapter.stop();
});

test('adapter cleanup survives throwing worker terminate and audio dispose',async()=>{
 const {createBrowserSpectrumAdapter}=await import('../src/emulators/browser-spectrum.js');
 const make=()=>{const worker={onmessage:null,posted:[],postMessage(m){this.posted.push(m);},terminate(){this.terminated=true;throw Error('terminate failed');}};
  const audio={disposed:0,silence(){},async resume(){},dispose(){this.disposed++;throw Error('dispose failed');}};
  const statuses=[];const canvas={getContext:()=>({createImageData:()=>({data:new Uint8ClampedArray(320*240*4)}),putImageData(){}})};
  const adapter=createBrowserSpectrumAdapter({workerFactory:()=>worker,audioFactory:()=>audio,createCanvas:()=>canvas,requestFrame:()=>1,cancelFrame(){},setTimer:()=>1,clearTimer(){},onStatus:s=>statuses.push(s.state)});
  return {worker,audio,adapter,statuses};};
 const {makeSpectrumSNA}=await import('../src/emulators/spectrum-format.mjs'); const program=makeSpectrumSNA(new Uint8Array([0x00]));
 // Stop while running with live audio.
 let t=make();const started=t.adapter.start({program,filename:'a.sna'});t.worker.onmessage({data:{type:'ready'}});await started;
 assert.equal(await t.adapter.setMuted(false),true);
 await t.adapter.stop();assert.equal(t.adapter.status.state,'idle');assert.equal(t.audio.disposed,1);assert.ok(t.worker.terminated);
 // Worker failure during startup must reject start and report error.
 t=make();const failing=t.adapter.start({program,filename:'a.sna'});t.worker.onmessage({data:{type:'error',error:'boom'}});
 await assert.rejects(failing,/boom/);assert.equal(t.adapter.status.state,'error');assert.ok(t.worker.terminated);
});
