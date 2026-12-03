// Focused tests for Game Boy input release lifecycle. Uses an injected fake core; no browser, WASM or network.
// Run: node --test gameboy-key-release.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import {createBrowserGameBoyAdapter} from '../src/emulators/browser-gameboy.js';

const BUTTONS = ['up', 'down', 'left', 'right', 'A', 'B', 'start', 'select'];
const CODES = {up:'ArrowUp', down:'ArrowDown', left:'ArrowLeft', right:'ArrowRight', A:'KeyZ', B:'KeyX', start:'Enter', select:'ShiftRight'};

function makeRom() {
  const rom = new Uint8Array(32768);
  let checksum = 0;
  for (let i = 0x134; i <= 0x14c; i++) checksum = (checksum - rom[i] - 1) & 255;
  rom[0x14d] = checksum;
  return rom;
}

// Fake binjgb module. `joyp` mirrors the button lines the real core would see.
function makeModule({trapOn = null} = {}) {
  const heap = new Uint8Array(1 << 20);
  let next = 1024, ticks = 0;
  const m = {
    HEAPU8: heap, joyp: Object.fromEntries(BUTTONS.map(b => [b, 0])), trapCalls: 0, deleted: [], freed: [],
    _malloc: size => { const p = next; next += size; return p; },
    _free: p => { m.freed.push(p); },
    _emulator_new_simple: () => 1, _emulator_delete: e => { m.deleted.push(e); },
    _joypad_new: () => 2, _joypad_delete: () => {},
    _emulator_set_default_joypad_callback: () => {}, _emulator_set_builtin_palette: () => {},
    _get_frame_buffer_ptr: () => 600000, _get_frame_buffer_size: () => 160 * 144 * 4,
    _emulator_get_ticks_f64: () => ticks,
    _emulator_run_until_f64: (e, target) => { ticks = Math.max(ticks, target); return 1 | 4; },
    // Save-state API, enough for capture and restore.
    _state_file_data_new: () => 3, _file_data_delete: () => {},
    _get_file_data_ptr: () => 700000, _get_file_data_size: () => 16,
    _emulator_write_state: () => { heap.fill(0xab, 700000, 700016); return 0; },
    _emulator_read_state: () => 0,
  };
  for (const b of BUTTONS) m['_set_joyp_' + b] = (e, v) => {
    if (trapOn === b && v === 0) { m.trapCalls++; throw new Error('core trapped on ' + b); }
    m.joyp[b] = v;
  };
  return m;
}

async function setup({trapOn = null} = {}) {
  const modules = [], outputs = [];
  let frameCallback = null;
  const adapter = createBrowserGameBoyAdapter({
    onOutput: line => outputs.push(line),
    runtimeFactory: async () => { const m = makeModule({trapOn}); modules.push(m); return m; },
    createCanvas: () => ({width: 0, height: 0, getContext: () => ({
      createImageData: (w, h) => ({data: new Uint8ClampedArray(w * h * 4)}), putImageData: () => {},
    })}),
    requestFrame: cb => { frameCallback = cb; return 1; },
    cancelFrame: () => { frameCallback = null; },
  });
  await adapter.start({program: makeRom()});
  const pump = time => { const cb = frameCallback; frameCallback = null; cb?.(time); };
  return {adapter, modules, outputs, pump, active: () => modules.at(-1)};
}

const lines = m => Object.values(m.joyp);

test('releaseKeys is exposed and is safe when nothing is running or held', async () => {
  const idle = createBrowserGameBoyAdapter({});
  assert.equal(typeof idle.releaseKeys, 'function');
  assert.deepEqual(idle.releaseKeys(), []);
  const {adapter} = await setup();
  assert.deepEqual(adapter.releaseKeys(), []);
  assert.equal(adapter.status.state, 'running');
});

test('releaseKeys zeroes every held button on the core and reports the codes', async () => {
  const {adapter, active} = await setup();
  for (const code of Object.values(CODES)) assert.equal(adapter.key(code, true), true);
  assert.deepEqual(lines(active()), BUTTONS.map(() => 1));
  const released = adapter.releaseKeys();
  assert.deepEqual([...released].sort(), Object.values(CODES).sort());
  assert.deepEqual(lines(active()), BUTTONS.map(() => 0));
  // Second call has nothing left to release.
  assert.deepEqual(adapter.releaseKeys(), []);
});

test('buttons can be pressed again after a release, and a late key-up is harmless', async () => {
  const {adapter, active} = await setup();
  adapter.key('KeyZ', true);
  adapter.releaseKeys();
  assert.equal(adapter.key('KeyZ', false), true);
  assert.equal(active().joyp.A, 0);
  assert.equal(adapter.key('KeyZ', true), true);
  assert.equal(active().joyp.A, 1);
  adapter.releaseKeys();
  assert.equal(active().joyp.A, 0);
});

test('releaseKeys leaves run state, frame count and audio status unchanged', async () => {
  const {adapter, pump} = await setup();
  pump(16);
  adapter.key('ArrowLeft', true);
  const before = adapter.status;
  adapter.releaseKeys();
  assert.deepEqual(adapter.status, before);
});

test('pause still releases held buttons (existing path) and releaseKeys is a no-op afterwards', async () => {
  const {adapter, active} = await setup();
  adapter.key('ArrowUp', true); adapter.key('Enter', true);
  adapter.pause(true);
  assert.deepEqual(lines(active()), BUTTONS.map(() => 0));
  assert.deepEqual(adapter.releaseKeys(), []);
  // Input is refused while paused, so nothing can become stuck there.
  assert.equal(adapter.key('ArrowUp', true), false);
  assert.equal(active().joyp.up, 0);
  adapter.pause(false);
  assert.equal(adapter.status.state, 'running');
});

test('stop releases buttons; releaseKeys afterwards does not touch the freed core', async () => {
  const {adapter, modules, active} = await setup();
  adapter.key('KeyX', true);
  const m = active();
  await adapter.stop();
  assert.equal(m.joyp.B, 0);
  assert.deepEqual(adapter.releaseKeys(), []);
  assert.equal(modules.length, 1);
  assert.equal(adapter.key('KeyX', true), false);
});

test('a trapping core cannot leave other buttons stuck, and releaseKeys never throws', async () => {
  const {adapter, active, outputs} = await setup({trapOn: 'down'});
  for (const code of ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'KeyZ']) adapter.key(code, true);
  let released;
  assert.doesNotThrow(() => { released = adapter.releaseKeys(); });
  assert.equal(released.length, 4);
  assert.equal(active().trapCalls, 1);
  assert.equal(active().joyp.up, 0);
  assert.equal(active().joyp.left, 0);
  assert.equal(active().joyp.A, 0);
  assert.ok(outputs.some(line => /key release failed/.test(line)));
  // The host-side set is empty, so a later release does not retry the trapping button.
  assert.deepEqual(adapter.releaseKeys(), []);
  assert.equal(active().trapCalls, 1);
});

test('teardown still reaches the frees when the core traps on key release', async () => {
  const {adapter, active} = await setup({trapOn: 'right'});
  adapter.key('ArrowRight', true); adapter.key('KeyZ', true);
  const m = active();
  await adapter.stop();
  assert.equal(adapter.status.state, 'idle');
  assert.equal(m.joyp.A, 0);
  assert.deepEqual(m.deleted, [1]);
  assert.ok(m.freed.length > 0);
});

test('releaseKeys keeps a captured play state valid and restore comes back with released buttons', async () => {
  const {adapter, modules, pump, active} = await setup();
  pump(16);
  adapter.pause(true);
  const handle = await adapter.capturePlayState();
  adapter.pause(false);
  adapter.key('KeyZ', true);
  adapter.releaseKeys();
  adapter.pause(true);
  assert.equal(await adapter.restorePlayState(handle), true);
  assert.equal(modules.length, 2);
  assert.deepEqual(lines(active()), BUTTONS.map(() => 0));
  assert.equal(adapter.status.state, 'paused');
  adapter.pause(false);
  assert.equal(adapter.key('KeyZ', true), true);
  assert.equal(active().joyp.A, 1);
  assert.deepEqual(adapter.releaseKeys(), ['KeyZ']);
  assert.equal(active().joyp.A, 0);
});
