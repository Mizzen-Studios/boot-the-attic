import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {createBrowserNesAdapter, validateNesROM} from '../src/emulators/browser-nes.js';
import {NES_KEYS, NES_FRAMERATE, NES_MAX_ROM_BYTES} from '../src/emulators/nes-format.mjs';
import {nesFrameToRGBA} from '../src/emulators/nes-core.mjs';
import Controller from '../src/vendor/jsnes/src/controller.js';

// Header-only fixtures below test transport/lifecycle, not CPU execution.
function fixture(prg = 2, chr = 1) {
  const bytes = new Uint8Array(16 + prg * 16384 + chr * 8192);
  bytes.set([0x4e, 0x45, 0x53, 0x1a, prg, chr]); return bytes;
}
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
        this.emit({type: 'frame', id: msg.id, frames: this.total, rgba: new Uint8ClampedArray(256 * 240 * 4)});
      },
    }; workers.push(worker); return worker;
  };
  const adapter = createBrowserNesAdapter({
    workerFactory, requestFrame: cb => { queued.set(++next, cb); return next; },
    cancelFrame: id => queued.delete(id), setTimer: (cb, ms) => { timers.set(++next, {cb, ms}); return next; },
    clearTimer: id => timers.delete(id),
    createCanvas: () => ({getContext: () => ({createImageData: () => ({data: new Uint8ClampedArray(256 * 240 * 4)}), putImageData(image) { pixels = image.data.slice(); }})}),
    onFrame: () => { frames++; }, onStatus: s => statuses.push(s), onOutput: text => outputs.push(text),
    ...options,
  });
  return {adapter, workers, queued, timers, statuses, outputs, get pixels() { return pixels; }, get frameCalls() { return frames; },
    async start(program = fixture()) { const p = adapter.start({program}); workers.at(-1).ready(); await p; },
    step(time = 0) { const [id, cb] = queued.entries().next().value; queued.delete(id); cb(time); },
    timeout() { const [id, value] = timers.entries().next().value; timers.delete(id); value.cb(); },
  };
}

test('strict iNES NROM sizes, mirroring and CHR ROM/RAM are accepted', () => {
  for (const prg of [1, 2]) for (const chr of [0, 1]) {
    const bytes = fixture(prg, chr); assert.equal(validateNesROM(bytes), bytes);
    bytes[6] = 1; bytes[8] = 1; assert.equal(validateNesROM(bytes), bytes);
  }
});
test('non-cartridges, truncation, trailing bytes and unsupported headers fail explicitly', () => {
  assert.throws(() => validateNesROM(new ArrayBuffer(16)), /Uint8Array/);
  assert.throws(() => validateNesROM(new Uint8Array(15)), /complete/);
  assert.throws(() => validateNesROM(new Uint8Array(16)), /signature/);
  assert.throws(() => validateNesROM(fixture().slice(0, -1)), /length/);
  assert.throws(() => validateNesROM(new Uint8Array(NES_MAX_ROM_BYTES + 1)), /768 KiB/);
  const trailing = new Uint8Array(fixture(1).length + 1); trailing.set(fixture(1));
  assert.throws(() => validateNesROM(trailing), /length/);
  for (const [offset, value, pattern] of [[4, 0, /PRG/], [4, 3, /PRG/], [5, 2, /CHR/],
    [6, 0x50, /mapper 5/], [7, 0x10, /mapper 16/], [7, 0x08, /NES 2.0/], [7, 1, /VS/], [7, 4, /iNES/],
    [6, 2, /Battery/], [6, 4, /trainer/], [6, 8, /Four-screen/], [8, 2, /PRG RAM/], [9, 1, /NTSC/],
    [10, 2, /NTSC/], [15, 1, /Reserved/]]) {
    const bytes = fixture(); bytes[offset] = value; assert.throws(() => validateNesROM(bytes), pattern);
  }
});
test('palette conversion uses real packed BGR order and fully opaque pixels', () => {
  const buffer = new Uint32Array(256 * 240); buffer[0] = 0x123456; buffer[1] = 0xb40000;
  const rgba = nesFrameToRGBA(buffer);
  assert.deepEqual([...rgba.slice(0, 8)], [0x56, 0x34, 0x12, 255, 0, 0, 0xb4, 255]);
  assert.equal(rgba.at(-1), 255); assert.throws(() => nesFrameToRGBA(new Uint32Array(8)), /buffer/);
});
test('physical key map matches the pinned real JSNES controller', () => {
  for (const [code, key] of Object.entries({ArrowUp: 'UP', ArrowDown: 'DOWN', ArrowLeft: 'LEFT', ArrowRight: 'RIGHT', KeyZ: 'A', KeyX: 'B', Enter: 'START', ShiftRight: 'SELECT'})) assert.equal(NES_KEYS[code], Controller['BUTTON_' + key]);
});
test('frames, status snapshots, all keys, deduplication, release and repeated cleanup', async () => {
  const h = harness(); await h.start(); const w = h.workers[0]; h.step(); w.frame();
  assert.equal(h.adapter.status.frames, 1); assert.equal(h.frameCalls, 1); assert.equal(h.pixels.length, 245760);
  const snapshot = h.adapter.status; snapshot.frames = -1; assert.equal(h.adapter.status.frames, 1);
  for (const code of Object.keys(NES_KEYS)) {
    assert.equal(h.adapter.key(code, true), true); assert.equal(h.adapter.key(code, true), true);
    assert.equal(h.adapter.key(code, false), true);
  }
  assert.equal(w.messages.filter(m => m.type === 'key').length, 16);
  assert.equal(h.adapter.key('KeyQ', true), false); assert.equal(h.adapter.key('ShiftLeft', true), false);
  assert.throws(() => h.adapter.key('KeyZ', 1), TypeError); assert.throws(() => h.adapter.pause('false'), TypeError);
  h.adapter.releaseKeys(); assert.equal(w.messages.at(-1).type, 'release');
  await h.adapter.stop(); await h.adapter.dispose();
  assert.equal(w.terminated, true); assert.equal(h.queued.size, 0); assert.equal(h.timers.size, 0); assert.equal(h.adapter.status.state, 'idle');
});
test('frame batches are bounded, one is in flight, and high-refresh RAF does not speed the NES up', async () => {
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
test('fake-worker transport only: a supported mapper 0 session paints one in-flight frame completed after pause, schedules nothing, then resumes one frame', async () => {
  const h = harness(); const starting = h.adapter.start({program: fixture()}); const w = h.workers[0];
  w.emit({type: 'ready', playStateSupported: true}); await starting;
  assert.equal(h.adapter.status.playStateSupported, true);
  h.step(0); assert.equal(w.messages.filter(m => m.type === 'frame').length, 1);
  h.adapter.pause(true); assert.equal(h.queued.size, 0);
  w.frame();
  assert.equal(h.frameCalls, 1); assert.equal(h.pixels.length, 245760); assert.equal(h.adapter.status.frames, 1);
  assert.equal(h.adapter.status.state, 'paused'); assert.equal(h.adapter.status.muted, true);
  assert.equal(h.queued.size, 0); assert.equal(h.timers.size, 0); assert.equal(w.messages.filter(m => m.type === 'frame').length, 1);
  h.adapter.pause(false); h.step(999999);
  assert.equal(w.messages.filter(m => m.type === 'frame').length, 2); assert.equal(w.messages.at(-1).count, 1); w.frame();
  assert.equal(h.frameCalls, 2); assert.equal(h.adapter.status.frames, 2); await h.adapter.stop();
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
    {type: 'frame', id: 999, frames: 1, rgba: new Uint8ClampedArray(245760)},
    {type: 'frame', id: 1, frames: 1, rgba: new Uint8ClampedArray(4)},
    {type: 'frame', id: 1, frames: 10, rgba: new Uint8ClampedArray(245760)}]) {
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
test('teardown failures in terminate or audio dispose cannot strand a pending start or leave state stuck', async () => {
  let disposed = 0;
  const audio = {setVolume() {}, resume: async () => {}, silence() {}, play() {}, dispose() { disposed++; throw new Error('audio close failed'); }};
  const h = harness({audioFactory: () => audio});
  await h.start(); assert.equal(await h.adapter.setMuted(false), true);
  h.workers[0].terminate = () => { throw new Error('terminate failed'); };
  await h.adapter.stop(); assert.equal(disposed, 1); assert.equal(h.adapter.status.state, 'idle');
  const pending = harness(); const starting = pending.adapter.start({program: fixture()});
  pending.workers[0].terminate = () => { throw new Error('terminate failed'); };
  await pending.adapter.stop(); await starting; assert.equal(pending.adapter.status.state, 'idle');
});
test('vendored upstream bytes match the exact per-file provenance manifest and need no runtime packages', async () => {
  const base = new URL('../src/vendor/jsnes/', import.meta.url); const manifest = JSON.parse(await readFile(new URL('provenance.json', base), 'utf8'));
  assert.equal(manifest.version, '2.1.0'); assert.equal(manifest.license, 'Apache-2.0'); assert.deepEqual(manifest.runtimeDependencies, []);
  for (const [name, sha256] of Object.entries(manifest.files)) assert.equal(createHash('sha256').update(await readFile(new URL(name, base))).digest('hex'), sha256, name);
  assert.equal(JSON.parse(await readFile(new URL('package.json', base), 'utf8')).dependencies, undefined);
});
