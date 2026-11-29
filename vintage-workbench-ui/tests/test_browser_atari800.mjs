import test from 'node:test';
import assert from 'node:assert/strict';
import {createBrowserAtari800Adapter} from '../src/emulators/browser-atari800.js';
import {ATARI800_KEYS} from '../src/emulators/atari800-format.mjs';
import {ATARI800_MACHINE_KEYS} from '../src/emulators/atari800-media.mjs';
// Deliberately trivial XEXs below test transport/lifecycle, not CPU execution.
function fixture() { return Uint8Array.of(255,255,0,32,2,32,0x4c,0,32,0xe0,2,0xe1,2,0,32); }
function harness(options = {}) {
  const workers = [], queued = new Map(), timers = new Map(), statuses = [], outputs = [];
  let next = 0, pixels = null, frames = 0;
  const workerFactory = () => {
    const worker = {messages: [], terminated: false,
      postMessage(message) { if (options.postError) throw new Error('post failure'); this.messages.push(message); },
      terminate() { this.terminated = true; },
      emit(data) { this.onmessage?.({data}); },
      ready() { this.emit({type: 'ready'}); },
      frame(extra = {}) {
        const msg = this.messages.findLast(m => m.type === 'frame');
        assert.ok(msg); this.total = (this.total || 0) + msg.count;
        this.emit({type: 'frame', id: msg.id, frames: this.total, rgba: new Uint8ClampedArray(384 * 240 * 4), ...extra});
      },
    }; workers.push(worker); return worker;
  };
  const adapter = createBrowserAtari800Adapter({
    workerFactory, requestFrame: cb => { queued.set(++next, cb); return next; },
    cancelFrame: id => queued.delete(id), setTimer: (cb, ms) => { timers.set(++next, {cb, ms}); return next; },
    clearTimer: id => timers.delete(id),
    createCanvas: () => ({getContext: () => ({createImageData: () => ({data: new Uint8ClampedArray(384 * 240 * 4)}), putImageData(image) { pixels = image.data.slice(); }})}),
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
  assert.equal(h.adapter.status.frames, 1); assert.equal(h.frameCalls, 1); assert.equal(h.pixels.length, 368640);
  const snapshot = h.adapter.status; snapshot.frames = -1; assert.equal(h.adapter.status.frames, 1);
  for (const code of Object.keys(ATARI800_KEYS)) {
    assert.equal(h.adapter.key(code, true), true); assert.equal(h.adapter.key(code, true), true);
    assert.equal(h.adapter.key(code, false), true);
  }
  assert.equal(w.messages.filter(m => m.type === 'key').length, Object.keys(ATARI800_KEYS).length * 2);
  assert.equal(h.adapter.key('Unmapped', true), false); assert.equal(h.adapter.key('MetaLeft', true), false);
  assert.throws(() => h.adapter.key('Space', 1), TypeError); assert.throws(() => h.adapter.pause('false'), TypeError);
  h.adapter.releaseKeys(); assert.equal(w.messages.at(-1).type, 'release');
  await h.adapter.stop(); await h.adapter.dispose();
  assert.equal(w.terminated, true); assert.equal(h.queued.size, 0); assert.equal(h.timers.size, 0); assert.equal(h.adapter.status.state, 'idle');
});
test('frame batches are bounded, one is in flight, and high-refresh RAF does not speed the Atari800 up', async () => {
  const h = harness(); await h.start(); const w = h.workers[0]; h.step(0);
  assert.equal(h.queued.size, 0); assert.equal(w.messages.at(-1).count, 1); w.frame();
  h.step(1000 / 144); assert.equal(h.queued.size, 1); assert.equal(w.messages.filter(m => m.type === 'frame').length, 1);
  h.step(1000 / 72); assert.equal(w.messages.filter(m => m.type === 'frame').length, 1);
  h.step(1000 / 48); assert.equal(w.messages.at(-1).count, 1); w.frame();
  h.step(999999); assert.equal(w.messages.at(-1).count, 3); w.frame();
  assert.equal(h.adapter.status.frames, 5); await h.adapter.stop();
});
test('pause releases input, drops pending rendering, and resume never accumulates a hidden-tab backlog', async () => {
  const h = harness(); await h.start(); const w = h.workers[0]; h.step(0); h.adapter.key('Space', true);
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
    {type: 'frame', id: 999, frames: 1, rgba: new Uint8ClampedArray(368640)},
    {type: 'frame', id: 1, frames: 1, rgba: new Uint8ClampedArray(4)},
    {type: 'frame', id: 1, frames: 10, rgba: new Uint8ClampedArray(368640)}]) {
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

const deferred = () => { let resolve, reject; const promise = new Promise((a, b) => { resolve = a; reject = b; }); return {promise, resolve, reject}; };
function audioHarness(resume = async () => {}) {
  const sinks = [];
  const h = harness({audioFactory() {
    const sink = {played: [], silenced: 0, disposed: 0, resume,
      play(samples, sampleRate) { this.played.push({samples, sampleRate}); },
      silence() { this.silenced++; }, dispose() { this.disposed++; }};
    sinks.push(sink); return sink;
  }});
  return {...h, sinks};
}
const pcm = () => ({audio: Float32Array.of(-1, -0.5, 0, 0.25, 1), sampleRate: 44100});
test('replacement BASIC boot omits native bytes and starts muted with default joystick mode', async () => {
  const h = audioHarness(); const p = h.adapter.start();
  assert.equal(h.workers[0].messages[0].program, undefined);
  assert.equal(h.workers[0].messages[0].filename, undefined);
  assert.equal(h.workers[0].messages[0].inputMode, 'joystick');
  assert.equal(h.adapter.status.muted, true); assert.equal(h.sinks.length, 0);
  h.workers[0].ready(); await p; h.step(); h.workers[0].frame(pcm());
  assert.equal(h.sinks.length, 0); assert.match(h.outputs[0], /Replacement BASIC.*Atari800 7.2.1/);
  assert.match(h.outputs[0], /Altirra replacement OS\/BASIC/); await h.adapter.stop();
});
test('native loader preserves original filename and accepts XEX beyond the strict compiler lane', async () => {
  const h = harness(), program = Uint8Array.of(255,255,0,48,0,48,0x60); // No RUNAD: upstream loader default.
  const p = h.adapter.start({program, filename: 'my-original.XEX', inputMode: 'keyboard'});
  const message = h.workers[0].messages[0]; assert.equal(message.filename, 'my-original.XEX');
  assert.equal(message.inputMode, 'keyboard'); assert.notEqual(message.program, program); assert.deepEqual(message.program, program);
  h.workers[0].ready(); await p; assert.equal(h.adapter.status.inputMode, 'keyboard'); await h.adapter.stop();
  await assert.rejects(h.adapter.start({program, filename: 'wrong.atr'}), /ATR/);
  await assert.rejects(h.adapter.start({inputMode: 'invalid'}), /input mode/);
});
test('keyboard mapping covers letters, digits, punctuation, modifiers, Return and console keys', async () => {
  const h = harness(); const p = h.adapter.start({inputMode: 'keyboard'}); h.workers[0].ready(); await p;
  for (const code of Object.keys(ATARI800_MACHINE_KEYS)) {
    assert.equal(h.adapter.key(code, true), true, code); assert.equal(h.adapter.key(code, true), true, code);
    assert.equal(h.adapter.key(code, false), true, code);
  }
  assert.equal(h.workers[0].messages.filter(m => m.type === 'key').length, Object.keys(ATARI800_MACHINE_KEYS).length * 2);
  assert.equal(h.adapter.key('MetaLeft', true), false); assert.equal(h.adapter.key('F12', true), false);
  assert.equal(h.adapter.setInputMode('joystick'), true);
  assert.equal(h.adapter.key('KeyA', true), false); assert.equal(h.adapter.key('ControlLeft', true), false);
  for (const code of ['ArrowUp', 'Space', 'Enter', 'F2', 'F3', 'F4', 'F7']) assert.equal(h.adapter.key(code, true), true);
  await h.adapter.stop();
});
test('input mode changes release held keys before switching and remain available while paused', async () => {
  const h = harness(); await h.start(); const w = h.workers[0]; h.adapter.key('Enter', true);
  h.adapter.setInputMode('keyboard'); assert.deepEqual(w.messages.slice(-2), [{type: 'release'}, {type: 'inputMode', inputMode: 'keyboard'}]);
  assert.equal(h.adapter.key('Enter', true), true); assert.deepEqual(w.messages.at(-1), {type: 'key', code: 'Enter', down: true});
  h.adapter.pause(true); assert.equal(h.adapter.setInputMode('joystick'), true); assert.equal(h.adapter.key('Space', true), false);
  assert.throws(() => h.adapter.setInputMode('mouse'), TypeError); await h.adapter.stop();
  assert.equal(h.adapter.setInputMode('keyboard'), false);
});
test('real PCM is opt-in, mute clears playback, and restart returns to muted', async () => {
  const h = audioHarness(); await h.start(); const w = h.workers[0]; h.step(); w.frame(pcm()); assert.equal(h.sinks.length, 0);
  assert.equal(await h.adapter.setMuted(false), true); assert.equal(h.adapter.status.muted, false);
  h.step(20); const data = pcm(); w.frame(data); assert.equal(h.sinks[0].played.length, 1); assert.equal(h.sinks[0].played[0].samples, data.audio);
  await h.adapter.setMuted(true); assert.equal(h.sinks[0].silenced, 1); h.step(40); w.frame(pcm()); assert.equal(h.sinks[0].played.length, 1);
  await assert.rejects(h.adapter.setMuted('false'), TypeError); await h.adapter.stop(); assert.equal(h.sinks[0].disposed, 1);
  await h.start(); assert.equal(h.adapter.status.muted, true); await h.adapter.stop();
});
for (const action of ['stop', 'pause', 'release', 'mute', 'mode', 'restart']) test(`pending audio enable cannot defeat ${action}`, async () => {
  const gate = deferred(), h = audioHarness(() => gate.promise); await h.start();
  const enabling = h.adapter.setMuted(false); assert.equal(h.sinks.length, 1);
  if (action === 'stop') await h.adapter.stop();
  else if (action === 'pause') h.adapter.pause(true);
  else if (action === 'release') h.adapter.releaseKeys();
  else if (action === 'mute') await h.adapter.setMuted(true);
  else if (action === 'mode') h.adapter.setInputMode('keyboard');
  else await h.start();
  gate.resolve(); assert.equal(await enabling, false); assert.equal(h.adapter.status.muted, true);
  if (action === 'pause') { h.adapter.pause(false); assert.equal(h.adapter.status.muted, true); }
  await h.adapter.stop();
});
test('latest audio intent wins and an old rejection cannot disable the newer session', async () => {
  const first = deferred(), second = deferred(); let calls = 0;
  const h = audioHarness(() => (++calls === 1 ? first.promise : second.promise)); await h.start();
  const old = h.adapter.setMuted(false), latest = h.adapter.setMuted(false);
  second.resolve(); assert.equal(await latest, true); first.reject(new Error('stale resume failed'));
  assert.equal(await old, false); assert.equal(h.adapter.status.muted, false); assert.equal(h.sinks[0].disposed, 0);
  await h.adapter.stop();
});
test('pre-mute and pre-pause frame PCM cannot play after resumed audio or runtime', async () => {
  const h = audioHarness(); await h.start(); await h.adapter.setMuted(false); const w = h.workers[0];
  h.step(); await h.adapter.setMuted(true); await h.adapter.setMuted(false); w.frame(pcm()); assert.equal(h.sinks[0].played.length, 0);
  h.step(20); h.adapter.pause(true); h.adapter.pause(false); w.frame(pcm()); assert.equal(h.sinks[0].played.length, 0);
  h.step(40); w.frame(pcm()); assert.equal(h.sinks[0].played.length, 1); await h.adapter.stop();
});
test('malformed PCM fails closed even when paused or muted; missing legacy fake PCM remains valid', async () => {
  for (const bad of [{audio: [0], sampleRate: 44100}, {audio: new Float32Array(4097), sampleRate: 44100},
    {audio: Float32Array.of(NaN), sampleRate: 44100}, {audio: Float32Array.of(Infinity), sampleRate: 44100},
    {audio: Float32Array.of(1.01), sampleRate: 44100}, {audio: Float32Array.of(-1.01), sampleRate: 44100}, {audio: new Float32Array(2), sampleRate: 48000}]) {
    for (const paused of [false, true]) {
      const h = audioHarness(); await h.start(); h.step(); if (paused) h.adapter.pause(true); h.workers[0].frame(bad);
      assert.equal(h.adapter.status.state, 'error'); assert.equal(h.workers[0].terminated, true); assert.equal(h.sinks.length, 0);
    }
  }
});
test('unavailable audio leaves Atari running and reports a recoverable muted status', async () => {
  const h = audioHarness(async () => { throw new Error('gesture denied'); }); await h.start();
  assert.equal(await h.adapter.setMuted(false), false); assert.equal(h.adapter.status.state, 'running'); assert.equal(h.adapter.status.muted, true);
  assert.match(h.outputs.at(-1), /POKEY audio unavailable: gesture denied/); assert.equal(h.sinks[0].disposed, 1); await h.adapter.stop();
});

function atrFixture() { const bytes=new Uint8Array(16+720*128);bytes.set([0x96,2,0x80,0x16,128,0]);return bytes; }
test('ATR startup passes opt-in disk/BASIC options while copying original bytes', async()=>{
  const h=harness(),program=atrFixture(),starting=h.adapter.start({program,filename:'disk.ATR',diskWritable:true,basicEnabled:true});
  const w=h.workers[0],message=w.messages[0];assert.equal(message.diskWritable,true);assert.equal(message.basicEnabled,true);assert.deepEqual(message.program,program);assert.notEqual(message.program,program);
  w.emit({type:'ready',disk:{byteLength:program.length,writable:true}});await starting;assert.equal(h.adapter.status.disk.writable,true);await h.adapter.stop();
  await assert.rejects(h.adapter.start({program,filename:'disk.atr',diskWritable:'yes'}),/booleans/);
});
test('capture serializes with outstanding frame and returns defensive current bytes',async()=>{
  const h=harness();await h.start();const w=h.workers[0];h.step();
  const capture=h.adapter.captureDisk(),request=w.messages.at(-1);assert.equal(request.type,'diskSnapshot');assert.ok(request.id>0);
  await assert.rejects(h.adapter.captureDisk(),/already in progress/);w.frame();assert.equal(h.queued.size,0);
  const bytes=atrFixture();w.emit({type:'diskSnapshot',id:request.id,disk:{bytes,writable:true}});
  const disk=await capture;bytes[30]=55;assert.equal(disk.bytes[30],0);assert.equal(disk.writable,true);assert.equal(h.queued.size,1);await h.adapter.stop();assert.equal(h.timers.size,0);
});
test('disk operations accept null and recoverable errors without stopping the machine',async()=>{
  const h=harness();await h.start();const w=h.workers[0];
  let p=h.adapter.captureDisk();w.emit({type:'diskSnapshot',id:w.messages.at(-1).id,disk:null});assert.equal(await p,null);
  p=h.adapter.captureDisk();const rejected=assert.rejects(p,/capture refused/);w.emit({type:'diskError',id:w.messages.at(-1).id,error:'capture refused'});await rejected;
  assert.equal(w.terminated,false);assert.equal(h.adapter.status.state,'running');assert.equal(h.timers.size,0);await h.adapter.stop();
});
for(const action of ['stop','restart'])test(`pending disk capture rejects and stale response cannot defeat ${action}`,async()=>{
  const h=harness();await h.start();const w=h.workers[0],oldHandler=w.onmessage,p=h.adapter.captureDisk(),request=w.messages.at(-1),rejected=assert.rejects(p,{name:'AbortError'});
  if(action==='stop')await h.adapter.stop();else await h.start();await rejected;
  oldHandler({data:{type:'diskSnapshot',id:request.id,disk:{bytes:atrFixture(),writable:true}}});
  assert.equal(h.adapter.status.state,action==='stop'?'idle':'running');assert.equal(w.terminated,true);await h.adapter.stop();assert.equal(h.timers.size,0);
});
test('capture timeout is bounded, pauses rather than discards live disk, and ignores late reply',async()=>{
  const h=harness();await h.start();const w=h.workers[0],p=h.adapter.captureDisk(),id=w.messages.at(-1).id,rejected=assert.rejects(p,/timed out/);
  h.timeout();await rejected;assert.equal(w.terminated,false);assert.equal(h.adapter.status.state,'paused');assert.equal(h.queued.size,0);
  w.emit({type:'diskSnapshot',id,disk:{bytes:atrFixture(),writable:true}});assert.equal(h.adapter.status.state,'paused');
  const retry=h.adapter.captureDisk();w.emit({type:'diskSnapshot',id:w.messages.at(-1).id,disk:{bytes:atrFixture(),writable:true}});assert.equal((await retry).writable,true);await h.adapter.stop();
});
test('mount validates before transport and defaults to readonly without reboot',async()=>{
  const h=harness();await h.start();const w=h.workers[0],bytes=atrFixture();
  await assert.rejects(h.adapter.mountDisk(new Uint8Array(400)),/magic/);await assert.rejects(h.adapter.mountDisk(bytes,{writable:'yes'}),/booleans/);
  const p=h.adapter.mountDisk(bytes),request=w.messages.at(-1);assert.equal(request.type,'mountDisk');assert.equal(request.boot,false);assert.equal(request.writable,false);assert.equal(request.basicEnabled,false);assert.notEqual(request.program,bytes);
  w.emit({type:'diskMounted',id:request.id,disk:{bytes:request.program,writable:false}});assert.equal((await p).writable,false);await h.adapter.stop();
});
test('fatal runtime errors preserve validated recovery bytes until explicit Stop',async()=>{
  const h=harness();await h.start();const w=h.workers[0],bytes=atrFixture();bytes[40]=91;
  w.emit({type:'error',error:'CPU crash',disk:{bytes,writable:true,byteLength:bytes.length}});assert.equal(w.terminated,true);assert.equal(h.adapter.status.state,'error');assert.match(h.adapter.status.error,/Current ATR recovered/);
  bytes[40]=0;const recovered=await h.adapter.captureDisk();assert.equal(recovered.bytes[40],91);recovered.bytes[40]=2;assert.equal((await h.adapter.captureDisk()).bytes[40],91);
  await h.adapter.stop();await assert.rejects(h.adapter.captureDisk(),/Start the Atari800/);
});
for (const writable of [null, false, true]) {
  const medium = writable === null ? 'no disk' : writable ? 'a writable disk' : 'a read-only disk';
  test(`fatal errors without recovery warn about unsaved writes only with a writable disk (${medium})`, async () => {
    const h = harness();
    await h.start();
    const worker = h.workers[0];
    if (writable !== null) {
      const mounted = h.adapter.mountDisk(atrFixture(), {writable});
      const request = worker.messages.at(-1);
      worker.emit({type: 'diskMounted', id: request.id, disk: {bytes: request.program, writable}});
      await mounted;
      assert.equal(h.adapter.status.disk.writable, writable);
    }
    worker.emit({type: 'error', error: 'CPU crash'});
    assert.equal(worker.terminated, true);
    assert.equal(h.adapter.status.state, 'error');
    if (writable) assert.match(h.adapter.status.error, /^CPU crash.*unsaved disk writes may be lost/);
    else assert.equal(h.adapter.status.error, 'CPU crash');
    await h.adapter.stop();
  });
}

test('one-sector self-format remains exactly capturable and recoverable despite strict import geometry',async()=>{
  const h=harness();await h.start();const w=h.workers[0],bytes=new Uint8Array(144);bytes.set([0x96,2,8,0,128,0]);bytes[20]=99;
  const capture=h.adapter.captureDisk();w.emit({type:'diskSnapshot',id:w.messages.at(-1).id,disk:{bytes,writable:true,byteLength:bytes.length}});assert.deepEqual((await capture).bytes,bytes);
  w.emit({type:'error',error:'format crash',disk:{bytes,writable:true,byteLength:bytes.length}});assert.deepEqual((await h.adapter.captureDisk()).bytes,bytes);assert.equal(h.adapter.status.state,'error');await h.adapter.stop();
});
for(const disk of [{bytes:new Uint8Array(15),writable:true},{bytes:atrFixture(),writable:true,byteLength:1},{bytes:atrFixture(),writable:1}])test('malformed live snapshot fails closed without pretending a valid recovery exists',async()=>{
 const h=harness();await h.start();const w=h.workers[0],capture=h.adapter.captureDisk(),rejected=assert.rejects(capture);w.emit({type:'diskSnapshot',id:w.messages.at(-1).id,disk});await rejected;assert.equal(h.adapter.status.state,'error');assert.equal(w.terminated,true);
});

test('warm reset waits for the matching ack, rejects overlap, and preserves paused state and frame accounting', async () => {
  const h = harness();
  await h.start();
  const w = h.workers[0];
  h.step();
  const reset = h.adapter.warmReset();
  const command = w.messages.at(-1);
  assert.equal(command.type, 'warmReset');
  assert.equal(await h.adapter.warmReset(), false);
  await assert.rejects(h.adapter.captureDisk(), /wait for.+reset/i);
  assert.equal(h.adapter.key('ArrowLeft', true), false);
  h.adapter.pause(true);
  w.frame();
  assert.equal(h.adapter.status.frames, 1);
  assert.equal(h.frameCalls, 0, 'pre-reset frame is not presented');
  w.emit({type: 'warmResetDone', id: command.id});
  assert.equal(await reset, true);
  assert.equal(h.adapter.status.state, 'paused');
  assert.equal(h.queued.size, 0);
  h.adapter.pause(false);
  h.step(9000);
  w.frame();
  assert.equal(h.adapter.status.frames, 2);
  assert.equal(h.frameCalls, 1);
  await h.adapter.stop();
});

test('warm reset timeout leaves the worker and disk reachable; late ack does not unpause', async () => {
  const h = harness();
  await h.start();
  const w = h.workers[0];
  const reset = h.adapter.warmReset();
  const command = w.messages.at(-1);
  h.timeout();
  assert.equal(await reset, false);
  assert.equal(h.adapter.status.state, 'paused');
  assert.equal(w.terminated, false, 'do not throw away a potentially recoverable disk');
  w.emit({type: 'warmResetDone', id: command.id});
  assert.equal(h.adapter.status.state, 'paused');
  const snapshot = h.adapter.captureDisk();
  const disk = w.messages.at(-1);
  assert.equal(disk.type, 'diskSnapshot');
  w.emit({type: 'diskSnapshot', id: disk.id, disk: null});
  assert.equal(await snapshot, null);
  const stopping = h.adapter.warmReset();
  await h.adapter.stop();
  assert.equal(await stopping, false);
  assert.equal(h.timers.size, 0);
});

// Play State adapter tests use deterministic fake worker replies, not the real WASM core.
async function startPlayable(h) {
  const starting = h.adapter.start({program: fixture(), filename: 'play.xex'});
  h.workers.at(-1).emit({type: 'ready', playStateSupported: true});
  await starting;
  return h.workers.at(-1);
}
async function captureOnce(h, w, token) {
  const pending = h.adapter.capturePlayState();
  const request = w.messages.at(-1);
  assert.equal(request.type, 'capturePlayState');
  w.emit({type: 'playStateCaptured', id: request.id, token, frames: h.adapter.status.frames});
  return pending;
}
const pattern = () => { const rgba = new Uint8ClampedArray(384 * 240 * 4); for (let i = 0; i < rgba.length; i++) rgba[i] = (i * 7) % 251; return rgba; };

test('play state: pause drains the pending frame, capture and exact restore stay paused, callbacks are guarded, and repeat works', async () => {
  let frameCalls = 0, throwOnFrame = false;
  const h = harness({onFrame() { frameCalls++; if (throwOnFrame) throw new Error('UI failed'); }});
  const w = await startPlayable(h);
  assert.equal(h.adapter.status.playStateSupported, true);
  h.step();
  h.adapter.pause(true);
  assert.equal(h.adapter.status.playStateBusy, true);
  await assert.rejects(h.adapter.capturePlayState(), /busy|has not displayed/);
  w.frame();
  assert.equal(frameCalls, 1, 'drained frame is painted before save');
  assert.equal(h.adapter.status.frames, 1);
  assert.equal(h.adapter.status.state, 'paused');
  assert.equal(h.adapter.status.playStateBusy, false);
  assert.equal(h.queued.size, 0);

  const pendingCapture = h.adapter.capturePlayState();
  const captureRequest = w.messages.at(-1);
  assert.equal(h.adapter.status.playStateBusy, true);
  h.adapter.pause(false);
  assert.equal(h.adapter.status.state, 'paused', 'resume is blocked while an operation is pending');
  assert.equal(h.queued.size, 0);
  await assert.rejects(h.adapter.capturePlayState(), /busy/);
  w.emit({type: 'playStateCaptured', id: captureRequest.id, token: 1, frames: 1});
  const handle = await pendingCapture;
  assert.equal(h.adapter.status.state, 'paused');
  assert.equal(h.adapter.status.playStateBusy, false);

  for (const guarded of [false, true]) {
    throwOnFrame = guarded;
    const restoring = h.adapter.restorePlayState(handle);
    const request = w.messages.at(-1);
    assert.deepEqual({type: request.type, token: request.token}, {type: 'restorePlayState', token: 1});
    const rgba = pattern();
    w.emit({type: 'playStateRestored', id: request.id, token: 1, frames: 1, rgba});
    assert.equal(await restoring, true);
    assert.deepEqual(h.pixels, rgba);
    assert.equal(h.adapter.status.state, 'paused');
    assert.equal(h.adapter.status.frames, 1);
    assert.equal(h.queued.size, 0);
  }
  assert.equal(frameCalls, 3);
  throwOnFrame = false;
  const second = await captureOnce(h, w, 2);
  const again = h.adapter.restorePlayState(second);
  w.emit({type: 'playStateRestored', id: w.messages.at(-1).id, token: 2, frames: 1, rgba: pattern()});
  assert.equal(await again, true);
  assert.equal(h.adapter.status.state, 'paused');
  await h.adapter.stop();
  assert.equal(h.timers.size, 0);
});

test('play state: stale token after replacement and cross-worker handles are rejected', async () => {
  const h = harness();
  const first = await startPlayable(h);
  h.step(); h.adapter.pause(true); first.frame();
  const oldHandle = await captureOnce(h, first, 1);
  const newHandle = await captureOnce(h, first, 2);
  await assert.rejects(h.adapter.restorePlayState(oldHandle), /not valid/);
  for (const bad of [undefined, null, {}, 1]) await assert.rejects(h.adapter.restorePlayState(bad), /not valid/);
  assert.equal(first.messages.filter(m => m.type === 'restorePlayState').length, 0);
  await h.adapter.stop();
  const second = await startPlayable(h);
  h.step(); h.adapter.pause(true); second.frame();
  await assert.rejects(h.adapter.restorePlayState(newHandle), /needs a paused|not valid/);
  const fresh = await captureOnce(h, second, 1);
  await assert.rejects(h.adapter.restorePlayState(newHandle), /not valid/);
  const restoring = h.adapter.restorePlayState(fresh);
  second.emit({type: 'playStateRestored', id: second.messages.at(-1).id, token: 1, frames: 1, rgba: pattern()});
  assert.equal(await restoring, true);
  await h.adapter.stop();
});

test('play state: capture timeout ignores a late reply and stays paused; restore timeout fails closed and stops the worker', async () => {
  const h = harness();
  const w = await startPlayable(h);
  h.step(); h.adapter.pause(true); w.frame();
  const capturing = h.adapter.capturePlayState();
  const request = w.messages.at(-1);
  const rejected = assert.rejects(capturing, /capture timed out/);
  h.timeout(); await rejected;
  assert.equal(h.adapter.status.state, 'paused');
  assert.equal(w.terminated, false);
  w.emit({type: 'playStateCaptured', id: request.id, token: 1, frames: 1});
  assert.equal(h.adapter.status.state, 'paused');
  assert.equal(w.terminated, false);
  const handle = await captureOnce(h, w, 1);
  const restoring = h.adapter.restorePlayState(handle);
  const failed = assert.rejects(restoring, /restore timed out/);
  h.timeout(); await failed;
  assert.equal(h.adapter.status.state, 'error');
  assert.equal(w.terminated, true);
  assert.equal(h.timers.size, 0);
  await h.adapter.stop();
});

test('play state: read-only disk snapshot keeps a saved XEX state valid; a successful mount invalidates it until the worker advertises support', async () => {
  const h = harness();
  const w = await startPlayable(h);
  h.step(); h.adapter.pause(true); w.frame();
  const handle = await captureOnce(h, w, 1);
  const snapshot = h.adapter.captureDisk();
  w.emit({type: 'diskSnapshot', id: w.messages.at(-1).id, disk: null, playStateSupported: true});
  assert.equal(await snapshot, null);
  assert.equal(h.adapter.status.playStateSupported, true);
  const restoring = h.adapter.restorePlayState(handle);
  w.emit({type: 'playStateRestored', id: w.messages.at(-1).id, token: 1, frames: 1, rgba: pattern()});
  assert.equal(await restoring, true);
  const mounting = h.adapter.mountDisk(atrFixture());
  const mount = w.messages.at(-1);
  assert.equal(h.adapter.status.playStateSupported, false);
  w.emit({type: 'diskMounted', id: mount.id, disk: {bytes: mount.program, writable: false}, playStateSupported: true});
  await mounting;
  assert.equal(h.adapter.status.playStateSupported, true, 'the worker explicitly advertised support after the mount');
  assert.deepEqual(h.adapter.status.disk, {byteLength: atrFixture().length, writable: false});
  const restoreCount = w.messages.filter(m => m.type === 'restorePlayState').length;
  await assert.rejects(h.adapter.restorePlayState(handle), /not valid/);
  assert.equal(w.messages.filter(m => m.type === 'restorePlayState').length, restoreCount, 'the old handle is never sent to the worker');

  const diskMeta = {byteLength: atrFixture().length, writable: false};
  const pendingCapture = h.adapter.capturePlayState();
  const captureRequest = w.messages.at(-1);
  assert.equal(captureRequest.type, 'capturePlayState');
  w.emit({type: 'playStateCaptured', id: captureRequest.id, token: 2, frames: 1, disk: diskMeta});
  const fresh = await pendingCapture;
  const restoringFresh = h.adapter.restorePlayState(fresh);
  const restoreRequest = w.messages.at(-1);
  assert.deepEqual({type: restoreRequest.type, token: restoreRequest.token}, {type: 'restorePlayState', token: 2});
  w.emit({type: 'playStateRestored', id: restoreRequest.id, token: 2, frames: 1, rgba: pattern(), disk: {...diskMeta}});
  assert.equal(await restoringFresh, true);
  assert.deepEqual(h.adapter.status.disk, diskMeta);
  assert.equal(h.adapter.status.state, 'paused');
  await h.adapter.stop();
});

for (const coreCode of [103, 106]) {
  test(`play state: recoverable core ${coreCode} with the slot retained keeps the paused runtime; capture and restore can be retried`, async () => {
    const h = harness();
    const w = await startPlayable(h);
    h.step(); h.adapter.pause(true); w.frame();
    const recoverable = {type: 'playStateError', error: `core ${coreCode} busy`, recoverable: true, coreCode, slotRetained: true};
    // A recoverable capture failure leaves the runtime paused and a retry succeeds.
    const failedCapture = h.adapter.capturePlayState();
    const rejectedCapture = assert.rejects(failedCapture, new RegExp(`core ${coreCode} busy`));
    w.emit({...recoverable, id: w.messages.at(-1).id});
    await rejectedCapture;
    assert.equal(h.adapter.status.state, 'paused');
    assert.equal(w.terminated, false);
    const handle = await captureOnce(h, w, 1);
    // A recoverable restore failure retains the slot, so the same handle can be retried.
    const failedRestore = h.adapter.restorePlayState(handle);
    const rejectedRestore = assert.rejects(failedRestore, new RegExp(`core ${coreCode} busy`));
    w.emit({...recoverable, id: w.messages.at(-1).id});
    await rejectedRestore;
    assert.equal(h.adapter.status.state, 'paused');
    assert.equal(h.adapter.status.playStateBusy, false);
    assert.equal(w.terminated, false);
    const retry = h.adapter.restorePlayState(handle);
    const request = w.messages.at(-1);
    assert.equal(request.type, 'restorePlayState');
    w.emit({type: 'playStateRestored', id: request.id, token: 1, frames: 1, rgba: pattern()});
    assert.equal(await retry, true);
    assert.equal(h.adapter.status.state, 'paused');
    await h.adapter.stop();
    assert.equal(h.timers.size, 0);
  });
}
