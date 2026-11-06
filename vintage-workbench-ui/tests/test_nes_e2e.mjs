// Real CPU/PPU/controller execution in Node Workers, with real ca65/ld65 WASM.
// Canvas is a pixel-capturing test double. This is NOT browser or WebGL QA.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile, writeFile, mkdir} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {Worker} from 'node:worker_threads';
import {deflateSync} from 'node:zlib';
import {compileInWorker} from '../src/compilers/cc65-core.mjs';
import {createBrowserNesAdapter} from '../src/emulators/browser-nes.js';
import {NES_FRAMERATE} from '../src/emulators/nes-format.mjs';

const hash = bytes => createHash('sha256').update(bytes).digest('hex');
const source = await readFile(new URL('../src/examples/lantern-patrol.asm', import.meta.url), 'utf8');
const wasmBinary = {};
for (const name of ['ca65', 'ld65']) wasmBinary[name] = await readFile(new URL(`../src/vendor/cc65/${name}.wasm`, import.meta.url));
function player() {
  let callback = null, pixels = null, time = 0, frameDone = null, frameError = null;
  const workers = [], exits = [];
  const adapter = createBrowserNesAdapter({
    workerFactory() {
      const worker = new Worker(new URL('./fixtures/nes-node-worker.mjs', import.meta.url));
      const bridge = {postMessage: (message, transfer) => worker.postMessage(message, transfer), terminate: () => worker.terminate()};
      worker.on('message', data => bridge.onmessage?.({data}));
      worker.on('error', error => bridge.onerror?.({message: error.message, preventDefault() {}}));
      exits.push(new Promise(resolve => worker.once('exit', resolve))); workers.push(worker); return bridge;
    },
    requestFrame: cb => { assert.equal(callback, null, 'at most one RAF'); callback = cb; return 1; },
    cancelFrame: () => { callback = null; },
    createCanvas: () => ({getContext: () => ({createImageData: () => ({data: new Uint8ClampedArray(256 * 240 * 4)}), putImageData(image) { pixels = image.data.slice(); }})}),
    onFrame() { frameDone?.(); },
    onStatus(status) { if (status.state === 'error') frameError?.(new Error(status.error)); },
  });
  return {adapter, get pixels() { return pixels; },
    async step(n = 1) {
      for (let i = 0; i < n; i++) {
        assert.ok(callback, `RAF exists in ${adapter.status.state}`); const cb = callback; callback = null;
        await new Promise((resolve, reject) => {
          const timeout = setTimeout(() => reject(new Error('No actual NES frame arrived.')), 6000);
          frameDone = () => { clearTimeout(timeout); frameDone = frameError = null; resolve(); };
          frameError = error => { clearTimeout(timeout); frameDone = frameError = null; reject(error); };
          cb(time); time += 1000 / NES_FRAMERATE;
        });
      }
    },
    async stop() { await adapter.stop(); await Promise.all(exits); assert.equal(callback, null); },
  };
}
function difference(a, b) {
  let pixels = 0; const coords = [];
  for (let i = 0; i < a.length; i += 4) if (a[i] !== b[i] || a[i + 1] !== b[i + 1] || a[i + 2] !== b[i + 2]) { pixels++; coords.push([i / 4 % 256, Math.floor(i / 4 / 256)]); }
  return {pixels, bounds: coords.length ? {left: Math.min(...coords.map(c => c[0])), top: Math.min(...coords.map(c => c[1])), right: Math.max(...coords.map(c => c[0])), bottom: Math.max(...coords.map(c => c[1]))} : null};
}
// Lossless PNG of exact RGBA framebuffer bytes, no retouching or simulated UI.
function png(rgba) {
  const crc = bytes => { let c = 0xffffffff; for (const byte of bytes) { c ^= byte; for (let bit = 0; bit < 8; bit++) c = (c >>> 1) ^ ((c & 1) ? 0xedb88320 : 0); } return (c ^ 0xffffffff) >>> 0; };
  const chunk = (type, data) => { const b = Buffer.alloc(data.length + 12); b.writeUInt32BE(data.length); b.write(type, 4); Buffer.from(data).copy(b, 8); b.writeUInt32BE(crc(b.subarray(4, -4)), b.length - 4); return b; };
  const header = Buffer.alloc(13); header.writeUInt32BE(256); header.writeUInt32BE(240, 4); header[8] = 8; header[9] = 6;
  const rows = Buffer.alloc(240 * (256 * 4 + 1)); for (let y = 0; y < 240; y++) Buffer.from(rgba.subarray(y * 1024, (y + 1) * 1024)).copy(rows, y * 1025 + 1);
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', header), chunk('IDAT', deflateSync(rows)), chunk('IEND', Buffer.alloc(0))]);
}

test('real compile → real Worker NES CPU/PPU → input → pause/release → native reimport → source edit', {timeout: 30000}, async () => {
  const original = await compileInWorker(source, {wasmBinary}); const p = player(); const reopened = player();
  try {
    const originalHash = hash(original.program);
    await p.adapter.start({program: original.program, filename: 'LANTERN.NES'});
    assert.equal(hash(original.program), originalHash, 'adapter does not detach or mutate caller-owned ROM');
    await p.step(60); const initial = p.pixels.slice();
    assert.equal(p.adapter.status.frames, 60); assert.equal(initial.length, 245760);
    assert.equal(hash(initial), '2020717fa4d9d37bb0eaf2a35cb5ab118a3b750cc025d212df894954f5c9ad04');
    for (let i = 3; i < initial.length; i += 4) assert.equal(initial[i], 255);
    // An idle control run proves changes below aren't an autonomous animation.
    await p.step(12); assert.equal(hash(p.pixels), hash(initial));
    p.adapter.key('ArrowRight', true); await p.step(12); p.adapter.key('ArrowRight', false); await p.step(2);
    const moved = p.pixels.slice(); const movedDelta = difference(initial, moved);
    assert.ok(movedDelta.pixels > 0 && movedDelta.pixels <= 128); assert.ok(movedDelta.bounds.left >= 112 && movedDelta.bounds.right <= 132);
    assert.equal(movedDelta.bounds.top, 113); assert.equal(movedDelta.bounds.bottom, 120);
    p.adapter.key('KeyZ', true); await p.step(3); const palette = p.pixels.slice(); const paletteDelta = difference(moved, palette);
    assert.ok(paletteDelta.pixels > 1000, 'A toggles real background palette through PPU I/O');
    await p.step(8); assert.equal(hash(p.pixels), hash(palette), 'held A does not repeatedly toggle');
    p.adapter.releaseKeys(); await p.step(2); p.adapter.key('KeyZ', true); await p.step(3); p.adapter.key('KeyZ', false); await p.step(2);
    assert.equal(hash(p.pixels), hash(moved), 'second A edge restores original palette');
    p.adapter.key('ArrowRight', true); p.adapter.pause(true); assert.equal(p.adapter.status.state, 'paused');
    assert.equal(p.adapter.key('ArrowRight', true), false); p.adapter.pause(false); await p.step(3);
    assert.equal(hash(p.pixels), hash(moved), 'pause releases held inputs before next frame');
    // Native binary export/import preserves the exact ROM; a fresh worker reboots it.
    const imported = new Uint8Array(await new Blob([original.program]).arrayBuffer());
    assert.equal(hash(imported), original.binarySha256); await p.stop();
    await reopened.adapter.start({program: imported}); await reopened.step(60);
    assert.equal(hash(reopened.pixels), hash(initial)); await reopened.stop();
    const editedSource = source.replace('START_X = 112', 'START_X = 128'); assert.notEqual(editedSource, source);
    const importedSource = await new Blob([editedSource], {type: 'text/plain'}).text();
    const editedBuild = await compileInWorker(importedSource, {wasmBinary});
    assert.notEqual(editedBuild.sourceSha256, original.sourceSha256); assert.notEqual(editedBuild.binarySha256, original.binarySha256);
    await p.adapter.start({program: editedBuild.program}); await p.step(60); const edited = p.pixels.slice();
    const editedDelta = difference(initial, edited); assert.ok(editedDelta.pixels > 0 && editedDelta.pixels <= 128);
    const evidence = {
      evidence: 'Node real ca65/ld65 WASM and exact production JSNES module Worker via Node bridge. Canvas is a pixel-capturing test double. No browser/WebGL/hardware claim.',
      emulator: {name: 'JSNES', version: '2.1.0', sourceCommit: 'cbad9f1db57dfb275b90ffa26f9c479c355d8d5c', region: 'NTSC', mapper: 0, width: 256, height: 240},
      compilerVersion: original.compilerVersion, sourceSha256: original.sourceSha256, romSha256: original.binarySha256,
      initialFrameSha256: hash(initial), movedFrameSha256: hash(moved), movedDelta,
      paletteFrameSha256: hash(palette), paletteDelta,
      editedSourceSha256: editedBuild.sourceSha256, editedRomSha256: editedBuild.binarySha256, editedFrameSha256: hash(edited), editedDelta,
      exportReimportIdentical: true, heldKeyReleasedOnPause: true, originalSourceAuthorship: 'Assistant-authored; new Kiro request was blocked before response.',
    };
    if (process.env.NES_WRITE_EVIDENCE === '1') {
      const directory = new URL('../artifacts/browser-nes/', import.meta.url); await mkdir(directory, {recursive: true});
      await writeFile(new URL('runtime-e2e.json', directory), JSON.stringify(evidence, null, 2) + '\n');
      for (const [name, bytes] of Object.entries({initial, moved, palette, edited})) await writeFile(new URL(name + '.png', directory), png(bytes));
      await writeFile(new URL('FRAME-CAPTURES.md', directory), '# Actual NES framebuffer captures\n\nThese four 256×240 PNGs contain lossless JSNES CPU/PPU output from the original Lantern Patrol homebrew, executed in a Node Worker. They are not browser screenshots or mockups.\n\n- initial.png: 60 emulated frames after reset.\n- moved.png: held Right input moves the hardware sprite.\n- palette.png: A changes the star palette through real PPU registers.\n- edited.png: START_X changed from 112 to 128, recompiled by actual ca65/ld65 WASM, then booted in a fresh worker.\n\nExact hashes and changed-pixel bounds are in runtime-e2e.json. Regenerate using NES_WRITE_EVIDENCE=1 node --test tests/test_nes_e2e.mjs.\n');
    }
    console.log(JSON.stringify(evidence, null, 2));
  } finally { await p.stop(); await reopened.stop(); }
});

test('actual worker startup can be cancelled and a subsequent fresh runtime still executes', {timeout: 10000}, async () => {
  const result = await compileInWorker(source, {wasmBinary}); const p = player();
  try {
    const start = p.adapter.start({program: result.program}); await p.stop(); await start;
    assert.equal(p.adapter.status.state, 'idle'); await p.adapter.start({program: result.program}); await p.step(5);
    assert.equal(p.adapter.status.frames, 5);
  } finally { await p.stop(); }
});

test('a crashing real CPU instruction reports an error and terminates without a substitute frame', {timeout: 10000}, async () => {
  const result = await compileInWorker(source, {wasmBinary}); const bytes = result.program.slice();
  const reset = bytes[16 + 0x7ffc] | (bytes[16 + 0x7ffd] << 8);
  bytes[16 + reset - 0x8000] = 0x02; // 6502 KIL opcode: intentional malformed-homebrew diagnostic.
  const p = player();
  try {
    await p.adapter.start({program: bytes}); await assert.rejects(p.step(), /invalid|crash|opcode/i);
    assert.equal(p.adapter.status.state, 'error'); assert.equal(p.pixels, null);
  } finally { await p.stop(); }
});

test('a genuinely blocked disposable Worker is terminated by the main-thread watchdog', {timeout: 10000}, async () => {
  const result = await compileInWorker(source, {wasmBinary});
  let queued, worker, exit, errorSeen;
  const error = new Promise(resolve => { errorSeen = resolve; });
  const adapter = createBrowserNesAdapter({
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
    createCanvas: () => ({getContext: () => ({createImageData: () => ({data: new Uint8ClampedArray(245760)}), putImageData() { assert.fail('Stalled worker cannot render a frame.'); }})}),
    onStatus(status) { if (status.state === 'error') errorSeen(status); },
  });
  try {
    await adapter.start({program: result.program}); queued(0);
    const status = await error; assert.match(status.error, /frame timed out/); await exit;
    assert.equal(adapter.status.state, 'error'); assert.equal(adapter.status.frames, 0);
  } finally { await adapter.stop(); if (exit) await exit; }
});
