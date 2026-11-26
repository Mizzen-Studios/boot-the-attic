import { validateWorld, generateWorldSource } from './world-foundry-core.mjs';
import { validateFoundryPixels } from './sprite-foundry-core.mjs';
import { createWorldPlaytest } from './world-playtest.mjs';
import { sha256 } from './ghost-byte-proof.mjs';

// The JSNES core is loaded lazily on the first proveWorldRoute call that has no injected factory.
export async function createDefaultNesCore(program) {
  const { createNesCore } = await import('./emulators/nes-core.mjs');
  return createNesCore(program);
}

export const WORLD_NATIVE_ROUTE_LIMIT = 256;

const DIRECTION_KEY = Object.freeze({
  up:    'ArrowUp',
  down:  'ArrowDown',
  left:  'ArrowLeft',
  right: 'ArrowRight',
});

const ADDR_POSITION  = 0x00;
const ADDR_REMAINING = 0x03;
const ADDR_WON       = 0x04;
const ADDR_MAP       = 0x300;
const MAP_LENGTH     = 192;
const PROGRAM_LENGTH = 40976;
const FRAME_LENGTH   = 245760; // 256 * 240 * 4

const VALID_DIRECTIONS = new Set(['up', 'down', 'left', 'right']);

function isStrictPlainObject(value) {
  return (
    value !== null &&
    typeof value === 'object' &&
    Object.getPrototypeOf(value) === Object.prototype
  );
}

// Returns false if any own key has a getter or setter descriptor.
function hasNoAccessors(obj) {
  for (const key of Reflect.ownKeys(obj)) {
    const d = Object.getOwnPropertyDescriptor(obj, key);
    if (d.get !== undefined || d.set !== undefined) return false;
  }
  return true;
}

export function captureWorldRoute(input) {
  if (!isStrictPlainObject(input)) {
    throw new TypeError('captureWorldRoute: input must be a plain object.');
  }
  if (!hasNoAccessors(input)) {
    throw new TypeError('captureWorldRoute: input must not contain accessor properties.');
  }
  const ownKeys = Reflect.ownKeys(input);
  if (
    ownKeys.length !== 3 ||
    !Object.hasOwn(input, 'world') ||
    !Object.hasOwn(input, 'pixels') ||
    !Object.hasOwn(input, 'route')
  ) {
    throw new TypeError(
      'captureWorldRoute: input must have exactly the own properties world, pixels, route.'
    );
  }

  const rawWorld  = input.world;
  const rawPixels = input.pixels;
  const rawRoute  = input.route;

  const world  = validateWorld(rawWorld);
  const pixels = validateFoundryPixels(rawPixels);
  if (!pixels.some(v => v !== 0)) {
    throw new TypeError('captureWorldRoute: pixels must contain at least one nonzero value.');
  }

  // route must be an ordinary dense Array of direction strings
  if (
    !Array.isArray(rawRoute) ||
    Object.getPrototypeOf(rawRoute) !== Array.prototype
  ) {
    throw new TypeError('captureWorldRoute: route must be an ordinary Array.');
  }

  const routeLen = rawRoute.length;
  if (routeLen < 1 || routeLen > WORLD_NATIVE_ROUTE_LIMIT) {
    throw new RangeError(
      `captureWorldRoute: route must have 1–${WORLD_NATIVE_ROUTE_LIMIT} entries, got ${routeLen}.`
    );
  }

  // Dense check: exactly numeric indices 0..routeLen-1 plus 'length', no symbols.
  const ownRouteKeys = Reflect.ownKeys(rawRoute);
  // ownRouteKeys should be ['0','1',...,'N-1','length'] — length N+1
  if (ownRouteKeys.length !== routeLen + 1) {
    throw new TypeError(
      'captureWorldRoute: route must be a dense array with no holes, extra own properties, or symbol keys.'
    );
  }
  for (let i = 0; i < routeLen; i++) {
    const key = String(i);
    if (!Object.hasOwn(rawRoute, key)) {
      throw new TypeError(`captureWorldRoute: route has a hole at index ${i}.`);
    }
    // Reject accessor elements
    const desc = Object.getOwnPropertyDescriptor(rawRoute, key);
    if (desc.get !== undefined || desc.set !== undefined) {
      throw new TypeError(`captureWorldRoute: route[${i}] must not be an accessor property.`);
    }
  }
  if (!Object.hasOwn(rawRoute, 'length')) {
    throw new TypeError('captureWorldRoute: route is missing own length property.');
  }

  const route = [];
  for (let i = 0; i < routeLen; i++) {
    const dir = rawRoute[i]; // safe: descriptor confirmed as data above
    if (typeof dir !== 'string' || !VALID_DIRECTIONS.has(dir)) {
      throw new TypeError(
        `captureWorldRoute: route[${i}] must be a direction string (up/down/left/right).`
      );
    }
    route.push(dir);
  }

  return Object.freeze({
    world:  Object.freeze({ tiles: Object.freeze(world.tiles.slice()), start: world.start }),
    pixels: Object.freeze(pixels.slice()),
    route:  Object.freeze(route.slice()),
  });
}

async function inspectNative(core) {
  const posDesc  = core.inspect(ADDR_POSITION,  1);
  const remDesc  = core.inspect(ADDR_REMAINING, 1);
  const wonDesc  = core.inspect(ADDR_WON,       1);
  const mapDesc  = core.inspect(ADDR_MAP,        MAP_LENGTH);

  // Validate each inspect result carries a real Uint8Array of the exact requested length.
  for (const [desc, expectedLen, name] of [
    [posDesc, 1,          'ADDR_POSITION'],
    [remDesc, 1,          'ADDR_REMAINING'],
    [wonDesc, 1,          'ADDR_WON'],
    [mapDesc, MAP_LENGTH, 'ADDR_MAP'],
  ]) {
    if (!(desc.ram instanceof Uint8Array)) {
      throw new Error(`proveWorldRoute: core.inspect(${name}).ram is not a Uint8Array.`);
    }
    if (desc.ram.byteLength !== expectedLen) {
      throw new Error(
        `proveWorldRoute: core.inspect(${name}).ram has length ${desc.ram.byteLength}, expected ${expectedLen}.`
      );
    }
  }

  // Copy immediately before any await, before the core can advance.
  const position  = posDesc.ram[0];
  const remaining = remDesc.ram[0];
  const won       = wonDesc.ram[0];
  const mapBytes  = mapDesc.ram.slice(); // copy before async hashing

  const mapSha256 = await sha256(mapBytes);
  return { position, remaining, won, mapSha256, mapBytes };
}

async function snapshotToExpected(snapshot) {
  const tiles = snapshot.tiles;
  const mapBytes = new Uint8Array(MAP_LENGTH);
  for (let i = 0; i < MAP_LENGTH; i++) mapBytes[i] = tiles[i];
  const mapSha256 = await sha256(mapBytes);
  return {
    position:  snapshot.position,
    remaining: snapshot.remaining,
    won:       snapshot.won ? 1 : 0,
    mapSha256,
    mapBytes,
  };
}

// Returns {matched, mismatch} where mismatch is null on match.
// If map hashes differ but every byte agrees, throws an internal consistency error.
async function compareStates(step, expected, observed) {
  if (observed.position !== expected.position) {
    return {
      matched: false,
      mismatch: { step, field: 'position', expected: expected.position, observed: observed.position },
    };
  }
  if (observed.remaining !== expected.remaining) {
    return {
      matched: false,
      mismatch: { step, field: 'remaining', expected: expected.remaining, observed: observed.remaining },
    };
  }
  // won must match exactly: expected is 0 or 1, observed must equal it exactly.
  if (observed.won !== expected.won) {
    return {
      matched: false,
      mismatch: { step, field: 'won', expected: expected.won, observed: observed.won },
    };
  }
  if (observed.mapSha256 !== expected.mapSha256) {
    // Find first differing byte to report
    for (let i = 0; i < MAP_LENGTH; i++) {
      if (observed.mapBytes[i] !== expected.mapBytes[i]) {
        return {
          matched: false,
          mismatch: { step, field: `map[${i}]`, expected: expected.mapBytes[i], observed: observed.mapBytes[i] },
        };
      }
    }
    // Hashes differ but bytes agree — internal consistency error
    throw new Error(
      `proveWorldRoute: internal consistency error at step ${step}: map hashes differ but all bytes agree.`
    );
  }
  return { matched: true, mismatch: null };
}

export async function proveWorldRoute(
  input,
  {
    compile,
    createCore: createCoreFactory = createDefaultNesCore,
    signal,
    onProgress = () => {},
  } = {}
) {
  const captured = captureWorldRoute(input);

  if (typeof compile !== 'function') {
    throw new TypeError('proveWorldRoute: compile must be a function.');
  }

  function checkAbort() {
    if (signal && signal.aborted) {
      throw new DOMException('proveWorldRoute aborted.', 'AbortError');
    }
  }

  checkAbort();

  const inputSha256 = await sha256(JSON.stringify(captured));
  checkAbort();

  const { source } = generateWorldSource('nes', captured.pixels, captured.world);
  checkAbort();

  onProgress({ stage: 'compile', step: 0, total: captured.route.length });
  const compileResult = await compile(source);
  checkAbort();

  // Validate program BEFORE constructing a Uint8Array from it, so we never
  // silently coerce an invalid value into valid bytes.
  if (!(compileResult.program instanceof Uint8Array)) {
    throw new Error(
      `proveWorldRoute: compileResult.program must be a Uint8Array, got ${Object.prototype.toString.call(compileResult.program)}.`
    );
  }
  if (compileResult.program.length !== PROGRAM_LENGTH) {
    throw new Error(
      `proveWorldRoute: compiled program must be ${PROGRAM_LENGTH} bytes, got ${compileResult.program.length}.`
    );
  }
  // Copy exact bytes promptly.
  const program = compileResult.program.slice();

  const { compilerVersion } = compileResult;
  if (
    typeof compilerVersion !== 'string' ||
    compilerVersion.length === 0 ||
    compilerVersion.length > 256
  ) {
    throw new Error('proveWorldRoute: compilerVersion must be a nonempty string of at most 256 characters.');
  }

  // Independently hash source and program; require compiler-reported hashes to match.
  const expectedSourceSha256 = await sha256(source);
  checkAbort();
  const expectedBinarySha256 = await sha256(program);
  checkAbort();

  const { sourceSha256, binarySha256 } = compileResult;
  if (sourceSha256 !== expectedSourceSha256) {
    throw new Error(
      `proveWorldRoute: sourceSha256 mismatch — compiler reported ${sourceSha256}, computed ${expectedSourceSha256}.`
    );
  }
  if (binarySha256 !== expectedBinarySha256) {
    throw new Error(
      `proveWorldRoute: binarySha256 mismatch — compiler reported ${binarySha256}, computed ${expectedBinarySha256}.`
    );
  }
  checkAbort();

  let core;
  try {
    core = await Promise.resolve(createCoreFactory(program));
  } catch (err) {
    throw new Error(`proveWorldRoute: failed to create NES core — ${err.message}`);
  }

  let lastFrameRgba = null;
  let observations;
  let mismatch;
  let comparedMoves;
  let status;

  try {
    checkAbort(); // Core acquisition is inside the cleanup boundary.
    // Boot: run 60 frames to reach initial game state.
    for (let f = 0; f < 60; f++) {
      checkAbort();
      const result = core.frame(1);
      if (
        !(result.rgba instanceof Uint8Array || result.rgba instanceof Uint8ClampedArray) ||
        result.rgba.byteLength !== FRAME_LENGTH
      ) {
        throw new Error(
          `proveWorldRoute: core.frame returned invalid rgba at boot frame ${f} (byteLength=${result.rgba?.byteLength}).`
        );
      }
      lastFrameRgba = result.rgba.slice();
    }
    checkAbort();

    const game = createWorldPlaytest(captured.world);

    // Inspect and snapshot initial state.
    const initObserved = await inspectNative(core);
    checkAbort();
    const initSnapshot = game.snapshot();
    const initExpected = await snapshotToExpected(initSnapshot);
    checkAbort();

    observations = [];
    mismatch     = null;
    comparedMoves = 0;

    const initCmp = await compareStates(0, initExpected, initObserved);
    const initObservation = {
      step:      0,
      direction: null,
      expected:  {
        position:  initExpected.position,
        remaining: initExpected.remaining,
        won:       initExpected.won,
        mapSha256: initExpected.mapSha256,
      },
      observed: {
        position:  initObserved.position,
        remaining: initObserved.remaining,
        won:       initObserved.won,
        mapSha256: initObserved.mapSha256,
      },
      matched: initCmp.matched,
    };
    observations.push(initObservation);

    if (!initCmp.matched) {
      mismatch      = initCmp.mismatch;
      comparedMoves = 0;
      status        = 'mismatch';
    } else {
      onProgress({ stage: 'replay', step: 0, total: captured.route.length });
      let routeMismatch = false;

      for (let i = 0; i < captured.route.length; i++) {
        checkAbort();

        const direction = captured.route[i];
        const keyCode   = DIRECTION_KEY[direction];

        // Advance reference simulation first.
        const refSnapshot = game.move(direction);

        // Press key, run 4 frames.
        core.key(keyCode, true);
        for (let f = 0; f < 4; f++) {
          checkAbort();
          const result = core.frame(1);
          if (
            !(result.rgba instanceof Uint8Array || result.rgba instanceof Uint8ClampedArray) ||
            result.rgba.byteLength !== FRAME_LENGTH
          ) {
            throw new Error(
              `proveWorldRoute: core.frame returned invalid rgba at step ${i + 1} press frame ${f}.`
            );
          }
          lastFrameRgba = result.rgba.slice();
        }

        // Release key, run 4 frames.
        if(typeof core.releaseKeys==='function')core.releaseKeys();
        else for(const key of Object.values(DIRECTION_KEY))core.key(key,false);
        for (let f = 0; f < 4; f++) {
          checkAbort();
          const result = core.frame(1);
          if (
            !(result.rgba instanceof Uint8Array || result.rgba instanceof Uint8ClampedArray) ||
            result.rgba.byteLength !== FRAME_LENGTH
          ) {
            throw new Error(
              `proveWorldRoute: core.frame returned invalid rgba at step ${i + 1} release frame ${f}.`
            );
          }
          lastFrameRgba = result.rgba.slice();
        }

        comparedMoves = i + 1;

        const nativeObs   = await inspectNative(core);
        checkAbort();
        const stepExpected = await snapshotToExpected(refSnapshot);
        checkAbort();

        const stepCmp = await compareStates(i + 1, stepExpected, nativeObs);

        const stepObs = {
          step:      i + 1,
          direction,
          expected: {
            position:  stepExpected.position,
            remaining: stepExpected.remaining,
            won:       stepExpected.won,
            mapSha256: stepExpected.mapSha256,
          },
          observed: {
            position:  nativeObs.position,
            remaining: nativeObs.remaining,
            won:       nativeObs.won,
            mapSha256: nativeObs.mapSha256,
          },
          matched: stepCmp.matched,
        };
        observations.push(stepObs);

        if (!stepCmp.matched) {
          mismatch      = stepCmp.mismatch;
          routeMismatch = true;
          break;
        }

        onProgress({ stage: 'replay', step: i + 1, total: captured.route.length });
      }

      status = routeMismatch ? 'mismatch' : 'matched';
    }
  } finally {
    // Always dispose the core. If key release throws, still dispose.
    try {
      if (core.key && lastFrameRgba !== null) {
        // best-effort key release; ignore errors
        try { core.key('ArrowUp',    false); } catch (_) {}
        try { core.key('ArrowDown',  false); } catch (_) {}
        try { core.key('ArrowLeft',  false); } catch (_) {}
        try { core.key('ArrowRight', false); } catch (_) {}
      }
    } finally {
      await core.dispose();
    }
  }

  // lastFrameRgba was already copied (sliced) on capture; use it directly.
  const frame      = new Uint8Array(lastFrameRgba.buffer, lastFrameRgba.byteOffset, lastFrameRgba.byteLength);
  const frameSha256 = await sha256(frame);

  // Check abort before returning success.
  checkAbort();

  onProgress({ stage: 'complete', step: comparedMoves, total: captured.route.length });
  checkAbort();

  return {
    format:          'second-life-world-native-proof',
    version:         1,
    target:          'nes',
    status,
    source,
    program,
    sourceSha256,
    binarySha256,
    compilerVersion,
    runtimeVersion:  'JSNES 2.1.0 (bundled production core)',
    world:           captured.world,
    pixels:          captured.pixels,
    route:           captured.route,
    inputSha256,
    frame,
    width:           256,
    height:          240,
    frameSha256,
    comparedMoves,
    totalMoves:      captured.route.length,
    observations,
    mismatch:        mismatch ?? null,
    scope: [
      'This proof covers only this exact NES route on this exact compiled cartridge.',
      'Emulation is browser-local (JSNES 2.1.0 bundled production core).',
      'This is not a certification of physical NES hardware, all possible routes, or other systems.',
    ].join(' '),
  };
}
