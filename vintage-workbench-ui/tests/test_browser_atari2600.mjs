import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {createBrowserAtari2600Adapter, validateAtari2600ROM} from '../src/emulators/browser-atari2600.js';
import {ATARI2600_KEYS, ATARI2600_FRAMERATE} from '../src/emulators/atari2600-format.mjs';

// Header-only fixtures below test transport/lifecycle, not CPU execution.
function fixture() {
  const bytes=new Uint8Array(4096); bytes.set([0,240,0,240,0,240],4090); return bytes;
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
        this.emit({type: 'frame', id: msg.id, frames: this.total, rgba: new Uint8ClampedArray(160 * 192 * 4)});
      },
    }; workers.push(worker); return worker;
  };
  const adapter = createBrowserAtari2600Adapter({
    workerFactory, requestFrame: cb => { queued.set(++next, cb); return next; },
    cancelFrame: id => queued.delete(id), setTimer: (cb, ms) => { timers.set(++next, {cb, ms}); return next; },
    clearTimer: id => timers.delete(id),
    createCanvas: () => ({getContext: () => ({createImageData: () => ({data: new Uint8ClampedArray(160 * 192 * 4)}), putImageData(image) { pixels = image.data.slice(); }})}),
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
  assert.equal(h.adapter.status.frames, 1); assert.equal(h.frameCalls, 1); assert.equal(h.pixels.length, 122880);
  const snapshot = h.adapter.status; snapshot.frames = -1; assert.equal(h.adapter.status.frames, 1);
  for (const code of Object.keys(ATARI2600_KEYS)) {
    assert.equal(h.adapter.key(code, true), true); assert.equal(h.adapter.key(code, true), true);
    assert.equal(h.adapter.key(code, false), true);
  }
  assert.equal(w.messages.filter(m => m.type === 'key').length, 14);
  assert.equal(h.adapter.key('KeyQ', true), false); assert.equal(h.adapter.key('ShiftLeft', true), false);
  assert.throws(() => h.adapter.key('Space', 1), TypeError); assert.throws(() => h.adapter.pause('false'), TypeError);
  h.adapter.releaseKeys(); assert.equal(w.messages.at(-1).type, 'release');
  await h.adapter.stop(); await h.adapter.dispose();
  assert.equal(w.terminated, true); assert.equal(h.queued.size, 0); assert.equal(h.timers.size, 0); assert.equal(h.adapter.status.state, 'idle');
});
test('frame batches are bounded, one is in flight, and high-refresh RAF does not speed the Atari 2600 up', async () => {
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
    {type: 'frame', id: 999, frames: 1, rgba: new Uint8ClampedArray(122880)},
    {type: 'frame', id: 1, frames: 1, rgba: new Uint8ClampedArray(4)},
    {type: 'frame', id: 1, frames: 10, rgba: new Uint8ClampedArray(122880)}]) {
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

test('unbanked sizes, cartridge reset mirrors and byte types are bounded before worker allocation', () => {
  const good=fixture(); assert.equal(validateAtari2600ROM(good),good);
  for(const n of [0,4095,4097,8192]) assert.throws(()=>validateAtari2600ROM(new Uint8Array(n)),/2 or 4 KiB/);
  assert.throws(()=>validateAtari2600ROM(new ArrayBuffer(4096)),/Uint8Array/);
  const bad=fixture();bad[4093]=0x80;assert.throws(()=>validateAtari2600ROM(bad),/vectors/);
  for(const offset of [4090,4094]) { const ignored=fixture();ignored[offset+1]=0x80;assert.equal(validateAtari2600ROM(ignored),ignored,'6507 has no external IRQ/NMI'); }
  for(const high of [0x10,0x30,0x50,0x70,0x90,0xb0,0xd0,0xf0]) {const mirrored=fixture();mirrored[4093]=high;assert.equal(validateAtari2600ROM(mirrored),mirrored);}
});
test('every vendored file matches pinned upstream bytes, licensing and no-ROM declaration', async () => {
  const base=new URL('../src/vendor/6502ts/',import.meta.url);
  const m=JSON.parse(await readFile(new URL('provenance.json',base),'utf8'));
  assert.equal(m.commit,'9c59f7d01e316a290480dd432a41cbab4e0238a9');
  assert.equal(m.license,'MIT'); assert.equal(m.includedCommercialROMs,false);
  for(const entry of m.files) {
    const bytes = await readFile(new URL(entry.path,base));
    assert.equal(createHash('sha256').update(bytes).digest('hex'), entry.sha256, entry.path);
    assert.equal(createHash('sha1').update(`blob ${bytes.length}\0`).update(bytes).digest('hex'), entry.gitBlob, entry.path);
    assert.doesNotMatch(entry.path, /(?:^|\/)(?:aux|assets|frontend|web|cli)(?:\/)|Cartridge(?:CDF|DPC|Supercharger|Factory|Detector)/);
  }
});

test('explicit banked selection reaches Worker and status, while ambiguous imports allocate nothing',async()=>{
  const h=harness(),program=new Uint8Array(8192);program.set(fixture());program.set(fixture(),4096);
  await assert.rejects(h.adapter.start({program}),/Select F8/);assert.equal(h.workers.length,0);
  const starting=h.adapter.start({program,board:'f8',filename:'BANKED.A26'}),worker=h.workers[0];
  assert.equal(worker.messages[0].board,'f8');assert.equal(worker.messages[0].program.length,8192);
  assert.notEqual(worker.messages[0].program,program,'transport owns a copy');
  worker.ready();await starting;assert.equal(h.adapter.status.board,'f8');assert.match(h.outputs[0],/F8, 8192 bytes/);
  h.step();worker.frame();h.adapter.pause();h.adapter.pause(false);h.step();worker.frame();
  assert.equal(h.adapter.status.frames,2);await h.adapter.stop();
  await h.start();assert.equal(h.adapter.status.board,'4k');await h.adapter.stop();
});

test('mock Worker banked F8 capability handshake exposes advanced debug controls only for the complete boolean set',async()=>{
  const full={debugSupported:true,debugBankSupported:true,debugBankedCallsSupported:true,debugOverSupported:true,debugOutSupported:true};
  const program=new Uint8Array(8192);program.set(fixture());program.set(fixture(),4096);
  const startF8=async(flags)=>{
    const h=harness(),p=h.adapter.start({program,board:'f8',filename:'BANKED.A26'});
    h.workers[0].emit({type:'ready',...flags});await p;return h;
  };
  const complete=await startF8(full);
  assert.equal(complete.adapter.status.board,'f8');assert.equal(complete.adapter.status.debugSupported,true);
  assert.equal(complete.adapter.status.debugAdvancedSupported,true);
  assert.equal(complete.adapter.status.debugOverSupported,true);
  assert.equal(complete.adapter.status.debugOutSupported,true);
  await complete.adapter.stop();
  for(const omitted of ['debugOverSupported','debugOutSupported','debugBankedCallsSupported']){
    const flags={...full};delete flags[omitted];
    const limited=await startF8(flags);
    const s=limited.adapter.status;
    assert.equal(s.debugSupported,true,`missing ${omitted} keeps debugSupported`);
    assert.equal(s.debugAdvancedSupported,undefined,`missing ${omitted} leaves advanced unsupported`);
    assert.equal(s.debugOverSupported,undefined,`missing ${omitted} leaves over unsupported`);
    assert.equal(s.debugOutSupported,undefined,`missing ${omitted} leaves out unsupported`);
    await limited.adapter.stop();
  }
  for(const bad of ['true',1,null,{}]){
    const h=harness(),p=h.adapter.start({program,board:'f8',filename:'BANKED.A26'});
    const rejected=assert.rejects(p,/debugBankedCallsSupported/);h.workers[0].emit({type:'ready',...full,debugBankedCallsSupported:bad});await rejected;
    assert.equal(h.adapter.status.state,'error');assert.equal(h.workers[0].terminated,true);
    assert.equal(h.queued.size,0);assert.equal(h.timers.size,0);
  }
});

test('mismatched or unsupported Atari boards fail before Worker allocation and clear stale board metadata',async()=>{
  const h=harness();await h.start();
  await assert.rejects(h.adapter.start({program:fixture(),board:'f6'}),/exactly/);
  assert.equal(h.workers.length,1);assert.equal(h.workers[0].terminated,true);assert.equal(h.adapter.status.board,undefined);
  await assert.rejects(h.adapter.start({program:fixture(),board:'f8sc'}),/Unsupported/);
  assert.equal(h.workers.length,1);await h.adapter.stop();
});
