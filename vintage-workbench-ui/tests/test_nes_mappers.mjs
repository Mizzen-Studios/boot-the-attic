import test from 'node:test';
import assert from 'node:assert/strict';
import {Worker} from 'node:worker_threads';
import {createHash} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import {createNesCore} from '../src/emulators/nes-core.mjs';
import {validateNesROM, inspectNesROM, NES_MAX_ROM_BYTES} from '../src/emulators/nes-format.mjs';
import {createBrowserNesAdapter} from '../src/emulators/browser-nes.js';
import {cartridge, mapperDiagnostic} from './fixtures/nes-mapper-diagnostics.mjs';

const hash = bytes => createHash('sha256').update(bytes).digest('hex');

test('board-specific import sizes are accepted without changing caller bytes', () => {
  for (const mapper of [2, 7]) for (const prg of [2, 4, 8, 16]) {
    const rom = cartridge(mapper, prg, 0); const before = hash(rom);
    assert.equal(validateNesROM(rom), rom); assert.equal(inspectNesROM(rom).mapper, mapper); assert.equal(hash(rom), before);
  }
  for (const prg of [1, 2]) for (const chr of [1, 2, 4]) assert.equal(validateNesROM(cartridge(3, prg, chr))[6], 0x30);
  assert.equal(cartridge(7, 16, 0).length, NES_MAX_ROM_BYTES);
});
test('unsupported boards, bank layouts, bad lengths and saved-game flags fail before execution', () => {
  for (const [mapper, prg, chr, error] of [[1, 2, 1, /mapper 1/], [4, 2, 1, /mapper 4/], [16, 2, 1, /mapper 16/],
    [2, 1, 0, /PRG/], [2, 3, 0, /PRG/], [2, 2, 1, /CHR RAM/], [7, 1, 0, /PRG/], [7, 2, 1, /CHR RAM/],
    [3, 4, 1, /PRG/], [3, 2, 0, /CHR/], [3, 2, 3, /CHR/], [3, 2, 8, /CHR/]]) assert.throws(() => validateNesROM(cartridge(mapper, prg, chr)), error);
  for (const mapper of [2, 3, 7]) {
    const rom = mapperDiagnostic(mapper); rom[6] |= 2; assert.throws(() => validateNesROM(rom), /Battery/);
    rom[6] &= ~2; assert.throws(() => validateNesROM(rom.slice(0, -1)), /length/);
    rom[9] = 1; assert.throws(() => validateNesROM(rom), /NTSC/);
  }
});
for (const mapper of [2, 3, 7]) test(`mapper ${mapper}: original 6502 program switches actual PRG/CHR banks and PPU state`, () => {
  const rom = mapperDiagnostic(mapper); const before = hash(rom); const core = createNesCore(rom);
  try {
    const {rgba, frames} = core.frame(2); const state = core.inspect(0, 128);
    assert.equal(frames, 2); assert.equal(rgba.length, 256 * 240 * 4); assert.equal(state.mapper, mapper);
    assert.equal(state.ram[0x7f], 0xa5, 'CPU reached completion marker');
    if (mapper === 2) assert.deepEqual([...state.ram.slice(0, 5)], [0x20, 0x21, 0x22, 0x23, 0x23]);
    if (mapper === 3) assert.deepEqual([...state.ram.slice(0, 4)], [0x40, 0x41, 0x42, 0x43]);
    if (mapper === 7) { assert.equal(state.ram[8], 0x33, 'AxROM starts with single-screen mapping, independent of H/V header bit'); assert.deepEqual([...state.ram.slice(0, 2)], [0x20, 0x21]); assert.deepEqual([...state.ram.slice(4, 8)], [0x2a, 0x15, 0x2a, 0x15]); }
    state.ram.fill(0); assert.equal(core.inspect(0x7f, 1).ram[0], 0xa5, 'inspection cannot mutate memory');
    assert.throws(() => core.inspect(-1, 1), /range/); assert.throws(() => core.inspect(65535, 2), /range/);
    assert.equal(hash(rom), before); console.log(JSON.stringify({mapper, diagnosticSha256:before, frames, marker:core.inspect(0x7f, 1).ram[0], frameSha256:hash(rgba)}));
  } finally { core.dispose(); }
  assert.throws(() => core.inspect(), /disposed/);
});
for (const mapper of [2, 3, 7]) test(`mapper ${mapper}: production adapter and Worker boot the banked diagnostic`, {timeout:10000}, async () => {
  let tick, frameResolve, frameReject; const outputs = []; const exits = [];
  const adapter = createBrowserNesAdapter({
    workerFactory() {
      const worker = new Worker(new URL('./fixtures/nes-node-worker.mjs', import.meta.url));
      const bridge = {postMessage:(data,transfer)=>worker.postMessage(data,transfer),terminate:()=>worker.terminate()};
      worker.on('message',data=>bridge.onmessage?.({data})); worker.on('error',e=>bridge.onerror?.({message:e.message}));
      exits.push(new Promise(resolve=>worker.once('exit',resolve))); return bridge;
    },
    createCanvas:()=>({getContext:()=>({createImageData:()=>({data:new Uint8ClampedArray(256*240*4)}),putImageData(){}})}),
    requestFrame:callback=>{tick=callback;return 1;},cancelFrame:()=>{tick=null;},
    onFrame:()=>frameResolve?.(), onStatus:status=>{if(status.state==='error')frameReject?.(new Error(status.error));}, onOutput:text=>outputs.push(text),
  });
  try {
    const rom = mapperDiagnostic(mapper), before = hash(rom); await adapter.start({program:rom});
    await new Promise((resolve,reject)=>{const timer=setTimeout(()=>reject(new Error('No worker frame')),5000);frameResolve=()=>{clearTimeout(timer);resolve();};frameReject=e=>{clearTimeout(timer);reject(e);};tick(0);});
    assert.equal(adapter.status.frames,1); assert.equal(hash(rom),before); assert.ok(outputs.some(line=>line.includes(`mapper ${mapper}`)));
  } finally { await adapter.stop(); await Promise.all(exits); assert.equal(tick,null); }
});
test('native picker uses the same shared limit as the actual validator', async () => {
  const room = await readFile(new URL('../src/room.js',import.meta.url),'utf8');
  assert.match(room,/import \{ NES_MAX_ROM_BYTES \} from '.\/emulators\/nes-format.mjs'/);
  assert.match(room,/id==='nes'\?NES_MAX_ROM_BYTES/);
});
