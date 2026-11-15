// cell-transfer.mjs
// Pure, deterministic selection of a practice cell for a "Try a new cell" step.
// No DOM, storage, I/O or randomness. The editor model (createWorldPlaytest) is used
// ONLY to choose a contrasting question. Its bytes are never returned or displayed,
// and an imported or prior value is never trusted as new truth.
import { createWorldPlaytest } from './world-playtest.mjs';

const DIRECTIONS = ['up', 'down', 'left', 'right'];
// Starting-map tile types in preference order: signal, exit, wall, floor.
const PREFERENCE = [2, 3, 1, 0];

function fail(message) {
  throw new Error('Cell transfer unavailable: ' + message);
}

function isInt(value, min, max) {
  return typeof value === 'number' && Number.isInteger(value) &&
    !Object.is(value, -0) && value >= min && value <= max;
}

// Own enumerable data properties only; exact key set; getters are never invoked.
function record(value, keys, what) {
  if (value === null || typeof value !== 'object' ||
      Object.getPrototypeOf(value) !== Object.prototype) {
    fail(what + ' must be an ordinary record');
  }
  if (Reflect.ownKeys(value).length !== keys.length) fail(what + ' has unexpected fields');
  const out = {};
  for (const key of keys) {
    const d = Object.getOwnPropertyDescriptor(value, key);
    if (!d || !d.enumerable || !('value' in d)) fail(what + ' field ' + key + ' is invalid');
    out[key] = d.value;
  }
  return out;
}

// Dense ordinary array. Length is range-checked before any entry is read.
function list(value, min, max, what) {
  if (!Array.isArray(value) || Object.getPrototypeOf(value) !== Array.prototype) {
    fail(what + ' must be an ordinary array');
  }
  const length = value.length;
  if (!isInt(length, min, max)) fail(what + ' length is out of range');
  if (Reflect.ownKeys(value).length !== length + 1) fail(what + ' must be dense with no extra properties');
  const out = [];
  for (let i = 0; i < length; i++) {
    const d = Object.getOwnPropertyDescriptor(value, String(i));
    if (!d || !d.enumerable || !('value' in d)) fail(what + ' entry ' + i + ' is invalid');
    out.push(d.value);
  }
  return out;
}

export function chooseCellTransfer(raw) {
  const input = record(raw, ['world', 'route', 'seenCells', 'previousCell', 'previousObservedValue'], 'input');

  const w = record(input.world, ['tiles', 'start'], 'world');
  const tiles = list(w.tiles, 192, 192, 'world tiles');
  for (let i = 0; i < 192; i++) {
    if (!isInt(tiles[i], 0, 3)) fail('world tiles must be integers 0 to 3');
  }
  if (!isInt(w.start, 0, 191) || tiles[w.start] !== 0) fail('world start must be a floor cell');

  const route = list(input.route, 1, 256, 'route');
  for (const direction of route) {
    if (typeof direction !== 'string' || !DIRECTIONS.includes(direction)) fail('route has an invalid direction');
  }

  const seenList = list(input.seenCells, 0, 192, 'seenCells');
  const seen = new Set();
  for (const cell of seenList) {
    if (!isInt(cell, 0, 191) || seen.has(cell)) fail('seenCells must be unique integers 0 to 191');
    seen.add(cell);
  }
  if (!isInt(input.previousCell, 0, 191) || !seen.has(input.previousCell)) {
    fail('previousCell must be one of the seen cells');
  }
  if (!isInt(input.previousObservedValue, 0, 3)) fail('previousObservedValue must be an integer 0 to 3');

  // Final-checkpoint model, used only to choose. createWorldPlaytest receives a fresh
  // copy, applies its own playable validation (it throws if the world is unplayable),
  // and the caller's objects are never touched.
  const engine = createWorldPlaytest({ tiles: tiles.slice(), start: w.start });
  let snap = engine.snapshot();
  for (const direction of route) snap = engine.move(direction);
  const finalTiles = snap.tiles;

  for (const kind of PREFERENCE) {
    for (let i = 0; i < 192; i++) {
      if (tiles[i] === kind && !seen.has(i) && finalTiles[i] !== input.previousObservedValue) {
        return Object.freeze({ cellIndex: i, step: route.length });
      }
    }
  }
  return null;
}
