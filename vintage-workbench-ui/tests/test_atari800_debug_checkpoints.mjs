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

// ---------------------------------------------------------------------------------------------------------------
// Optional read-only D1 ATR for the source debugger. Real production adapter, debug worker and pinned debug Wasm.
// Node-hosted emulator behavior only: no browser, UI or device evidence.
// ---------------------------------------------------------------------------------------------------------------
const machineUrl = new URL('../src/emulators/atari800-machine.mjs', import.meta.url).href;
const debugModuleUrl = new URL('../src/vendor/atari800/atari800-debug.mjs', import.meta.url).href;
const SECTOR_BYTES = 128;
const SECTOR_COUNT = 40;
const sectorOffset = (sector) => 16 + (sector - 1) * SECTOR_BYTES;
const same = (a, b) => Buffer.compare(Buffer.from(a), Buffer.from(b)) === 0;

// 40 single-density sectors. Sector 1 is a valid Atari boot sector whose code stores $A5 at $4010 if it ever runs.
function makeReadOnlyAtr() {
  const payload = SECTOR_BYTES * SECTOR_COUNT;
  const paragraphs = payload / 16;
  const bytes = new Uint8Array(16 + payload);
  bytes.set([0x96, 0x02, paragraphs & 255, (paragraphs >> 8) & 255, SECTOR_BYTES & 255, SECTOR_BYTES >> 8, (paragraphs >> 16) & 255, 0]);
  for (let sector = 1; sector <= SECTOR_COUNT; sector++) {
    for (let i = 0; i < SECTOR_BYTES; i++) bytes[sectorOffset(sector) + i] = (sector * 37 + i * 11 + 5) & 255;
  }
  bytes.fill(0, sectorOffset(1), sectorOffset(1) + SECTOR_BYTES);
  bytes.set([0x00, 0x01, 0x00, 0x07, 0x06, 0x07, 0xa9, 0xa5, 0x8d, 0x10, 0x40, 0x18, 0x60], sectorOffset(1));
  return bytes;
}

const lda = (value) => [0xa9, value & 255];
const sta = (address) => [0x8d, address & 255, (address >> 8) & 255];
// One SIOV call to D1 through the device control block; the final DSTATS is stored at `result`.
const sio = (command, direction, buffer, sector, result) => [
  ...lda(0x31), ...sta(0x300), ...lda(1), ...sta(0x301), ...lda(command), ...sta(0x302), ...lda(direction), ...sta(0x303),
  ...lda(buffer), ...sta(0x304), ...lda(buffer >> 8), ...sta(0x305), ...lda(0x0f), ...sta(0x306),
  ...lda(SECTOR_BYTES), ...sta(0x308), ...lda(0), ...sta(0x309), ...lda(sector), ...sta(0x30a), ...lda(sector >> 8), ...sta(0x30b),
  0x20, 0x59, 0xe4, 0xad, 0x03, 0x03, ...sta(result),
];

// Guest XEX: marker $4011; read sector 4 -> $4200 (status $4012); write sector 4 (status $4013, expect 144);
// read sector 4 again -> $4300 (status $4014). Then loop { INC $4000; read sector 5 -> $4500 (status $4015) }.
function buildGuest() {
  const head = [
    ...lda(0x5a), ...sta(0x4011),
    ...sio(0x52, 0x40, 0x4200, 4, 0x4012),
    ...sio(0x57, 0x80, 0x4400, 4, 0x4013),
    ...sio(0x52, 0x40, 0x4300, 4, 0x4014),
  ];
  const loopPc = 0x2000 + head.length;
  const body = [0xee, 0x00, 0x40, ...sio(0x52, 0x40, 0x4500, 5, 0x4015)];
  const jmpPc = loopPc + body.length;
  const code = [...head, ...body, 0x4c, loopPc & 255, loopPc >> 8];
  const end = 0x2000 + code.length - 1;
  const program = Uint8Array.of(0xff, 0xff, 0x00, 0x20, end & 255, end >> 8, ...code, 0xe0, 0x02, 0xe1, 0x02, 0x00, 0x20);
  return {program, loopPc, jmpPc};
}

test('Atari800 read-only D1 mounts boot=0 before the XEX, keeps BINLOAD pending and is byte-verified before any frame', async () => {
  const [{createAtari800Machine}, {default: createDebugModule}] = await Promise.all([import(machineUrl), import(debugModuleUrl)]);
  const atr = makeReadOnlyAtr();
  const {program} = buildGuest();
  let native = null;
  const moduleFactory = async (options) => (native = await createDebugModule(options));

  // Option guards fire before any Wasm module is created.
  const never = async () => { throw new Error('module must not be created'); };
  await assert.rejects(createAtari800Machine(program, {filename: 'D1.XEX', readOnlyDisk: atr, moduleFactory: never}), /source-debug XEX/);
  await assert.rejects(createAtari800Machine(program, {filename: 'D1.XEX', debug: true, readOnlyDisk: atr, diskWritable: true, moduleFactory: never}), /writable disk or BASIC/);
  await assert.rejects(createAtari800Machine(program, {filename: 'D1.XEX', debug: true, readOnlyDisk: atr, basicEnabled: true, moduleFactory: never}), /writable disk or BASIC/);
  await assert.rejects(createAtari800Machine(program, {filename: 'D1.XEX', debug: true, readOnlyDisk: Uint8Array.of(1, 2, 3), moduleFactory: never}), /ATR/);

  const machine = await createAtari800Machine(program, {filename: 'D1.XEX', debug: true, readOnlyDisk: atr, moduleFactory});
  try {
    assert.deepEqual(machine.verifiedReadOnlyDisk, {byteLength: atr.length, writable: false});
    assert.notEqual(native._a8_loading(), 0, 'the XEX loader is still pending after the boot=0 mount and the XEX load');
    assert.equal(native._a8_disk_writable(), 0);
    const snapshot = machine.captureDisk();
    assert.equal(snapshot.writable, false);
    assert.ok(same(snapshot.bytes, atr), 'mounted bytes equal the original ATR before the first frame');
    // The opposite order is also safe: a boot=0 mount after the load returns before BINLOAD is reset.
    const pointer = native._malloc(atr.length);
    try {
      native.HEAPU8.set(atr, pointer);
      assert.equal(native._a8_mount_atr(pointer, atr.length, 0, 0, 0), 0);
    } finally { native._free(pointer); }
    assert.notEqual(native._a8_loading(), 0, 'a later boot=0 mount does not reset BINLOAD');
    assert.equal(native._a8_disk_writable(), 0);
    assert.ok(same(machine.captureDisk().bytes, atr));
    for (const action of [() => machine.mountDisk(atr), () => machine.ejectDisk(), () => machine.warmReset()]) assert.throws(action, /read-only D1/);
  } finally { machine.dispose(); }
});

test('Atari800 read-only D1: guest SIO read, refused write and reread restore exactly across two checkpoint restores', async () => {
  const {createBrowserAtari800Adapter} = await import(adapterUrl);
  const atr = makeReadOnlyAtr();
  const pristine = atr.slice();
  const guest = buildGuest();
  const sector4 = pristine.slice(sectorOffset(4), sectorOffset(4) + SECTOR_BYTES);
  const sector5 = pristine.slice(sectorOffset(5), sectorOffset(5) + SECTOR_BYTES);
  const threads = [];
  const workers = [];
  let raf = null;
  let timestamp = 0;

  function spawn() {
    const thread = new Worker(wrapper, {eval: true});
    const record = {sent: [], received: [], loads: [], terminated: false};
    const client = record.client = {
      postMessage: (m, ...rest) => {
        record.sent.push(m);
        // A transfer detaches the sent arrays, so copy each load request's bytes first.
        if (m?.type === 'load') record.loads.push({...m, program: m.program?.slice(), readOnlyDisk: m.readOnlyDisk?.slice()});
        return thread.postMessage(m, ...rest);
      },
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
  const pauseAt = (pc) => wait((s) => s.state === 'paused' && !s.debugBusy && s.debug?.pc === pc && s.debug);
  const inspectAt = (pc, address) => wait((s) => s.state === 'paused' && !s.debugBusy && s.debug?.pc === pc && s.debug.address === address && s.debug);
  const guestResult = (ram) => ({
    bootCodeRan: ram[0x4010] === 0xa5, marker: ram[0x4011], firstRead: ram[0x4012], write: ram[0x4013], reread: ram[0x4014],
    first: [...ram.subarray(0x4200, 0x4280)], again: [...ram.subarray(0x4300, 0x4380)],
  });
  const expected = {bootCodeRan: false, marker: 0x5a, firstRead: 1, write: 144, reread: 1, first: [...sector4], again: [...sector4]};
  const diskInfo = {byteLength: pristine.length, writable: false};

  try {
    // Invalid read-only launches fail before any Worker exists.
    for (const [options, pattern] of [
      [{readOnlyDisk: atr}, /source-debug XEX/],
      [{readOnlyDisk: atr, debug: true, diskWritable: true}, /writable disk or BASIC/],
      [{readOnlyDisk: atr, debug: true, basicEnabled: true}, /writable disk or BASIC/],
      [{readOnlyDisk: Uint8Array.of(1, 2, 3), debug: true}, /ATR/],
      [{readOnlyDisk: 'not bytes', debug: true}, /Uint8Array/],
    ]) await assert.rejects(a.start({program: guest.program, filename: 'REJECT.XEX', ...options}), pattern);
    assert.equal(workers.length, 0);

    const starting = a.start({program: guest.program, filename: 'READONLY-D1.XEX', debug: true, readOnlyDisk: atr});
    // The caller's array was copied, not detached or changed. Mutating it afterwards must not reach any Worker.
    assert.ok(atr.buffer.byteLength > 0 && same(atr, pristine));
    atr[sectorOffset(4) + 3] ^= 0xff;
    for (let i = 0; i < 100 && a.status.state !== 'paused'; i++) {
      const f = await wait(() => raf || a.status.state === 'paused');
      if (a.status.state === 'paused') break;
      raf = null;
      timestamp += 17;
      f(timestamp);
    }
    await starting;
    const entry = await pauseAt(0x2000);
    assert.equal(entry.reason, 'entry', 'the XEX, not the D1 boot sector, is the program that starts');

    const ready0 = workers[0].received.find((m) => m.type === 'ready');
    assert.deepEqual(ready0.disk, diskInfo);
    assert.equal(ready0.readOnlyDiskVerified, true);
    assert.equal(ready0.checkpointProbeSupported, true);
    assert.deepEqual(a.status.disk, diskInfo);
    assert.equal(a.status.playStateSupported, true);
    assert.ok(same(workers[0].loads[0].readOnlyDisk, pristine));
    assert.equal(workers[0].loads[0].diskWritable, false);
    assert.equal(workers[0].loads[0].basicEnabled, false);
    await assert.rejects(a.captureDisk(), /mounting or saving a disk/);

    // Run the guest to the top of its loop; every SIO call has finished by then.
    assert.equal(a.setDebugBreakpoints([guest.loopPc]), true);
    assert.equal(a.debugCommand('resume'), true);
    const atLoop = await pauseAt(guest.loopPc);

    const handle = await a.capturePlayState();
    const cap = workers[0].received.findLast((m) => m.type === 'probeCapture');
    assert.deepEqual(cap.registers, reg(atLoop));
    // Guest-visible proof: D1 boot code never ran, the write was refused (144) and the reread equals the ATR sector.
    assert.deepEqual(guestResult(new Uint8Array(cap.ram)), expected);

    for (const round of [1, 2]) {
      assert.equal(await a.restorePlayState(handle), true);
      const restored = await pauseAt(guest.loopPc);
      const candidate = workers[round];
      const ready = candidate.received.find((m) => m.type === 'ready');
      assert.deepEqual(ready.disk, diskInfo);
      assert.equal(ready.readOnlyDiskVerified, true);
      // Every candidate boots from the retained untouched copy, never the mutated caller array.
      assert.ok(same(candidate.loads[0].readOnlyDisk, pristine), 'candidate ATR equals the original bytes');
      assert.equal(candidate.loads[0].diskWritable, false);
      assert.equal(candidate.loads[0].basicEnabled, false);
      const replay = candidate.received.find((m) => m.type === 'probeReplay' && m.ok === true);
      assert.deepEqual(replay.registers, cap.registers);
      assert.ok(same(replay.ram, cap.ram), `restore ${round}: all 64 KiB match the captured RAM`);
      assert.deepEqual(guestResult(new Uint8Array(replay.ram)), expected);
      assert.deepEqual(reg(restored), reg(atLoop));
      assert.equal(workers[round - 1].terminated, true);
      assert.equal(a.status.playStateSupported, true);
      assert.deepEqual(a.status.disk, diskInfo);
      assert.ok(candidate.received.every((m) => m.type !== 'diskSnapshot' && m.type !== 'diskMounted'));
    }

    // The final restored machine still reads D1 through SIO.
    assert.equal(a.setDebugBreakpoints([guest.jmpPc]), true);
    assert.equal(a.debugCommand('resume'), true);
    await pauseAt(guest.jmpPc);
    assert.equal(a.debugCommand('inspect', 0x4500), true);
    const live = await inspectAt(guest.jmpPc, 0x4500);
    assert.deepEqual(live.memory, [...sector5.subarray(0, 16)]);
    assert.equal(a.debugCommand('inspect', 0x4010), true);
    const flags = await inspectAt(guest.jmpPc, 0x4010);
    assert.notEqual(flags.memory[0], 0xa5, 'D1 boot code still has not run');
    assert.equal(flags.memory[3], 144, 'write refusal status is still held');
    assert.equal(flags.memory[5], 1, 'post-restore SIO read of sector 5 succeeded');
  } finally {
    await a.stop();
    await Promise.allSettled(threads.map((thread) => thread.terminate()));
  }
});
