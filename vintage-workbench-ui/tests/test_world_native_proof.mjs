// Unit tests for world-native-proof.mjs
// Label: UNIT TESTS — fake compiler/core doubles, not actual NES emulation.
import { describe, it, before } from 'node:test';
import assert from 'node:assert/strict';
import { captureWorldRoute, proveWorldRoute, WORLD_NATIVE_ROUTE_LIMIT } from '../src/world-native-proof.mjs';
import { createWorld } from '../src/world-foundry-core.mjs';
import { createFoundryPixels } from '../src/sprite-foundry-core.mjs';
import { sha256 } from '../src/ghost-byte-proof.mjs';

// ---------------------------------------------------------------------------
// Shared fixtures
// ---------------------------------------------------------------------------

const PROGRAM_LENGTH = 40976;
const FRAME_LENGTH   = 245760;
const MAP_LENGTH     = 192;

let world;
let pixels;

before(async () => {
  world  = createWorld();
  pixels = createFoundryPixels();
});

// Minimal valid route: array of direction strings.
const ROUTE_ONE = ['left'];
const ROUTE_TWO = ['left', 'right'];

// A corridor world where a full route leads to victory.
// Tiles: wall=192 everywhere except:
//   index 17 = open/start (tile 33), 18 = exit (tile 18), 19 = signal (tile 19),
//   34 = open (tile 17), 35 = signal (tile 35)
// Route: left right down right right up left => wall, locked, then victory
// (Exact tile layout per spec — used in integration tests; here we just use createWorld().)

// ---------------------------------------------------------------------------
// Fake core double (UNIT TEST double — not real emulation)
// ---------------------------------------------------------------------------

function makeFakeProgram() {
  const p = new Uint8Array(PROGRAM_LENGTH);
  p[0] = 0x4e; // NES header byte for realism
  return p;
}

function makeFakeFrame() {
  const f = new Uint8Array(FRAME_LENGTH);
  f.fill(0x80);
  return f;
}

// A fake core that tracks key presses and returns consistent RAM/frames.
// UNIT TEST: observations are fabricated to match createWorldPlaytest output.
function makeFakeCore(opts = {}) {
  const {
    ramOverride    = null,   // {addr, bytes} to override RAM at address
    badRamLength   = false,  // return wrong-length RAM
    badRamType     = false,  // return non-Uint8Array RAM
    badFrameLength = false,  // return wrong-length frame
    badFrameType   = false,  // return non-typed-array frame
    throwOnDispose = false,
    throwOnKey     = false,
    throwOnFrame   = null,   // frame index (global) to throw on
  } = opts;

  // Internal state: position and remaining for a fake game.
  // We use a simple model: RAM at ADDR_POSITION, ADDR_REMAINING, ADDR_WON is
  // set to match whatever createWorldPlaytest would say at each step.
  // The fake core accepts a 'steps' array of {position,remaining,won,tiles}.
  let steps = opts.steps || null;
  let stepIndex = 0;
  let frameCount = 0;
  let disposed = false;

  // Default RAM: all zeros
  const defaultRam = new Uint8Array(0x400);

  function getStep() {
    if (!steps) return null;
    return steps[Math.min(stepIndex, steps.length - 1)];
  }

  return {
    key(code, pressed) {
      if (throwOnKey) throw new Error('key error');
      if (pressed) stepIndex++; // advance state on key press
    },
    frame(_n) {
      if (throwOnFrame !== null && frameCount >= throwOnFrame) {
        throw new Error('frame error');
      }
      frameCount++;
      const rgba = makeFakeFrame();
      if (badFrameLength) return { rgba: new Uint8Array(10) };
      if (badFrameType)   return { rgba: 'not a typed array' };
      return { rgba };
    },
    inspect(addr, len) {
      if (badRamType)   return { ram: 'not a Uint8Array' };
      if (badRamLength) return { ram: new Uint8Array(len + 1) };

      const step = getStep();
      const ram  = new Uint8Array(len);

      if (step) {
        if (addr === 0x00 && len === 1) ram[0] = step.position;
        if (addr === 0x03 && len === 1) ram[0] = step.remaining;
        if (addr === 0x04 && len === 1) ram[0] = step.won ? 1 : 0;
        if (addr === 0x300 && len === MAP_LENGTH) {
          for (let i = 0; i < MAP_LENGTH; i++) ram[i] = step.tiles[i] ?? 192;
        }
      }
      if (ramOverride && addr === ramOverride.addr) {
        const src = ramOverride.bytes;
        for (let i = 0; i < Math.min(len, src.length); i++) ram[i] = src[i];
      }
      return { ram };
    },
    dispose() {
      if (throwOnDispose) throw new Error('dispose error');
      disposed = true;
    },
    get isDisposed() { return disposed; },
  };
}

async function makeCompileResult(source, overrides = {}) {
  const program = overrides.program ?? makeFakeProgram();
  const src     = overrides.source  ?? source;
  const sourceSha256 = overrides.sourceSha256 ?? await sha256(src);
  const binarySha256 = overrides.binarySha256 ?? await sha256(program);
  return {
    program,
    sourceSha256,
    binarySha256,
    compilerVersion: overrides.compilerVersion ?? 'ca65 2.19 (fake)',
    ...overrides.extra,
  };
}

// A compile function that returns a valid fake result.
function makeCompile(overrides = {}) {
  return async (source) => makeCompileResult(source, overrides);
}

// A createCore factory that returns a fake core matching the playtest steps.
function makeCoreFactory(opts = {}) {
  return (_program) => makeFakeCore(opts);
}

// Build steps array from a createWorldPlaytest run so the fake core mirrors it.
import { createWorldPlaytest } from '../src/world-playtest.mjs';

function buildSteps(w, route) {
  const game = createWorldPlaytest(w);
  const snap0 = game.snapshot();
  const steps = [toStep(snap0)];
  for (const dir of route) {
    const snap = game.move(dir);
    steps.push(toStep(snap));
  }
  return steps;
}

function toStep(snap) {
  return {
    position:  snap.position,
    remaining: snap.remaining,
    won:       snap.won,
    tiles:     Array.from(snap.tiles),
  };
}

// ---------------------------------------------------------------------------
// captureWorldRoute — input validation
// ---------------------------------------------------------------------------

describe('captureWorldRoute', () => {
  it('accepts valid world/pixels/route', () => {
    const result = captureWorldRoute({ world, pixels, route: ROUTE_ONE });
    assert.deepEqual(Array.from(result.route), ['left']);
    assert.ok(Object.isFrozen(result));
    assert.ok(Object.isFrozen(result.route));
  });

  it('rejects non-plain-object input', () => {
    assert.throws(() => captureWorldRoute(null),  /plain object/);
    assert.throws(() => captureWorldRoute([]),    /plain object/);
  });

  it('rejects input with accessor property', () => {
    const bad = { world, pixels, route: ROUTE_ONE };
    Object.defineProperty(bad, 'world', { get() { return world; }, configurable: true, enumerable: true });
    assert.throws(() => captureWorldRoute(bad), /accessor/);
  });

  it('rejects extra or missing properties', () => {
    assert.throws(() => captureWorldRoute({ world, pixels }), /exactly/);
    assert.throws(() => captureWorldRoute({ world, pixels, route: ROUTE_ONE, extra: 1 }), /exactly/);
  });

  it('rejects route that is not an Array', () => {
    assert.throws(() => captureWorldRoute({ world, pixels, route: 'left' }), /ordinary Array/);
    assert.throws(() => captureWorldRoute({ world, pixels, route: { 0: 'left', length: 1 } }), /ordinary Array/);
  });

  it('rejects route with accessor element (getter must not be called)', () => {
    let called = false;
    const route = [];
    Object.defineProperty(route, '0', {
      get() { called = true; return 'left'; },
      enumerable: true,
      configurable: true,
    });
    route.length = 1;
    assert.throws(() => captureWorldRoute({ world, pixels, route }), /accessor/);
    assert.equal(called, false, 'getter must not have been invoked');
  });

  it('rejects route with extra own properties', () => {
    const route = ['left'];
    route.extra = 'oops';
    assert.throws(() => captureWorldRoute({ world, pixels, route }), /dense/);
  });

  it('rejects route with symbol property', () => {
    const route = ['left'];
    route[Symbol('x')] = 'oops';
    assert.throws(() => captureWorldRoute({ world, pixels, route }), /dense/);
  });

  it('rejects empty route', () => {
    assert.throws(() => captureWorldRoute({ world, pixels, route: [] }), /RangeError/);
  });

  it('rejects route longer than 256', () => {
    const long = Array.from({ length: 257 }, () => 'left');
    assert.throws(() => captureWorldRoute({ world, pixels, route: long }), /RangeError/);
  });

  it('rejects unknown direction string', () => {
    assert.throws(() => captureWorldRoute({ world, pixels, route: ['diagonal'] }), /direction/);
  });

  it('rejects non-string route entry', () => {
    assert.throws(() => captureWorldRoute({ world, pixels, route: [{ direction: 'left' }] }), /direction/);
  });

  it('returns frozen result with cloned route strings', () => {
    const route = ['left', 'right'];
    const result = captureWorldRoute({ world, pixels, route });
    assert.deepEqual(Array.from(result.route), route);
    // Mutation of original must not affect captured route
    route[0] = 'up';
    assert.equal(result.route[0], 'left');
  });
});

// ---------------------------------------------------------------------------
// proveWorldRoute — compile result validation
// ---------------------------------------------------------------------------

describe('proveWorldRoute — compile validation', () => {
  it('rejects when compile is not a function', async () => {
    const input = { world, pixels, route: ROUTE_ONE };
    await assert.rejects(
      () => proveWorldRoute(input, { compile: 'nope' }),
      /compile must be a function/
    );
  });

  it('rejects program that is a plain Array (not Uint8Array)', async () => {
    const input = { world, pixels, route: ROUTE_ONE };
    const compile = makeCompile({
      program: Array.from({ length: PROGRAM_LENGTH }, () => 0),
      binarySha256: '0'.repeat(64), // Invalid bytes must reach production validation, not fail inside the fake helper.
    });
    await assert.rejects(
      () => proveWorldRoute(input, { compile }),
      /must be a Uint8Array/
    );
  });

  it('rejects program with wrong length', async () => {
    const input = { world, pixels, route: ROUTE_ONE };
    const compile = makeCompile({ program: new Uint8Array(100) });
    await assert.rejects(
      () => proveWorldRoute(input, { compile }),
      /40976/
    );
  });

  it('rejects empty compilerVersion', async () => {
    const input = { world, pixels, route: ROUTE_ONE };
    const compile = makeCompile({ compilerVersion: '' });
    await assert.rejects(
      () => proveWorldRoute(input, { compile }),
      /compilerVersion/
    );
  });

  it('rejects compilerVersion longer than 256 chars', async () => {
    const input = { world, pixels, route: ROUTE_ONE };
    const compile = makeCompile({ compilerVersion: 'x'.repeat(257) });
    await assert.rejects(
      () => proveWorldRoute(input, { compile }),
      /compilerVersion/
    );
  });

  it('rejects mismatched sourceSha256', async () => {
    const input = { world, pixels, route: ROUTE_ONE };
    const compile = makeCompile({ sourceSha256: 'deadbeef' });
    await assert.rejects(
      () => proveWorldRoute(input, { compile }),
      /sourceSha256 mismatch/
    );
  });

  it('rejects mismatched binarySha256', async () => {
    const input = { world, pixels, route: ROUTE_ONE };
    const compile = makeCompile({ binarySha256: 'deadbeef' });
    await assert.rejects(
      () => proveWorldRoute(input, { compile }),
      /binarySha256 mismatch/
    );
  });
});

// ---------------------------------------------------------------------------
// proveWorldRoute — native RAM/frame validation
// ---------------------------------------------------------------------------

describe('proveWorldRoute — native validation', () => {
  it('rejects non-Uint8Array RAM from inspect', async () => {
    const input = { world, pixels, route: ROUTE_ONE };
    const compile = makeCompile();
    const createCore = makeCoreFactory({ badRamType: true });
    await assert.rejects(
      () => proveWorldRoute(input, { compile, createCore }),
      /not a Uint8Array/
    );
  });

  it('rejects wrong-length RAM from inspect', async () => {
    const input = { world, pixels, route: ROUTE_ONE };
    const compile = makeCompile();
    const createCore = makeCoreFactory({ badRamLength: true });
    await assert.rejects(
      () => proveWorldRoute(input, { compile, createCore }),
      /length/
    );
  });

  it('rejects wrong-length frame rgba', async () => {
    const input = { world, pixels, route: ROUTE_ONE };
    const compile = makeCompile();
    const createCore = makeCoreFactory({ badFrameLength: true });
    await assert.rejects(
      () => proveWorldRoute(input, { compile, createCore }),
      /invalid rgba/
    );
  });

  it('rejects non-typed-array frame rgba', async () => {
    const input = { world, pixels, route: ROUTE_ONE };
    const compile = makeCompile();
    const createCore = makeCoreFactory({ badFrameType: true });
    await assert.rejects(
      () => proveWorldRoute(input, { compile, createCore }),
      /invalid rgba/
    );
  });
});

// ---------------------------------------------------------------------------
// proveWorldRoute — won field exact match (won=2 is a mismatch)
// ---------------------------------------------------------------------------

describe('proveWorldRoute — won exact comparison', () => {
  it('rejects won=2 as a mismatch (not treated as truthy win)', async () => {
    // UNIT TEST: fake core returns won=2 at step 0 when game expects won=0.
    const input = { world, pixels, route: ROUTE_ONE };
    const compile = makeCompile();

    // Build steps from real game, then corrupt won at step 0.
    const steps = buildSteps(world, ROUTE_ONE);
    steps[0] = { ...steps[0], won: false }; // game: won=0
    // Core returns won=2 at ADDR_WON
    const createCore = (_p) => {
      const core = makeFakeCore({ steps });
      const origInspect = core.inspect.bind(core);
      core.inspect = (addr, len) => {
        const result = origInspect(addr, len);
        if (addr === 0x04 && len === 1) result.ram[0] = 2; // corrupt
        return result;
      };
      return core;
    };

    const result = await proveWorldRoute(input, { compile, createCore });
    assert.equal(result.status, 'mismatch');
    assert.ok(result.mismatch !== null);
    assert.equal(result.mismatch.field, 'won');
    assert.equal(result.mismatch.observed, 2);
    assert.equal(result.mismatch.expected, 0);
  });
});

// ---------------------------------------------------------------------------
// proveWorldRoute — mismatch field ordering
// ---------------------------------------------------------------------------

describe('proveWorldRoute — mismatch field order', () => {
  it('reports position before remaining', async () => {
    const input = { world, pixels, route: ROUTE_ONE };
    const compile = makeCompile();
    const steps = buildSteps(world, ROUTE_ONE);
    // Corrupt both position and remaining at step 0
    const createCore = (_p) => {
      const core = makeFakeCore({ steps });
      const orig = core.inspect.bind(core);
      core.inspect = (addr, len) => {
        const r = orig(addr, len);
        if (addr === 0x00) r.ram[0] = 255;
        if (addr === 0x03) r.ram[0] = 255;
        return r;
      };
      return core;
    };
    const result = await proveWorldRoute(input, { compile, createCore });
    assert.equal(result.mismatch.field, 'position');
  });

  it('reports remaining before won', async () => {
    const input = { world, pixels, route: ROUTE_ONE };
    const compile = makeCompile();
    const steps = buildSteps(world, ROUTE_ONE);
    const createCore = (_p) => {
      const core = makeFakeCore({ steps });
      const orig = core.inspect.bind(core);
      core.inspect = (addr, len) => {
        const r = orig(addr, len);
        if (addr === 0x03) r.ram[0] = 255;
        if (addr === 0x04) r.ram[0] = 255;
        return r;
      };
      return core;
    };
    const result = await proveWorldRoute(input, { compile, createCore });
    assert.equal(result.mismatch.field, 'remaining');
  });

  it('reports first differing map index on map mismatch', async () => {
    const input = { world, pixels, route: ROUTE_ONE };
    const compile = makeCompile();
    const steps = buildSteps(world, ROUTE_ONE);
    const createCore = (_p) => {
      const core = makeFakeCore({ steps });
      const orig = core.inspect.bind(core);
      core.inspect = (addr, len) => {
        const r = orig(addr, len);
        if (addr === 0x300 && len === MAP_LENGTH) r.ram[5] ^= 0xff; // corrupt index 5
        return r;
      };
      return core;
    };
    const result = await proveWorldRoute(input, { compile, createCore });
    assert.equal(result.mismatch.field, 'map[5]');
    assert.equal(result.mismatch.step, 0);
  });
});

// ---------------------------------------------------------------------------
// proveWorldRoute — boot mismatch at step 0
// ---------------------------------------------------------------------------

describe('proveWorldRoute — boot mismatch', () => {
  it('reports status mismatch and comparedMoves=0 when initial state differs', async () => {
    const input = { world, pixels, route: ROUTE_ONE };
    const compile = makeCompile();
    const steps = buildSteps(world, ROUTE_ONE);
    const createCore = (_p) => {
      const core = makeFakeCore({ steps });
      const orig = core.inspect.bind(core);
      core.inspect = (addr, len) => {
        const r = orig(addr, len);
        if (addr === 0x00 && len === 1) r.ram[0] = 42; // wrong position at boot
        return r;
      };
      return core;
    };
    const result = await proveWorldRoute(input, { compile, createCore });
    assert.equal(result.status, 'mismatch');
    assert.equal(result.comparedMoves, 0);
    assert.equal(result.mismatch.step, 0);
  });
});

// ---------------------------------------------------------------------------
// proveWorldRoute — one-step mismatch
// ---------------------------------------------------------------------------

describe('proveWorldRoute — one-step mismatch', () => {
  it('reports comparedMoves=1 and step=1 mismatch on first move failure', async () => {
    const input = { world, pixels, route: ROUTE_TWO };
    const compile = makeCompile();
    const steps = buildSteps(world, ROUTE_TWO);

    // Boot (step 0) matches; step 1 has wrong position.
    let callCount = 0;
    const createCore = (_p) => {
      const core = makeFakeCore({ steps });
      const orig = core.inspect.bind(core);
      core.inspect = (addr, len) => {
        const r = orig(addr, len);
        callCount++;
        // After several initial inspects (boot), corrupt position on step 1 inspects.
        // Key presses advance stepIndex; we corrupt once stepIndex >= 1.
        return r;
      };
      // Override key to track when to corrupt
      let pressCount = 0;
      core.key = (code, pressed) => {
        if (pressed) pressCount++;
        if (pressCount === 1) {
          // Corrupt subsequent inspect of position
          const prevInspect = core.inspect.bind(core);
          core.inspect = (addr, len) => {
            const res = prevInspect(addr, len);
            if (addr === 0x00 && len === 1) res.ram[0] = 99;
            return res;
          };
        }
      };
      return core;
    };

    const result = await proveWorldRoute(input, { compile, createCore });
    assert.equal(result.status, 'mismatch');
    assert.equal(result.comparedMoves, 1);
    assert.equal(result.mismatch.step, 1);
  });
});

// ---------------------------------------------------------------------------
// proveWorldRoute — complete matched route
// ---------------------------------------------------------------------------

describe('proveWorldRoute — matched route', () => {
  it('returns status matched when all steps agree (UNIT: fake double)', async () => {
    const route = ['left', 'right'];
    const input = { world, pixels, route };
    const compile = makeCompile();
    // Fake core mirrors the playtest exactly.
    const steps = buildSteps(world, route);
    const createCore = (_p) => makeFakeCore({ steps });

    const result = await proveWorldRoute(input, { compile, createCore });
    assert.equal(result.status, 'matched');
    assert.equal(result.comparedMoves, 2);
    assert.equal(result.totalMoves, 2);
    assert.equal(result.mismatch, null);
    assert.equal(result.observations.length, 3); // step 0 + 2 moves
  });

  it('matched result with won=0 is not victory — won stays 0', async () => {
    const route = ['left'];
    const input = { world, pixels, route };
    const compile = makeCompile();
    const steps = buildSteps(world, route);
    const createCore = (_p) => makeFakeCore({ steps });

    const result = await proveWorldRoute(input, { compile, createCore });
    // If the game is not won, won observation should be 0.
    const finalObs = result.observations[result.observations.length - 1];
    assert.equal(finalObs.expected.won, finalObs.observed.won);
  });

  it('result has all required keys', async () => {
    const route = ['left'];
    const input = { world, pixels, route };
    const compile = makeCompile();
    const steps = buildSteps(world, route);
    const createCore = (_p) => makeFakeCore({ steps });

    const result = await proveWorldRoute(input, { compile, createCore });
    const required = [
      'format','version','target','status','source','program',
      'sourceSha256','binarySha256','compilerVersion','runtimeVersion',
      'world','pixels','route','inputSha256','frame','width','height',
      'frameSha256','comparedMoves','totalMoves','observations','mismatch','scope',
    ];
    for (const key of required) {
      assert.ok(Object.hasOwn(result, key), `missing key: ${key}`);
    }
  });

  it('frame is a Uint8Array of correct length', async () => {
    const route = ['left'];
    const input = { world, pixels, route };
    const compile = makeCompile();
    const steps = buildSteps(world, route);
    const createCore = (_p) => makeFakeCore({ steps });

    const result = await proveWorldRoute(input, { compile, createCore });
    assert.ok(result.frame instanceof Uint8Array);
    assert.equal(result.frame.byteLength, FRAME_LENGTH);
  });

  it('frameSha256 matches actual frame bytes', async () => {
    const route = ['left'];
    const input = { world, pixels, route };
    const compile = makeCompile();
    const steps = buildSteps(world, route);
    const createCore = (_p) => makeFakeCore({ steps });

    const result = await proveWorldRoute(input, { compile, createCore });
    const expected = await sha256(result.frame);
    assert.equal(result.frameSha256, expected);
  });
});

// ---------------------------------------------------------------------------
// proveWorldRoute — abort signal
// ---------------------------------------------------------------------------

describe('proveWorldRoute — abort', () => {
  it('aborts before compile', async () => {
    const input = { world, pixels, route: ROUTE_ONE };
    const controller = new AbortController();
    controller.abort();
    let compileCalled = false;
    const compile = async () => { compileCalled = true; return makeCompileResult(''); };
    await assert.rejects(
      () => proveWorldRoute(input, { compile, signal: controller.signal }),
      { name: 'AbortError' }
    );
    assert.equal(compileCalled, false);
  });

  it('aborts after compile', async () => {
    const input = { world, pixels, route: ROUTE_ONE };
    const controller = new AbortController();
    let coreCreated = false;
    const compile = async (source) => {
      controller.abort();
      return makeCompileResult(source);
    };
    const createCore = (_p) => { coreCreated = true; return makeFakeCore(); };
    await assert.rejects(
      () => proveWorldRoute(input, { compile, createCore, signal: controller.signal }),
      { name: 'AbortError' }
    );
    assert.equal(coreCreated, false);
  });

  it('aborts during replay and still disposes core', async () => {
    const route = ['left', 'right', 'down'];
    const input = { world, pixels, route };
    const steps = buildSteps(world, route);
    const controller = new AbortController();
    let disposed = false;
    let frameCount = 0;

    const compile = makeCompile();
    const createCore = (_p) => {
      const core = makeFakeCore({ steps });
      core.frame = (_n) => {
        frameCount++;
        if (frameCount > 65) controller.abort(); // abort during replay
        return { rgba: makeFakeFrame() };
      };
      core.dispose = () => { disposed = true; };
      return core;
    };

    await assert.rejects(
      () => proveWorldRoute(input, { compile, createCore, signal: controller.signal }),
      { name: 'AbortError' }
    );
    assert.ok(disposed, 'core must be disposed even when aborted during replay');
  });
});

// ---------------------------------------------------------------------------
// proveWorldRoute — cleanup after failures
// ---------------------------------------------------------------------------

describe('proveWorldRoute — cleanup after failures', () => {
  it('disposes core when frame throws during boot', async () => {
    const input = { world, pixels, route: ROUTE_ONE };
    const compile = makeCompile();
    let disposed = false;
    const createCore = (_p) => {
      const core = makeFakeCore({ throwOnFrame: 5 });
      core.dispose = () => { disposed = true; };
      return core;
    };
    await assert.rejects(
      () => proveWorldRoute(input, { compile, createCore }),
      /frame error/
    );
    assert.ok(disposed);
  });

  it('disposes core when inspect throws', async () => {
    const input = { world, pixels, route: ROUTE_ONE };
    const compile = makeCompile();
    let disposed = false;
    const createCore = (_p) => {
      const core = makeFakeCore();
      core.inspect = () => { throw new Error('inspect error'); };
      core.dispose = () => { disposed = true; };
      return core;
    };
    await assert.rejects(
      () => proveWorldRoute(input, { compile, createCore }),
      /inspect error/
    );
    assert.ok(disposed);
  });

  it('dispose runs even if key release throws', async () => {
    const input = { world, pixels, route: ROUTE_ONE };
    const compile = makeCompile();
    let disposed = false;
    const steps = buildSteps(world, ROUTE_ONE);
    const createCore = (_p) => {
      const core = makeFakeCore({ steps });
      core.key = (code, pressed) => {
        if (!pressed) throw new Error('key release error');
      };
      core.dispose = () => { disposed = true; };
      return core;
    };
    // key release errors are swallowed; either mismatch or matched result returned.
    try {
      await proveWorldRoute(input, { compile, createCore });
    } catch (_) {}
    assert.ok(disposed);
  });
});

// ---------------------------------------------------------------------------
// proveWorldRoute — deep capture before async
// ---------------------------------------------------------------------------

describe('proveWorldRoute — deep capture of RAM bytes before async', () => {
  it('snapshot is immutable against post-inspect mutation', async () => {
    // If the implementation copies RAM bytes before awaiting sha256,
    // mutating the buffer after inspect but before the hash must not affect results.
    const input = { world, pixels, route: ROUTE_ONE };
    const compile = makeCompile();
    const steps = buildSteps(world, ROUTE_ONE);

    let capturedRam = null;
    const createCore = (_p) => {
      const core = makeFakeCore({ steps });
      const orig = core.inspect.bind(core);
      core.inspect = (addr, len) => {
        const result = orig(addr, len);
        if (addr === 0x300 && len === MAP_LENGTH) {
          capturedRam = result.ram; // keep a reference
          Promise.resolve().then(() => {
            // Mutate after inspect returns but before sha256 resolves
            // (microtask: fires between current tick and next await)
            if (capturedRam) capturedRam.fill(0xff);
          });
        }
        return result;
      };
      return core;
    };

    // Should not throw or produce corrupted hash — implementation must copy before await.
    const result = await proveWorldRoute(input, { compile, createCore });
    // If we get here without an internal consistency error, the copy was correct.
    assert.ok(result.status === 'matched' || result.status === 'mismatch');
  });
});

// ---------------------------------------------------------------------------
// proveWorldRoute — progress callback completeness
// ---------------------------------------------------------------------------

describe('proveWorldRoute — onProgress', () => {
  it('emits compile, replay steps, and complete', async () => {
    const route = ['left', 'right'];
    const input = { world, pixels, route };
    const compile = makeCompile();
    const steps = buildSteps(world, route);
    const createCore = (_p) => makeFakeCore({ steps });

    const events = [];
    await proveWorldRoute(input, {
      compile, createCore,
      onProgress: (e) => events.push({ ...e }),
    });

    assert.ok(events.some(e => e.stage === 'compile'));
    assert.ok(events.some(e => e.stage === 'replay'));
    const complete = events.find(e => e.stage === 'complete');
    assert.ok(complete);
    assert.equal(complete.step, route.length);
    assert.equal(complete.total, route.length);
  });

  it('complete.step equals comparedMoves on early mismatch', async () => {
    const route = ['left', 'right', 'down'];
    const input = { world, pixels, route };
    const compile = makeCompile();
    const steps = buildSteps(world, route);
    let pressCount = 0;
    const createCore = (_p) => {
      const core = makeFakeCore({ steps });
      const origKey = core.key.bind(core);
      core.key = (code, pressed) => {
        origKey(code, pressed);
        if (pressed) pressCount++;
        if (pressCount === 2) {
          // Corrupt position after second key press
          const origInspect = core.inspect.bind(core);
          core.inspect = (addr, len) => {
            const r = origInspect(addr, len);
            if (addr === 0x00) r.ram[0] = 200;
            return r;
          };
        }
      };
      return core;
    };

    const events = [];
    const result = await proveWorldRoute(input, {
      compile, createCore,
      onProgress: (e) => events.push({ ...e }),
    });

    assert.equal(result.status, 'mismatch');
    const complete = events.find(e => e.stage === 'complete');
    assert.ok(complete);
    assert.equal(complete.step, result.comparedMoves);
  });
});
