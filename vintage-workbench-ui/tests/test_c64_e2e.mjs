// Real ca65/ld65 -> same production Worker + WASM + Open ROMs -> captured pixels.
// Canvas and static-file fetch are test bridges, not browser or WebGL evidence.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile, writeFile, mkdir} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {Worker} from 'node:worker_threads';
import {deflateSync} from 'node:zlib';
import {compileC64InWorker} from '../src/compilers/c64-compiler-core.mjs';
import {createBrowserC64Adapter} from '../src/emulators/browser-c64.js';
import {createC64Core} from '../src/emulators/c64-core.mjs';
import {C64_FRAMERATE, C64_JOYSTICK_KEYS} from '../src/emulators/c64-format.mjs';
const hash = bytes => createHash('sha256').update(bytes).digest('hex');
const source = await readFile(new URL('../src/examples/firefly-field.asm', import.meta.url), 'utf8');
const wasmBinary = {};
for (const name of ['ca65', 'ld65']) wasmBinary[name] = await readFile(new URL(`../src/vendor/cc65/${name}.wasm`, import.meta.url));
const build = source => compileC64InWorker(source, {wasmBinary});
const readAsset = async url => new Uint8Array(await readFile(url));
function player() {
  let callback = null, pixels = null, time = 0, frameDone = null, frameError = null;
  const workers = [], exits = [];
  const adapter = createBrowserC64Adapter({
    workerFactory() {
      const worker = new Worker(new URL('./fixtures/c64-node-worker.mjs', import.meta.url));
      const bridge = {postMessage: (message, transfer) => worker.postMessage(message, transfer), terminate: () => worker.terminate()};
      worker.on('message', data => bridge.onmessage?.({data}));
      worker.on('error', error => bridge.onerror?.({message: error.message, preventDefault() {}}));
      exits.push(new Promise(resolve => worker.once('exit', resolve))); workers.push(worker); return bridge;
    },
    requestFrame: cb => { assert.equal(callback, null, 'at most one RAF'); callback = cb; return 1; },
    cancelFrame: () => { callback = null; },
    createCanvas: () => ({getContext: () => ({createImageData: () => ({data: new Uint8ClampedArray(392 * 272 * 4)}), putImageData(image) { pixels = image.data.slice(); }})}),
    onFrame() { frameDone?.(); },
    onStatus(status) { if (status.state === 'error') frameError?.(new Error(status.error)); },
  });
  return {adapter, get pixels() { return pixels; },
    async step(n = 1) {
      for (let i = 0; i < n; i++) {
        assert.ok(callback, `RAF exists in ${adapter.status.state}`); const cb = callback; callback = null;
        await new Promise((resolve, reject) => {
          const timeout = setTimeout(() => reject(new Error('No actual C64 frame arrived.')), 6000);
          frameDone = () => { clearTimeout(timeout); frameDone = frameError = null; resolve(); };
          frameError = error => { clearTimeout(timeout); frameDone = frameError = null; reject(error); };
          cb(time); time += 1000 / C64_FRAMERATE;
        });
      }
    },
    async stop() { await adapter.stop(); await Promise.all(exits); assert.equal(callback, null); },
  };
}
function difference(a, b) {
  let pixels = 0; const coords = [];
  for (let i = 0; i < a.length; i += 4) if (a[i] !== b[i] || a[i + 1] !== b[i + 1] || a[i + 2] !== b[i + 2]) { pixels++; coords.push([i / 4 % 392, Math.floor(i / 4 / 392)]); }
  return {pixels, bounds: coords.length ? {left: Math.min(...coords.map(c => c[0])), top: Math.min(...coords.map(c => c[1])), right: Math.max(...coords.map(c => c[0])), bottom: Math.max(...coords.map(c => c[1]))} : null};
}
// Lossless PNG of exact RGBA framebuffer bytes, no retouching or simulated UI.
function png(rgba) {
  const crc = bytes => { let c = 0xffffffff; for (const byte of bytes) { c ^= byte; for (let bit = 0; bit < 8; bit++) c = (c >>> 1) ^ ((c & 1) ? 0xedb88320 : 0); } return (c ^ 0xffffffff) >>> 0; };
  const chunk = (type, data) => { const b = Buffer.alloc(data.length + 12); b.writeUInt32BE(data.length); b.write(type, 4); Buffer.from(data).copy(b, 8); b.writeUInt32BE(crc(b.subarray(4, -4)), b.length - 4); return b; };
  const header = Buffer.alloc(13); header.writeUInt32BE(392); header.writeUInt32BE(272, 4); header[8] = 8; header[9] = 6;
  const rows = Buffer.alloc(272 * (392 * 4 + 1)); for (let y = 0; y < 272; y++) Buffer.from(rgba.subarray(y * 1568, (y + 1) * 1568)).copy(rows, y * 1569 + 1);
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', header), chunk('IDAT', deflateSync(rows)), chunk('IEND', Buffer.alloc(0))]);
}


test('real compiler → production C64 Worker → VIC sprite/CIA joystick → source edit → native reimport', {timeout: 30000}, async () => {
  const original = await build(source), p = player(), reopened = player();
  try {
    const programHash = hash(original.program);
    await p.adapter.start({program: original.program, filename: 'FIREFLY.PRG'});
    assert.equal(hash(original.program), programHash, 'caller PRG is not detached or mutated');
    await p.step(5); const initial = p.pixels.slice();
    assert.equal(initial.length, 426496);
    assert.equal(hash(initial), 'a2aafa7d584155d7e6d4e2eb589443c38a3c2ef81c26cfd74a3e8ce2108fea5b');
    for (let i = 3; i < initial.length; i += 4) assert.equal(initial[i], 255);
    await p.step(12); assert.equal(hash(p.pixels), hash(initial), 'idle control is stationary');
    p.adapter.key('ArrowRight', true); await p.step(12); p.adapter.key('ArrowRight', false); await p.step(2);
    const moved = p.pixels.slice(), movedDelta = difference(initial, moved);
    assert.ok(movedDelta.pixels > 0 && movedDelta.pixels < 1000, 'CIA joystick moves genuine VIC sprite only');
    p.adapter.key('Space', true); await p.step(3); const palette = p.pixels.slice(), paletteDelta = difference(moved, palette);
    assert.ok(paletteDelta.pixels > 1000, 'fire changes genuine VIC background register');
    await p.step(8); assert.equal(hash(p.pixels), hash(palette), 'held fire does not repeatedly toggle');
    p.adapter.releaseKeys(); await p.step(2); p.adapter.key('Space', true); await p.step(3); p.adapter.key('Space', false); await p.step(2);
    assert.equal(hash(p.pixels), hash(moved), 'second fire edge restores background');
    p.adapter.key('ArrowRight', true); p.adapter.pause(true); assert.equal(p.adapter.status.state, 'paused');
    assert.equal(p.adapter.key('ArrowRight', true), false); p.adapter.pause(false); await p.step(3);
    assert.equal(hash(p.pixels), hash(moved), 'pause releases held joystick');
    const imported = new Uint8Array(await new Blob([original.program]).arrayBuffer());
    assert.equal(hash(imported), original.binarySha256); await p.stop();
    await reopened.adapter.start({program: imported}); await reopened.step(5);
    assert.equal(hash(reopened.pixels), hash(initial), 'native PRG export/reimport cold-boots identically'); await reopened.stop();
    const editedSource = source.replace('START_X = 160', 'START_X = 192'); assert.notEqual(editedSource, source);
    const editedBuild = await build(await new Blob([editedSource]).text());
    assert.notEqual(editedBuild.binarySha256, original.binarySha256);
    await p.adapter.start({program: editedBuild.program}); await p.step(5); const edited = p.pixels.slice(), editedDelta = difference(initial, edited);
    assert.ok(editedDelta.pixels > 0 && editedDelta.pixels < 1000);
    const evidence = {
      evidence: 'Real ca65/ld65 WASM and exact production C64 Worker, freestanding chips WASM and MEGA65 Open ROMs. Node file-fetch/Canvas bridges. No browser/WebGL or physical-machine claim.',
      emulator: {name: 'floooh/chips', sourceCommit: '9e88298ce56319953ac7a43213a1120359f7a3a6', region: 'PAL', width: 392, height: 272, frameRate: C64_FRAMERATE},
      boot: 'Real replacement firmware reaches READY; real RUN command executes PRG BASIC SYS2061 stub; no forced PC.',
      compilerVersion: original.compilerVersion, sourceSha256: original.sourceSha256, prgSha256: original.binarySha256,
      initialFrameSha256: hash(initial), movedFrameSha256: hash(moved), movedDelta,
      paletteFrameSha256: hash(palette), paletteDelta, editedSourceSha256: editedBuild.sourceSha256,
      editedPrgSha256: editedBuild.binarySha256, editedFrameSha256: hash(edited), editedDelta,
      exportReimportIdentical: true, heldKeyReleasedOnPause: true, originalSourceAuthorship: 'Assistant-authored original homebrew and pixel art.',
    };
    if (process.env.C64_WRITE_EVIDENCE === '1') {
      const directory = new URL('../artifacts/browser-c64/', import.meta.url); await mkdir(directory, {recursive: true});
      await writeFile(new URL('runtime-e2e.json', directory), JSON.stringify(evidence, null, 2) + '\n');
      for (const [name, bytes] of Object.entries({initial, moved, palette, edited})) await writeFile(new URL(name + '.png', directory), png(bytes));
      await writeFile(new URL('FRAME-CAPTURES.md', directory), '# Real C64 framebuffer captures\n\nThese 392×272 PNGs are lossless output from the real chips WASM 6510/VIC-II/CIA core running Firefly Field in a Node Worker. They are not browser screenshots or mockups.\n\n- initial.png: five frames after genuine Open ROMs boot, quickload and RUN.\n- moved.png: twelve frames of joystick Right move the hardware sprite.\n- palette.png: a fire-button edge changes the VIC background register.\n- edited.png: original source START_X changed from 160 to 192 and rebuilt with real ca65/ld65 WASM.\n\nRegenerate with C64_WRITE_EVIDENCE=1 node --test tests/test_c64_e2e.mjs. Exact hashes and pixel bounds: runtime-e2e.json.\n');
    }
    console.log(JSON.stringify(evidence, null, 2));
  } finally { await p.stop(); await reopened.stop(); }
});

test('actual 6510 reads joystick bits, keyboard matrix and CIA timer through memory-mapped I/O', {timeout: 15000}, async () => {
  const probe = await build(`.segment "CODE"
sei
lda #$35
sta $01
lda #0
sta $dc02
sta $dc03
lda #$ff
sta $dc04
sta $dc05
lda #$11
sta $dc0e
loop:
lda #0
sta $dc02
lda $dc00
sta $c000
lda #$ff
sta $dc02
lda #$fd
sta $dc00
lda $dc01
sta $c001
lda $dc04
sta $c002
jmp loop
`);
  const core = await createC64Core(probe.program, {readAsset});
  try {
    assert.match(core.bootScreen, /OPEN ROMS/); assert.match(core.bootScreen, /READY\./);
    core.frame(); assert.equal(core.inspect(0xc000).ram[0] & 31, 31);
    const timer = core.inspect(0xc002).ram[0]; core.frame(); assert.notEqual(core.inspect(0xc002).ram[0], timer);
    for (const [key, bit] of Object.entries(C64_JOYSTICK_KEYS)) {
      core.key(key, true); core.frame(); assert.equal(core.inspect(0xc000).ram[0] & 31, 31 ^ bit, key);
      core.key(key, false); core.frame(); assert.equal(core.inspect(0xc000).ram[0] & 31, 31);
    }
    assert.equal(core.inspect(0xc001).ram[0] & 4, 4);
    core.key('KeyA', true); core.frame(2); assert.equal(core.inspect(0xc001).ram[0] & 4, 0, 'CIA line 1, column 2 is A');
    core.releaseKeys(); core.frame(2); assert.equal(core.inspect(0xc001).ram[0] & 4, 4);
    assert.throws(() => core.frame(4), /batch/); assert.throws(() => core.key('KeyA', 1), /boolean/);
  } finally { core.dispose(); }
  assert.throws(() => core.frame(), /disposed/);
});

test('actual worker startup can be cancelled and restarted without leaking workers', {timeout: 10000}, async () => {
  const result = await build(source), p = player();
  try {
    const start = p.adapter.start({program: result.program}); await p.stop(); await start;
    assert.equal(p.adapter.status.state, 'idle'); await p.adapter.start({program: result.program}); await p.step(3);
    assert.equal(p.adapter.status.frames, 3);
  } finally { await p.stop(); }
});

test('a genuinely blocked disposable Worker is terminated by the main-thread watchdog', {timeout: 10000}, async () => {
  const result = await build(source);
  let queued, worker, exit, errorSeen;
  const error = new Promise(resolve => { errorSeen = resolve; });
  const adapter = createBrowserC64Adapter({
    workerFactory() {
      // Deliberately stalled ORIGINAL test transport, not emulator evidence.
      worker = new Worker(`const {parentPort} = require('node:worker_threads'); parentPort.on('message', m => { if (m.type === 'load') parentPort.postMessage({type:'ready'}); if (m.type === 'frame') for (;;) {} });`, {eval: true});
      exit = new Promise(resolve => worker.once('exit', resolve));
      const bridge = {postMessage: (data, transfer) => worker.postMessage(data, transfer), terminate: () => worker.terminate()};
      worker.on('message', data => bridge.onmessage?.({data}));
      worker.on('error', e => bridge.onerror?.({message: e.message, preventDefault() {}})); return bridge;
    },
    setTimer: (callback, ms) => setTimeout(callback, ms === 2000 ? 100 : ms),
    requestFrame: cb => { queued = cb; return 1; }, cancelFrame: () => { queued = null; },
    createCanvas: () => ({getContext: () => ({createImageData: () => ({data: new Uint8ClampedArray(426496)}), putImageData() { assert.fail('Stalled worker cannot render a frame.'); }})}),
    onStatus(status) { if (status.state === 'error') errorSeen(status); },
  });
  try {
    await adapter.start({program: result.program}); queued(0);
    const status = await error; assert.match(status.error, /frame timed out/); await exit;
    assert.equal(adapter.status.state, 'error'); assert.equal(adapter.status.frames, 0);
  } finally { await adapter.stop(); if (exit) await exit; }
});

test('missing or malformed local firmware fails without a replacement image', async () => {
  const result = await build(source);
  await assert.rejects(createC64Core(result.program, {readAsset: async () => { throw new Error('404 missing local asset'); }}), /404/);
  await assert.rejects(createC64Core(result.program, {readAsset: async url => url.pathname.endsWith('basic_generic.rom') ? new Uint8Array(8191) : readAsset(url)}), /expected 8192/);
});

test('6510 KIL software cannot prevent bounded hardware stepping or disposal', async () => {
  const result = await build('.segment "CODE"\nsei\n.byte $02\n');
  const core = await createC64Core(result.program, {readAsset});
  try { assert.equal(core.frame(3).frames, 3); }
  finally { core.dispose(); }
  assert.throws(() => core.frame(), /disposed/);
});

test('physical C64 space and cursor aliases drive the keyboard matrix, never joystick shortcuts', async () => {
  const probe=await build(`.segment "CODE"
sei
lda #$35
sta $01
lda #0
sta $dc03
loop:
lda #0
sta $dc02
lda $dc00
sta $c010
lda #$ff
sta $dc02
lda #$7f
sta $dc00
lda $dc01
sta $c011
lda #$fe
sta $dc00
lda $dc01
sta $c012
jmp loop
`);
  const core=await createC64Core(probe.program,{readAsset});
  try {
    core.frame(2);const idle=core.inspect(0xc010,3).ram;assert.equal(idle[0]&31,31);
    core.key('C64Space',true);core.frame(2);const space=core.inspect(0xc010,3).ram;
    assert.equal(space[0]&31,31,'physical space does not pull joystick fire');assert.equal(space[1]&16,0,'physical space closes CIA row 7, column 4');
    core.releaseKeys();core.frame(2);assert.equal(core.inspect(0xc011).ram[0]&16,16);
    for(const [code,bit] of [['C64CursorDown',128],['C64CursorRight',4]]) {
      core.key(code,true);core.frame(2);assert.equal(core.inspect(0xc012).ram[0]&bit,0,code+' reaches actual cursor matrix contact');assert.equal(core.inspect(0xc010).ram[0]&31,31,'cursor is not a joystick direction');core.releaseKeys();core.frame(2);
    }
    core.key('Space',true);core.frame(2);assert.equal(core.inspect(0xc010).ram[0]&16,0,'desktop shortcut still provides joystick fire');
  } finally {core.dispose();}
});
