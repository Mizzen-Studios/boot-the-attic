// Tests for mapper-aware NES normal-play Save/Restore. Run: node --test nes-mapper-save.test.mjs
//
// Scope: NROM (mapper 0) is unchanged, UxROM (mapper 2) is supported, mappers 1, 3, 4 and 7 stay refused.
//
// Layers:
//  1. Adapter rules against a scripted fake Worker. The script only impersonates a faulty or lying
//     Worker; it never widens what the adapter accepts. The adapter has no test seam for the mapper list.
//  2. The real adapter driving the real Worker module and the real pinned core. Messages cross a
//     structured-clone boundary (with transfer lists) and are delivered asynchronously, like a Worker.
//     A restored run must equal an uninterrupted run of the same cartridge, frame by frame, comparing
//     SHA-1 digests of every full 256x240 RGBA picture. Nothing assumes that any pixel or picture repeats.
//  3. The real core and the real Worker message handler, directly.
// Nothing here uses a commercial ROM, and nothing is skipped: an import problem fails the file.
import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {createBrowserNesAdapter, nesCartridgeDigest, NES_PROVEN_PLAY_STATE_MAPPERS} from '../src/emulators/browser-nes.js';
import {createNesCore} from '../src/emulators/nes-core.mjs';
import {validateNesROM, inspectNesROM, NES_FRAMERATE} from '../src/emulators/nes-format.mjs';

const WIDTH = 256, HEIGHT = 240;
const FRAME_MS = 1000 / NES_FRAMERATE;           // one animation tick equals exactly one emulated frame
const MAPPERS = [1, 2, 3, 4, 7];
const REFUSED = [1, 3, 4, 7];
const SUPPORTED = [0, 2];
const RECORD_KEYS = ['version', 'mapper', 'frames', 'romLength', 'romSum', 'json'];
const sortedKeys = object => Object.keys(object).sort();
const sha = bytes => createHash('sha1').update(bytes).digest('hex');

// ---------------------------------------------------------------------------------------------
// Original synthetic ROMs. Tiny hand-assembled 6502 program, identical for every board except the
// bank-switch and bank-read snippets.
//   $0000 frame counter, $0001 selected bank = (counter >> 3) & 3, $0002 visible byte, $0003 IRQ count.
// Each frame: wait for vblank, select the bank, read a marker byte that is unique per bank, write it
// to palette entry $3F00 (the backdrop colour) and count the frame.
// Mapper 2 selects its bank only when the counter is a multiple of 8 and otherwise keeps the window it
// has, so for 7 frames out of 8 the picture depends on the restored PRG window, not just on the counter.
// ---------------------------------------------------------------------------------------------
const lda = a => [0xAD, a & 255, a >> 8];
const ldai = v => [0xA9, v];
const sta = a => [0x8D, a & 255, a >> 8];
const stax = a => [0x9D, a & 255, a >> 8];
const andi = v => [0x29, v];
const jmp = a => [0x4C, a & 255, a >> 8];
const LSR_A = [0x4A], TAX = [0xAA], CLI = [0x58];

const BOARDS = {
  0: {prg: 1, chr: 1, origin: 0xC000},
  1: {prg: 8, chr: 1, origin: 0xC000},
  2: {prg: 8, chr: 0, origin: 0xC000},
  3: {prg: 2, chr: 4, origin: 0x8000},
  4: {prg: 8, chr: 1, origin: 0xE000},
  7: {prg: 8, chr: 0, origin: 0x8000},
};
const MARK = 0x11; // marker for bank n is MARK + n + seed (always < 0x40, a valid palette index)

function buildCode(mapper, {irq}) {
  const {origin} = BOARDS[mapper];
  const c = [];
  const push = (...parts) => { for (const p of parts) c.push(...p); };
  push([0x78, 0xD8, 0xA2, 0xFF, 0x9A]);            // SEI CLD LDX #$FF TXS
  push(ldai(0), sta(0), sta(3));
  if (mapper === 1) {                               // MMC1: reset shift register, then control = $0E (PRG mode 3)
    push(ldai(0x80), sta(0x8000), ldai(0x0E));
    for (let i = 0; i < 5; i++) { push(sta(0x8000)); if (i < 4) push(LSR_A); }
  }
  if (mapper === 4) {                               // MMC3: IRQ off, mirroring; optional scanline IRQ every 32 lines
    push(ldai(0), sta(0xE000), sta(0xA000));
    if (irq) push(ldai(31), sta(0xC000), sta(0xC001), sta(0xE001), CLI);
  }
  const loop = origin + c.length;
  push(lda(0x2002), [0x10, 0xFB]);                  // wait: LDA $2002 ; BPL wait
  if (mapper === 2) {
    // Only when counter & 7 == 0: bank = (counter >> 3) & 3, then write it to the identity table
    // (the ROM byte equals the value, so there is no bus conflict). Otherwise BNE skips the whole block.
    const select = [...lda(0), ...LSR_A, ...LSR_A, ...LSR_A, ...andi(3), ...sta(1), ...lda(1), ...TAX, ...stax(origin + 0x200)];
    push(lda(0), andi(7), [0xD0, select.length], select);
  } else {
    push(lda(0), LSR_A, LSR_A, LSR_A, andi(3), sta(1));
    if (mapper === 3 || mapper === 7) push(lda(1), TAX, stax(origin + 0x200)); // identity table avoids bus conflicts
  }
  if (mapper === 1) { push(lda(1)); for (let i = 0; i < 5; i++) { push(sta(0xE000)); if (i < 4) push(LSR_A); } }
  if (mapper === 4) push(ldai(6), sta(0x8000), lda(1), sta(0x8001));
  if (mapper === 0) push(lda(0xC100));
  else if (mapper === 3) push(ldai(0x0F), sta(0x2006), ldai(0xF0), sta(0x2006), lda(0x2007), lda(0x2007)); // CHR byte via PPU
  else push(lda(0x8100));
  push(sta(2));
  if (irq) push(lda(3), andi(3), [0x4D, 0x02, 0x00], sta(2)); // EOR $0002: IRQ count perturbs the colour
  push(ldai(0x3F), sta(0x2006), ldai(0), sta(0x2006), lda(2), sta(0x2007));
  push(ldai(0), sta(0x2005), sta(0x2005), ldai(0x1E), sta(0x2001), [0xEE, 0x00, 0x00], jmp(loop));
  let irqAddress = origin;
  if (irq) { irqAddress = origin + c.length; push([0x48], sta(0xE000), sta(0xE001), [0xEE, 0x03, 0x00], [0x68], [0x40]); }
  if (c.length >= 0x100) throw new Error('synthetic code overlaps the marker area');
  return {code: c, origin, irqAddress};
}

export function buildRom(mapper, {irq = false, seed = 0} = {}) {
  const board = BOARDS[mapper];
  const prg = new Uint8Array(board.prg * 16384), chr = new Uint8Array(board.chr * 8192);
  const {code, origin, irqAddress} = buildCode(mapper, {irq});
  const vectors = (arr, end, irqVector = origin) => arr.set([origin & 255, origin >> 8, origin & 255, origin >> 8, irqVector & 255, irqVector >> 8], end - 6);
  const ident = (arr, off) => { for (let i = 0; i < 8; i++) arr[off + i] = i; };
  if (mapper === 0) { prg.set(code, 0); prg[0x100] = MARK + seed; vectors(prg, prg.length); }
  else if (mapper === 1 || mapper === 2) {
    const last = (board.prg - 1) * 16384;
    prg.set(code, last);
    if (mapper === 2) ident(prg, last + 0x200);
    for (let n = 0; n < board.prg - 1; n++) prg[n * 16384 + 0x100] = MARK + n + seed;
    vectors(prg, prg.length);
  } else if (mapper === 3) {
    prg.set(code, 0); ident(prg, 0x200); vectors(prg, prg.length);
    for (let n = 0; n < board.chr; n++) chr[n * 8192 + 0x0FF0] = MARK + n + seed;
  } else if (mapper === 4) {
    const last = (board.prg * 2 - 1) * 8192;
    prg.set(code, last);
    for (let n = 0; n < board.prg * 2 - 2; n++) prg[n * 8192 + 0x100] = MARK + n + seed;
    vectors(prg, prg.length, irq ? irqAddress : origin);
  } else if (mapper === 7) {
    for (let n = 0; n < board.prg / 2; n++) {
      const base = n * 32768;
      prg.set(code, base); ident(prg, base + 0x200); prg[base + 0x100] = MARK + n + seed;
      vectors(prg, base + 32768);
    }
  }
  const header = [0x4E, 0x45, 0x53, 0x1A, board.prg, board.chr, (mapper & 0x0F) << 4, mapper & 0xF0, 0, 0, 0, 0, 0, 0, 0, 0];
  const rom = new Uint8Array(16 + prg.length + chr.length);
  rom.set(header, 0); rom.set(prg, 16); rom.set(chr, 16 + prg.length);
  return rom;
}

// Same size, same behaviour, one byte different: flips a byte of PRG bank 5, which this program never runs or reads.
const tweakRom = rom => { const copy = Uint8Array.from(rom); copy[16 + 5 * 16384 + 0x200] ^= 0x5A; return copy; };

test('synthetic ROMs are valid iNES for exactly the intended mappers and are distinct', () => {
  const digests = new Set();
  for (const mapper of [0, ...MAPPERS]) {
    for (const opts of [{}, {seed: 8}, ...(mapper === 4 ? [{irq: true}] : [])]) {
      const rom = buildRom(mapper, opts);
      validateNesROM(rom);
      assert.equal(inspectNesROM(rom).mapper, mapper);
      digests.add(`${mapper}:${JSON.stringify(opts)}:${nesCartridgeDigest(rom)}`);
    }
  }
  assert.equal(digests.size, 13);
  const all = [...digests].map(d => d.split(':').pop());
  assert.equal(new Set(all).size, all.length, 'two synthetic ROMs share a digest');
});

test('same-size variants are valid, distinct mapper 2 cartridges', () => {
  const base = buildRom(2), seeded = buildRom(2, {seed: 8}), tweaked = tweakRom(base);
  for (const rom of [seeded, tweaked]) {
    validateNesROM(rom);
    assert.equal(rom.length, base.length);
    assert.equal(inspectNesROM(rom).mapper, 2);
    assert.notEqual(nesCartridgeDigest(rom), nesCartridgeDigest(base));
  }
  assert.notEqual(nesCartridgeDigest(seeded), nesCartridgeDigest(tweaked));
});

test('digest is stable, and changes when a single byte changes', () => {
  const rom = buildRom(2);
  assert.equal(nesCartridgeDigest(rom), nesCartridgeDigest(Uint8Array.from(rom)));
  const other = Uint8Array.from(rom); other[16 + 0x100] ^= 1;
  assert.notEqual(nesCartridgeDigest(rom), nesCartridgeDigest(other));
});

// ---------------------------------------------------------------------------------------------
// Harness shared by the adapter layers.
// ---------------------------------------------------------------------------------------------
const identityFor = program => {
  const mapper = (program[6] >> 4) | (program[7] & 0xf0);
  return mapper === 0 ? {} : {cartridge: {mapper, length: program.length, digest: nesCartridgeDigest(program)}};
};
const mapperOf = program => (program[6] >> 4) | (program[7] & 0xf0);
const settle = () => new Promise(resolve => setImmediate(resolve));
const bounded = (promise, label, ms = 30000) => {
  let timer;
  const limit = new Promise((_, reject) => { timer = setTimeout(() => reject(new Error(`timed out: ${label}`)), ms); });
  return Promise.race([promise, limit]).finally(() => clearTimeout(timer));
};

// `makeWorker(env)` returns one Worker-like object per adapter start.
function makeEnv(makeWorker) {
  const env = {cb: null, time: 0, workers: [], outputs: [], paints: []};
  env.args = {
    workerFactory: () => { const worker = makeWorker(env); env.workers.push(worker); return worker; },
    createCanvas: () => ({width: 0, height: 0, getContext: () => ({
      createImageData: (w, h) => ({data: new Uint8ClampedArray(w * h * 4)}),
      // Every picture that reaches the canvas is recorded as a digest of the full RGBA buffer.
      putImageData: image => { env.paints.push(sha(image.data)); }})}),
    requestFrame: callback => { env.cb = callback; return 1; }, cancelFrame: () => { env.cb = null; },
    setTimer: () => 1, clearTimer: () => {},
    onOutput: text => env.outputs.push(text),
  };
  env.step = () => { const cb = env.cb; assert.ok(cb, 'no animation frame is scheduled'); env.cb = null; cb(env.time += FRAME_MS); };
  env.worker = () => env.workers[env.workers.length - 1];
  return env;
}

// ---------------------------------------------------------------------------------------------
// Layer 1: adapter against a scripted fake Worker.
// ---------------------------------------------------------------------------------------------
const defaultHooks = {
  ready: program => ({debugSupported: false, playStateSupported: true, ...identityFor(program)}),
  captured: (msg, w) => ({type: 'captured', id: msg.id, state: {version: 1, mapper: mapperOf(w.program), frames: w.frames,
    romLength: w.program.length, romSum: 7, json: '{"s":1}'}, ...identityFor(w.program)}),
  restored: (msg, w) => ({type: 'restored', id: msg.id, frames: msg.state.frames, ...identityFor(w.program)}),
};

const scripted = (hooks = {}) => () => {
  const h = {...defaultHooks, ...hooks};
  return {posted: [], frames: 0, program: null, onmessage: null, onerror: null, onmessageerror: null, terminated: false,
    terminate() { this.terminated = true; },
    postMessage(msg) {
      this.posted.push(msg);
      const reply = data => this.onmessage({data});
      if (msg.type === 'load') { this.program = Uint8Array.from(msg.program); reply({type: 'ready', ...h.ready(this.program)}); }
      else if (msg.type === 'frame') {
        this.frames += msg.count;
        reply({type: 'frame', id: msg.id, frames: this.frames, rgba: new Uint8ClampedArray(WIDTH * HEIGHT * 4).fill(255)});
      } else if (msg.type === 'capture') reply(h.captured(msg, this));
      else if (msg.type === 'restore') reply(h.restored(msg, this));
    }};
};

async function pausedSession(rom, {hooks} = {}) {
  const env = makeEnv(scripted(hooks));
  const adapter = createBrowserNesAdapter(env.args);
  await adapter.start({program: rom});
  env.step();
  adapter.pause(true);
  return {env, adapter};
}

test('the shipped proven list is exactly mapper 2 and is frozen', () => {
  assert.deepEqual([...NES_PROVEN_PLAY_STATE_MAPPERS], [2]);
  assert.ok(Object.isFrozen(NES_PROVEN_PLAY_STATE_MAPPERS));
});

test('the adapter has no option that widens the mapper list', async () => {
  const env = makeEnv(scripted());
  const adapter = createBrowserNesAdapter({...env.args, playStateMappers: [1, 3, 4, 7]});
  await adapter.start({program: buildRom(7)});
  assert.equal(adapter.status.playStateSupported, false);
});

test('NROM is unchanged: unconditional support, no cartridge echo needed, record keys and mapper 0 as before', async () => {
  const {env, adapter} = await pausedSession(buildRom(0), {hooks: {ready: () => ({debugSupported: true, playStateSupported: true})}});
  assert.equal(adapter.status.playStateSupported, true);
  assert.equal(adapter.status.debugSupported, true);
  const handle = await adapter.capturePlayState();
  assert.equal(await adapter.restorePlayState(handle), true);
  const sent = env.worker().posted.find(m => m.type === 'restore');
  assert.deepEqual(Object.keys(sent.state), RECORD_KEYS);
  assert.equal(sent.state.mapper, 0);
  assert.equal(adapter.status.state, 'paused');
});

test('NROM is still unsupported when the worker says so', async () => {
  const {adapter} = await pausedSession(buildRom(0), {hooks: {ready: () => ({debugSupported: false, playStateSupported: false})}});
  assert.equal(adapter.status.playStateSupported, false);
  await assert.rejects(adapter.capturePlayState(), /paused, idle, supported/);
});

for (const mapper of REFUSED) {
  test(`mapper ${mapper}: refused even when the worker claims support and echoes the cartridge exactly`, async () => {
    const {env, adapter} = await pausedSession(buildRom(mapper), {hooks: {ready: p => ({debugSupported: true, playStateSupported: true, ...identityFor(p)})}});
    assert.equal(adapter.status.playStateSupported, false);
    assert.equal(adapter.status.debugSupported, false);
    await assert.rejects(adapter.capturePlayState(), /paused, idle, supported/);
    assert.equal(env.worker().posted.some(m => m.type === 'capture' || m.type === 'restore'), false);
  });
}

test('mapper 2 with an exact echo: round trip, record carries mapper 2, debugger and sprites stay off', async () => {
  const {env, adapter} = await pausedSession(buildRom(2), {hooks: {ready: p => ({debugSupported: true, playStateSupported: true, ...identityFor(p)})}});
  assert.equal(adapter.status.playStateSupported, true);
  assert.equal(adapter.status.debugSupported, false, 'debugger must stay NROM-only');
  const handle = await adapter.capturePlayState();
  assert.equal(await adapter.restorePlayState(handle), true);
  const sent = env.worker().posted.find(m => m.type === 'restore');
  assert.deepEqual(Object.keys(sent.state), RECORD_KEYS);
  assert.equal(sent.state.mapper, 2);
  assert.equal(adapter.status.state, 'paused');
  assert.equal(adapter.debugCommand('inspect', 0), false);
  assert.equal(adapter.setDebugBreakpoints([0x8000]), false);
  assert.equal(adapter.setDebugWatches([0]), false);
  await assert.rejects(adapter.observeSprites(), /requires a paused, idle session/);
  assert.equal(env.worker().posted.some(m => m.type === 'sprites' || m.type === 'debug'), false);
});

test('mapper 2 ignores a startup sprite request and never asks the worker for a sample', async () => {
  const env = makeEnv(scripted());
  const adapter = createBrowserNesAdapter(env.args);
  let samples = 0;
  await adapter.start({program: buildRom(2), startupSprite: {index: 0, onSample: () => { samples++; }}});
  env.step(); env.step();
  const frames = env.worker().posted.filter(m => m.type === 'frame');
  assert.equal(frames.length, 2);
  assert.ok(frames.every(m => m.sprite === undefined));
  assert.equal(samples, 0);
});

test('handshake mismatches keep play state off', async () => {
  const rom = buildRom(2);
  const good = identityFor(rom).cartridge;
  const cases = {
    'no echo': {},
    'wrong mapper': {cartridge: {...good, mapper: 7}},
    'wrong length': {cartridge: {...good, length: good.length + 1}},
    'wrong digest': {cartridge: {...good, digest: '00000000-00000000'}},
    'echo of a different cartridge': identityFor(buildRom(2, {seed: 8})),
    'echo of a same-size tweaked cartridge': identityFor(tweakRom(rom)),
    'non-object echo': {cartridge: 'yes'},
  };
  for (const [name, echo] of Object.entries(cases)) {
    const {adapter} = await pausedSession(rom, {hooks: {ready: () => ({debugSupported: false, playStateSupported: true, ...echo})}});
    assert.equal(adapter.status.playStateSupported, false, name);
    await assert.rejects(adapter.capturePlayState(), /paused, idle, supported/, name);
  }
});

test('capture replies are rejected when the state, the mapper or the echo is wrong', async () => {
  const rom = buildRom(2);
  const good = defaultHooks.captured;
  const cases = {
    'state records mapper 0': (msg, w) => { const r = good(msg, w); r.state = {...r.state, mapper: 0}; return r; },
    'state records another mapper': (msg, w) => { const r = good(msg, w); r.state = {...r.state, mapper: 7}; return r; },
    'state records another ROM length': (msg, w) => { const r = good(msg, w); r.state = {...r.state, romLength: w.program.length + 1}; return r; },
    'echo missing': (msg, w) => { const r = good(msg, w); delete r.cartridge; return r; },
    'echo for another cartridge': (msg, w) => ({...good(msg, w), ...identityFor(buildRom(2, {seed: 8}))}),
    'echo for a same-size tweaked cartridge': (msg, w) => ({...good(msg, w), ...identityFor(tweakRom(rom))}),
    'wrong frame count': (msg, w) => { const r = good(msg, w); r.state = {...r.state, frames: w.frames + 5}; return r; },
  };
  for (const [name, captured] of Object.entries(cases)) {
    const {adapter} = await pausedSession(rom, {hooks: {captured}});
    await assert.rejects(adapter.capturePlayState(), name);
    assert.equal(adapter.status.state, 'error', name);
  }
});

test('restore replies with a wrong echo or frame count fail the session', async () => {
  const rom = buildRom(2);
  const cases = {
    'echo missing': msg => ({type: 'restored', id: msg.id, frames: msg.state.frames}),
    'echo for another cartridge': msg => ({type: 'restored', id: msg.id, frames: msg.state.frames, ...identityFor(buildRom(2, {seed: 8}))}),
    'echo for a same-size tweaked cartridge': msg => ({type: 'restored', id: msg.id, frames: msg.state.frames, ...identityFor(tweakRom(rom))}),
    'wrong frame count': (msg, w) => ({type: 'restored', id: msg.id, frames: msg.state.frames + 1, ...identityFor(w.program)}),
  };
  for (const [name, restored] of Object.entries(cases)) {
    const {adapter} = await pausedSession(rom, {hooks: {restored}});
    const handle = await adapter.capturePlayState();
    await assert.rejects(adapter.restorePlayState(handle), name);
    assert.equal(adapter.status.state, 'error', name);
  }
});

test('worker state errors reject without killing the session', async () => {
  const {adapter} = await pausedSession(buildRom(2), {hooks: {
    restored: msg => ({type: 'stateError', id: msg.id, error: 'NES state belongs to a different mapper.'})}});
  const handle = await adapter.capturePlayState();
  await assert.rejects(adapter.restorePlayState(handle), /different mapper/);
  assert.equal(adapter.status.state, 'paused');
});

test('handles die with the session: Stop, restart, a distinct same-size ROM, another mapper, another adapter, a failed session', async () => {
  const env = makeEnv(scripted());
  const adapter = createBrowserNesAdapter(env.args);
  const resume = async rom => { await adapter.start({program: rom}); env.step(); adapter.pause(true); };
  await resume(buildRom(2));
  const handle = await adapter.capturePlayState();
  await adapter.stop();
  await assert.rejects(adapter.restorePlayState(handle), /does not belong to this session/, 'after Stop');
  await resume(buildRom(2));
  await assert.rejects(adapter.restorePlayState(handle), /does not belong to this session/, 'restart of the same ROM');
  await resume(buildRom(2, {seed: 8}));
  await assert.rejects(adapter.restorePlayState(handle), /does not belong to this session/, 'distinct same-size ROM');
  await resume(tweakRom(buildRom(2)));
  await assert.rejects(adapter.restorePlayState(handle), /does not belong to this session/, 'same-size ROM with one byte changed');
  const mine = await adapter.capturePlayState();
  await resume(buildRom(0));
  await assert.rejects(adapter.restorePlayState(mine), /does not belong to this session/, 'mapper 2 handle on a mapper 0 session');
  await assert.rejects(adapter.restorePlayState({}), /does not belong to this session/);
  await assert.rejects(adapter.restorePlayState(null), /does not belong to this session/);
  await assert.rejects(adapter.restorePlayState(undefined), /does not belong to this session/);
  assert.equal(env.worker().posted.some(m => m.type === 'restore'), false, 'a refused handle must never reach the worker');
  // Another adapter instance.
  const other = makeEnv(scripted());
  const second = createBrowserNesAdapter(other.args);
  await second.start({program: buildRom(2)}); other.step(); second.pause(true);
  await assert.rejects(second.restorePlayState(mine), /does not belong to this session/, 'handle from another adapter');
  // A session that failed.
  const failing = await pausedSession(buildRom(2));
  const kept = await failing.adapter.capturePlayState();
  failing.env.worker().onerror({message: 'boom'});
  assert.equal(failing.adapter.status.state, 'error');
  await assert.rejects(failing.adapter.restorePlayState(kept), /does not belong to this session/, 'after a failure');
});

test('play state is refused while running', async () => {
  const env = makeEnv(scripted());
  const adapter = createBrowserNesAdapter(env.args);
  await adapter.start({program: buildRom(2)});
  await assert.rejects(adapter.capturePlayState(), /paused, idle, supported/);
  env.step(); adapter.pause(true);
  await adapter.capturePlayState();
  adapter.pause(false);
  assert.equal(adapter.status.state, 'running');
  await assert.rejects(adapter.capturePlayState(), /paused, idle, supported/);
});

test('Stop clears the slot: status flags are gone', async () => {
  const {adapter} = await pausedSession(buildRom(2));
  assert.equal(adapter.status.playStateSupported, true);
  await adapter.stop();
  assert.equal(adapter.status.playStateSupported, undefined);
  assert.equal(adapter.status.state, 'idle');
});

// ---------------------------------------------------------------------------------------------
// Layer 2: the real adapter, the real Worker module and the real core.
// The Worker module keeps one core in module scope, so sessions here run strictly one after another.
// ---------------------------------------------------------------------------------------------
const bridge = {current: null};
Object.defineProperty(globalThis, 'self', {configurable: true, writable: true, value: {
  onmessage: null,
  // Worker -> page. The reply is cloned (honouring the transfer list) and delivered asynchronously.
  postMessage(message, transfer) {
    const target = bridge.current;
    assert.ok(target, 'the worker posted a message outside of message handling');
    const copy = structuredClone(message, transfer ? {transfer} : undefined);
    target.replies?.push({type: copy.type, id: copy.id, cartridge: copy.cartridge, error: copy.error});
    queueMicrotask(() => { if (!target.terminated && typeof target.onmessage === 'function') target.onmessage({data: copy}); });
  },
}});
await import('../src/emulators/browser-nes-worker.js');
assert.equal(typeof globalThis.self.onmessage, 'function', 'browser-nes-worker.js did not install its message handler');

// Page -> Worker. `rewrite` lets a test alter an outgoing message (for example to splice in a foreign state).
const bridged = rewrite => () => {
  const worker = {posted: [], replies: [], terminated: false, onmessage: null, onerror: null, onmessageerror: null,
    terminate() { this.terminated = true; },
    postMessage(message, transfer) {
      if (this.terminated) return;
      const copy = structuredClone(rewrite ? rewrite(message) : message, transfer ? {transfer} : undefined);
      this.posted.push(copy);
      queueMicrotask(() => {
        if (worker.terminated) return;
        bridge.current = worker;
        try { globalThis.self.onmessage({data: copy}); } finally { bridge.current = null; }
      });
    }};
  return worker;
};

async function session(rom, rewrite) {
  const env = makeEnv(bridged(rewrite));
  const adapter = createBrowserNesAdapter(env.args);
  await bounded(adapter.start({program: Uint8Array.from(rom)}), 'start');
  return {env, adapter};
}

// One tick is exactly one frame; waits until that frame is painted and the next tick is scheduled.
async function runFrames(env, adapter, count) {
  for (let i = 0; i < count; i++) {
    const want = adapter.status.frames + 1;
    env.step();
    for (let wait = 0; !(adapter.status.frames === want && env.cb !== null); wait++) {
      assert.notEqual(adapter.status.state, 'error', String(adapter.status.error));
      assert.ok(wait < 5000, `frame ${want} never arrived`);
      await settle();
    }
  }
}
const capture = adapter => bounded(adapter.capturePlayState(), 'capture');
const restore = (adapter, handle) => bounded(adapter.restorePlayState(handle), 'restore');

const PRE = 20, DIVERGE = 25, POST = 60, AGAIN = 20;

// Restored run == uninterrupted run, through the adapter, the Worker and the core.
async function proveThroughAdapter(mapper) {
  const rom = buildRom(mapper);
  const visible = mapper === 2;   // mapper 2 shows its PRG bank on screen; NROM shows a constant picture
  // Uninterrupted reference run in its own session.
  const twin = await session(rom);
  assert.equal(twin.adapter.status.playStateSupported, true);
  assert.equal(twin.adapter.status.debugSupported, mapper === 0);
  await runFrames(twin.env, twin.adapter, PRE + POST);
  const reference = twin.env.paints.slice();
  await twin.adapter.stop();
  assert.equal(reference.length, PRE + POST, 'every frame must be painted exactly once');
  if (visible) assert.ok(new Set(reference).size >= 4, 'bank switching is not visible on screen, so the run proves nothing');

  const {env, adapter} = await session(rom);
  await runFrames(env, adapter, PRE);
  adapter.pause(true);
  assert.equal(adapter.status.state, 'paused');
  const saved = env.paints[PRE - 1];
  assert.equal(saved, reference[PRE - 1], 'two uninterrupted runs disagree; the reference is not deterministic');
  const handle = await capture(adapter);
  assert.ok(Object.isFrozen(handle));
  assert.equal(Reflect.ownKeys(handle).length, 0, 'the handle must be opaque');
  assert.equal(env.paints.length, PRE, 'capturing must not paint');

  // Keep running; capturing must not have disturbed the live core.
  adapter.pause(false);
  await runFrames(env, adapter, DIVERGE);
  assert.deepEqual(env.paints, reference.slice(0, PRE + DIVERGE), 'capturing changed the live run');
  if (visible) assert.notEqual(env.paints[PRE + DIVERGE - 1], saved, 'the run never left the captured picture');

  // Restore: the saved picture comes back at once, then the run follows the uninterrupted reference.
  adapter.pause(true);
  const painted = env.paints.length;
  assert.equal(await restore(adapter, handle), true);
  assert.equal(adapter.status.frames, PRE);
  assert.equal(adapter.status.state, 'paused');
  assert.equal(env.paints.length, painted + 1, 'restore paints exactly one picture');
  assert.equal(env.paints.at(-1), saved, 'the restored picture is not the saved picture');
  adapter.pause(false);
  await runFrames(env, adapter, POST);
  assert.deepEqual(env.paints.slice(painted + 1), reference.slice(PRE, PRE + POST), `${POST} frames after restore differ from the uninterrupted run`);

  // The same handle restores again.
  adapter.pause(true);
  const again = env.paints.length;
  assert.equal(await restore(adapter, handle), true);
  assert.equal(adapter.status.frames, PRE);
  assert.equal(env.paints.at(-1), saved);
  adapter.pause(false);
  await runFrames(env, adapter, AGAIN);
  assert.deepEqual(env.paints.slice(again + 1), reference.slice(PRE, PRE + AGAIN), 'second restore of the same handle differs');

  // What actually crossed the Worker boundary.
  const worker = env.worker();
  const sent = worker.posted.filter(m => m.type === 'restore');
  assert.equal(sent.length, 2);
  for (const message of sent) {
    assert.deepEqual(sortedKeys(message.state), [...RECORD_KEYS].sort());
    assert.equal(message.state.mapper, mapper);
    assert.equal(message.state.frames, PRE);
    assert.equal(message.state.romLength, rom.length);
  }
  assert.equal(sent[0].state.json, sent[1].state.json);
  const ready = worker.replies.find(r => r.type === 'ready');
  assert.deepEqual(ready.cartridge, identityFor(rom).cartridge);
  await adapter.stop();
}

test('real worker + adapter: NROM (mapper 0) restored run equals an uninterrupted run, unchanged behaviour', async () => {
  await proveThroughAdapter(0);
});

test('real worker + adapter: UxROM (mapper 2) restored run equals an uninterrupted run, frame by frame', async () => {
  await proveThroughAdapter(2);
});

test('real worker + adapter: mappers 1, 3, 4 and 7 stay refused', async () => {
  for (const mapper of REFUSED) {
    const {env, adapter} = await session(buildRom(mapper));
    await runFrames(env, adapter, 2);
    adapter.pause(true);
    assert.equal(adapter.status.playStateSupported, false, `mapper ${mapper}`);
    assert.equal(adapter.status.debugSupported, false, `mapper ${mapper}`);
    await assert.rejects(capture(adapter), /paused, idle, supported/, `mapper ${mapper}`);
    assert.equal(env.worker().posted.some(m => m.type === 'capture' || m.type === 'restore'), false, `mapper ${mapper}`);
    await adapter.stop();
  }
});

test('real worker + adapter: UxROM has no sprite observation, debugger or startup sampling', async () => {
  let samples = 0;
  const env = makeEnv(bridged());
  const adapter = createBrowserNesAdapter(env.args);
  await bounded(adapter.start({program: buildRom(2), startupSprite: {index: 0, onSample: () => { samples++; }}}), 'start');
  await runFrames(env, adapter, 3);
  adapter.pause(true);
  assert.equal(samples, 0);
  assert.equal(adapter.debugCommand('inspect', 0), false);
  await assert.rejects(adapter.observeSprites(), /requires a paused, idle session/);
  assert.equal(env.worker().posted.some(m => m.type === 'sprites' || m.type === 'debug' || (m.type === 'frame' && m.sprite !== undefined)), false);
  await adapter.stop();
});

test('real worker + adapter: stale handles are refused and never reach the worker', async () => {
  const romA = buildRom(2), romB = buildRom(2, {seed: 8});
  assert.equal(romA.length, romB.length);
  const env = makeEnv(bridged());
  const adapter = createBrowserNesAdapter(env.args);
  const begin = async rom => {
    await bounded(adapter.start({program: Uint8Array.from(rom)}), 'start');
    await runFrames(env, adapter, 6);
    adapter.pause(true);
  };
  const stale = /does not belong to this session/;
  const restoresSent = () => env.worker().posted.filter(m => m.type === 'restore').length;

  await begin(romA);
  const h1 = await capture(adapter);
  assert.equal(await restore(adapter, h1), true);
  await adapter.stop();
  await assert.rejects(restore(adapter, h1), stale, 'after Stop');

  await begin(romA);
  await assert.rejects(restore(adapter, h1), stale, 'restart of the same ROM');
  assert.equal(restoresSent(), 0);

  await begin(romB);
  await assert.rejects(restore(adapter, h1), stale, 'distinct same-size ROM');
  assert.equal(adapter.status.state, 'paused');
  assert.equal(adapter.status.frames, 6);
  assert.equal(restoresSent(), 0);
  const h2 = await capture(adapter);
  assert.equal(await restore(adapter, h2), true, 'a session still restores its own handle');
  assert.equal(restoresSent(), 1);
  await assert.rejects(restore(adapter, {}), stale);
  await assert.rejects(restore(adapter, null), stale);
  assert.equal(restoresSent(), 1);
  await adapter.stop();

  // A second adapter instance does not know the first one's handles.
  const second = await session(romB);
  await runFrames(second.env, second.adapter, 3);
  second.adapter.pause(true);
  await assert.rejects(restore(second.adapter, h2), stale, 'handle from another adapter');
  assert.equal(second.env.worker().posted.some(m => m.type === 'restore'), false);
  await second.adapter.stop();
});

test('real worker + adapter: a state from a distinct same-size ROM is refused and the session carries on unchanged', async () => {
  const romA = buildRom(2);
  const variants = [
    ['another seed (different behaviour)', buildRom(2, {seed: 8}), false],
    ['one byte of an unused bank changed (same behaviour)', tweakRom(romA), true],
  ];
  for (const [label, romB, sameBehaviour] of variants) {
    assert.equal(romB.length, romA.length, label);
    // 1. A real record of cartridge A, taken from A's own session.
    const a = await session(romA);
    await runFrames(a.env, a.adapter, 5);
    a.adapter.pause(true);
    await restore(a.adapter, await capture(a.adapter));
    const foreign = a.env.worker().posted.find(m => m.type === 'restore').state;
    const picturesA = a.env.paints.slice(0, 5);
    await a.adapter.stop();
    // 2. Uninterrupted control run of cartridge B.
    const control = await session(romB);
    await runFrames(control.env, control.adapter, 10);
    const controlPaints = control.env.paints.slice();
    await control.adapter.stop();
    if (sameBehaviour) assert.deepEqual(controlPaints.slice(0, 5), picturesA, `${label}: the variant should behave like the original`);
    else assert.notDeepEqual(controlPaints.slice(0, 5), picturesA, `${label}: the variant should look different`);
    // 3. Session on B whose restore message carries A's record. Everything else is real.
    const b = await session(romB, message => (message.type === 'restore' ? {...message, state: foreign} : message));
    await runFrames(b.env, b.adapter, 5);
    b.adapter.pause(true);
    const handle = await capture(b.adapter);
    await assert.rejects(restore(b.adapter, handle), /does not match the loaded cartridge/, label);
    const sent = b.env.worker().posted.filter(m => m.type === 'restore');
    assert.equal(sent.length, 1, label);
    assert.deepEqual(sent[0].state, foreign, `${label}: the foreign record was not the one sent`);
    assert.equal(b.adapter.status.state, 'paused', label);
    assert.equal(b.adapter.status.frames, 5, label);
    const painted = b.env.paints.length;
    b.adapter.pause(false);
    await runFrames(b.env, b.adapter, 5);
    assert.deepEqual(b.env.paints.slice(painted), controlPaints.slice(5, 10), `${label}: the refused restore changed the live run`);
    await b.adapter.stop();
  }
});

// ---------------------------------------------------------------------------------------------
// Layer 3a: real core.
// ---------------------------------------------------------------------------------------------
function withCores(body) {
  const cores = [];
  const make = rom => { const core = createNesCore(Uint8Array.from(rom)); cores.push(core); return core; };
  try { return body(make); } finally { for (const core of cores) { try { core.dispose(); } catch { /* best effort */ } } }
}
const record = s => Object.freeze({version: s.version, mapper: s.mapper, frames: s.frames, romLength: s.romLength, romSum: s.romSum, json: s.json});
function run(core, count, out) {
  for (let i = 0; i < count; i++) {
    const r = core.frame(1, [], [], false);
    assert.ok(r.rgba instanceof Uint8ClampedArray && r.rgba.length === WIDTH * HEIGHT * 4, 'core.frame returned no full RGBA frame');
    out?.push({frames: r.frames, hash: sha(r.rgba)});
  }
}

for (const mapper of SUPPORTED) {
  test(`real core: mapper ${mapper} restored run equals an uninterrupted twin for ${POST} frames, in the same core and a fresh one`, () => withCores(make => {
    const rom = buildRom(mapper);
    const twin = make(rom), twinFrames = [];
    run(twin, PRE + POST, twinFrames);
    if (mapper === 2) assert.ok(new Set(twinFrames.map(f => f.hash)).size >= 4, 'bank switching is not visible on screen');
    const a = make(rom);
    run(a, PRE, null);
    assert.equal(a.playStateSupported, true);
    const rec = record(a.captureState());
    assert.equal(rec.version, 1);
    assert.equal(rec.mapper, mapper);
    assert.equal(rec.frames, PRE);
    assert.deepEqual(sortedKeys(rec), [...RECORD_KEYS].sort());
    run(a, DIVERGE, null);
    assert.notEqual(a.captureState().json, rec.json, 'state did not change while running, so a restore proves nothing');
    assert.equal(a.restoreState(rec).frames, PRE);
    assert.equal(a.captureState().json, rec.json, 'capture after restore differs from the restored record');
    const after = []; run(a, POST, after);
    assert.deepEqual(after, twinFrames.slice(PRE));
    const b = make(rom);
    assert.equal(b.restoreState(rec).frames, PRE);
    assert.equal(b.captureState().json, rec.json);
    const fresh = []; run(b, POST, fresh);
    assert.deepEqual(fresh, twinFrames.slice(PRE));
  }));

  test(`real core: mapper ${mapper} rejects a state from a distinct same-size cartridge and keeps running unchanged`, () => withCores(make => {
    const rom = buildRom(mapper);
    const source = make(rom);
    run(source, PRE, null);
    const rec = record(source.captureState());
    const others = [['another seed', buildRom(mapper, {seed: 8})]];
    if (mapper === 2) others.push(['one unused byte changed', tweakRom(rom)]);
    for (const [label, other] of others) {
      assert.equal(other.length, rom.length, label);
      const target = make(other), control = make(other), got = [], want = [];
      run(target, 3, got); run(control, 3, want);
      assert.throws(() => target.restoreState(rec), /does not match the loaded cartridge/, label);
      run(target, 5, got); run(control, 5, want);
      assert.deepEqual(got, want, `${label}: a rejected restore changed the live core`);
    }
  }));
}

test('real core: NROM and UxROM states never cross', () => withCores(make => {
  const states = {};
  for (const mapper of SUPPORTED) { const core = make(buildRom(mapper)); run(core, 5, null); states[mapper] = record(core.captureState()); }
  for (const from of SUPPORTED) for (const to of SUPPORTED) {
    if (from === to) continue;
    const core = make(buildRom(to)), control = make(buildRom(to)), got = [], want = [];
    run(core, 3, got); run(control, 3, want);
    assert.throws(() => core.restoreState(states[from]), /does not match the loaded cartridge/, `mapper ${from} state into mapper ${to}`);
    run(core, 2, got); run(control, 2, want);
    assert.deepEqual(got, want, `mapper ${from} state into mapper ${to} changed the live core`);
  }
}));

test('real core: mappers 1, 3, 4 and 7 refuse capture and restore', () => withCores(make => {
  const stray = {version: 1, mapper: 2, frames: 1, romLength: 1, romSum: 1, json: '{}'};
  for (const mapper of REFUSED) {
    const core = make(buildRom(mapper));
    run(core, 2, null);
    assert.equal(core.playStateSupported, false, `mapper ${mapper}`);
    assert.throws(() => core.captureState(), /NROM and UxROM/, `mapper ${mapper} capture`);
    assert.throws(() => core.restoreState(stray), /NROM and UxROM/, `mapper ${mapper} restore`);
    assert.throws(() => core.restoreState({...stray, mapper}), /NROM and UxROM/, `mapper ${mapper} relabelled restore`);
  }
}));

// ---------------------------------------------------------------------------------------------
// Layer 3b: the real Worker message handler, called directly.
// ---------------------------------------------------------------------------------------------
async function direct(message) {
  const replies = [];
  const target = {terminated: false, onmessage: event => replies.push(event.data)};
  bridge.current = target;
  try { globalThis.self.onmessage({data: structuredClone(message)}); } finally { bridge.current = null; }
  await settle();
  return replies;
}
const frameMessage = (id, count) => ({type: 'frame', id, count, breakpoints: [], watches: [], watchChanges: false});

test('worker: NROM messages are unchanged (no cartridge field anywhere)', async () => {
  const [ready] = await direct({type: 'load', program: buildRom(0)});
  assert.deepEqual(sortedKeys(ready), ['debugSupported', 'playStateSupported', 'type']);
  assert.equal(ready.playStateSupported, true);
  assert.equal(ready.debugSupported, true);
  await direct(frameMessage(1, 2));
  const [captured] = await direct({type: 'capture', id: 2});
  assert.equal(captured.type, 'captured');
  assert.equal(captured.state.mapper, 0);
  assert.equal(Object.hasOwn(captured, 'cartridge'), false);
  const [restored] = await direct({type: 'restore', id: 3, state: captured.state});
  assert.deepEqual(sortedKeys(restored), ['frames', 'id', 'type']);
  assert.equal(restored.frames, 2);
});

test('worker: mapper 2 echoes its cartridge, captures, restores, and offers no sprites or debugger', async () => {
  const rom = buildRom(2), cartridge = {mapper: 2, length: rom.length, digest: nesCartridgeDigest(rom)};
  const [ready] = await direct({type: 'load', program: rom});
  assert.equal(ready.type, 'ready');
  assert.equal(ready.playStateSupported, true);
  assert.equal(ready.debugSupported, false);
  assert.deepEqual(ready.cartridge, cartridge);
  const [frame] = await direct(frameMessage(1, 3));
  assert.equal(frame.type, 'frame');
  assert.equal(frame.frames, 3);
  const [captured] = await direct({type: 'capture', id: 2});
  assert.equal(captured.type, 'captured');
  assert.equal(captured.id, 2);
  assert.deepEqual(captured.cartridge, cartridge);
  assert.deepEqual(sortedKeys(captured.state), [...RECORD_KEYS].sort());
  assert.equal(captured.state.mapper, 2);
  assert.equal(captured.state.frames, 3);
  assert.equal(captured.state.romLength, rom.length);
  const [restored] = await direct({type: 'restore', id: 3, state: captured.state});
  assert.equal(restored.type, 'restored');
  assert.equal(restored.frames, 3);
  assert.deepEqual(restored.cartridge, cartridge);
  const [sprites] = await direct({type: 'sprites', id: 4});
  assert.equal(sprites.type, 'spritesError');
  assert.match(sprites.error, /NROM only/);
  const [after] = await direct(frameMessage(5, 1));
  assert.equal(after.type, 'frame');
  assert.equal(after.frames, 4);
  const [debug] = await direct({type: 'debug', id: 6, mode: 'inspect', address: 0, breakpoints: [], watches: [], watchChanges: false});
  assert.equal(debug.type, 'error');
  assert.match(debug.error, /Unsupported NES debug request/);
});

test('worker: mappers 1, 3, 4 and 7 echo their cartridge but refuse capture and restore, and stay usable', async () => {
  for (const mapper of REFUSED) {
    const rom = buildRom(mapper);
    const [ready] = await direct({type: 'load', program: rom});
    assert.equal(ready.type, 'ready', `mapper ${mapper}`);
    assert.equal(ready.playStateSupported, false, `mapper ${mapper}`);
    assert.equal(ready.debugSupported, false, `mapper ${mapper}`);
    assert.deepEqual(ready.cartridge, {mapper, length: rom.length, digest: nesCartridgeDigest(rom)}, `mapper ${mapper}`);
    await direct(frameMessage(1, 3));
    const [captured] = await direct({type: 'capture', id: 2});
    assert.equal(captured.type, 'stateError', `mapper ${mapper}`);
    assert.match(captured.error, /NROM and UxROM/);
    const [restored] = await direct({type: 'restore', id: 3, state: {version: 1, mapper, frames: 1, romLength: rom.length, romSum: 1, json: '{}'}});
    assert.equal(restored.type, 'stateError', `mapper ${mapper}`);
    assert.match(restored.error, /NROM and UxROM/);
    const [after] = await direct(frameMessage(4, 1));
    assert.equal(after.type, 'frame', `mapper ${mapper}`);
  }
});

test('worker: a state recorded for another mapper is refused and the worker stays usable', async () => {
  await direct({type: 'load', program: buildRom(2)});
  const foreign = {version: 1, mapper: 0, frames: 1, romLength: 1, romSum: 1, json: '{}'};
  for (const mapper of [0, 1, 3, 4, 7]) {
    const [reply] = await direct({type: 'restore', id: 5, state: {...foreign, mapper}});
    assert.equal(reply.type, 'stateError', `mapper ${mapper} state`);
    assert.match(reply.error, /different mapper/);
  }
  const [after] = await direct(frameMessage(6, 1));
  assert.equal(after.type, 'frame');
});

test('worker: a state from a distinct same-size ROM is refused, the worker stays usable and restores its own state', async () => {
  const boards = [
    [0, buildRom(0), {'another seed': buildRom(0, {seed: 8})}],
    [2, buildRom(2), {'another seed': buildRom(2, {seed: 8}), 'one unused byte changed': tweakRom(buildRom(2))}],
  ];
  // Exactly one reply of the expected type. A failure shows the exact Worker error text.
  const expectReply = (replies, type, label) => {
    assert.equal(replies.length, 1, `${label}: expected one ${type} reply, got ${JSON.stringify(replies.map(r => ({type: r.type, error: r.error})))}`);
    assert.equal(replies[0].type, type, `${label}: expected ${type}, Worker replied ${replies[0].type}${replies[0].error === undefined ? '' : `: ${replies[0].error}`}`);
    return replies[0];
  };
  // The Worker accepts 1 to 3 frames per request. Sends valid batches and proves each one completed
  // before returning, so a later capture or restore never runs on a core that was disposed by a bad request.
  const runWorkerFrames = async (total, label) => {
    let done = 0;
    for (let id = 1; done < total; id++) {
      const count = Math.min(3, total - done);
      const reply = expectReply(await direct(frameMessage(id, count)), 'frame', `${label}: frame request for ${count} frame(s)`);
      done += count;
      assert.equal(reply.frames, done, `${label}: Worker reports ${reply.frames} frames after ${done} requested`);
    }
    assert.equal(done, total, label);
  };
  for (const [mapper, rom, others] of boards) {
    const base = `mapper ${mapper}`;
    expectReply(await direct({type: 'load', program: rom}), 'ready', `${base}: load`);
    await runWorkerFrames(5, base);
    const captured = expectReply(await direct({type: 'capture', id: 2}), 'captured', base);
    assert.equal(captured.state.mapper, mapper, base);
    assert.equal(captured.state.frames, 5, `${base}: captured frame count`);
    for (const [label, other] of Object.entries(others)) {
      const where = `${base}: ${label}`;
      assert.equal(other.length, rom.length);
      expectReply(await direct({type: 'load', program: other}), 'ready', `${where}: load`);
      await runWorkerFrames(5, where);
      const refused = expectReply(await direct({type: 'restore', id: 4, state: captured.state}), 'stateError', where);
      assert.match(refused.error, /does not match the loaded cartridge/, where);
      const own = expectReply(await direct({type: 'capture', id: 5}), 'captured', where);
      assert.equal(own.state.frames, 5, `${where}: own captured frame count`);
      const restored = expectReply(await direct({type: 'restore', id: 6, state: own.state}), 'restored', where);
      assert.equal(restored.frames, 5, `${where}: own restored frame count`);
      const after = expectReply(await direct(frameMessage(7, 1)), 'frame', where);
      assert.equal(after.frames, 6, `${where}: frame count after own restore`);
    }
  }
});

test('worker: its digest matches the adapter digest for every synthetic ROM', async () => {
  for (const mapper of MAPPERS) {
    const rom = buildRom(mapper, {seed: 3});
    const [ready] = await direct({type: 'load', program: rom});
    assert.equal(ready.cartridge.digest, nesCartridgeDigest(rom));
  }
});
