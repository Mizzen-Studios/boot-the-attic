/** @typedef {'up'|'down'|'left'|'right'} Direction */
/** @typedef {{tile:number|null,position:number|null,remaining:number}} Reading */
/** @typedef {{move:(direction:Direction, signal?:AbortSignal)=>void|Promise<void>, read:(cell:number)=>Reading, dispose:()=>void|Promise<void>}} Replay */
/** @typedef {{boot:(media:Uint8Array,signal?:AbortSignal)=>Promise<Replay>}} Adapter */
/** @typedef {{direction:Direction,reading:Readonly<Reading>}} Lane */

const directions = /** @type {readonly Direction[]} */ (['up','down','left','right']);

/** Capture routes before any async work, and compare a single changed attempt.
 * @param {readonly Direction[]} route
 * @param {number} attempt One-based logical input number.
 * @param {Direction} alternate
 */
export function splitReplayRoutes(route, attempt, alternate) {
  if (!Array.isArray(route) || route.length < 1 || route.length > 256 ||
      !Number.isInteger(attempt) || attempt < 1 || attempt > route.length ||
      !directions.includes(alternate)) throw new RangeError('Invalid replay route or attempt.');
  const baseline = Array.from(route);
  if (baseline.some(move => !directions.includes(move)) || alternate === baseline[attempt - 1]) {
    throw new RangeError('Choose a different direction at the selected attempt.');
  }
  baseline.length = attempt;
  return {baseline, alternate: [...baseline.slice(0, -1), alternate]};
}

/** Observed checkpoints are bounded: one at boot plus one after each of at most three inputs. */
export const MAX_CHECKPOINT_INPUTS = 3;

/** First step at which two checkpoint lists disagree on a measured field, or null.
 * Compares only recorded against changed, never one device against another.
 * @param {readonly {step:number,direction:Direction|null,reading:Reading}[]} recorded
 * @param {readonly {step:number,direction:Direction|null,reading:Reading}[]} changed
 */
export function firstCheckpointDivergence(recorded, changed) {
  if (!Array.isArray(recorded) || !Array.isArray(changed) || recorded.length !== changed.length) return null;
  for (let i = 0; i < recorded.length; i++) {
    const a = recorded[i].reading, b = changed[i].reading;
    const fields = ['tile', 'position', 'remaining'].filter(key => a[key] !== b[key]);
    if (fields.length) return {step: recorded[i].step, fields, recorded: recorded[i], changed: changed[i]};
  }
  return null;
}

/** Run two independent cold boots of copies of the same verified media.
 * Callers must bind media to the current build before invoking an adapter.
 * With `checkpoints`, each lane also reports the existing read() after boot and after each input.
 * @param {{media:Uint8Array,route:readonly Direction[],attempt:number,alternate:Direction,cell:number,adapter:Adapter,signal?:AbortSignal,checkpoints?:boolean}} options
 * @returns {Promise<{attempt:number,cell:number,baseline:Lane,alternate:Lane}>}
 */
export async function compareWorldRoutes({media, route, attempt, alternate, cell, adapter, signal, checkpoints = false}) {
  if (!(media instanceof Uint8Array) || media.length === 0 || media.length > 1048576 ||
      !Number.isInteger(cell) || cell < 0 || cell >= 192) throw new RangeError('Invalid replay media or cell.');
  if (typeof checkpoints !== 'boolean') throw new RangeError('Invalid checkpoint option.');
  const routes = splitReplayRoutes(route, attempt, alternate);
  if (checkpoints && routes.baseline.length > MAX_CHECKPOINT_INPUTS) throw new RangeError('Too many inputs for checkpoints.');
  const capturedMedia = new Uint8Array(media);
  /** @returns {Reading} */
  function observe(machine) {
    const {tile, position, remaining} = machine.read(cell);
    if ((tile!==null && (!Number.isInteger(tile) || tile < 0 || tile > 3)) ||
        (position!==null && (!Number.isInteger(position) || position < 0 || position >= 192)) ||
        !Number.isInteger(remaining) || remaining < 0 || remaining > 192) {
      throw new Error('The emulator did not return a valid map reading.');
    }
    return Object.freeze({tile, position, remaining});
  }
  /** @param {Direction[]} moves */
  async function replay(moves) {
    signal?.throwIfAborted();
    const machine = await adapter.boot(capturedMedia.slice(), signal);
    try {
      const seen = [];
      if (checkpoints) seen.push(Object.freeze({step: 0, direction: null, reading: observe(machine)}));
      for (const [index, move] of moves.entries()) {
        signal?.throwIfAborted();
        await machine.move(move, signal);
        signal?.throwIfAborted();
        if (checkpoints) seen.push(Object.freeze({step: index + 1, direction: move, reading: observe(machine)}));
      }
      signal?.throwIfAborted();
      const reading = checkpoints ? seen[seen.length - 1].reading : observe(machine);
      const lane = {direction: moves[moves.length - 1], reading};
      return checkpoints ? {...lane, checkpoints: Object.freeze(seen)} : lane;
    } finally {
      await machine.dispose();
    }
  }
  const baseline = await replay(routes.baseline);
  const changed = await replay(routes.alternate);
  signal?.throwIfAborted();
  return {attempt, cell, baseline, alternate:changed};
}
