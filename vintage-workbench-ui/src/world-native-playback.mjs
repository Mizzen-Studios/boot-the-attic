// FILE: src/world-native-playback.mjs
/**
 * Bounded next capability: prepare a verified NES cartridge for live play.
 *
 * This module only validates; it never starts emulation, switches machine,
 * or modifies the source editor.  Room integration (chooseMachine / playVerified
 * bridge) is handled by the room controller, not here.
 *
 * Scope: route-only receipt.  The returned proof covers exactly the recorded
 * route against the captured drawing.  Live play begins at console reset and
 * does not replay the route.  This is not a certificate for every possible
 * route, another machine, or physical hardware.
 */
import {validateWorldNativeResult} from './world-native-proof-result.mjs';

/**
 * Read a property through its own data descriptor only.
 * Throws if the property is absent or is an accessor (getter/setter).
 */
function readDataDescriptor(obj, key) {
  const d = Object.getOwnPropertyDescriptor(obj, key);
  if (!d) throw new TypeError(`Missing property: ${key}`);
  if (!Object.hasOwn(d, 'value')) throw new TypeError(`Accessor rejected: ${key}`);
  return d.value;
}

/**
 * Build an input record from raw using data descriptors only.
 * Any getter on raw.world, raw.pixels, or raw.route is rejected before
 * the value is ever observed.
 */
function captureInputFromDescriptors(raw) {
  // Read top-level fields through descriptors
  const rawWorld  = readDataDescriptor(raw, 'world');
  const rawPixels = readDataDescriptor(raw, 'pixels');
  const rawRoute  = readDataDescriptor(raw, 'route');

  // Read nested world fields through descriptors
  const rawTiles = readDataDescriptor(rawWorld, 'tiles');
  const rawStart = readDataDescriptor(rawWorld, 'start');

  // Pass descriptor values without invoking slice methods or indexed getters.
  // The validator copies all raw data and captures input synchronously before await.
  return {
    world: {
      tiles: rawTiles,
      start: rawStart,
    },
    pixels: rawPixels,
    route:  rawRoute,
  };
}

/**
 * Prepare a verified NES cartridge for live play.
 *
 * Calls the real validateWorldNativeResult; rejects on:
 *   - AbortError (before or after async validation)
 *   - Invalid / mismatched result
 *   - Zero-route input
 *   - Non-NES target
 *   - Invalid ROM bytes
 *   - Accessor properties on raw.world / raw.pixels / raw.route
 *
 * Never runs or launches emulation itself.
 *
 * @param {object} raw - Worker result object (untrusted)
 * @param {object} [options]
 * @param {AbortSignal} [options.signal]
 * @returns {Promise<{program: Uint8Array, proof: object}>}
 */
export async function prepareWorldNativeCartridge(raw, { signal } = {}) {
  // Guard before any async work
  if (signal?.aborted) throw new DOMException('Preparation cancelled.', 'AbortError');

  // Build input using data descriptors — getters are rejected here, not silently invoked
  let input;
  try {
    input = captureInputFromDescriptors(raw);
  } catch (err) {
    throw new TypeError('Invalid raw object: ' + (err.message ?? 'could not read input fields'));
  }

  // Reject zero-route before spending compile cost
  if (!Array.isArray(input.route) || input.route.length === 0) {
    throw new RangeError('Invalid native proof result: route is empty; at least one move required');
  }

  // Delegate all structural, hash, checkpoint, and ROM validity checks to the
  // real validator.  No bypass, no injected alternative, no looser option.
  const validated = await validateWorldNativeResult(raw, input, { signal });

  // Guard after async validation
  if (signal?.aborted) throw new DOMException('Preparation cancelled after validation.', 'AbortError');

  // validated.target is already checked by validateWorldNativeResult ('nes'),
  // but we assert it explicitly so callers get a clear rejection message.
  if (validated.target !== 'nes') {
    throw new TypeError('Invalid native proof result: target must be nes, got ' + validated.target);
  }

  // Mismatches are exportable evidence, never permission for verified playback.
  if (validated.status !== 'matched') {
    throw new TypeError('Only a matched route can start verified NES playback.');
  }

  // Return an independent copy of the program bytes — sliced from the validated
  // result, not from raw, so it is independent of both.
  const program = validated.program.slice();

  // Identities were checked against the captured bytes by the real validator.
  const binarySha256  = validated.binarySha256;   // already verified by validator
  const sourceSha256  = validated.sourceSha256;
  const inputSha256   = validated.inputSha256;
  const frameSha256   = validated.frameSha256;
  const routeAttempts = validated.totalMoves;
  const exitReached   = validated.observations.at(-1)?.observed?.won === 1;

  const proof = Object.freeze({
    format:        'second-life-world-native-playback',
    version:       1,
    target:        'nes',
    status:        validated.status,
    binarySha256,
    sourceSha256,
    inputSha256,
    frameSha256,
    routeAttempts,
    exitReached,
    // Explicit scope statement — live play begins at console reset, not at
    // the recorded route start.  This receipt covers only the specific
    // captured route/drawing/map combination validated above.
    scope: [
      'Route-only receipt for the captured drawing and recorded route.',
      'Live play begins at console reset and does not replay the recorded route.',
      'This is not a certificate for every possible route, another machine, or physical hardware.',
      'The receipt is unsigned and local.',
    ].join(' '),
  });

  return { program, proof };
}
