import test from 'node:test';
import assert from 'node:assert/strict';
import {createProject} from '../src/project-state.js';
import {createLibraryBridge} from '../src/game-library-bridge.mjs';
import {createBrowserSpectrumAdapter} from '../src/emulators/browser-spectrum.js';
import {SPECTRUM_WIDTH as width, SPECTRUM_HEIGHT as height} from '../src/emulators/spectrum-format.mjs';

test('library copy reports success after a view callback throws, without resuming previous media', async () => {
  const events = [];
  const {copy} = createLibraryBridge({
    document: new EventTarget(), getState: () => ({machineId:'spectrum'}),
    getProjects: () => [], readSaved: async () => [], dirtyFor: () => false,
    prepareMedia: capture => {capture({paused: true}); return {approved: true};},
    resumeMedia: () => events.push('resumed'), releaseKeyboard: () => {},
    load: () => {events.push('loaded'); return {loaded: true};},
    reveal: () => events.push('revealed'), onMessage: () => {},
  });
  await copy({detail: {
    project: createProject('spectrum'), stillCurrent: () => true,
    didLoad() {throw new Error('view callback failed');},
    complete: result => events.push(result), fail: () => events.push('failed'),
  }});
  assert.deepEqual(events, ['loaded', 'revealed', true]);
});

test('Spectrum keeps drawing when local audio playback and audio disposal fail', async () => {
  const scheduled = new Map(), outputs = [], painted = [];
  let nextFrame = 0, terminated = 0, disposed = 0, lastPost;
  const worker = {postMessage(message) {lastPost = message;}, terminate() {terminated++;}};
  const drawing = {createImageData: () => ({data: new Uint8ClampedArray(width * height * 4)}), putImageData: () => painted.push(true)};
  const adapter = createBrowserSpectrumAdapter({
    createCanvas: () => ({getContext: () => drawing}),
    workerFactory: () => worker,
    audioFactory: () => ({
      resume: async () => {},
      play() {throw new Error('audio device unavailable');},
      dispose() {disposed++; throw new Error('audio already closed');},
    }),
    onOutput: text => outputs.push(text),
    requestFrame: callback => {scheduled.set(++nextFrame, callback); return nextFrame;},
    cancelFrame: id => scheduled.delete(id),
  });
  const ready = adapter.start({rom: new Uint8Array(16384)});
  worker.onmessage({data: {type:'ready'}});
  await ready;
  assert.equal(await adapter.setMuted(false), true);
  try {
    const tick = scheduled.get(nextFrame); scheduled.delete(nextFrame); tick(0);
    worker.onmessage({data: {type:'frame', id:lastPost.id, frames:lastPost.count,
      rgba:new Uint8ClampedArray(width * height * 4), audio:new Float32Array(1), sampleRate:44100}});
    assert.equal(adapter.status.state, 'running');
    assert.equal(adapter.status.muted, true);
    assert.equal(disposed, 1);
    assert.equal(terminated, 0);
    assert.equal(painted.length, 1);
    assert.match(outputs.at(-1), /sound unavailable/);
  } finally {await adapter.stop();}
  assert.equal(terminated, 1);
});
