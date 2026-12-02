// Deterministic fake-AudioContext tests for the per-machine volume parity. Not real WebAudio or live-account evidence.
import test from 'node:test';
import assert from 'node:assert/strict';
import {createSpectrumAudio} from '../src/emulators/spectrum-audio.mjs';
import {createC64Audio} from '../src/emulators/c64-audio.mjs';
import {createAtari800Audio} from '../src/emulators/atari800-audio.mjs';
import {createDosSpeaker} from '../src/emulators/dos-speaker.mjs';
import {createBrowserC64Adapter} from '../src/emulators/browser-c64.js';
import {createBrowserAtari800Adapter} from '../src/emulators/browser-atari800.js';
import {createBrowserAtari2600Adapter} from '../src/emulators/browser-atari2600.js';

function fakeContext() {
  const gains = [];
  const node = () => ({connect() {}, disconnect() {}, frequency: {value: 0, setValueAtTime(v) { this.value = v; }}, type: ''});
  const context = {
    state: 'running', currentTime: 0, destination: {}, closed: false,
    async resume() { this.state = 'running'; }, close() { this.closed = true; return Promise.resolve(); },
    createBiquadFilter: node,
    createGain() { const g = {...node(), gain: {value: 1, setValueAtTime(v) { this.value = v; }}}; gains.push(g); return g; },
    createOscillator() { return {...node(), start() {}, stop() {}}; },
    createBuffer(c, n) { const d = new Float32Array(n); return {getChannelData: () => d}; },
    createBufferSource() { return {...node(), start() {}, stop() {}, buffer: null}; },
  };
  return {context, gains};
}
const bad = [-0.1, 1.1, NaN, Infinity, '0.5', null, undefined];

test('Spectrum sink: gain scales with volume, validates, is a no-op after dispose', () => {
  const {context, gains} = fakeContext();
  const audio = createSpectrumAudio({createContext: () => context});
  const master = gains[0];
  const full = master.gain.value;
  assert.ok(full > 0 && full <= 1);
  audio.setVolume(0.5); assert.ok(Math.abs(master.gain.value - full / 2) < 1e-9);
  audio.setVolume(0); assert.equal(master.gain.value, 0);
  audio.setVolume(1); assert.equal(master.gain.value, full);
  for (const value of bad) assert.throws(() => audio.setVolume(value), RangeError);
  assert.equal(master.gain.value, full);
  audio.dispose(); audio.setVolume(0.2); assert.equal(master.gain.value, full);
});

for (const [name, make] of [['C64', createC64Audio], ['Atari800/2600 shared PCM', createAtari800Audio]]) {
  test(`${name} sink: master gain sits between filter and destination and follows setVolume`, () => {
    const {context, gains} = fakeContext();
    const audio = make({createContext: () => context});
    assert.equal(gains.length, 1);
    assert.equal(gains[0].gain.value, 1);
    audio.setVolume(0.25); assert.equal(gains[0].gain.value, 0.25);
    for (const value of bad) assert.throws(() => audio.setVolume(value), RangeError);
    assert.equal(gains[0].gain.value, 0.25);
    audio.dispose(); audio.setVolume(1); assert.equal(gains[0].gain.value, 0.25);
  });
}

test('DOS PIT speaker: volume scales the square-wave gain and survives signal/pause changes', async () => {
  const {context, gains} = fakeContext();
  const speaker = createDosSpeaker({createContext: () => context});
  speaker.setVolume(0.5);                       // allowed before the opt-in gesture
  assert.equal(await speaker.enable(true), true);
  speaker.signal({enabled: true, frequency: 440});
  const level = gains[0].gain.value;
  assert.ok(level > 0);
  speaker.setVolume(1);
  assert.ok(Math.abs(gains[0].gain.value - level * 2) < 1e-9);
  speaker.pause(true); assert.equal(gains[0].gain.value, 0);
  speaker.setVolume(0.5); assert.equal(gains[0].gain.value, 0);   // stays silent while paused
  speaker.pause(false); assert.ok(Math.abs(gains[0].gain.value - level) < 1e-9);
  speaker.setVolume(0); assert.equal(gains[0].gain.value, 0);
  for (const value of bad) assert.throws(() => speaker.setVolume(value), RangeError);
  speaker.dispose(); speaker.setVolume(0.5);   // no-op, no throw
});

// ---- Per-frame audio sink failure (C64, Atari 800, Atari 2600) -------------------------------------------------
// Deterministic fake Worker, fake canvas and fake sink. This is not real WASM/CPU, WebAudio or live-account evidence.
// Spectrum already fails muted in this situation; the other three adapters must match: a sink whose play() throws
// is disposed and dropped, audio fails muted with a readable message, and video never leaves 'running'.
function makeSink(sinks) {
  const sink = {
    plays: 0, disposed: 0, failPlay: false, disposeThrows: false, gate: null,
    play() { this.plays++; if (this.failPlay) throw new Error('sink play failed'); },
    async resume() { if (this.gate) await this.gate; },
    setVolume() {}, silence() {},
    dispose() { this.disposed++; if (this.disposeThrows) throw new Error('sink dispose failed'); },
  };
  sinks.push(sink);
  return sink;
}
function adapterHarness(machine) {
  const sinks = [], outputs = [], statuses = [], frames = [], puts = [];
  let worker = null, pendingRaf = null;
  const adapter = machine.create({
    onFrame: canvas => frames.push(canvas), onStatus: status => statuses.push(status), onOutput: text => outputs.push(text),
    workerFactory: () => (worker = {posted: [], terminated: false, onmessage: null, onerror: null, onmessageerror: null,
      postMessage(message) { this.posted.push(message); }, terminate() { this.terminated = true; }}),
    audioFactory: () => makeSink(sinks),
    createCanvas: () => ({width: 0, height: 0, getContext: () => ({
      createImageData: (width, height) => ({data: new Uint8ClampedArray(width * height * 4)}),
      putImageData: image => puts.push(image.data[0])})}),
    requestFrame: callback => { pendingRaf = callback; return 1; }, cancelFrame: () => { pendingRaf = null; },
    setTimer: () => 1, clearTimer: () => {},
  });
  const deliver = message => worker.onmessage({data: message});
  return {
    adapter, sinks, outputs, statuses, frames, puts,
    get worker() { return worker; },
    get scheduled() { return pendingRaf !== null; },
    async start() {
      const started = adapter.start(machine.start());
      started.catch(() => {});
      assert.ok(worker, `${machine.name} start rejected before it created its Worker`);
      deliver(machine.ready);
      await started;
    },
    // One animation tick, then the Worker's reply to the frame request that tick posted. `value` fills every RGBA byte.
    frame(time, value, audio) {
      const callback = pendingRaf;
      assert.ok(callback, 'a frame must be scheduled');
      pendingRaf = null;
      const before = worker.posted.filter(message => message.type === 'frame').length;
      callback(time);
      const requests = worker.posted.filter(message => message.type === 'frame');
      assert.equal(requests.length, before + 1, 'the tick must request a frame');
      const request = requests.at(-1), {width, height, frames: done} = adapter.status;
      deliver({type: 'frame', id: request.id, frames: done + request.count, rgba: new Uint8ClampedArray(width * height * 4).fill(value),
        ...(audio ? {audio: new Float32Array(441).fill(0.1), sampleRate: 44100} : {})});
    },
  };
}
function assertVideoRunning(h, value) {
  assert.equal(h.adapter.status.state, 'running');
  assert.equal(h.adapter.status.error, undefined);
  assert.equal(h.puts.at(-1), value, 'the latest frame must be painted');
  assert.ok(h.scheduled, 'the next frame must stay scheduled');
  assert.ok(h.statuses.every(status => status.state !== 'error'));
  assert.equal(h.worker.terminated, false);
}
// Minimal well-formed inputs; the C64 PRG is a one-line BASIC SYS stub and the 2600 ROM is a 4K image with a reset vector.
const c64Program = () => Uint8Array.of(0x01, 0x08, 0x0b, 0x08, 0x0a, 0x00, 0x9e, 0x32, 0x30, 0x36, 0x31, 0x00, 0x00, 0x00, 0x60);
const atari2600Rom = () => { const rom = new Uint8Array(4096); rom.set([0x4c, 0x00, 0xf0]); rom[0xffd] = 0xf0; return rom; };
const SINK_FAILURE_MACHINES = [
  {name: 'C64', create: createBrowserC64Adapter, start: () => ({program: c64Program()}), ready: {type: 'ready'}, audioAfterFailure: true},
  // No program: the bundled replacement BASIC, so no media validation is involved.
  {name: 'Atari 800', create: createBrowserAtari800Adapter, start: () => ({}), ready: {type: 'ready'}, audioAfterFailure: true},
  // The 2600 only asks its Worker for PCM while unmuted, so it never receives audio after the failure.
  {name: 'Atari 2600', create: createBrowserAtari2600Adapter, start: () => ({program: atari2600Rom(), board: '4k', audio: true}),
    ready: {type: 'ready', audioSupported: true, audioSampleRate: 44100}, audioAfterFailure: false},
];
for (const machine of SINK_FAILURE_MACHINES) {
  test(`${machine.name}: a throwing per-frame audio sink fails muted, video keeps painting, unmute makes a fresh sink`, async () => {
    const h = adapterHarness(machine);
    await h.start();
    assert.equal(await h.adapter.setMuted(false), true);
    assert.equal(h.adapter.status.muted, false);
    const [failing] = h.sinks;
    failing.failPlay = true; failing.disposeThrows = true;   // a throwing dispose must not matter either
    h.frame(0, 1, true);
    assert.equal(failing.plays, 1);
    assert.equal(failing.disposed, 1);
    assert.equal(h.adapter.status.muted, true);
    assert.equal(h.statuses.at(-1).muted, true, 'the muted fallback must be published');
    assert.equal(h.adapter.status.frames, 1);
    assert.ok(h.outputs.some(text => /audio unavailable; video continues muted/.test(text)), 'a readable fallback message is required');
    assert.ok(h.frames.length >= 1, 'the failing frame must still reach onFrame');
    assertVideoRunning(h, 1);
    // The next frame paints and schedules again, and the dropped sink is never used again.
    const delivered = h.frames.length;
    h.frame(25, 2, machine.audioAfterFailure);
    assert.equal(h.adapter.status.frames, 2);
    assert.equal(h.frames.length, delivered + 1);
    assert.equal(failing.plays, 1);
    assert.equal(h.sinks.length, 1);
    assertVideoRunning(h, 2);
    // An explicit unmute creates a fresh sink that plays normally.
    assert.equal(await h.adapter.setMuted(false), true);
    assert.equal(h.sinks.length, 2);
    assert.equal(h.adapter.status.muted, false);
    h.frame(50, 3, true);
    assert.equal(h.sinks[1].plays, 1);
    assert.equal(failing.plays, 1);
    assert.equal(h.adapter.status.muted, false);
    assertVideoRunning(h, 3);
    await h.adapter.stop();
  });
  test(`${machine.name}: a failed sink cancels an unmute that was still resuming`, async () => {
    const h = adapterHarness(machine);
    await h.start();
    assert.equal(await h.adapter.setMuted(false), true);
    const [failing] = h.sinks;
    let open;
    failing.gate = new Promise(resolve => { open = resolve; });
    const pending = h.adapter.setMuted(false);   // still waiting on resume() when the frame arrives
    failing.failPlay = true;
    h.frame(0, 1, true);
    assert.equal(h.adapter.status.muted, true);
    assert.equal(failing.disposed, 1);
    open();
    assert.equal(await pending, false);
    assert.equal(h.adapter.status.muted, true, 'the stale unmute must not re-enable audio');
    assert.equal(h.sinks.length, 1);
    assertVideoRunning(h, 1);
    await h.adapter.stop();
  });
}
