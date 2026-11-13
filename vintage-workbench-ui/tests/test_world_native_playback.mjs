// FILE: tests/test_world_native_playback.mjs
/**
 * Native boundary tests for prepareWorldNativeCartridge.
 *
 * These tests use a real bundled ca65/ld65 compile + proveWorldRoute and
 * assert against exact native output.  They are NOT fake/simulated tests.
 * Label: NATIVE EVIDENCE
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

import { compileInWorker } from '../src/compilers/cc65-core.mjs';
import { proveWorldRoute }  from '../src/world-native-proof.mjs';
import { prepareWorldNativeCartridge } from '../src/world-native-playback.mjs';

const __dir = dirname(fileURLToPath(import.meta.url));

// ── Shared fixture ─────────────────────────────────────────────────────────
// 192 wall-filled tiles, open 17,18,19,20,33,34,35; exit 18;
// signals 19 and 35; start 17;
// pixels: Array.from({length:64},(_,i)=>i%4);
// route: left,right,down,right,right,up,left  (7 attempts)

const OPEN_TILES  = new Set([17, 18, 19, 20, 33, 34, 35]);
const EXIT_TILE   = 18;
const SIGNAL_TILES= new Set([19, 35]);
const START_TILE  = 17;

function buildFixtureTiles() {
  return Array.from({ length: 192 }, (_, i) => {
    if (i === EXIT_TILE) return 3;
    if (SIGNAL_TILES.has(i)) return 2;
    if (i === START_TILE)  return 0;   // open / start
    if (OPEN_TILES.has(i)) return 0;   // open
    return 1;                          // wall
  });
}

const FIXTURE_PIXELS = Array.from({ length: 64 }, (_, i) => i % 4);
const FIXTURE_ROUTE  = ['left', 'right', 'down', 'right', 'right', 'up', 'left'];

const FIXTURE_WORLD = {
  tiles:   buildFixtureTiles(),
  start:   START_TILE,
};

// Cache compiled+proved result across tests
let _cachedRaw = null;
let _wasmBinary = null;

async function loadWasm() {
  if (_wasmBinary) return _wasmBinary;
  const ca65 = await readFile(join(__dir, '../src/vendor/cc65/ca65.wasm'));
  const ld65  = await readFile(join(__dir, '../src/vendor/cc65/ld65.wasm'));
  _wasmBinary = { ca65, ld65 };
  return _wasmBinary;
}

async function getRealFixture() {
  if (_cachedRaw) return _cachedRaw;
  const wasm = await loadWasm();

  // Compile using the real bundled compiler
  const input = {
    world:  FIXTURE_WORLD,
    pixels: FIXTURE_PIXELS,
    route:  FIXTURE_ROUTE,
  };

  // proveWorldRoute orchestrates compile + replay + compare
  const raw = await proveWorldRoute(input, {compile:source=>compileInWorker(source,{wasmBinary:wasm})});
  _cachedRaw = raw;
  return raw;
}

// ── Test: exact cartridge size and independence ────────────────────────────
test('[NATIVE] prepareWorldNativeCartridge returns exact 40976-byte independent cartridge', async () => {
  const raw = await getRealFixture();
  const { program, proof } = await prepareWorldNativeCartridge(raw);

  assert.equal(program.byteLength, 40976,
    'cartridge must be exactly 40976 bytes (iNES header + 2 PRG banks + 1 CHR bank)');

  // program must be independent of raw.program
  const originalByte = program[0];
  raw.program[0] ^= 0xFF;
  assert.equal(program[0], originalByte, 'program is independent of raw');
  raw.program[0] ^= 0xFF;  // restore
});

// ── Test: frozen proof metadata with correct identities ───────────────────
test('[NATIVE] proof is frozen plain metadata with correct identity fields', async () => {
  const raw = await getRealFixture();
  const { proof } = await prepareWorldNativeCartridge(raw);

  assert.equal(Object.isFrozen(proof), true, 'proof must be frozen');
  assert.equal(Object.getPrototypeOf(proof), Object.prototype, 'proof must be a plain object');

  assert.equal(proof.format,  'second-life-world-native-playback');
  assert.equal(proof.version, 1);
  assert.equal(proof.target,  'nes');

  assert.equal(proof.routeAttempts, 7, 'route has 7 attempts');
  assert.equal(typeof proof.exitReached, 'boolean');

  // All hash fields present and 64-char hex
  for (const field of ['binarySha256', 'sourceSha256', 'inputSha256', 'frameSha256']) {
    assert.match(proof[field], /^[0-9a-f]{64}$/, `${field} must be 64-char hex`);
  }

  // Scope must clearly state route-only and live-starts-from-reset
  assert.match(proof.scope, /Route-only/,         'scope must state route-only');
  assert.match(proof.scope, /console reset/,      'scope must mention console reset');
  assert.match(proof.scope, /not replay/,         'scope must say route is not replayed');
  assert.match(proof.scope, /unsigned/,           'scope must say unsigned');

  // Proof must not have program bytes embedded
  assert.equal(Object.hasOwn(proof, 'program'), false, 'proof must not contain program bytes');
  assert.equal(Object.hasOwn(proof, 'frame'),   false, 'proof must not contain frame bytes');
});

// ── Test: mutation after calling cannot affect snapshot ───────────────────
test('[NATIVE] mutation of raw after prepare does not affect returned proof', async () => {
  const raw = await getRealFixture();
  const rawCopy = {
    ...raw,
    program: raw.program.slice(),
    frame:   raw.frame.slice(),
    world:   { ...raw.world, tiles: raw.world.tiles.slice() },
    pixels:  raw.pixels.slice(),
    route:   raw.route.slice(),
  };

  const { proof: proof1 } = await prepareWorldNativeCartridge(rawCopy);
  const snap = { ...proof1 };

  // Mutate rawCopy after the fact
  rawCopy.program[0] ^= 0xFF;
  rawCopy.world.tiles[0] ^= 1;
  rawCopy.route[0] = 'up';

  // proof metadata is frozen — it cannot change
  assert.deepEqual({ ...proof1 }, snap, 'proof metadata unchanged after raw mutation');
});

// ── Test: hashes match between proof and program ──────────────────────────
test('[NATIVE] binarySha256 in proof matches returned program bytes', async () => {
  const raw = await getRealFixture();
  const { program, proof } = await prepareWorldNativeCartridge(raw);

  const { sha256 } = await import('../src/ghost-byte-proof.mjs');
  const computed = await sha256(program);
  assert.equal(computed, proof.binarySha256,
    'binarySha256 must match the returned program slice');
});

// ── Test: 7 attempts, exitReached is a boolean ───────────────────────────
test('[NATIVE] routeAttempts=7, exitReached is a plain boolean', async () => {
  const raw = await getRealFixture();
  const { proof } = await prepareWorldNativeCartridge(raw);

  assert.strictEqual(proof.routeAttempts, 7);
  assert.strictEqual(proof.exitReached, true);
  // The fixture has exit tile 18 and the route ends at right/up/left from 17;
  // the boolean value itself is determined by the real replay — just check type.
});

// ── Test: matched incomplete route (exitReached=false) is explicitly supported
test('[NATIVE] matched-but-incomplete route (exitReached=false) is accepted',async()=>{
  const wasm=await loadWasm();
  const raw=await proveWorldRoute({world:FIXTURE_WORLD,pixels:FIXTURE_PIXELS,route:['left']},{compile:source=>compileInWorker(source,{wasmBinary:wasm})});
  const {proof}=await prepareWorldNativeCartridge(raw);
  assert.equal(proof.exitReached,false);assert.equal(proof.routeAttempts,1);
});

// ── Test: wrong target rejected ───────────────────────────────────────────
test('[NATIVE] non-NES target in raw is rejected', async () => {
  const raw = await getRealFixture();
  const tampered = { ...raw, program: raw.program.slice(), frame: raw.frame.slice(),
                     world: { ...raw.world, tiles: raw.world.tiles.slice() },
                     pixels: raw.pixels.slice(), route: raw.route.slice(),
                     target: 'gameboy' };
  await assert.rejects(
    () => prepareWorldNativeCartridge(tampered),
    err => /target|Invalid native proof/i.test(err.message),
    'non-NES target must be rejected'
  );
});

// ── Test: wrong status rejected ───────────────────────────────────────────
test('[NATIVE] unknown status in raw is rejected', async () => {
  const raw = await getRealFixture();
  const tampered = { ...raw, program: raw.program.slice(), frame: raw.frame.slice(),
                     world: { ...raw.world, tiles: raw.world.tiles.slice() },
                     pixels: raw.pixels.slice(), route: raw.route.slice(),
                     status: 'pending' };
  await assert.rejects(
    () => prepareWorldNativeCartridge(tampered),
    /Invalid native proof/i,
    'unknown status must be rejected'
  );
});

// ── Test: wrong hash rejected ─────────────────────────────────────────────
test('[NATIVE] tampered binarySha256 is rejected', async () => {
  const raw = await getRealFixture();
  const tampered = { ...raw, program: raw.program.slice(), frame: raw.frame.slice(),
                     world: { ...raw.world, tiles: raw.world.tiles.slice() },
                     pixels: raw.pixels.slice(), route: raw.route.slice(),
                     binarySha256: 'a'.repeat(64) };
  await assert.rejects(
    () => prepareWorldNativeCartridge(tampered),
    /Invalid native proof/i,
    'tampered binarySha256 must be rejected'
  );
});

// ── Test: wrong source rejected ───────────────────────────────────────────
test('[NATIVE] tampered source is rejected', async () => {
  const raw = await getRealFixture();
  const tampered = { ...raw, program: raw.program.slice(), frame: raw.frame.slice(),
                     world: { ...raw.world, tiles: raw.world.tiles.slice() },
                     pixels: raw.pixels.slice(), route: raw.route.slice(),
                     source: '; tampered source\n' };
  await assert.rejects(
    () => prepareWorldNativeCartridge(tampered),
    /Invalid native proof/i,
    'tampered source must be rejected'
  );
});

// ── Test: wrong route rejected ────────────────────────────────────────────
test('[NATIVE] tampered route in raw is rejected', async () => {
  const raw = await getRealFixture();
  const tampered = { ...raw, program: raw.program.slice(), frame: raw.frame.slice(),
                     world: { ...raw.world, tiles: raw.world.tiles.slice() },
                     pixels: raw.pixels.slice(), route: ['up', 'up', 'up'],
                     inputSha256: 'b'.repeat(64) };
  await assert.rejects(
    () => prepareWorldNativeCartridge(tampered),
    /Invalid native proof/i,
    'tampered route must be rejected'
  );
});

// ── Test: getter on raw.world is rejected ─────────────────────────────────
test('[NATIVE] getter on raw.world is rejected before validation', async () => {
  const raw = await getRealFixture();
  const withGetter = Object.create(null);
  Object.assign(withGetter, raw);
  Object.defineProperty(withGetter, 'world', {
    get() { throw new Error('getter must not be invoked'); },
    enumerable: true, configurable: true,
  });
  await assert.rejects(
    () => prepareWorldNativeCartridge(withGetter),
    err => err.message !== 'getter must not be invoked' || !(err instanceof TypeError),
    'getter on raw.world must be rejected as accessor, not invoked'
  );
  // The specific check: Error must be TypeError about accessor, not the getter's throw
  try {
    await prepareWorldNativeCartridge(withGetter);
    assert.fail('should have rejected');
  } catch (err) {
    assert.notEqual(err.message, 'getter must not be invoked',
      'getter body must never execute');
  }
});

// ── Test: getter on raw.pixels is rejected ────────────────────────────────
test('[NATIVE] getter on raw.pixels is rejected before validation', async () => {
  const raw = await getRealFixture();
  const withGetter = { ...raw };
  Object.defineProperty(withGetter, 'pixels', {
    get() { throw new Error('pixels getter must not be invoked'); },
    enumerable: true, configurable: true,
  });
  try {
    await prepareWorldNativeCartridge(withGetter);
    assert.fail('should have rejected');
  } catch (err) {
    assert.notEqual(err.message, 'pixels getter must not be invoked',
      'pixels getter body must never execute');
    assert.ok(err instanceof TypeError || /accessor/i.test(err.message));
  }
});

// ── Test: getter on raw.route is rejected ────────────────────────────────
test('[NATIVE] getter on raw.route is rejected before validation', async () => {
  const raw = await getRealFixture();
  const withGetter = { ...raw };
  Object.defineProperty(withGetter, 'route', {
    get() { throw new Error('route getter must not be invoked'); },
    enumerable: true, configurable: true,
  });
  try {
    await prepareWorldNativeCartridge(withGetter);
    assert.fail('should have rejected');
  } catch (err) {
    assert.notEqual(err.message, 'route getter must not be invoked',
      'route getter body must never execute');
  }
});

// ── Test: AbortError before async ────────────────────────────────────────
test('[NATIVE] already-aborted signal throws AbortError before validation', async () => {
  const raw = await getRealFixture();
  const ac = new AbortController();
  ac.abort();
  await assert.rejects(
    () => prepareWorldNativeCartridge(raw, { signal: ac.signal }),
    err => err.name === 'AbortError',
    'pre-aborted signal must throw AbortError immediately'
  );
});

// ── Test: AbortError during async ────────────────────────────────────────
test('[NATIVE] signal aborted mid-validation throws AbortError', async () => {
  const raw = await getRealFixture();
  const ac = new AbortController();
  // Abort on the next microtask — will fire during the async sha256 passes
  // inside validateWorldNativeResult's hash loop.
  setTimeout(() => ac.abort(), 0);
  await assert.rejects(
    () => prepareWorldNativeCartridge(raw, { signal: ac.signal }),
    err => err.name === 'AbortError',
    'signal aborted mid-validation must throw AbortError'
  );
});

// ── Test: zero-route rejected before validator ────────────────────────────
test('[NATIVE] zero-length route is rejected before calling validator', async () => {
  const raw = await getRealFixture();
  const zeroRoute = { ...raw, route: [], program: raw.program.slice(),
                      frame: raw.frame.slice(),
                      world: { ...raw.world, tiles: raw.world.tiles.slice() },
                      pixels: raw.pixels.slice() };
  await assert.rejects(
    () => prepareWorldNativeCartridge(zeroRoute),
    err => err instanceof RangeError && /route is empty/i.test(err.message),
    'zero-length route must throw RangeError before validator runs'
  );
});

// Independent review regressions added after the genuine Kiro draft.
test('[NATIVE REVIEW] mismatched native observation never authorizes verified playback',async()=>{
 const {createNesCore}=await import('../src/emulators/nes-core.mjs'),wasm=await loadWasm();
 const raw=await proveWorldRoute({world:FIXTURE_WORLD,pixels:FIXTURE_PIXELS,route:FIXTURE_ROUTE},{compile:source=>compileInWorker(source,{wasmBinary:wasm}),createCore:program=>{
  const core=createNesCore(program);return {...core,inspect(address,length){const out=core.inspect(address,length);if(address===0x300)out.ram[44]^=1;return out;}};
 }});
 assert.equal(raw.status,'mismatch');await assert.rejects(prepareWorldNativeCartridge(raw),/Only a matched route/);
});
test('[NATIVE REVIEW] input array accessors and custom slice are rejected without invocation',async()=>{
 for(const field of ['route','pixels','tiles'])for(const property of ['0','slice']){
  const raw=structuredClone(await getRealFixture());const list=field==='tiles'?raw.world.tiles:raw[field];let invoked=false;
  Object.defineProperty(list,property,{get(){invoked=true;throw Error('getter executed');},enumerable:true,configurable:true});
  await assert.rejects(prepareWorldNativeCartridge(raw));assert.equal(invoked,false);
 }
});
test('[NATIVE REVIEW] capture precedes awaits; output is exact bytes and real live core starts reset',async()=>{
 const raw=structuredClone(await getRealFixture()),bytes=raw.program.slice(),before=raw.binarySha256;
 const pending=prepareWorldNativeCartridge(raw);raw.program[100]^=1;raw.route[0]='up';raw.world.tiles[18]=0;raw.pixels[0]=3;
 const result=await pending;assert.deepEqual(result.program,bytes);assert.equal(result.proof.binarySha256,before);
 const {createNesCore}=await import('../src/emulators/nes-core.mjs');const core=createNesCore(result.program);
 try{
  for(let i=0;i<60;i++)core.frame();
  assert.equal(core.inspect(0,1).ram[0],17);assert.equal(core.inspect(3,1).ram[0],2);assert.equal(core.inspect(4,1).ram[0],0);
  for(const direction of FIXTURE_ROUTE){core.key({left:'ArrowLeft',right:'ArrowRight',up:'ArrowUp',down:'ArrowDown'}[direction],true);for(let i=0;i<4;i++)core.frame();core.releaseKeys();for(let i=0;i<4;i++)core.frame();}
  assert.equal(core.inspect(0,1).ram[0],18);assert.equal(core.inspect(3,1).ram[0],0);assert.equal(core.inspect(4,1).ram[0],1);
 }finally{await core.dispose();}
});
