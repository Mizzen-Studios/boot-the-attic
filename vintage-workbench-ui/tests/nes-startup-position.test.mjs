// Opt-in, non-pausing startup sprite sampling. Uses the real browser-nes-worker.js and the real JSNES core
// through an in-process Worker stand-in; no browser, timers or host services are involved.
import test from 'node:test';
import assert from 'node:assert/strict';
import {createBrowserNesAdapter} from '../src/emulators/browser-nes.js';

let current = null;
globalThis.self = {postMessage(message) { const target = current; queueMicrotask(() => target?.onmessage?.({data: message})); }};
await import('../src/emulators/browser-nes-worker.js');

// NROM: wait `delay` * ~11 frames, then (unless `enable` is false) write sprite 0 at OAM Y=0x3F, X=0x50 and enable sprites.
function rom({delay = 0, enable = true} = {}) {
  const code = [0x78, 0xd8, 0xa2, 0xff, 0x9a];
  if (delay) code.push(0xa9, delay, 0xa0, 0xff, 0xa2, 0xff, 0xca, 0xd0, 0xfd, 0x88, 0xd0, 0xf8, 0x38, 0xe9, 0x01, 0xd0, 0xf1);
  if (enable) code.push(0xa9, 0, 0x8d, 3, 0x20, 0xa9, 0x3f, 0x8d, 4, 0x20, 0xa9, 1, 0x8d, 4, 0x20,
    0xa9, 0, 0x8d, 4, 0x20, 0xa9, 0x50, 0x8d, 4, 0x20, 0xa9, 0x16, 0x8d, 1, 0x20);
  const at = 0x8000 + code.length;
  code.push(0x4c, at & 255, at >> 8);
  const bytes = new Uint8Array(16 + 16384 + 8192);
  bytes.set([0x4e, 0x45, 0x53, 0x1a, 1, 1], 0);
  bytes.set(code, 16);
  bytes.set([0, 0x80, 0, 0x80, 0, 0x80], 16 + 0x3ffa);
  return bytes;
}

function harness(extra = {}) {
  const events = [], posted = [];
  let raf = null, time = 0, id = 0;
  const adapter = createBrowserNesAdapter({
    onFrame: () => events.push('frame'),
    workerFactory: () => {
      const worker = {
        postMessage(message) { posted.push(message); queueMicrotask(() => { if (!worker.dead) { current = worker; self.onmessage({data: message}); } }); },
        terminate() { worker.dead = true; }, onmessage: null, onerror: null, onmessageerror: null,
      };
      return worker;
    },
    createCanvas: () => ({getContext: () => ({createImageData: (w, h) => ({data: new Uint8ClampedArray(w * h * 4)}), putImageData() {}})}),
    requestFrame: callback => { raf = callback; return ++id; }, cancelFrame: () => { raf = null; },
    setTimer: () => 1, clearTimer: () => {}, ...extra,
  });
  const flush = () => new Promise(resolve => setImmediate(resolve));
  // Runs one animation tick (one core frame) and lets the worker reply.
  const step = async (settle = true) => {
    assert.ok(raf, 'a frame must be scheduled');
    const callback = raf; raf = null; time += 17; callback(time);
    if (settle) await flush();
  };
  const frameMessages = () => posted.filter(m => m.type === 'frame');
  return {adapter, events, posted, step, flush, frameMessages};
}

test('real core: one sample for the requested sprite, after paint, with no extra frames', async () => {
  const h = harness(), samples = [];
  await h.adapter.start({program: rom(), startupSprite: {index: 0, owner: 'edit-7', onSample: s => { samples.push(s); h.events.push('sample'); }}});
  for (let i = 0; i < 6; i++) await h.step();
  assert.equal(samples.length, 1);
  const [s] = samples;
  assert.equal(Object.isFrozen(s), true);
  assert.deepEqual({owner: s.owner, index: s.index, coordinateSpace: s.coordinateSpace, x: s.x, y: s.y, width: s.width, height: s.height, tile: s.tile, palette: s.palette},
    {owner: 'edit-7', index: 0, coordinateSpace: 'screen', x: 0x50, y: 0x40, width: 8, height: 8, tile: 1, palette: 0});
  assert.equal(s.frames, 1);
  assert.equal(h.events.indexOf('sample'), h.events.indexOf('frame') + 1, 'sample follows the paint of its frame');
  assert.equal(h.adapter.status.state, 'running');
  assert.equal(h.adapter.status.frames, 6, 'exactly one core frame per tick');
  assert.equal(h.frameMessages().filter(m => m.sprite !== undefined).length, 1, 'later frames stop asking');
  assert.ok(h.frameMessages().every(m => m.count === 1));
  await h.adapter.stop();
});

test('ordinary runs add no option, message field or sample', async () => {
  const h = harness();
  await h.adapter.start({program: rom()});
  for (let i = 0; i < 3; i++) await h.step();
  assert.ok(h.frameMessages().length === 3 && h.frameMessages().every(m => !('sprite' in m)));
  await h.adapter.stop();
});

test('rejects an unusable option and never invents values when the sprite stays disabled or the window passes', async () => {
  let h = harness();
  await assert.rejects(h.adapter.start({program: rom(), startupSprite: {index: 64, onSample() {}}}));
  assert.equal(h.adapter.status.state, 'error');
  h = harness();
  await assert.rejects(h.adapter.start({program: rom(), startupSprite: {index: 0}}));

  const samples = [];
  h = harness();
  await h.adapter.start({program: rom({enable: false}), startupSprite: {index: 0, onSample: s => samples.push(s)}});
  for (let i = 0; i < 34; i++) await h.step();
  assert.equal(samples.length, 0, 'sprites disabled: no sample');
  const asked = h.frameMessages().filter(m => m.sprite !== undefined).length;
  assert.equal(asked, 30, 'asks only for the first 30 frames');
  await h.adapter.stop();

  // Sprites enabled only after the window (~44 frames).
  h = harness();
  await h.adapter.start({program: rom({delay: 4}), startupSprite: {index: 0, onSample: s => samples.push(s)}});
  for (let i = 0; i < 40; i++) await h.step();
  assert.equal(samples.length, 0);
  await h.adapter.stop();
});

test('a waiting-then-enabled sprite is sampled once inside the window', async () => {
  const h = harness(), samples = [];
  await h.adapter.start({program: rom({delay: 1}), startupSprite: {index: 0, onSample: s => samples.push(s)}});
  for (let i = 0; i < 25; i++) await h.step();
  assert.equal(samples.length, 1);
  assert.ok(samples[0].frames > 3 && samples[0].frames <= 30);
  assert.equal(samples[0].owner, undefined);
  await h.adapter.stop();
});

test('stale: stop or restart before the reply, and pause before the reply, deliver nothing', async () => {
  let h = harness(); const samples = [];
  const option = {index: 0, onSample: s => samples.push(s)};
  await h.adapter.start({program: rom(), startupSprite: option});
  await h.step(false);
  await h.adapter.stop();
  await h.flush();
  assert.equal(samples.length, 0, 'normal stop');

  h = harness();
  await h.adapter.start({program: rom(), startupSprite: option});
  await h.step(false);
  await h.adapter.start({program: rom()}); // new generation, no option
  await h.flush();
  for (let i = 0; i < 3; i++) await h.step();
  assert.equal(samples.length, 0, 'restart');
  await h.adapter.stop();

  h = harness();
  await h.adapter.start({program: rom(), startupSprite: option});
  await h.step(false);
  h.adapter.pause(true);
  await h.flush();
  assert.equal(samples.length, 0, 'paused frame is not delivered');
  await h.adapter.stop();
});

test('restore and debugger commands end sampling', async () => {
  // Control: this ROM yields a sample around frame 11 without interference.
  const control = [];
  let h = harness();
  await h.adapter.start({program: rom({delay: 1}), startupSprite: {index: 0, onSample: s => control.push(s)}});
  for (let i = 0; i < 25; i++) await h.step();
  assert.equal(control.length, 1);
  await h.adapter.stop();

  const samples = [];
  h = harness();
  await h.adapter.start({program: rom({delay: 1}), startupSprite: {index: 0, onSample: s => samples.push(s)}});
  for (let i = 0; i < 3; i++) await h.step();
  h.adapter.pause(true);
  const handle = await h.adapter.capturePlayState();
  await h.adapter.restorePlayState(handle);
  h.adapter.pause(false);
  for (let i = 0; i < 25; i++) await h.step();
  assert.equal(samples.length, 0, 'restore');
  await h.adapter.stop();

  h = harness();
  await h.adapter.start({program: rom({delay: 1}), startupSprite: {index: 0, onSample: s => samples.push(s)}});
  for (let i = 0; i < 3; i++) await h.step();
  h.adapter.pause(true);
  assert.equal(h.adapter.debugCommand('inspect', 0), true);
  await h.flush();
  h.adapter.pause(false);
  for (let i = 0; i < 25; i++) await h.step();
  assert.equal(samples.length, 0, 'debugger');
  await h.adapter.stop();
});

// Lantern Patrol shape: rendering is enabled first, so OAM still holds the raw zero dummy sprite 0 (tile 0, X 0, Y 0)
// for ~11 frames. Only afterwards is sprite 0 written as tile 2 at X=0x50, OAM Y=0x3F.
// JSNES ignores $2004 writes while rendering is on (sramWrite), so rendering is paused ($2001=0) just around the
// OAM writes and re-enabled ($2001=$16) afterwards.
// Offsets from $8000 and relative branches (target = address after the branch + signed operand):
//  $0A LDA #1 (outer counter)   $0C LDY #$FF   $0E LDX #$FF
//  $10 DEX   $11 BNE $FD -> $13-3 = $10     (inner, 255 iterations)
//  $13 DEY   $14 BNE $F8 -> $16-8 = $0E     (middle, 255 iterations)
//  $16 SEC   $17 SBC #1   $19 BNE $F1 -> $1B-15 = $0C  (outer; A becomes 0 so it falls through)
// ~255*(255*5+5) = ~326k CPU cycles, about 11 frames of 29780 cycles.
function dummyFirstRom() {
  const code = [0x78, 0xd8, 0xa2, 0xff, 0x9a, 0xa9, 0x16, 0x8d, 1, 0x20,
    0xa9, 1, 0xa0, 0xff, 0xa2, 0xff, 0xca, 0xd0, 0xfd, 0x88, 0xd0, 0xf8, 0x38, 0xe9, 0x01, 0xd0, 0xf1,
    0xa9, 0, 0x8d, 1, 0x20,                       // rendering off
    0xa9, 0, 0x8d, 3, 0x20, 0xa9, 0x3f, 0x8d, 4, 0x20, 0xa9, 2, 0x8d, 4, 0x20,
    0xa9, 0, 0x8d, 4, 0x20, 0xa9, 0x50, 0x8d, 4, 0x20,
    0xa9, 0x16, 0x8d, 1, 0x20];                   // rendering back on
  assert.equal(code[0x11], 0xd0); assert.equal(0x13 + (code[0x12] << 24 >> 24), 0x10);
  assert.equal(code[0x14], 0xd0); assert.equal(0x16 + (code[0x15] << 24 >> 24), 0x0e);
  assert.equal(code[0x19], 0xd0); assert.equal(0x1b + (code[0x1a] << 24 >> 24), 0x0c);
  const at = 0x8000 + code.length;
  code.push(0x4c, at & 255, at >> 8);
  const bytes = new Uint8Array(16 + 16384 + 8192);
  bytes.set([0x4e, 0x45, 0x53, 0x1a, 1, 1], 0);
  bytes.set(code, 16);
  bytes.set([0, 0x80, 0, 0x80, 0, 0x80], 16 + 0x3ffa);
  return bytes;
}

test('tile filter: silently skips the raw dummy sprite and samples the requested tile once, with no extra frames', async () => {
  const h = harness(), samples = [];
  await h.adapter.start({program: dummyFirstRom(), startupSprite: {index: 0, tile: 2, onSample: s => samples.push(s)}});
  for (let i = 0; i < 25; i++) await h.step();
  assert.equal(samples.length, 1);
  assert.deepEqual({index: samples[0].index, tile: samples[0].tile, x: samples[0].x, y: samples[0].y}, {index: 0, tile: 2, x: 0x50, y: 0x40});
  assert.ok(samples[0].frames > 3 && samples[0].frames <= 30);
  assert.equal(h.adapter.status.state, 'running');
  assert.equal(h.adapter.status.frames, 25, 'exactly one core frame per tick');
  assert.ok(h.frameMessages().every(m => m.count === 1));
  const asked = h.frameMessages().filter(m => m.sprite !== undefined);
  assert.equal(asked.length, samples[0].frames, 'asks once per frame until the tile is seen, then stops');
  assert.ok(asked.every(m => m.spriteTile === 2));
  await h.adapter.stop();
});

test('without a tile filter the dummy sprite is still the first sample and no tile is sent', async () => {
  const h = harness(), samples = [];
  await h.adapter.start({program: dummyFirstRom(), startupSprite: {index: 0, onSample: s => samples.push(s)}});
  for (let i = 0; i < 4; i++) await h.step();
  assert.equal(samples.length, 1);
  assert.equal(samples[0].tile, 0);
  assert.equal(samples[0].frames, 1);
  assert.ok(h.frameMessages().every(m => !('spriteTile' in m)));
  await h.adapter.stop();
});

test('tile filter: an absent tile yields no sample within the 30-frame bound, and bad tiles are rejected', async () => {
  const samples = [];
  let h = harness();
  await h.adapter.start({program: dummyFirstRom(), startupSprite: {index: 0, tile: 9, onSample: s => samples.push(s)}});
  for (let i = 0; i < 34; i++) await h.step();
  assert.equal(samples.length, 0);
  assert.equal(h.frameMessages().filter(m => m.sprite !== undefined).length, 30);
  assert.equal(h.adapter.status.state, 'running');
  await h.adapter.stop();

  for (const tile of [-1, 256, 1.5, '2', null, NaN]) {
    h = harness();
    await assert.rejects(h.adapter.start({program: dummyFirstRom(), startupSprite: {index: 0, tile, onSample() {}}}), `tile ${String(tile)}`);
    assert.equal(h.adapter.status.state, 'error');
  }
});

test('tile filter: the adapter rejects a reply whose tile differs from the request', async () => {
  const samples = [];
  let raf = null, time = 0;
  const adapter = createBrowserNesAdapter({
    workerFactory: () => {
      const worker = {
        postMessage(message) { queueMicrotask(() => { if (!worker.dead) { current = worker; self.onmessage({data: message}); } }); },
        terminate() { worker.dead = true; }, onerror: null, onmessageerror: null,
        // The worker stand-in calls this getter result with each reply; corrupt the startup sample tile.
        set onmessage(fn) { worker.handler = fn; },
        get onmessage() {
          return event => worker.handler?.({data: event.data.startupSprite
            ? {...event.data, startupSprite: {...event.data.startupSprite, tile: 3}} : event.data});
        },
      };
      return worker;
    },
    createCanvas: () => ({getContext: () => ({createImageData: (w, h) => ({data: new Uint8ClampedArray(w * h * 4)}), putImageData() {}})}),
    requestFrame: callback => { raf = callback; return 1; }, cancelFrame: () => { raf = null; },
    setTimer: () => 1, clearTimer: () => {},
  });
  await adapter.start({program: dummyFirstRom(), startupSprite: {index: 0, tile: 2, onSample: s => samples.push(s)}});
  for (let i = 0; i < 25 && adapter.status.state === 'running'; i++) {
    const callback = raf; raf = null; time += 17; callback(time);
    await new Promise(resolve => setImmediate(resolve));
  }
  assert.equal(samples.length, 0);
  assert.equal(adapter.status.state, 'error');
  assert.match(adapter.status.error, /startup sprite/i);
  await adapter.stop();
});
