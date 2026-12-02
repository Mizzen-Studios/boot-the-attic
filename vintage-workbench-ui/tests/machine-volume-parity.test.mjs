// Deterministic fake-AudioContext tests for the per-machine volume parity. Not real WebAudio or live-account evidence.
import test from 'node:test';
import assert from 'node:assert/strict';
import {createSpectrumAudio} from '../src/emulators/spectrum-audio.mjs';
import {createC64Audio} from '../src/emulators/c64-audio.mjs';
import {createAtari800Audio} from '../src/emulators/atari800-audio.mjs';
import {createDosSpeaker} from '../src/emulators/dos-speaker.mjs';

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
