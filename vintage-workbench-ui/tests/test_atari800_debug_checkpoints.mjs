import assert from 'node:assert/strict';
import test from 'node:test';
import {Worker} from 'node:worker_threads';

const runner = new URL('../src/emulators/browser-atari800-debug-worker.js', import.meta.url).href;
const adapterUrl = new URL('../src/emulators/browser-atari800.js', import.meta.url).href;

const program = Uint8Array.of(
  0xff, 0xff, 0x00, 0x20, 0x1b, 0x20,
  0xa9, 0x08, 0x8d, 0x00, 0xd2, 0xa9, 0xaf, 0x8d, 0x01, 0xd2, // POKEY tone
  0xee, 0x00, 0x40, 0xad, 0x00, 0xd3, 0x8d, 0x01, 0x40, // loop: increment and read stick
  0xad, 0x00, 0x40, 0x8d, 0x1a, 0xd0, 0x4c, 0x0a, 0x20, // GTIA background; loop
  0x00, 0x40, 0x01, 0x40, 0x00, 0x00,
  0xe0, 0x02, 0xe1, 0x02, 0x00, 0x20
);

const wrapper = `const {parentPort}=require('node:worker_threads');global.self=global;
self.postMessage=(message,transfer)=>parentPort.postMessage(message,transfer);
import(${JSON.stringify(runner)}).then(()=>parentPort.on('message',data=>self.onmessage({data}))).catch(error=>{throw error;});
`;

const reg = (s) => Object.fromEntries(['pc', 'a', 'x', 'y', 'sp', 'flags'].map((k) => [k, s[k]]));

test('Atari800 debug play-state checkpoint restores state and retires the old worker', async () => {
  const {createBrowserAtari800Adapter} = await import(adapterUrl);
  const threads = [];
  const workers = [];
  let raf = null;
  let timestamp = 0;

  function spawn() {
    const thread = new Worker(wrapper, {eval: true});
    const record = {sent: [], received: [], terminated: false};
    const client = record.client = {
      postMessage: (m, ...rest) => { record.sent.push(m); return thread.postMessage(m, ...rest); },
      terminate: () => { record.terminated = true; return thread.terminate(); },
    };
    thread.on('message', (data) => {
      record.received.push(data);
      client.onmessage?.({data});
    });
    thread.on('error', (error) => client.onerror?.({message: error.message}));
    threads.push(thread);
    workers.push(record);
    return client;
  }

  const a = createBrowserAtari800Adapter({
    debugWorkerFactory: spawn,
    requestFrame: (fn) => (raf = fn, 1),
    cancelFrame: () => { raf = null; },
    createCanvas: () => ({
      getContext: () => ({
        createImageData: (w, h) => ({data: new Uint8ClampedArray(w * h * 4)}),
        putImageData() {},
      }),
    }),
  });

  const wait = async (fn) => {
    for (let i = 0; i < 500; i++) {
      if (a.status.state === 'error') throw new Error(a.status.error);
      const r = fn(a.status);
      if (r) return r;
      await new Promise((resolve) => setTimeout(resolve, 4));
    }
    throw new Error('wait expired ' + JSON.stringify(a.status));
  };
  const runRaf = async (delta) => {
    const f = await wait(() => raf);
    raf = null;
    timestamp += delta;
    f(timestamp);
  };
  const pauseAt = (pc) => wait((s) => s.state === 'paused' && !s.debugBusy && s.debug?.pc === pc && s.debug);

  try {
    const starting = a.start({program, filename: 'REPLAY.XEX', debug: true});
    for (let i = 0; i < 100 && a.status.state !== 'paused'; i++) {
      const f = await wait(() => raf || a.status.state === 'paused');
      if (a.status.state === 'paused') break;
      raf = null;
      timestamp += 17;
      f(timestamp);
    }
    await starting;
    await pauseAt(0x2000);

    assert.equal(a.debugCommand('resume'), true);
    await wait(() => raf);
    await runRaf(17);
    await wait(() => raf);
    assert.equal(a.key('ArrowRight', true), true);
    a.setDebugBreakpoints([0x200a]);
    await runRaf(60);
    const old = await pauseAt(0x200a);
    assert.equal(workers[0].sent.filter((m) => m.type === 'frame').at(-1).count, 3);
    assert.equal(a.setInputMode('keyboard'), true);

    const handle = await a.capturePlayState();
    const originalCapture = workers[0].received.findLast((m) => m.type === 'probeCapture');
    assert.equal(originalCapture.transcript.batches.at(-1).mode, 'joystick');
    assert.ok(originalCapture.transcript.batches.at(-1).keys.includes('ArrowRight'));
    assert.equal(a.status.inputMode, 'keyboard');

    const oldFn = workers[0].client.onmessage;
    const oldError = workers[0].client.onerror;
    a.setDebugBreakpoints([]);
    assert.equal(a.debugCommand('resume'), true);
    const pendingId = workers[0].sent.filter((m) => m.type === 'frame').at(-1).id;
    const before = await wait(() => workers[0].received.find((m) => m.type === 'frame' && m.id === pendingId));
    await runRaf(17);
    const nextId = workers[0].sent.filter((m) => m.type === 'frame').at(-1).id;
    const next = await wait(() => workers[0].received.find((m) => m.type === 'frame' && m.id === nextId));
    a.setDebugBreakpoints([0x200a]);
    await runRaf(17);
    await pauseAt(0x200a);
    assert.equal(a.setDebugWatches([0x4000, 0x4001]), true);
    await wait((s) => !s.debugBusy && s.debug?.watchValues?.length === 2);

    assert.equal(await a.restorePlayState(handle), true);
    assert.deepEqual(a.status.debug.watchValues.map((x) => x.address), [0x4000, 0x4001]);
    assert.equal(a.status.debug.watchHit, undefined);
    assert.equal(a.setDebugWatches([]), true);
    await wait((s) => !s.debugBusy);
    const restored = await pauseAt(0x200a);
    assert.deepEqual(reg(restored), reg(old));
    assert.equal(a.status.inputMode, 'keyboard');
    assert.equal(workers[0].terminated, true);

    // Late messages from the retired worker must not change the adapter.
    oldFn({data: before});
    oldError({message: 'retired worker'});
    assert.equal(a.status.state, 'paused');
    assert.deepEqual(reg(a.status.debug), reg(restored));

    a.setDebugBreakpoints([]);
    assert.equal(a.debugCommand('resume'), true);
    const resumed = await wait(() => workers[1].received.find((m) => m.type === 'frame' && m.id === pendingId));
    assert.equal(resumed.frames, before.frames);
    assert.deepEqual(resumed.rgba, before.rgba);
    assert.deepEqual(resumed.audio, before.audio);
    await runRaf(17);
    const nextResumeId = workers[1].sent.filter((m) => m.type === 'frame').at(-1).id;
    const resumedNext = await wait(() => workers[1].received.find((m) => m.type === 'frame' && m.id === nextResumeId));
    assert.deepEqual(resumedNext.rgba, next.rgba);
    assert.deepEqual(resumedNext.audio, next.audio);
  } finally {
    await a.stop();
    await Promise.allSettled(threads.map((thread) => thread.terminate()));
  }
});
