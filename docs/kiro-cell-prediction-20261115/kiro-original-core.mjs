// cell-prediction.mjs
// Pure helpers for the optional Predict first exercise. No imports, DOM, storage or I/O.
// evaluateCellPrediction is a local consistency/feedback helper. It is not an
// authentication or execution verifier. Call it only with the object returned by the
// current successful runTrace (already validated by validateWorldCellTrace).

export const CELL_PREDICTION_SCOPE =
  'Matched means this one prediction agreed with this fresh observed replay of this captured route. ' +
  'It does not measure expertise or correctness on any other route.';

const HASH = /^[0-9a-f]{64}$/;
const REFERENCE_KEYS = ['inputSha256', 'sourceSha256', 'binarySha256', 'frameSha256'];
const PREDICTION_KEYS = ['cellIndex', 'step', 'value', 'routeLength', 'reference'];
const CHECKPOINT_KEYS = ['step', 'direction', 'frame', 'expectedValue', 'observedValue', 'position', 'remaining', 'won'];
const DIRECTIONS = ['left', 'right', 'up', 'down'];

function fail(message) {
  throw new Error('Cell prediction unavailable: ' + message);
}

function isInt(value, min, max) {
  return Number.isInteger(value) && !Object.is(value, -0) && value >= min && value <= max;
}

// Reads own enumerable data properties only. Getters are never invoked.
// exact=true also rejects any extra own key (string, symbol or non-enumerable).
function fields(value, keys, what, exact = true) {
  if (value === null || typeof value !== 'object' || Object.getPrototypeOf(value) !== Object.prototype) {
    fail(what + ' must be an ordinary record');
  }
  if (exact && Reflect.ownKeys(value).length !== keys.length) fail(what + ' has unexpected fields');
  const out = {};
  for (const key of keys) {
    const descriptor = Object.getOwnPropertyDescriptor(value, key);
    if (!descriptor || !descriptor.enumerable || !('value' in descriptor)) fail(what + ' field ' + key + ' is invalid');
    out[key] = descriptor.value;
  }
  return out;
}

// Dense ordinary array of exactly `length` data entries. Length is checked before any entry is read.
function list(value, length, what) {
  if (!Array.isArray(value) || Object.getPrototypeOf(value) !== Array.prototype ||
      value.length !== length || Reflect.ownKeys(value).length !== length + 1) {
    fail(what + ' is not a dense ordinary array of the expected length');
  }
  const out = [];
  for (let i = 0; i < length; i++) {
    const descriptor = Object.getOwnPropertyDescriptor(value, String(i));
    if (!descriptor || !descriptor.enumerable || !('value' in descriptor)) fail(what + ' entry ' + i + ' is invalid');
    out.push(descriptor.value);
  }
  return out;
}

function hashes(raw, what, exact) {
  const out = fields(raw, REFERENCE_KEYS, what, exact);
  for (const key of REFERENCE_KEYS) {
    if (typeof out[key] !== 'string' || !HASH.test(out[key])) fail(what + ' ' + key + ' is not a lowercase SHA-256');
  }
  return out;
}

export function captureCellPrediction(raw) {
  const r = fields(raw, PREDICTION_KEYS, 'prediction');
  if (!isInt(r.cellIndex, 0, 191)) fail('cell index must be an integer from 0 to 191');
  if (!isInt(r.routeLength, 1, 256)) fail('route length must be an integer from 1 to 256');
  if (!isInt(r.step, 0, r.routeLength)) fail('checkpoint must be an integer from 0 to the route length');
  if (!isInt(r.value, 0, 3)) fail('predicted value must be an integer from 0 to 3');
  const reference = hashes(r.reference, 'prediction reference', true);
  return Object.freeze({
    cellIndex: r.cellIndex,
    step: r.step,
    value: r.value,
    routeLength: r.routeLength,
    reference: Object.freeze({
      inputSha256: reference.inputSha256,
      sourceSha256: reference.sourceSha256,
      binarySha256: reference.binarySha256,
      frameSha256: reference.frameSha256,
    }),
  });
}

export function evaluateCellPrediction(rawPrediction, validatedTrace) {
  const prediction = captureCellPrediction(rawPrediction);

  // Top level is deliberately not exact-key: the accepted browser output carries extra
  // linkage fields (row, column, addresses, scope) that this helper never reads or returns.
  const trace = fields(validatedTrace, ['format', 'version', 'cellIndex', 'identities', 'checkpoints'], 'trace', false);
  if (trace.format !== 'second-life-world-cell-trace-summary' || trace.version !== 1) fail('unexpected trace format');
  if (trace.cellIndex !== prediction.cellIndex) fail('trace is for a different cell');

  const identities = hashes(trace.identities, 'trace identity', false);
  for (const key of REFERENCE_KEYS) {
    if (identities[key] !== prediction.reference[key]) fail('trace ' + key + ' differs from the committed proof');
  }

  const count = prediction.routeLength + 1;
  if (count > 257) fail('too many checkpoints');
  const entries = list(trace.checkpoints, count, 'checkpoints');

  // Validate every checkpoint's shape so a malformed container cannot hide behind the selected entry.
  const points = entries.map((entry, i) => {
    const p = fields(entry, CHECKPOINT_KEYS, 'checkpoint ' + i);
    if (p.step !== i) fail('checkpoint order is invalid');
    if (i === 0 ? p.direction !== null : !DIRECTIONS.includes(p.direction)) fail('checkpoint direction is invalid');
    if (p.frame !== 60 + 8 * i) fail('checkpoint frame is invalid');
    if (!isInt(p.expectedValue, 0, 3) || !isInt(p.observedValue, 0, 3)) fail('checkpoint value is invalid');
    if (p.expectedValue !== p.observedValue) fail('measured value differs from the validated expectation');
    if (!isInt(p.position, 0, 191) || !isInt(p.remaining, 0, 191) || !isInt(p.won, 0, 1)) fail('checkpoint state is invalid');
    return p;
  });

  const point = points[prediction.step];
  return Object.freeze({
    cellIndex: prediction.cellIndex,
    step: prediction.step,
    predictedValue: prediction.value,
    observedValue: point.observedValue,
    matched: prediction.value === point.observedValue,
    frame: point.frame,
    position: point.position,
    remaining: point.remaining,
    won: point.won,
    reference: prediction.reference,
  });
}

