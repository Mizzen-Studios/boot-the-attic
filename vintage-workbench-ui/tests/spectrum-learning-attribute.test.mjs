// Startup ULA attribute sampler (opt-in, fixed address 0x598F, early completed frames).
// Sections are labelled by evidence kind: "real core" and "real worker" execute the Z80 core and the
// production worker in Node (not browser evidence); "fake worker" tests use deterministic scripted
// replies and prove only the adapter's own bookkeeping.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {Worker} from 'node:worker_threads';
import {createBrowserSpectrumAdapter} from '../src/emulators/browser-spectrum.js';
import {createSpectrumCore, SPECTRUM_STARTUP_ATTRIBUTE_ADDRESS, SPECTRUM_STARTUP_ATTRIBUTE_FRAMES, SPECTRUM_STARTUP_CELL_BASE, SPECTRUM_STARTUP_CELL_COUNT} from '../src/emulators/spectrum-core.mjs';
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
    async loadProgram(program) { worker.postMessage({type: 'load', program, format: 'sna'}); const reply = await next(); assert.equal(reply.type, 'ready'); },
    async load(attribute) { await this.loadProgram(sna(attribute)); },
    key(code, down) { worker.postMessage({type: 'key', code, down}); },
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

// ================================================================================================
// Startup cell mode (the spectrum-cell lesson). It scans all 768 attribute bytes of the running machine for the one lit cell and
// derives its row and column. Nothing below tells the core, worker or adapter which cell to expect: the programs light cells at
// addresses chosen here, and every expected row/column is computed from that address only to check what the runtime reported.
// "real core" and "real worker" run the production Z80 core and Worker in Node (not browser evidence); "fake worker" tests use
// scripted replies and prove only the adapter's own bookkeeping.
// ================================================================================================
const CELL_ADDRESSES = [0x5800, 0x598f, 0x59af, 0x5aff];
// Same shape as `code`, but the cell address is a parameter: delay about 2.3 frames, then light that one cell.
const codeAt = (address, attribute) => Uint8Array.of(0xf3, 0x31, 0x00, 0xff, 0x21, address & 255, address >> 8, 0x01, 0x00, 0x18,
  0x0b, 0x78, 0xb1, 0x20, 0xfb, 0x36, attribute, 0x18, 0xfe);
// Same delay, then two different cells are lit back to back (both are lit when frame 3 completes).
const codeTwo = (a, attributeA, b, attributeB) => Uint8Array.of(0xf3, 0x31, 0x00, 0xff, 0x21, a & 255, a >> 8, 0x01, 0x00, 0x18,
  0x0b, 0x78, 0xb1, 0x20, 0xfb, 0x36, attributeA, 0x21, b & 255, b >> 8, 0x36, attributeB, 0x18, 0xfe);
const snaAt = (address, attribute = 0x46) => makeSpectrumSNA(codeAt(address, attribute));
const cellFieldsOf = address => ({row: (address - 0x5800) >> 5, column: (address - 0x5800) & 31});
const cellSample = (frames, address, attribute = 0x46) => ({frames, address, attribute, ...cellFieldsOf(address)});
const cellAsked = message => message.startupCell === true;
const NO_CELL = {cells: 0, address: null, attribute: null, row: null, column: null};

test('constants: the cell scan covers the whole 32 x 24 attribute map', () => {
  assert.equal(SPECTRUM_STARTUP_CELL_BASE, 0x5800);
  assert.equal(SPECTRUM_STARTUP_CELL_COUNT, 768);
  assert.equal(SPECTRUM_STARTUP_CELL_COUNT, 32 * 24);
});

// ---------------------------------------------------------------- real core
test('real core: readStartupCell scans every attribute byte, waits through the dark start, then reports the one lit cell and its row/column', () => {
  for (const address of CELL_ADDRESSES) {
    const core = createSpectrumCore(snaAt(address), {format: 'sna'});
    for (const frames of [1, 2]) {
      core.frame(1);
      assert.deepEqual(core.readStartupCell(), {frames, ...NO_CELL});
    }
    core.frame(1);
    assert.deepEqual(core.readStartupCell(), {frames: 3, cells: 1, address, attribute: 0x46, ...cellFieldsOf(address)});
    assert.equal(core.inspect().memory[address], 0x46);
    core.dispose();
    assert.throws(() => core.readStartupCell(), /disposed/);
  }
  // Corner cells map to the first and last row and column.
  assert.deepEqual(cellFieldsOf(0x5800), {row: 0, column: 0});
  assert.deepEqual(cellFieldsOf(0x5aff), {row: 23, column: 31});
});
test('real core: a lit cell away from 0x598F is invisible to the fixed-address read but found by the scan', () => {
  const core = createSpectrumCore(snaAt(0x59af), {format: 'sna'});
  core.frame(3);
  assert.equal(core.readStartupAttribute().attribute, 0);
  assert.deepEqual(core.readStartupCell(), {frames: 3, cells: 1, address: 0x59af, attribute: 0x46, row: 13, column: 15});
  core.dispose();
});
test('real core: two lit cells are counted but never reported as one, and the scan is side-effect free', () => {
  const core = createSpectrumCore(makeSpectrumSNA(codeTwo(0x598f, 0x46, 0x59af, 0x42)), {format: 'sna'});
  core.frame(3);
  const before = core.inspect();
  assert.deepEqual(core.readStartupCell(), {frames: 3, ...NO_CELL, cells: 2});
  core.readStartupCell();
  const after = core.inspect();
  assert.equal(after.frames, before.frames); assert.equal(after.totalTstates, before.totalTstates);
  assert.equal(after.tstates, before.tstates); assert.deepEqual(after.state, before.state);
  assert.equal(Buffer.compare(Buffer.from(after.memory), Buffer.from(before.memory)), 0);
  assert.equal(Object.hasOwn(core.frame(1), 'startupCell'), false);
  core.dispose();
});
test('real core: any non-zero attribute counts as lit, including a non-bright byte (the caller decides what is acceptable)', () => {
  const core = createSpectrumCore(snaAt(0x5a00, 0x06), {format: 'sna'});
  core.frame(3);
  assert.deepEqual(core.readStartupCell(), {frames: 3, cells: 1, address: 0x5a00, attribute: 0x06, row: 16, column: 0});
  core.dispose();
});

// -------------------------------------------------------------- real worker
test('real worker: cell sampling is opt-in and a frame that was not asked for ends the witness for good', {timeout: 120000}, async () => {
  const w = realWorker();
  try {
    await w.loadProgram(snaAt(0x59af));
    const first = await w.frame(1, false);
    assert.equal(first.frames, 1); assert.equal(Object.hasOwn(first, 'startupCell'), false);
    for (let frames = 2; frames <= 4; frames++) {
      const reply = await w.frame(1, false, {startupCell: true});
      assert.equal(reply.frames, frames); assert.equal(Object.hasOwn(reply, 'startupCell'), false, `frame ${frames}`);
    }
    // `startupCell` must be exactly true to opt in.
    await w.loadProgram(snaAt(0x59af));
    for (let frames = 1; frames <= 4; frames++) assert.equal(Object.hasOwn(await w.frame(1, false, {startupCell: 1}), 'startupCell'), false);
  } finally { await w.close(); }
});
test('real worker: the scan reports the lit cell at runtime for any address, once, from frame 3', {timeout: 120000}, async () => {
  const w = realWorker();
  try {
    for (const address of CELL_ADDRESSES) {
      await w.loadProgram(snaAt(address));
      for (const frames of [1, 2]) {
        const dark = await w.frame(1, false, {startupCell: true});
        assert.equal(dark.frames, frames); assert.ok(dark.rgba instanceof Uint8ClampedArray);
        assert.equal(Object.hasOwn(dark, 'startupCell'), false);
      }
      const lit = await w.frame(1, false, {startupCell: true});
      assert.deepEqual(lit.startupCell, cellSample(3, address));
      assert.equal(lit.startupCell.attribute & 0x40, 0x40);
      // The first lit frame decides: no later frame is sampled again.
      for (let frames = 4; frames <= 5; frames++) assert.equal(Object.hasOwn(await w.frame(1, false, {startupCell: true}), 'startupCell'), false);
    }
  } finally { await w.close(); }
});
test('real worker: a batch of several frames, a debugger stop and a restart each behave as an unmeasured or fresh witness', {timeout: 120000}, async () => {
  const w = realWorker();
  try {
    // A request that spans three frames cannot stand in for single completed frames.
    await w.loadProgram(snaAt(0x598f));
    const batch = await w.frame(3, false, {startupCell: true});
    assert.equal(batch.frames, 3); assert.equal(Object.hasOwn(batch, 'startupCell'), false);
    assert.equal(Object.hasOwn(await w.frame(1, false, {startupCell: true}), 'startupCell'), false);
    // A debugger stop is never sampled and ends the witness.
    await w.loadProgram(snaAt(0x598f));
    const stop = await w.frame(1, false, {startupCell: true, breakpoints: [0x8000]});
    assert.equal(stop.debug.reason, 'breakpoint'); assert.equal(Object.hasOwn(stop, 'startupCell'), false);
    for (let i = 0; i < 4; i++) assert.equal(Object.hasOwn(await w.frame(1, false, {startupCell: true}), 'startupCell'), false);
    // A new load is a new core and a new witness.
    await w.loadProgram(snaAt(0x598f));
    for (let frames = 1; frames <= 2; frames++) assert.equal(Object.hasOwn(await w.frame(1, false, {startupCell: true}), 'startupCell'), false);
    assert.deepEqual((await w.frame(1, false, {startupCell: true})).startupCell, cellSample(3, 0x598f));
  } finally { await w.close(); }
});
test('real worker: a key press before the cell is lit ends the witness, so a cell the program may have moved is never reported', {timeout: 120000}, async () => {
  const w = realWorker();
  try {
    await w.loadProgram(snaAt(0x598f));
    assert.equal(Object.hasOwn(await w.frame(1, false, {startupCell: true}), 'startupCell'), false);
    w.key('ArrowRight', true);
    for (let frames = 2; frames <= 4; frames++) {
      const reply = await w.frame(1, false, {startupCell: true});
      assert.equal(reply.frames, frames); assert.equal(Object.hasOwn(reply, 'startupCell'), false, `frame ${frames}`);
    }
    // Releasing a key does not itself end the witness.
    await w.loadProgram(snaAt(0x598f));
    w.key('ArrowRight', false);
    for (let frames = 1; frames <= 2; frames++) await w.frame(1, false, {startupCell: true});
    assert.deepEqual((await w.frame(1, false, {startupCell: true})).startupCell, cellSample(3, 0x598f));
  } finally { await w.close(); }
});
test('real worker: two lit cells, a non-bright cell or no cell at all are never reported as a lit cell', {timeout: 120000}, async () => {
  const w = realWorker();
  try {
    for (const program of [makeSpectrumSNA(codeTwo(0x598f, 0x46, 0x59af, 0x42)), snaAt(0x598f, 0x06)]) {
      await w.loadProgram(program);
      for (let frames = 1; frames <= 5; frames++) assert.equal(Object.hasOwn(await w.frame(1, false, {startupCell: true}), 'startupCell'), false);
    }
    // Nothing is ever lit (the program writes zero): the window runs out with no sample and no invented cell.
    await w.loadProgram(snaAt(0x598f, 0x00));
    for (let frames = 1; frames <= 61; frames++) {
      const reply = await w.frame(1, false, {startupCell: true});
      assert.equal(reply.frames, frames); assert.equal(Object.hasOwn(reply, 'startupCell'), false, `frame ${frames}`);
    }
  } finally { await w.close(); }
});

// ------------------------------------------------------------------ adapter
function replyCell(worker, startupCell) {
  const request = worker.messages.findLast(m => m.type === 'frame'); assert.ok(request);
  worker.total += request.count;
  worker.emit({type: 'frame', id: request.id, frames: worker.total, rgba: new Uint8ClampedArray(320 * 240 * 4),
    ...(startupCell === undefined ? {} : {startupCell})});
  return request;
}
test('fake worker: an opted-in cell owner is asked one frame at a time, waits through dark frames and receives one derived, frozen sample after paint', async () => {
  const samples = [], r = fakeRig();
  const w = await r.start({startupCell: {owner: 'cell-run', onSample: s => { samples.push(s); r.events.push('sample'); }}});
  r.drive(1);
  assert.deepEqual({asked: cellAsked(w.messages.at(-1)), count: w.messages.at(-1).count, attribute: Object.hasOwn(w.messages.at(-1), 'startupAttribute')}, {asked: true, count: 1, attribute: false});
  replyCell(w);                                                    // frame 1: dark, nothing sent
  // Three frames of wall time are due, but the request still spans exactly one frame; the rest of the debt is kept.
  r.drive(3);
  assert.deepEqual({asked: cellAsked(w.messages.at(-1)), count: w.messages.at(-1).count}, {asked: true, count: 1});
  replyCell(w);                                                    // frame 2: dark
  assert.deepEqual(samples, []);
  r.drive(1); assert.equal(cellAsked(w.messages.at(-1)), true); assert.equal(w.messages.at(-1).count, 1);
  replyCell(w, cellSample(3, 0x59af));                             // frame 3: the lit cell
  assert.equal(samples.length, 1); assert.equal(Object.isFrozen(samples[0]), true);
  assert.deepEqual({...samples[0]}, {owner: 'cell-run', frames: 3, address: 0x59af, attribute: 0x46, row: 13, column: 15, bright: true, flash: false, paper: 0, ink: 6});
  assert.deepEqual(r.events, ['frame', 'frame', 'frame', 'sample']);   // painted before delivery
  for (let i = 0; i < 3; i++) { r.drive(1); assert.equal(Object.hasOwn(w.messages.at(-1), 'startupCell'), false); replyCell(w); }
  assert.equal(samples.length, 1);
  assert.ok(r.timers.size <= 1);                                   // only the existing frame watchdog
  assert.equal(r.adapter.status.state, 'running');
  await r.adapter.stop();
});
test('fake worker: the delivered row and column come from the reported address, whatever cell that is', async () => {
  for (const [address, attribute] of [[0x5800, 0x47], [0x598f, 0x46], [0x59af, 0x42], [0x5aff, 0xc5]]) {
    const samples = [], r = fakeRig(); const w = await r.start({startupCell: {onSample: s => samples.push(s)}});
    r.drive(1); replyCell(w, cellSample(1, address, attribute));
    assert.equal(samples.length, 1); assert.equal(samples[0].owner, undefined);
    assert.deepEqual({...samples[0]}, {owner: undefined, frames: 1, address, attribute, ...cellFieldsOf(address), bright: true, flash: (attribute & 0x80) !== 0, paper: (attribute >> 3) & 7, ink: attribute & 7});
    await r.adapter.stop();
  }
});
test('fake worker: the cell window is 60 completed frames, asked in turn; frame 60 may deliver and nothing is asked or accepted after it', async () => {
  let r = fakeRig(), got = [], w = await r.start({startupCell: {onSample: s => got.push(s)}});
  for (let i = 1; i <= 59; i++) { r.drive(1); assert.equal(cellAsked(w.messages.at(-1)), true, `frame ${i}`); replyCell(w); }
  r.drive(1); assert.equal(cellAsked(w.messages.at(-1)), true); replyCell(w, cellSample(60, 0x598f));
  assert.equal(got.length, 1); assert.equal(got[0].frames, 60);
  await r.adapter.stop();
  // Reaching 60 without a sample ends requests, and a sample for frame 61 is unexpected.
  r = fakeRig(); got = []; w = await r.start({startupCell: {onSample: s => got.push(s)}});
  for (let i = 1; i <= 60; i++) { r.drive(1); replyCell(w); }
  assert.equal(r.adapter.status.frames, 60);
  r.drive(1); assert.equal(Object.hasOwn(w.messages.at(-1), 'startupCell'), false);
  replyCell(w, cellSample(61, 0x598f));
  assert.equal(r.adapter.status.state, 'error'); assert.deepEqual(got, []);
});
test('fake worker: malformed cell samples fail closed and are never delivered', async () => {
  const good = cellSample(1, 0x598f);
  const bad = [{...good, row: 13}, {...good, column: 14}, {...good, row: undefined}, {...good, column: undefined},
    {...good, address: 0x57ff, row: -1, column: 31}, {...good, address: 0x5b00, row: 24, column: 0},
    {...good, address: '0x598f'}, {...good, address: 0x598f + 0.5}, cellSample(1, 0x598f, 0x06), cellSample(1, 0x598f, 0),
    {...good, attribute: 256}, {...good, attribute: 70.5}, {...good, frames: 2}, {...good, frames: 0},
    {frames: 1, address: 0x598f, attribute: 0x46}, {address: 0x598f}, null, 'cell'];
  for (const value of bad) {
    const got = [], r = fakeRig(); const w = await r.start({startupCell: {onSample: s => got.push(s)}});
    r.drive(1); replyCell(w, value);
    assert.equal(r.adapter.status.state, 'error', JSON.stringify(value)); assert.equal(w.terminated, true); assert.deepEqual(got, []);
  }
});
test('fake worker: attribute and cell samples are never accepted for each other, nor together, nor unasked', async () => {
  const send = (worker, fields) => {
    const request = worker.messages.findLast(m => m.type === 'frame');
    worker.total += request.count;
    worker.emit({type: 'frame', id: request.id, frames: worker.total, rgba: new Uint8ClampedArray(320 * 240 * 4), ...fields});
  };
  const cases = [
    [{startupCell: {onSample() {}}}, {startupAttribute: sample(1)}],
    [{startupAttribute: {onSample() {}}}, {startupCell: cellSample(1, 0x598f)}],
    [{startupCell: {onSample() {}}}, {startupCell: cellSample(1, 0x598f), startupAttribute: sample(1)}],
    [{}, {startupCell: cellSample(1, 0x598f)}],
  ];
  for (const [options, fields] of cases) {
    const r = fakeRig(); const w = await r.start(options);
    r.drive(1); send(w, fields);
    assert.equal(r.adapter.status.state, 'error', JSON.stringify(fields)); assert.equal(w.terminated, true);
  }
  // Without the option nothing is asked and the request is unchanged.
  const r = fakeRig(); const w = await r.start({});
  r.drive(1); assert.deepEqual(w.messages.at(-1), {type: 'frame', id: w.messages.at(-1).id, count: 1, breakpoints: [], address: 0x4000});
  await r.adapter.stop();
});
test('fake worker: cell option validation rejects before any worker exists, and both options cannot be combined', async () => {
  for (const startupCell of [null, {}, {onSample: 1}, 'x', {onSample() {}, owner: 3}, {onSample() {}, owner: 'x'.repeat(121)}]) {
    const r = fakeRig();
    await assert.rejects(r.adapter.start({program: sna(0x46), startupCell}), /startup cell/);
    assert.equal(r.workers.length, 0); assert.equal(r.adapter.status.state, 'error');
  }
  const r = fakeRig();
  await assert.rejects(r.adapter.start({program: sna(0x46), startupCell: {onSample() {}}, startupAttribute: {onSample() {}}}), /startup attribute and startup cell/);
  assert.equal(r.workers.length, 0); assert.equal(r.adapter.status.state, 'error');
});
test('fake worker: stale owners and epochs are ignored; a gap in the window (debugger configuration) or a debugger command ends the cell witness', async () => {
  const a = [], b = [], r = fakeRig();
  const wa = await r.start({startupCell: {owner: 'A', onSample: s => a.push(s)}});
  r.drive(1); const staleA = wa.onmessage, requestA = wa.messages.at(-1);
  const wb = await r.start({startupCell: {owner: 'B', onSample: s => b.push(s)}});
  assert.equal(wa.terminated, true);
  staleA({data: {type: 'frame', id: requestA.id, frames: 1, rgba: new Uint8ClampedArray(320 * 240 * 4), startupCell: cellSample(1, 0x598f)}});
  assert.deepEqual([a.length, b.length, r.adapter.status.frames, r.adapter.status.state], [0, 0, 0, 'running']);
  r.drive(1); replyCell(wb, cellSample(1, 0x59af));
  assert.deepEqual(a, []); assert.equal(b.length, 1); assert.equal(b[0].owner, 'B'); assert.equal(b[0].row, 13);
  await r.adapter.stop();
  // A breakpoint configured for even one frame breaks the contiguous window: later frames are not asked and nothing is delivered.
  let got = [], r2 = fakeRig(), w = await r2.start({startupCell: {onSample: s => got.push(s)}});
  r2.drive(1); replyCell(w);
  assert.equal(r2.adapter.setDebugBreakpoints([0x8000]), true);
  r2.drive(1); assert.equal(Object.hasOwn(w.messages.at(-1), 'startupCell'), false); replyCell(w);
  assert.equal(r2.adapter.setDebugBreakpoints([]), true);
  r2.drive(1); assert.equal(Object.hasOwn(w.messages.at(-1), 'startupCell'), false); replyCell(w);
  assert.deepEqual(got, []); await r2.adapter.stop();
  // A completed debugger command ends it too.
  got = []; r2 = fakeRig(); w = await r2.start({startupCell: {onSample: s => got.push(s)}});
  r2.drive(1); replyCell(w); r2.adapter.pause(true);
  assert.equal(r2.adapter.debugCommand('inspect', 0x4000), true);
  const command = w.messages.findLast(m => m.type === 'debug'); assert.ok(command);
  w.emit({type: 'debug', id: command.id, frames: 1, rgba: null, debug: {reason: 'paused', address: 0x4000, atInstruction: true,
    pc: 0x8000, sp: 0xff00, ix: 0, iy: 0, a: 0, b: 0, c: 0, d: 0, e: 0, h: 0, l: 0, screenFlash: false,
    screenBytes: new Uint8Array(SPECTRUM_SCREEN_BYTES), ram: new Uint8Array(16), opcode: new Uint8Array(3)}});
  r2.adapter.pause(false); r2.drive(1);
  assert.equal(Object.hasOwn(w.messages.at(-1), 'startupCell'), false); replyCell(w);
  assert.deepEqual(got, []); await r2.adapter.stop();
});
test('fake worker: a throwing or re-entrant cell consumer cannot break the session or repeat the sample', async () => {
  let count = 0, r = fakeRig(), w = await r.start({startupCell: {onSample() { count++; throw new Error('UI failed'); }}});
  r.drive(1); replyCell(w, cellSample(1, 0x598f)); r.drive(1); replyCell(w); r.drive(1); replyCell(w);
  assert.equal(count, 1); assert.equal(r.adapter.status.state, 'running'); await r.adapter.stop();
  r = fakeRig(); w = await r.start({startupCell: {onSample: () => { r.adapter.stop(); }}});
  r.drive(1); replyCell(w, cellSample(1, 0x598f));
  assert.equal(r.adapter.status.state, 'idle'); assert.equal(w.terminated, true); assert.equal(r.queued.size, 0); assert.equal(r.timers.size, 0);
});

// ---------------------------------------------- adapter + real worker + real core
test('adapter with real worker and real core: the lit cell is found by scanning at any address, once, after the painted frame', {timeout: 120000}, async () => {
  for (const address of CELL_ADDRESSES) {
    const log = [], samples = [];
    const r = rig(realWorkerFactory(log), {});
    try {
      await r.adapter.start({program: snaAt(address), startupCell: {owner: 'learn-cell', onSample: s => { samples.push(s); r.events.push('sample'); }}});
      await realFrames(r, 6);
      assert.equal(samples.length, 1);
      assert.deepEqual({...samples[0]}, {owner: 'learn-cell', frames: 3, address, attribute: 0x46, ...cellFieldsOf(address), bright: true, flash: false, paper: 0, ink: 6});
      assert.deepEqual(r.events.slice(0, 4), ['frame', 'frame', 'frame', 'sample']);
      const requests = log.filter(m => m.type === 'frame');
      assert.equal(requests.length, 6);
      assert.deepEqual(requests.map(cellAsked), [true, true, true, false, false, false]);
      assert.ok(requests.every(m => m.count === 1 && !Object.hasOwn(m, 'startupAttribute')));
    } finally { await r.adapter.stop(); }
  }
});
test('adapter with real worker and real core: a key pressed before the cell is lit leaves the run unmeasured', {timeout: 120000}, async () => {
  const log = [], samples = [];
  const r = rig(realWorkerFactory(log), {});
  try {
    await r.adapter.start({program: snaAt(0x598f), startupCell: {owner: 'learn-cell', onSample: s => samples.push(s)}});
    await realFrames(r, 1);
    assert.equal(r.adapter.key('ArrowRight', true), true);
    await realFrames(r, 5);
    assert.deepEqual(samples, []);
    assert.equal(r.adapter.status.state, 'running');
  } finally { await r.adapter.stop(); }
});
test('adapter with real worker: without the option no cell is asked for and none appears', {timeout: 120000}, async () => {
  const log = [], r = rig(realWorkerFactory(log), {});
  try {
    await r.adapter.start({program: snaAt(0x598f)});
    await realFrames(r, 4);
    for (const message of log.filter(m => m.type === 'frame')) assert.equal(Object.hasOwn(message, 'startupCell'), false);
  } finally { await r.adapter.stop(); }
});
