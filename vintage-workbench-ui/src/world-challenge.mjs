import {validateWorld} from './world-foundry-core.mjs';
import {validateFoundryPixels} from './sprite-foundry-core.mjs';
import {createWorldPlaytest} from './world-playtest.mjs';

export const WORLD_CHALLENGE_FORMAT = 'second-life-world-challenge';
export const WORLD_CHALLENGE_MAX_BYTES = 16384;
export const WORLD_CHALLENGE_TRUST_NOTICE =
  'A challenge file holds only a map, a drawing and a route. Importing it cannot authenticate any historical native observation, even if the file looks self-consistent. Run Verify route on NES again after restoring.';

const DIRECTIONS = Object.freeze(['up', 'down', 'left', 'right']);
const BLOCKED = Object.freeze(['wall', 'edge', 'locked']);
const KEYS = Object.freeze({
  capsule: ['format', 'version', 'title', 'world', 'pixels', 'route'],
  titled: ['title', 'world', 'pixels', 'route'],
  bare: ['world', 'pixels', 'route'],
});
const NOT_PRINTABLE = /[\p{Cc}\p{Cf}\p{Cs}\p{Co}\p{Cn}\u2028\u2029]/u;
const fail = message => { throw new Error(message); };

// Plain object, exact own string keys, enumerable data properties only.
function fields(value, keys, label) {
  if (!value || typeof value !== 'object' || Array.isArray(value) || Object.getPrototypeOf(value) !== Object.prototype) fail(`${label} must be a plain object.`);
  const own = Reflect.ownKeys(value);
  if (own.length !== keys.length || !keys.every(key => own.includes(key))) fail(`${label} must contain exactly: ${keys.join(', ')}.`);
  const out = {};
  for (const key of keys) {
    const d = Object.getOwnPropertyDescriptor(value, key);
    if (!d.enumerable || !Object.hasOwn(d, 'value')) fail(`${label} fields must be plain data values.`);
    out[key] = d.value;
  }
  return out;
}
function cleanTitle(title) {
  if (typeof title !== 'string' || NOT_PRINTABLE.test(title)) fail('Challenge title must be printable text without control characters.');
  const text = title.trim(), length = [...text].length;
  if (length < 1 || length > 80) fail('Challenge title must be 1 to 80 characters.');
  return text;
}
function cleanRoute(route) {
  if (!Array.isArray(route) || Object.getPrototypeOf(route) !== Array.prototype || route.length < 1 || route.length > 256) fail('Route needs 1 to 256 directions.');
  if (Reflect.ownKeys(route).length !== route.length + 1) fail('Route cannot have holes or extra properties.');
  const out = [];
  for (let i = 0; i < route.length; i++) {
    const d = Object.getOwnPropertyDescriptor(route, String(i));
    if (!d?.enumerable || !Object.hasOwn(d, 'value') || !DIRECTIONS.includes(d.value)) fail('Route directions must be own strings: up, down, left or right.');
    out.push(d.value);
  }
  return out;
}
// Editor simulation only. A direction after victory is invalid input.
function simulate(world, route) {
  const game = createWorldPlaytest(world);
  let state = game.snapshot(), successfulMoves = 0, blockedAttempts = 0;
  for (const direction of route) {
    if (state.won) fail('Route continues after the exit was reached.');
    state = game.move(direction);
    if (BLOCKED.includes(state.event)) blockedAttempts++; else successfulMoves++;
  }
  return Object.freeze({attempts: route.length, successfulMoves, blockedAttempts, remainingSignals: state.remaining, won: state.won});
}
function normalize(input, allowed) {
  if (!input || typeof input !== 'object') fail('Challenge input must be an object.');
  const kind = Object.hasOwn(input, 'format') ? 'capsule' : Object.hasOwn(input, 'title') ? 'titled' : 'bare';
  if (!allowed.includes(kind)) fail('Challenge input has the wrong shape.');
  const v = fields(input, KEYS[kind], 'Challenge');
  if (kind === 'capsule' && (v.format !== WORLD_CHALLENGE_FORMAT || v.version !== 1)) fail('Unsupported file. Expected second-life-world-challenge version 1.');
  const title = kind === 'bare' ? undefined : cleanTitle(v.title);
  const world = validateWorld(fields(v.world, ['tiles', 'start'], 'World'));            // exactly 192 tiles, playable, fresh copy
  const pixels = validateFoundryPixels(v.pixels);  // exactly 64 indices 0..3
  if (!pixels.some(value => value > 0)) fail('Draw at least one visible player pixel.');
  const route = cleanRoute(v.route);
  return {title, world, pixels, route, summary: simulate(world, route)};
}
const freezeAll = n => Object.freeze({
  format: WORLD_CHALLENGE_FORMAT, version: 1, title: n.title,
  world: Object.freeze({tiles: Object.freeze(n.world.tiles), start: n.world.start}),
  pixels: Object.freeze(n.pixels), route: Object.freeze(n.route),
});

/** Validates and returns an immutable capsule copy. No proof, result, hash or code is stored. */
export function createWorldChallenge(input) { return freezeAll(normalize(input, ['titled'])); }

export function serializeWorldChallenge(input) {
  const text = JSON.stringify(freezeAll(normalize(input, ['titled', 'capsule'])));
  if (new TextEncoder().encode(text).length > WORLD_CHALLENGE_MAX_BYTES) fail('Challenge is larger than 16 KiB.');
  return text;
}

export function parseWorldChallenge(text) {
  // UTF-16 length never exceeds UTF-8 byte length, so this rejects before JSON.parse.
  if (typeof text !== 'string' || text.length > WORLD_CHALLENGE_MAX_BYTES || new TextEncoder().encode(text).length > WORLD_CHALLENGE_MAX_BYTES) fail('Challenge files must be text no larger than 16 KiB.');
  let value;
  try { value = JSON.parse(text); } catch { fail('Challenge file is not valid JSON.'); }
  return freezeAll(normalize(value, ['capsule']));
}

/** Accepts {world,pixels,route}, {title,...} or a capsule. Counts come from editor simulation only. */
export function summarizeWorldChallenge(input) { return normalize(input, ['bare', 'titled', 'capsule']).summary; }
