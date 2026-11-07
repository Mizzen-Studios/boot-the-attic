// Actual RGBDS/ca65 WASM and production binjgb/JSNES CPU/video execution.
// Node-hosted canvas capture is not browser, Worker/CSP or hardware acceptance.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import vm from 'node:vm';
import {createFoundryPixels, generateFoundrySource} from '../src/sprite-foundry-core.mjs';
import {compileInWorker as compileGameBoy} from '../src/compilers/rgbds-core.mjs';
import {compileInWorker as compileNes} from '../src/compilers/cc65-core.mjs';
import {createBrowserGameBoyAdapter} from '../src/emulators/browser-gameboy.js';
import {createNesCore} from '../src/emulators/nes-core.mjs';
const read = path => readFile(new URL(path, import.meta.url));
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const rgbWasm = Object.fromEntries(await Promise.all(Object.entries({rgbasm: 'rgbasm-DJFpVymF.wasm', rgblink: 'rgblink-w5-xozLA.wasm', rgbfix: 'rgbfix-CIGuq3nM.wasm'}).map(async ([tool, name]) => [tool, await read('../src/vendor/rgbds/' + name)])));
const ccWasm = Object.fromEntries(await Promise.all(['ca65', 'ld65'].map(async name => [name, await read('../src/vendor/cc65/' + name + '.wasm')])));
const gbWrapper = (await read('../src/vendor/binjgb/binjgb.js')).toString(), gbWasm = await read('../src/vendor/binjgb/binjgb.wasm');
async function gameboyCore(program) {
  const context = vm.createContext({console, WebAssembly, Uint8Array, Int8Array, Uint16Array, Int16Array, Uint32Array, Int32Array, Float32Array, Float64Array, ArrayBuffer, TextDecoder, TextEncoder, setTimeout, clearTimeout, performance, URL});
  vm.runInContext(gbWrapper, context);
  let callback, rgba, time = 0;
  const adapter = createBrowserGameBoyAdapter({
    runtimeFactory: options => context.Binjgb({...options, wasmBinary: gbWasm}),
    requestFrame: fn => {callback = fn; return 1;}, cancelFrame: () => {callback = null;},
    createCanvas: () => ({getContext: () => ({createImageData: () => ({data: new Uint8ClampedArray(160 * 144 * 4)}), putImageData: image => {rgba = image.data.slice();}})}),
  });
  await adapter.start({program});
  return {
    frame() {assert.ok(callback, 'production adapter schedules a frame'); const fn = callback; callback = null; fn(time); time += 1000 / 60; return {rgba};},
    key: (...args) => adapter.key(...args),
    releaseKeys() {for (const key of ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'KeyZ']) adapter.key(key, false);},
    dispose: () => adapter.stop(),
  };
}
const targets = [
  {id: 'gameboy', sample: 'ghost-garden.asm', width: 160, x: 72, y: 56, compile: source => compileGameBoy(source, {wasmBinary: rgbWasm}), core: gameboyCore, bytes: 32768},
  {id: 'nes', sample: 'lantern-patrol.asm', width: 256, x: 112, y: 113, compile: source => compileNes(source, {wasmBinary: ccWasm}), core: createNesCore, bytes: 40976},
];
const frames = (core, count = 60) => {let frame; for (let i = 0; i < count; i++) frame = core.frame(); assert.ok(frame?.rgba); return frame.rgba;};
const pixel = (frame, width, x, y) => Array.from(frame.subarray((y * width + x) * 4, (y * width + x) * 4 + 4));
const composite = (background, art, colors, width, x, y) => {
  const expected = background.slice();
  for (let index = 0; index < 64; index++) if (art[index]) expected.set(colors[art[index]], ((y + Math.floor(index / 8)) * width + x + index % 8) * 4);
  return expected;
};
const difference = (a, b) => {let n = 0; for (let i = 0; i < a.length; i += 4) if (a[i] !== b[i] || a[i + 1] !== b[i + 1] || a[i + 2] !== b[i + 2]) n++; return n;};

const drawings = [
  {name: 'asymmetric spark', make() {const pixels = createFoundryPixels('spark'); pixels[0] = 2; pixels[7] = 1; pixels[56] = 3; return pixels;}},
  {name: 'edges and transparent holes', make() {
    const pixels = Array(64).fill(0);
    for (let x = 0; x < 8; x++) {pixels[x] = x % 4; pixels[56 + x] = (x + 1) % 4;}
    for (let y = 1; y < 7; y++) {pixels[y * 8] = y % 4; pixels[y * 8 + 7] = (y + 2) % 4;}
    pixels[10] = 3; pixels[29] = 1; pixels[43] = 2;
    return pixels;
  }},
  {name: 'deterministic scattered pixels', make() {
    let seed = 0x5ec0d1fe;
    return Array.from({length: 64}, () => {seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return (seed >>> 24) & 3;});
  }},
];
for (const target of targets) for (const drawingCase of drawings) test(`${target.id}: ${drawingCase.name} compiles, reaches exact framebuffer cells, moves and reimports`, {timeout: 30000}, async () => {
  const template = (await read('../src/examples/' + target.sample)).toString();
  // All four indices, corners and an asymmetric shape expose transpose, flip,
  // wrong tile, reversed bitplane and transparency errors.
  const art = drawingCase.make();
  assert.deepEqual([...new Set(art)].sort(), [0, 1, 2, 3], 'each runtime case exercises every index');
  const blank = await generateFoundrySource(target.id, Array(64).fill(0), template);
  const drawing = await generateFoundrySource(target.id, art, template);
  const blankBuild = await target.compile(blank.source), build = await target.compile(drawing.source);
  assert.equal(build.program.length, target.bytes);
  assert.equal(build.sourceSha256, sha(drawing.source));
  assert.equal(build.binarySha256, sha(build.program));
  assert.notEqual(build.binarySha256, blankBuild.binarySha256);
  const bgCore = await target.core(blankBuild.program), drawCore = await target.core(build.program);
  const colors = {0: null};
  try {
    const background = frames(bgCore), initial = frames(drawCore);
    // Palette references use literal assembly bytes written independently of
    // Foundry's encoder. Only the actual rendered colors are sampled; the
    // expected 64-cell placement is computed independently from the drawing.
    for (const index of [1, 2, 3]) {
      const low = index & 1 ? '$FF' : '$00', high = index & 2 ? '$FF' : '$00';
      const raw = target.id === 'gameboy'
        ? '    DB ' + Array(8).fill(low + ',' + high).join(',')
        : '.byte ' + [...Array(8).fill(low), ...Array(8).fill(high)].join(',');
      const control = await target.compile(blank.source.replace(blank.assembly, raw));
      const core = await target.core(control.program);
      try {colors[index] = pixel(frames(core), target.width, target.x, target.y);} finally {await core.dispose();}
    }
    assert.equal(new Set([1, 2, 3].map(i => colors[i].join(','))).size, 3, 'each nonzero index maps to a distinct hardware color');
    assert.deepEqual(initial, composite(background, art, colors, target.width, target.x, target.y), 'every screen pixel equals native background plus the exact 8x8 drawing; index 0 stays transparent');
    const changedPixels = difference(initial, background);
    assert.ok(changedPixels > 0 && changedPixels <= 64);
    assert.equal(sha(frames(drawCore, 12)), sha(initial), 'idle art is stable');
    drawCore.key('ArrowRight', true); frames(drawCore, 12); drawCore.releaseKeys(); const moved = frames(drawCore, 3);
    const matchingShifts = Array.from({length: 16}, (_, i) => i + 1).filter(shift => sha(moved) === sha(composite(background, art, colors, target.width, target.x + shift, target.y)));
    assert.equal(matchingShifts.length, 1, 'native input translates every drawing cell without changing any other pixel');
    assert.ok(matchingShifts[0] >= 10 && matchingShifts[0] <= 13, 'right movement uses native frame logic');
    const stable = frames(drawCore, 10); assert.equal(sha(stable), sha(moved), 'key release stops movement');
    drawCore.key('KeyZ', true); const changedPalette = frames(drawCore, 4);
    assert.ok(difference(moved, changedPalette) > 1000, 'native A input still changes the background');
    assert.equal(sha(frames(drawCore, 8)), sha(changedPalette), 'held A does not repeatedly toggle');
    drawCore.releaseKeys(); frames(drawCore, 3); drawCore.key('KeyZ', true); frames(drawCore, 3); drawCore.releaseKeys();
    assert.equal(sha(frames(drawCore, 3)), sha(moved), 'second A press restores the previous palette');
    const exported = new Uint8Array(await new Blob([build.program]).arrayBuffer());
    assert.equal(sha(exported), build.binarySha256);
    const reopened = await target.core(exported);
    try {assert.equal(sha(frames(reopened)), sha(initial), 'native export/reimport restarts the exact drawing');} finally {await reopened.dispose();}
    console.log(JSON.stringify({target: target.id, drawing: drawingCase.name, scope: 'Node-hosted production compiler/CPU/video, not browser/hardware acceptance', sourceSha256: build.sourceSha256, nativeSha256: build.binarySha256, frameSha256: sha(initial), changedPixels, movementPixels: matchingShifts[0], all64IndexedCellsVerified: true, allOtherScreenPixelsUnchanged: true, inputAndNativeReimportVerified: true}));
  } finally {await bgCore.dispose(); await drawCore.dispose();}
});
