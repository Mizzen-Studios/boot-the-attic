// Startup ULA attribute sampler (opt-in, fixed address 0x598F, early completed frames).
// Sections are labelled by evidence kind: "real core" and "real worker" execute the Z80 core and the
// production worker in Node (not browser evidence); "fake worker" tests use deterministic scripted
// replies and prove only the adapter's own bookkeeping.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {Worker} from 'node:worker_threads';
import {createBrowserSpectrumAdapter} from '../src/emulators/browser-spectrum.js';
import {createSpectrumCore, SPECTRUM_STARTUP_ATTRIBUTE_ADDRESS, SPECTRUM_STARTUP_ATTRIBUTE_FRAMES} from '../src/emulators/spectrum-core.mjs';
import {makeSpectrumSNA, SPECTRUM_FRAMERATE, SPECTRUM_SCREEN_BYTES} from '../src/emulators/spectrum-format.mjs';

const ADDRESS = 0x598f, WINDOW = 60;
const WORKER_URL = new URL('./fixtures/spectrum-node-worker.mjs', import.meta.url);
// Hand-assembled from the shape of src/examples/spectrum-lights.asm (no assembler dependency):
//   DI / LD SP,$FF00 / LD HL,$598F / LD BC,$1800 / delay: DEC BC; LD A,B; OR C; JR NZ,delay /
//   LD (HL),attribute / JR $ .
// The attribute cell stays at its reset value 0 for about 2.3 frames (frames 1 and 2), then becomes `attribute`.
const code = attribute => Uint8Array.of(0xf3, 0x31, 0x00, 0xff, 0x21, 0x8f, 0x59, 0x01, 0x00, 0x18,
  0x0b, 0x78, 0xb1, 0x20, 0xfb, 0x36, attribute, 0x18, 0xfe);
const sna = attribute => makeSpectrumSNA(code(attribute));
const sample = (frames, attribute = 0x46) => ({frames, address: ADDRESS, attribute});
const plan = target => { const out = [1]; let left = target - 1; while (left >= 3) { out.push(3); left -= 3; } if (left) out.push(left); return out; };

test('constants: fixed attribute cell and 60-frame window', () => {
  assert.equal(SPECTRUM_STARTUP_ATTRIBUTE_ADDRESS, 0x598f);
  assert.equal(SPECTRUM_STARTUP_ATTRIBUTE_FRAMES, 60);
});

// ---------------------------------------------------------------- real core
test('real core: reads live ULA RAM at 0x598F, rejects reset zero until bright, original 0x46 and edited 0x42', () => {
  for (const attribute of [0x46, 0x42]) {
    const core = createSpectrumCore(sna(attribute), {format: 'sna'});
    for (const frames of [1, 2]) {
      core.frame(1);
      assert.deepEqual(core.readStartupAttribute(), {frames, address: ADDRESS, attribute: 0});
    }
    core.frame(1);
    assert.deepEqual(core.readStartupAttribute(), {frames: 3, address: ADDRESS, attribute});
    assert.equal(core.inspect().memory[ADDRESS], attribute);
    core.dispose();
    assert.throws(() => core.readStartupAttribute(), /disposed/);
  }
});
test('real core: the read is side-effect free (state, memory, time and frames unchanged)', () => {
  const core = createSpectrumCore(sna(0x46), {format: 'sna'});
  core.frame(3);
  const before = core.inspect();
  core.readStartupAttribute(); core.readStartupAttribute();
  const after = core.inspect();
  assert.equal(after.frames, before.frames); assert.equal(after.totalTstates, before.totalTstates);
  assert.equal(after.tstates, before.tstates); assert.deepEqual(after.state, before.state);
  assert.equal(Buffer.compare(Buffer.from(after.memory), Buffer.from(before.memory)), 0);
  // Ordinary frame results are untouched.
  assert.equal(Object.hasOwn(core.frame(1), 'startupAttribute'), false);
  core.dispose();
});
test('real core: the shipped example maps INK 6 to 0x46 and the INK 2 edit to 0x42', async () => {
  const asm = await readFile(new URL('../src/examples/spectrum-lights.asm', import.meta.url), 'utf8');
  assert.match(asm, /LD HL,\$598F/); assert.match(asm, /LD \(HL\),INK\+64/);
  const attributeOf = source => Number(/^INK EQU (\d)/m.exec(source)[1]) + 64;
  const original = attributeOf(asm), edited = attributeOf(asm.replace(/^INK EQU \d/m, 'INK EQU 2'));
  assert.deepEqual([original, edited], [0x46, 0x42]);
  for (const attribute of [original, edited]) {
    const core = createSpectrumCore(sna(attribute), {format: 'sna'});
    core.frame(3);
    assert.equal(core.readStartupAttribute().attribute, attribute);
    core.dispose();
  }
});

// -------------------------------------------------------------- real worker
function realWorker() {
  const worker = new Worker(WORKER_URL), queue = [], waiters = [];
  worker.on('message', message => { const waiter = waiters.shift(); if (waiter) waiter.resolve(message); else queue.push(message); });
  worker.on('error', error => { while (waiters.length) waiters.shift().reject(error); });
  const next = () => queue.length ? Promise.resolve(queue.shift()) : new Promise((resolve, reject) => waiters.push({resolve, reject}));
  let id = 0;
  return {
    async load(attribute) { worker.postMessage({type: 'load', program: sna(attribute), format: 'sna'}); const reply = await next(); assert.equal(reply.type, 'ready'); },
    async frame(count, optIn, extra = {}) {
      worker.postMessage({type: 'frame', id: ++id, count, breakpoints: [], address: 0x4000, ...(optIn ? {startupAttribute: true} : {}), ...extra});
      const reply = await next(); assert.equal(reply.type, 'frame', reply.error); return reply;
    },
    close: () => worker.terminate(),
  };
}
test('real worker: sampling is opt-in; a normal frame response never carries a sample', {timeout: 120000}, async () => {
  const w = realWorker();
  try {
    await w.load(0x46);
    for (let frames = 1; frames <= 4; frames++) {
      const reply = await w.frame(1, false);
      assert.equal(reply.frames, frames); assert.equal(Object.hasOwn(reply, 'startupAttribute'), false);
    }
    // `startupAttribute` must be exactly true to opt in.
    const loose = await w.frame(1, false, {startupAttribute: 1});
    assert.equal(Object.hasOwn(loose, 'startupAttribute'), false);
  } finally { await w.close(); }
});
test('real worker: waits through the reset zero, then samples the real attribute once bright (0x46 and 0x42)', {timeout: 120000}, async () => {
  const w = realWorker();
  try {
    for (const attribute of [0x46, 0x42]) {
      await w.load(attribute);
      for (const frames of [1, 2]) {
        const reply = await w.frame(1, true);
        assert.equal(reply.frames, frames); assert.ok(reply.rgba instanceof Uint8ClampedArray);
        assert.equal(Object.hasOwn(reply, 'startupAttribute'), false);
      }
      const bright = await w.frame(1, true);
      assert.deepEqual(bright.startupAttribute, sample(3, attribute));
    }
  } finally { await w.close(); }
});
test('real worker: samples only through completed frame 60 and never an earlier epoch', {timeout: 120000}, async () => {
  const w = realWorker();
  try {
    await w.load(0x46);
    for (const count of plan(57)) await w.frame(count, false);
    const edge = await w.frame(3, true);
    assert.equal(edge.frames, WINDOW); assert.deepEqual(edge.startupAttribute, sample(WINDOW));
    for (const count of [1, 3]) {
      const late = await w.frame(count, true);
      assert.ok(late.frames > WINDOW); assert.equal(Object.hasOwn(late, 'startupAttribute'), false);
    }
    // A new load is a new core epoch: the bright cell of the old core is not visible.
    await w.load(0x42);
    const fresh = await w.frame(1, true);
    assert.equal(fresh.frames, 1); assert.equal(Object.hasOwn(fresh, 'startupAttribute'), false);
  } finally { await w.close(); }
});
test('real worker: a debugger stop is never sampled', {timeout: 120000}, async () => {
  const w = realWorker();
  try {
    await w.load(0x46);
    const stop = await w.frame(1, true, {breakpoints: [0x8000]});
    assert.equal(stop.debug.reason, 'breakpoint'); assert.equal(Object.hasOwn(stop, 'startupAttribute'), false);
  } finally { await w.close(); }
});

// ------------------------------------------------------------------ adapter
function rig(workerFactory, extra = {}) {
  const queued = new Map(), timers = new Map(), events = [];
  let next = 0, now = 0;
  const adapter = createBrowserSpectrumAdapter({
    workerFactory, requestFrame: cb => { queued.set(++next, cb); return next; }, cancelFrame: id => queued.delete(id),
    setTimer: (cb, ms) => { timers.set(++next, {cb, ms}); return next; }, clearTimer: id => timers.delete(id),
    createCanvas: () => ({getContext: () => ({createImageData: () => ({data: new Uint8ClampedArray(320 * 240 * 4)}), putImageData() {}})}),
    onFrame: () => events.push('frame'), ...extra,
  });
  return {adapter, queued, timers, events,
    // Runs the pending animation callback after `n` emulated frames of wall time.
    drive(n = 1) { const [id, cb] = queued.entries().next().value; queued.delete(id); now += n * 1000 / SPECTRUM_FRAMERATE + 1e-6; cb(now); }};
}
function fakeRig(extra) {
  const workers = [];
  const r = rig(() => {
    const worker = {messages: [], terminated: false, total: 0,
      postMessage(message) { this.messages.push(message); }, terminate() { this.terminated = true; },
      emit(data) { this.onmessage?.({data}); }};
    workers.push(worker); return worker;
  }, extra);
  return {...r, workers,
    async start(options = {}, attribute = 0x46) { const p = r.adapter.start({program: sna(attribute), ...options}); workers.at(-1).emit({type: 'ready'}); await p; return workers.at(-1); },
    // Scripted worker reply to the newest frame request.
    reply(worker, startupAttribute) {
      const request = worker.messages.findLast(m => m.type === 'frame'); assert.ok(request);
      worker.total += request.count;
      worker.emit({type: 'frame', id: request.id, frames: worker.total, rgba: new Uint8ClampedArray(320 * 240 * 4),
        ...(startupAttribute === undefined ? {} : {startupAttribute})});
      return request;
    },
    run(worker, counts, last) { // Plain frames, with `last` attached to the final reply.
      counts.forEach((count, i) => { this.drive(count); this.reply(worker, i === counts.length - 1 ? last : undefined); });
    }};
}
const asked = message => message.startupAttribute === true;
const frameMessages = worker => worker.messages.filter(m => m.type === 'frame');

test('fake worker: without the option nothing changes and an unsolicited sample fails closed', async () => {
  const r = fakeRig(); const w = await r.start();
  r.drive(1);
  const request = w.messages.at(-1);
  assert.deepEqual(request, {type: 'frame', id: request.id, count: 1, breakpoints: [], address: 0x4000});
  r.reply(w, sample(1));
  assert.equal(r.adapter.status.state, 'error'); assert.equal(w.terminated, true);
  assert.equal(r.queued.size, 0); assert.equal(r.timers.size, 0);
});
test('fake worker: opted-in owner waits through reset zero, receives one sample after paint, then requests stop', async () => {
  const samples = [], r = fakeRig({onStatus() {}});
  const w = await r.start({startupAttribute: {owner: 'tutorial', onSample: s => { samples.push(s); r.events.push('sample'); }}});
  r.drive(1); assert.equal(asked(w.messages.at(-1)), true); r.reply(w);                 // frame 1: reset zero, nothing sent
  assert.deepEqual(samples, []);
  r.drive(1); assert.equal(asked(w.messages.at(-1)), true); r.reply(w, sample(2, 0x46)); // frame 2: delivered
  assert.equal(samples.length, 1); assert.equal(Object.isFrozen(samples[0]), true);
  assert.deepEqual({...samples[0]}, {owner: 'tutorial', frames: 2, address: ADDRESS, attribute: 0x46, bright: true, flash: false, paper: 0, ink: 6});
  assert.deepEqual(r.events, ['frame', 'frame', 'sample']);                              // painted before delivery
  for (let i = 0; i < 3; i++) { r.drive(1); assert.equal(Object.hasOwn(w.messages.at(-1), 'startupAttribute'), false); r.reply(w); }
  assert.equal(samples.length, 1);
  assert.equal(frameMessages(w).length, 5);                                              // no extra frames
  assert.ok(r.timers.size <= 1);                                                         // only the existing frame watchdog
  assert.equal(r.adapter.status.state, 'running');
  await r.adapter.stop();
});
test('fake worker: edited red attribute 0x42 is delivered as-is', async () => {
  const samples = [], r = fakeRig(); const w = await r.start({startupAttribute: {onSample: s => samples.push(s)}}, 0x42);
  r.run(w, [1], sample(1, 0x42));
  assert.equal(samples.length, 1); assert.equal(samples[0].owner, undefined);
  assert.deepEqual({...samples[0]}, {owner: undefined, frames: 1, address: ADDRESS, attribute: 0x42, bright: true, flash: false, paper: 0, ink: 2});
  await r.adapter.stop();
});
test('fake worker: window is 60 completed frames; frame 60 may deliver, nothing is asked or accepted after it', async () => {
  // Frame 60 delivers.
  let r = fakeRig(), got = [], w = await r.start({startupAttribute: {onSample: s => got.push(s)}});
  r.run(w, plan(58)); assert.equal(r.adapter.status.frames, 58);
  r.drive(2); assert.equal(asked(w.messages.at(-1)), true); r.reply(w, sample(60));
  assert.equal(got.length, 1); assert.equal(got[0].frames, 60);
  await r.adapter.stop();
  // Reaching 60 without a sample ends requests.
  r = fakeRig(); got = []; w = await r.start({startupAttribute: {onSample: s => got.push(s)}});
  r.run(w, plan(60)); assert.equal(r.adapter.status.frames, 60);
  r.drive(1); assert.equal(Object.hasOwn(w.messages.at(-1), 'startupAttribute'), false); r.reply(w);
  assert.deepEqual(got, []); await r.adapter.stop();
  // A batch that crosses 60 is still asked at 58 but a sample for frame 61 is rejected.
  r = fakeRig(); got = []; w = await r.start({startupAttribute: {onSample: s => got.push(s)}});
  r.run(w, plan(58)); r.drive(3); assert.equal(asked(w.messages.at(-1)), true);
  r.reply(w, sample(61)); assert.equal(r.adapter.status.state, 'error'); assert.deepEqual(got, []);
  // Crossing without a sample is fine, and no further request is made.
  r = fakeRig(); got = []; w = await r.start({startupAttribute: {onSample: s => got.push(s)}});
  r.run(w, plan(58)); r.drive(3); r.reply(w); assert.equal(r.adapter.status.frames, 61);
  r.drive(1); assert.equal(Object.hasOwn(w.messages.at(-1), 'startupAttribute'), false);
  await r.adapter.stop();
});
test('fake worker: malformed samples fail closed and are never delivered', async () => {
  const bad = [sample(1, 0), sample(1, 0x06), sample(1, 0x80), {...sample(1), address: 0x5990}, sample(2), sample(0), sample(1, 256),
    {...sample(1), attribute: 70.5}, {frames: 1, address: ADDRESS}, null, 'bright'];
  for (const value of bad) {
    const got = [], r = fakeRig(); const w = await r.start({startupAttribute: {onSample: s => got.push(s)}});
    r.drive(1); r.reply(w, value);
    assert.equal(r.adapter.status.state, 'error', JSON.stringify(value)); assert.equal(w.terminated, true); assert.deepEqual(got, []);
  }
});
test('fake worker: option validation rejects before any worker exists', async () => {
  for (const startupAttribute of [null, {}, {onSample: 1}, 'x', {onSample() {}, owner: 3}, {onSample() {}, owner: 'x'.repeat(121)}]) {
    const r = fakeRig();
    await assert.rejects(r.adapter.start({program: sna(0x46), startupAttribute}), /startup attribute/);
    assert.equal(r.workers.length, 0); assert.equal(r.adapter.status.state, 'error');
  }
});
test('fake worker: stale owners and worker epochs are ignored; each opted-in start gets its own single sample', async () => {
  const a = [], b = [], c = [], d = [], r = fakeRig();
  const wa = await r.start({startupAttribute: {owner: 'A', onSample: s => a.push(s)}});
  r.drive(1); const staleA = wa.onmessage, requestA = wa.messages.at(-1);
  const wb = await r.start({startupAttribute: {owner: 'B', onSample: s => b.push(s)}});
  assert.equal(wa.terminated, true);
  // A late reply from A's worker must not reach A, B or the new session's frame counter.
  staleA({data: {type: 'frame', id: requestA.id, frames: 1, rgba: new Uint8ClampedArray(320 * 240 * 4), startupAttribute: sample(1)}});
  assert.deepEqual([a.length, b.length, r.adapter.status.frames, r.adapter.status.state], [0, 0, 0, 'running']);
  r.drive(1); r.reply(wb, sample(1, 0x42));
  assert.deepEqual(a, []); assert.equal(b.length, 1); assert.equal(b[0].owner, 'B'); assert.equal(b[0].attribute, 0x42);
  // A plain restart: B's old epoch cannot deliver and the new run neither asks nor receives.
  const staleB = wb.onmessage, requestB = wb.messages.at(-1);
  const wc = await r.start({}); r.drive(1); assert.equal(Object.hasOwn(wc.messages.at(-1), 'startupAttribute'), false);
  staleB({data: {type: 'frame', id: requestB.id, frames: 1, rgba: new Uint8ClampedArray(320 * 240 * 4), startupAttribute: sample(1)}});
  assert.equal(b.length, 1); assert.equal(c.length, 0); assert.equal(r.adapter.status.state, 'running');
  // Stop then a late reply from the stopped epoch.
  const stale = wc.onmessage; await r.adapter.stop();
  stale({data: {type: 'frame', id: wc.messages.at(-1).id, frames: 1, rgba: new Uint8ClampedArray(320 * 240 * 4)}});
  assert.equal(r.adapter.status.state, 'idle');
  // A new opt-in owner on the same adapter is sampled once, independently.
  const wd = await r.start({startupAttribute: {owner: 'D', onSample: s => d.push(s)}});
  r.run(wd, [1, 1], sample(2)); r.drive(1); r.reply(wd);
  assert.equal(d.length, 1); assert.equal(d[0].owner, 'D'); assert.equal(b.length, 1); assert.deepEqual(a, []);
  await r.adapter.stop();
});
test('fake worker: a frame finishing while paused is not delivered; the next painted running frame is', async () => {
  const got = [], r = fakeRig(); const w = await r.start({startupAttribute: {onSample: s => got.push(s)}});
  r.drive(1); r.adapter.pause(true);
  r.reply(w, sample(1)); // Arrives paused: not an actual painted running frame.
  assert.deepEqual(got, []); assert.equal(r.adapter.status.state, 'paused'); assert.equal(r.events.length, 0);
  r.adapter.pause(false); r.drive(1); assert.equal(asked(w.messages.at(-1)), true); r.reply(w, sample(2));
  assert.equal(got.length, 1); assert.equal(got[0].frames, 2);
  await r.adapter.stop();
});
test('fake worker: debugger configuration suppresses requests and a completed debugger command ends the window', async () => {
  let r = fakeRig(), got = [], w = await r.start({startupAttribute: {onSample: s => got.push(s)}});
  assert.equal(r.adapter.setDebugBreakpoints([0x8000]), true);
  r.drive(1); assert.equal(Object.hasOwn(w.messages.at(-1), 'startupAttribute'), false); r.reply(w);
  assert.equal(r.adapter.setDebugBreakpoints([]), true);
  r.drive(1); assert.equal(asked(w.messages.at(-1)), true); r.reply(w, sample(2));
  assert.equal(got.length, 1); await r.adapter.stop();
  // A debugger command ends sampling for this owner, even though no sample was delivered yet.
  r = fakeRig(); got = []; w = await r.start({startupAttribute: {onSample: s => got.push(s)}});
  r.drive(1); r.reply(w); r.adapter.pause(true);
  assert.equal(r.adapter.debugCommand('inspect', 0x4000), true);
  const command = w.messages.findLast(m => m.type === 'debug'); assert.ok(command);
  w.emit({type: 'debug', id: command.id, frames: 1, rgba: null, debug: {reason: 'paused', address: 0x4000, atInstruction: true,
    pc: 0x8000, sp: 0xff00, ix: 0, iy: 0, a: 0, b: 0, c: 0, d: 0, e: 0, h: 0, l: 0, screenFlash: false,
    screenBytes: new Uint8Array(SPECTRUM_SCREEN_BYTES), ram: new Uint8Array(16), opcode: new Uint8Array(3)}});
  assert.equal(r.adapter.status.state, 'paused');
  r.adapter.pause(false); r.drive(1);
  assert.equal(Object.hasOwn(w.messages.at(-1), 'startupAttribute'), false); r.reply(w, undefined);
  assert.deepEqual(got, []); await r.adapter.stop();
});
test('fake worker: a throwing or re-entrant consumer cannot break the session or repeat the sample', async () => {
  let r, count = 0;
  r = fakeRig(); let w = await r.start({startupAttribute: {onSample() { count++; throw new Error('UI failed'); }}});
  r.run(w, [1], sample(1)); r.run(w, [1, 1]);
  assert.equal(count, 1); assert.equal(r.adapter.status.state, 'running'); await r.adapter.stop();
  r = fakeRig(); w = await r.start({startupAttribute: {onSample: () => { r.adapter.stop(); }}});
  r.run(w, [1], sample(1));
  assert.equal(r.adapter.status.state, 'idle'); assert.equal(w.terminated, true); assert.equal(r.queued.size, 0); assert.equal(r.timers.size, 0);
});

// ---------------------------------------------- adapter + real worker + real core
function realWorkerFactory(log) {
  return () => {
    const inner = new Worker(WORKER_URL);
    const wrapper = {onmessage: null, onerror: null, onmessageerror: null,
      postMessage(message, transfer) { log.push(message); inner.postMessage(message, transfer); },
      terminate() { inner.terminate(); }};
    inner.on('message', data => wrapper.onmessage?.({data}));
    inner.on('error', error => wrapper.onerror?.({message: String(error.message || error)}));
    inner.on('messageerror', () => wrapper.onmessageerror?.());
    return wrapper;
  };
}
async function until(condition) {
  for (let i = 0; i < 4000; i++) { if (condition()) return; await new Promise(resolve => setTimeout(resolve, 5)); }
  throw new Error('Timed out waiting for the real worker.');
}
async function realFrames(r, count) {
  for (let i = 0; i < count; i++) {
    const before = r.adapter.status.frames;
    await until(() => r.queued.size > 0); r.drive(1);
    await until(() => r.adapter.status.frames === before + 1 || r.adapter.status.state === 'error');
    assert.equal(r.adapter.status.state, 'running', r.adapter.status.error);
  }
}
test('adapter with real worker and real core: original 0x46 and edited 0x42 are delivered once, after the painted frame', {timeout: 120000}, async () => {
  for (const attribute of [0x46, 0x42]) {
    const log = [], samples = [];
    const r = rig(realWorkerFactory(log), {});
    try {
      await r.adapter.start({program: sna(attribute), startupAttribute: {owner: 'learn', onSample: s => { samples.push(s); r.events.push('sample'); }}});
      await realFrames(r, 6);
      assert.equal(samples.length, 1);
      assert.deepEqual({...samples[0]}, {owner: 'learn', frames: 3, address: ADDRESS, attribute, bright: true, flash: false, paper: 0, ink: attribute & 7});
      assert.deepEqual(r.events.slice(0, 4), ['frame', 'frame', 'frame', 'sample']);
      const requests = log.filter(m => m.type === 'frame');
      assert.equal(requests.length, 6);
      assert.deepEqual(requests.map(asked), [true, true, true, false, false, false]);
    } finally { await r.adapter.stop(); }
  }
});
test('adapter with real worker: without the option no request is made and no sample appears', {timeout: 120000}, async () => {
  const log = [], r = rig(realWorkerFactory(log), {});
  try {
    await r.adapter.start({program: sna(0x46)});
    await realFrames(r, 4);
    for (const message of log.filter(m => m.type === 'frame')) assert.equal(Object.hasOwn(message, 'startupAttribute'), false);
  } finally { await r.adapter.stop(); }
});
