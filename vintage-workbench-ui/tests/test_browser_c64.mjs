import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {createBrowserC64Adapter, validateC64PRG} from '../src/emulators/browser-c64.js';
import {C64_KEYS, C64_PRG_STUB, C64_MAX_PRG_BYTES, inspectC64PRG} from '../src/emulators/c64-format.mjs';
// Deliberately trivial PRGs below test transport/lifecycle, not CPU execution.
function fixture() { return Uint8Array.from([...C64_PRG_STUB, 0x60]); }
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
        this.emit({type: 'frame', id: msg.id, frames: this.total, rgba: new Uint8ClampedArray(392 * 272 * 4)});
      },
    }; workers.push(worker); return worker;
  };
  const adapter = createBrowserC64Adapter({
    workerFactory, requestFrame: cb => { queued.set(++next, cb); return next; },
    cancelFrame: id => queued.delete(id), setTimer: (cb, ms) => { timers.set(++next, {cb, ms}); return next; },
    clearTimer: id => timers.delete(id),
    createCanvas: () => ({getContext: () => ({createImageData: () => ({data: new Uint8ClampedArray(392 * 272 * 4)}), putImageData(image) { pixels = image.data.slice(); }})}),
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
  assert.equal(h.adapter.status.frames, 1); assert.equal(h.frameCalls, 1); assert.equal(h.pixels.length, 426496);
  const snapshot = h.adapter.status; snapshot.frames = -1; assert.equal(h.adapter.status.frames, 1);
  for (const code of Object.keys(C64_KEYS)) {
    assert.equal(h.adapter.key(code, true), true); assert.equal(h.adapter.key(code, true), true);
    assert.equal(h.adapter.key(code, false), true);
  }
  assert.equal(w.messages.filter(m => m.type === 'key').length, Object.keys(C64_KEYS).length * 2);
  assert.equal(h.adapter.key('Unmapped', true), false); assert.equal(h.adapter.key('MetaLeft', true), false);
  assert.throws(() => h.adapter.key('KeyZ', 1), TypeError); assert.throws(() => h.adapter.pause('false'), TypeError);
  h.adapter.releaseKeys(); assert.equal(w.messages.at(-1).type, 'release');
  await h.adapter.stop(); await h.adapter.dispose();
  assert.equal(w.terminated, true); assert.equal(h.queued.size, 0); assert.equal(h.timers.size, 0); assert.equal(h.adapter.status.state, 'idle');
});
test('frame batches are bounded, one is in flight, and high-refresh RAF does not speed the C64 up', async () => {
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
    {type: 'frame', id: 999, frames: 1, rgba: new Uint8ClampedArray(426496)},
    {type: 'frame', id: 1, frames: 1, rgba: new Uint8ClampedArray(4)},
    {type: 'frame', id: 1, frames: 10, rgba: new Uint8ClampedArray(426496)}]) {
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

test('PRG validation rejects unsupported addresses, BASIC entries and RAM overflow', () => {
  assert.equal(validateC64PRG(fixture()).length, 15);
  assert.deepEqual(inspectC64PRG(fixture()), {loadAddress: 0x801, entryAddress: 0x80d, payloadLength: 13, endAddress: 0x80e});
  assert.throws(() => validateC64PRG(new ArrayBuffer(15)), /Uint8Array/);
  assert.throws(() => validateC64PRG(new Uint8Array(14)), /machine code/);
  assert.throws(() => validateC64PRG(new Uint8Array(C64_MAX_PRG_BYTES + 1)), /below/);
  for (let i = 0; i < C64_PRG_STUB.length; i++) {
    const bytes = fixture(); bytes[i] ^= 1;
    if ([4, 5].includes(i)) assert.equal(validateC64PRG(bytes), bytes, 'other BASIC line numbers are supported');
    else assert.throws(() => validateC64PRG(bytes), /C64/);
  }
  const maximum = new Uint8Array(C64_MAX_PRG_BYTES); maximum.set(C64_PRG_STUB); assert.equal(inspectC64PRG(maximum).endAddress, 0xa000);
});
test('vendored emulator and replacement firmware match pinned hashes and have no host imports', async () => {
  for (const name of ['chips', 'open-roms']) {
    const base = new URL('../src/vendor/' + name + '/', import.meta.url);
    const manifest = JSON.parse(await readFile(new URL('provenance.json', base), 'utf8'));
    for (const [file, digest] of Object.entries(manifest.files)) assert.equal(createHash('sha256').update(await readFile(new URL(file, base))).digest('hex'), digest, file);
    if (manifest.build) for (const key of ['wrapper', 'script']) assert.equal(createHash('sha256').update(await readFile(new URL('../' + manifest.build[key], import.meta.url))).digest('hex'), manifest.build[key + 'Sha256'], key);
  }
  const module = await WebAssembly.compile(await readFile(new URL('../src/vendor/chips/c64.wasm', import.meta.url)));
  assert.deepEqual(WebAssembly.Module.imports(module), []);
});


test('keyboard mode and joystick-port changes release held keys and are explicit worker commands', async () => {
  const h = harness(); await h.start(); const w = h.workers[0];
  assert.equal(h.adapter.status.inputMode, 'joystick'); assert.equal(h.adapter.status.joystickPort, 2);
  h.adapter.key('Space', true); assert.equal(h.adapter.setInputMode('keyboard'), true);
  assert.deepEqual(w.messages.slice(-2), [{type:'release'}, {type:'inputMode',inputMode:'keyboard'}]);
  h.adapter.key('Space', true); assert.equal(w.messages.at(-1).type, 'key', 'deduplication reset');
  h.adapter.pause(); assert.equal(h.adapter.setJoystickPort(1), true); assert.equal(h.adapter.status.joystickPort, 1);
  assert.deepEqual(w.messages.slice(-2), [{type:'release'}, {type:'joystickPort',joystickPort:1}]);
  assert.throws(() => h.adapter.setInputMode('other'), /input mode/); assert.throws(() => h.adapter.setJoystickPort(0), /port/);
  await h.adapter.stop(); assert.equal(h.adapter.setInputMode('keyboard'), false);
});

test('firmware-only boot skips native media and keeps start options bounded', async () => {
  const h = harness(); const boot = h.adapter.start({inputMode:'keyboard',joystickPort:1});
  const w = h.workers[0]; assert.deepEqual(w.messages[0], {type:'load',program:undefined,inputMode:'keyboard',joystickPort:1,firmware:undefined,launch:'auto',entryAddress:null,state:undefined});
  w.ready(); await boot; assert.match(h.outputs[0], /Replacement firmware/); await h.adapter.stop();
  for (const options of [{inputMode:'invalid'}, {joystickPort:3}]) {
    const invalid = harness(); await assert.rejects(invalid.adapter.start(options)); assert.equal(invalid.workers.length, 0);
  }
});

test('SID audio is opt-in, rejects malformed PCM and closes with pause/stop/failure', async () => {
  let created=0,played=0,silenced=0,disposed=0;
  const h=harness({audioFactory:()=>{created++;return {resume:async()=>{},play:()=>played++,silence:()=>silenced++,dispose:()=>disposed++};}});
  await h.start();assert.equal(h.adapter.status.muted,true);assert.equal(created,0);
  const w=h.workers[0];let time=0;const frame=()=>{h.step(time);time+=20;const m=w.messages.at(-1);w.emit({type:'frame',id:m.id,frames:h.adapter.status.frames+m.count,rgba:new Uint8ClampedArray(426496),audio:new Float32Array(882),sampleRate:44100});};
  frame();assert.equal(played,0);await h.adapter.setMuted(false);frame();assert.equal(played,1);assert.equal(created,1);
  h.adapter.pause();assert.equal(silenced,1);h.adapter.pause(false);await h.adapter.setMuted(true);frame();assert.equal(played,1);
  await h.adapter.setMuted(false);h.step(time);const m=w.messages.at(-1);
  w.emit({type:'frame',id:m.id,frames:h.adapter.status.frames+m.count,rgba:new Uint8ClampedArray(426496),audio:new Float32Array([NaN]),sampleRate:44100});
  assert.equal(h.adapter.status.state,'error');assert.equal(h.adapter.status.muted,true);assert.equal(disposed,1);await h.adapter.stop();
});

test('late audio resume cannot undo newer mute, stop or replacement session', async () => {
  for(const action of ['mute','stop','restart']) {
    let finish,disposed=0;const resumed=new Promise(resolve=>finish=resolve);
    const h=harness({audioFactory:()=>({resume:()=>resumed,silence(){},dispose(){disposed++;}})});await h.start();
    const unmute=h.adapter.setMuted(false);
    if(action==='mute')await h.adapter.setMuted(true);else if(action==='stop')await h.adapter.stop();else await h.start();
    finish();assert.equal(await unmute,false);assert.equal(h.adapter.status.muted,true);
    if(action!=='mute')assert.equal(disposed,1);await h.adapter.stop();
  }
  const failed=harness({audioFactory:()=>{throw new Error('denied');}});await failed.start();
  assert.equal(await failed.adapter.setMuted(false),false);assert.equal(failed.adapter.status.state,'running');assert.equal(failed.adapter.status.muted,true);assert.match(failed.outputs.at(-1),/denied/);await failed.adapter.stop();
});

test('restored startup output that starts a newer session cannot publish a stale preview',async()=>{
  const {encodeC64State}=await import('../src/emulators/c64-state.mjs');
  const state=await encodeC64State(new Uint8Array(10),{version:1,frames:0,inputMode:'keyboard',joystickPort:1,coreHash:new Uint8Array(32),firmwareHash:new Uint8Array(32)});
  let replacement,once=true,drawn=0;const h=harness({onFrame:()=>drawn++,onOutput:()=>{if(once){once=false;replacement=h.adapter.start({program:fixture()});}}});
  const first=h.adapter.start({state});h.workers[0].emit({type:'ready',frames:0,inputMode:'keyboard',joystickPort:1,rgba:new Uint8ClampedArray(426496)});await first;
  assert.equal(h.adapter.status.state,'loading');assert.equal(drawn,0);h.workers[1].ready();await replacement;assert.equal(h.adapter.status.state,'running');await h.adapter.stop();
});

// Controlled synthetic Worker regression for regular (non-debug) chips and VICE Play State.
// Responses are scripted; no CPU, WASM or firmware executes. Not evidence of real-core behavior.
const REGULAR_ENGINES = {
  chips: () => ({engine: 'chips', program: fixture(), filename: 'PROGRAM.PRG'}),
  // Assumed synthetic firmware shape; sizes are the usual C64 ROM sizes.
  vice: () => ({engine: 'vice', firmware: {kernal: new Uint8Array(8192), basic: new Uint8Array(8192), chargen: new Uint8Array(4096)}}),
};
const rgba = value => new Uint8ClampedArray(426496).fill(value);
async function regularSession(engine, options = {}) {
  const audio = {played: 0};
  const h = harness({audioFactory: () => ({resume: async () => {}, play: () => audio.played++, silence() {}, dispose() {}}), ...options});
  const pending = h.adapter.start(REGULAR_ENGINES[engine]()); const w = h.workers.at(-1);
  w.emit({type: 'ready', frames: 0, playStateSupported: true, stateSupported: true}); await pending;
  assert.equal(h.adapter.status.state, 'running'); assert.equal(h.adapter.status.playStateSupported, true);
  const last = type => w.messages.findLast(m => m.type === type);
  const count = type => w.messages.filter(m => m.type === type).length;
  let time = 0;
  const step = () => { time += 25; h.step(time); return last('frame'); };
  const frame = (value, message = last('frame')) => w.emit({type: 'frame', id: message.id, frames: h.adapter.status.frames + message.count,
    rgba: rgba(value), audio: new Float32Array(882), sampleRate: 44100});
  return {h, w, audio, last, count, step, frame};
}
for (const engine of Object.keys(REGULAR_ENGINES)) {
  test(`regular ${engine} Play State: FIFO frames, paused settle, exact restore, delay and repeat`, async () => {
    const {h, w, audio, last, count, step, frame} = await regularSession(engine);
    await h.adapter.setMuted(false);
    // Frame 1 paints 0x42 while running.
    frame(0x42, step()); assert.equal(h.pixels[0], 0x42); assert.equal(h.frameCalls, 1); assert.equal(audio.played, 1);
    // Frame 2 is enqueued, then Pause, then a Play State capture is attempted while the frame is pending.
    const frame2 = step(); assert.equal(frame2.id, 2); h.adapter.pause(true); assert.equal(h.adapter.status.state, 'paused');
    await assert.rejects(h.adapter.capturePlayState()); assert.equal(count('capturePlayState'), 0);
    // The response paints exactly once, silently, and schedules nothing while paused.
    const calls = h.frameCalls, playedBeforePaint = audio.played; frame(0xbd, frame2);
    assert.equal(h.adapter.status.state, 'paused'); assert.equal(h.adapter.status.frames, 2);
    assert.equal(h.frameCalls, calls + 1); assert.equal(h.pixels[0], 0xbd); assert.equal(audio.played, playedBeforePaint); assert.equal(h.queued.size, 0);
    // Capture settles from the paused frame 2; the token comes from the worker response, without a debug sample.
    const capturing = h.adapter.capturePlayState(); const capture = last('capturePlayState');
    assert.equal(typeof capture.id, 'number'); assert.equal(Object.hasOwn(capture, 'debug'), false);
    w.emit({type: 'playStateCaptured', id: capture.id, token: 41, frames: 2, rgba: rgba(0xbd)});
    const handle = await capturing; assert.equal(typeof handle, 'object'); assert.equal(h.adapter.status.state, 'paused');
    assert.equal(h.pixels[0], 0xbd);
    const change = value => { h.adapter.pause(false); frame(value, step()); h.adapter.pause(true); };
    change(0x11); assert.equal(h.pixels[0], 0x11); assert.equal(h.adapter.status.frames, 3);
    // Restore, delayed: nothing paints or resumes until the response, and overlapping operations are refused.
    const playedBeforeRestore = audio.played;
    const restoring = h.adapter.restorePlayState(handle); const restore = last('restorePlayState');
    assert.equal(restore.token, 41); assert.equal(Object.hasOwn(restore, 'debug'), false);
    await assert.rejects(h.adapter.restorePlayState(handle)); await assert.rejects(h.adapter.captureState());
    h.adapter.pause(false); assert.equal(h.adapter.status.state, 'paused'); assert.equal(h.pixels[0], 0x11);
    const restored = h.frameCalls;
    w.emit({type: 'playStateRestored', id: restore.id, token: 41, frames: 2, rgba: rgba(0xbd)});
    assert.equal(await restoring, true); assert.equal(h.pixels[0], 0xbd); assert.equal(h.adapter.status.frames, 2);
    assert.equal(h.frameCalls, restored + 1); assert.equal(h.adapter.status.state, 'paused'); assert.equal(h.queued.size, 0);
    assert.equal(audio.played, playedBeforeRestore);
    // A duplicate response with a retired id is ignored.
    w.emit({type: 'playStateRestored', id: restore.id, token: 41, frames: 2, rgba: rgba(0x77)});
    assert.equal(h.adapter.status.state, 'paused'); assert.equal(h.pixels[0], 0xbd); assert.equal(w.terminated, false);
    // Repeat: change again, then restore the same saved image.
    change(0x22); assert.equal(h.pixels[0], 0x22); assert.equal(h.adapter.status.frames, 3);
    const playedBeforeSecondRestore = audio.played;
    const again = h.adapter.restorePlayState(handle); const second = last('restorePlayState');
    assert.equal(second.token, 41); assert.notEqual(second.id, restore.id);
    w.emit({type: 'playStateRestored', id: second.id, token: 41, frames: 2, rgba: rgba(0xbd)});
    assert.equal(await again, true); assert.equal(h.pixels[0], 0xbd); assert.equal(h.adapter.status.frames, 2);
    assert.equal(audio.played, playedBeforeSecondRestore); await h.adapter.stop();
  });
  test(`regular ${engine} Play State candidate failures retain the old runtime and saved slot`, async () => {
    const {h, w, last, step, frame} = await regularSession(engine);
    frame(0x42, step()); h.adapter.pause(true);
    const first = h.adapter.capturePlayState(); const capture = last('capturePlayState');
    w.emit({type: 'playStateCaptured', id: capture.id, token: 5, frames: 1, rgba: rgba(0x42)}); const handle = await first;
    // Failed candidate capture: error rejects, runtime stays paused and alive, old slot stays valid.
    const failed = h.adapter.capturePlayState(), rejected = assert.rejects(failed, /candidate capture failed/);
    w.emit({type: 'playStateError', id: last('capturePlayState').id, error: 'candidate capture failed'}); await rejected;
    assert.equal(h.adapter.status.state, 'paused'); assert.equal(w.terminated, false);
    // Failed restore: same retention, no stop, and no paint.
    const painted = h.frameCalls, pixel = h.pixels[0];
    const bad = h.adapter.restorePlayState(handle), badRejected = assert.rejects(bad, /candidate restore failed/);
    w.emit({type: 'playStateError', id: last('restorePlayState').id, error: 'candidate restore failed'}); await badRejected;
    assert.equal(h.adapter.status.state, 'paused'); assert.equal(w.terminated, false);
    assert.equal(h.frameCalls, painted); assert.equal(h.pixels[0], pixel);
    const retry = h.adapter.restorePlayState(handle); const message = last('restorePlayState'); assert.equal(message.token, 5);
    w.emit({type: 'playStateRestored', id: message.id, token: 5, frames: 1, rgba: rgba(0x42)});
    assert.equal(await retry, true); await h.adapter.stop();
  });
  for (const invalidation of ['stop', 'start']) {
    test(`regular ${engine} Play State handle is invalid after natural ${invalidation}`, async () => {
      const {h, w, last, step, frame} = await regularSession(engine);
      frame(0x42, step()); h.adapter.pause(true);
      const capturing = h.adapter.capturePlayState(); const capture = last('capturePlayState');
      w.emit({type: 'playStateCaptured', id: capture.id, token: 9, frames: 1, rgba: rgba(0x42)}); const handle = await capturing;
      if (invalidation === 'stop') await h.adapter.stop();
      else { const next = h.adapter.start(REGULAR_ENGINES[engine]()); h.workers.at(-1).emit({type: 'ready', frames: 0, playStateSupported: true, stateSupported: true}); await next; h.adapter.pause(true); }
      const sent = h.workers.reduce((n, worker) => n + worker.messages.filter(m => m.type === 'restorePlayState').length, 0);
      await assert.rejects(h.adapter.restorePlayState(handle));
      assert.equal(h.workers.reduce((n, worker) => n + worker.messages.filter(m => m.type === 'restorePlayState').length, 0), sent);
      // Late responses from the old worker are ignored.
      w.onmessage?.({data: {type: 'playStateRestored', id: capture.id + 1, token: 9, frames: 1, rgba: rgba(1)}});
      await h.adapter.stop();
    });
  }
}

test('capture errors and timeout retain paused core, late response clears lock, stop still cancels',async()=>{
 const h=harness();await h.start();const w=h.workers[0];h.adapter.pause(true);
 const first=h.adapter.captureState(),reject=assert.rejects(first,/taking too long/);h.timeout();await reject;
 assert.equal(w.terminated,false);assert.equal(h.adapter.status.state,'paused');assert.equal(h.adapter.status.captureStalled,true);
 assert.equal(h.adapter.status.capturePending,true);assert.equal(h.adapter.reset(),false);h.adapter.pause(false);assert.equal(h.adapter.status.state,'paused');
 await assert.rejects(h.adapter.captureState(),/already pending/);
 const id=w.messages.findLast(m=>m.type==='saveState').id;w.emit({type:'captureError',id,error:'late failure'});
 assert.equal(h.adapter.status.capturePending,false);assert.equal(h.adapter.status.captureStalled,false);assert.equal(w.terminated,false);
 const second=h.adapter.captureState(),rejected=assert.rejects(second,/cancelled/);await h.adapter.stop();await rejected;assert.equal(w.terminated,true);
});
