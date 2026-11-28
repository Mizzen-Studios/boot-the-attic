import {captureWorldReplay,validateWorldReplay,REPLAY_MACHINES} from './world-replay-contract.mjs';

/**
 * @typedef {keyof typeof REPLAY_MACHINES} ReplayTarget
 * @typedef {'recorded' | 'changed' | 'same' | 'unsure' | 'none'} PairPrediction Which move leaves fewer signals.
 * @typedef {{stage: 'build' | 'replay'}} ReplayProgress
 * @typedef {{signal?: AbortSignal, onProgress?: (progress: ReplayProgress) => void}} ReplayRunOptions
 * @typedef {ReturnType<typeof captureWorldReplay>} CapturedReplay
 * @typedef {CapturedReplay} PairRequest Captured replay request for one machine.
 * @typedef {ReturnType<typeof validateWorldReplay>} PairEvidence Independently verified native readings.
 * @typedef {(request: PairRequest, options: ReplayRunOptions) => Promise<unknown>} ReplayRunner
 * @typedef {{target: ReplayTarget, status: 'complete', evidence: PairEvidence}
 *   | {target: ReplayTarget, status: 'failed', error: string}
 *   | {target: ReplayTarget, status: 'cancelled'}} PairSide
 * @typedef {{kind: 'recorded' | 'changed' | 'same', remaining: readonly {target: ReplayTarget, recorded: number, changed: number}[]}} PairVerdict
 * @typedef {{prediction: PairPrediction, outcome: 'correct' | 'incorrect' | 'unsure' | 'none' | 'unscored'}} PairScore
 * @typedef {{targets: readonly [ReplayTarget, ReplayTarget], sides: readonly PairSide[], verdict: PairVerdict | null, score: PairScore}} PairResult
 * @typedef {{target?: ReplayTarget} & Record<string, unknown>} PairInput World, drawing, route, attempt, alternate and cell.
 */

export const DEFAULT_PAIR_TARGETS = Object.freeze(['nes', 'atari2600']);
const PREDICTIONS = Object.freeze(['none', 'recorded', 'changed', 'same', 'unsure']);

/** Human label for the kind of native evidence a machine reports. */
export function evidenceLabel(observation) {
 return observation === 'vga-status' ? 'DOS VGA signal counter' : observation === 'packed-ram' ? 'Atari RAM playfield' : 'Emulator RAM';
}

/**
 * @param {unknown} targets
 * @returns {[ReplayTarget, ReplayTarget]}
 */
export function validatePairTargets(targets) {
 if (!Array.isArray(targets) || targets.length !== 2) throw Error('Choose two machines.');
 const [a, b] = targets;
 for (const t of [a, b]) if (typeof t !== 'string' || !Object.hasOwn(REPLAY_MACHINES, t)) throw Error('Choose machines offered by the replay.');
 if (a === b) throw Error('Choose two different machines.');
 return [a, b];
}

function deepFreeze(value) {
 if (value && typeof value === 'object' && !Object.isFrozen(value)) {
  Object.freeze(value);
  for (const key of Reflect.ownKeys(value)) deepFreeze(value[key]);
 }
 return value;
}

const messageOf = error => (error instanceof Error && error.message ? error.message : 'Replay failed.').slice(0, 200);

/**
 * Run one captured world and route on two machines, one after the other.
 * A verdict exists only when both sides completed and passed independent
 * validation and report identical counts. The verdict names the move that
 * leaves fewer signals (recorded, changed or same), never program bytes.
 *
 * @param {PairInput} input
 * @param {{targets?: readonly string[], prediction?: PairPrediction, run: ReplayRunner, signal?: AbortSignal,
 *   onProgress?: (event: {target: ReplayTarget, index: number, stage: 'start' | 'build' | 'replay'}) => void}} options
 * @returns {Promise<PairResult>}
 */
export async function runWorldReplayPair(input, {targets = DEFAULT_PAIR_TARGETS, prediction = 'none', run, signal, onProgress = () => {}} = {}) {
 if (typeof run !== 'function') throw Error('A replay runner is required.');
 const pair = validatePairTargets(targets);
 if (!PREDICTIONS.includes(prediction)) throw Error('Unknown prediction.');
 signal?.throwIfAborted();
 const captured = captureWorldReplay({...input, target: pair[0]});
 /** @type {PairSide[]} */
 const sides = [];
 for (const [index, target] of pair.entries()) {
  if (signal?.aborted) { sides.push({target, status: 'cancelled'}); continue; }
  const request = deepFreeze({...structuredClone(captured), target});
  try {
   onProgress({target, index, stage: 'start'});
   const raw = await run(request, {signal, onProgress: p => {
    if (!signal?.aborted && (p?.stage === 'build' || p?.stage === 'replay')) onProgress({target, index, stage: p.stage});
   }});
   signal?.throwIfAborted();
   sides.push({target, status: 'complete', evidence: validateWorldReplay(raw, {...structuredClone(captured), target}, {signal})});
  } catch (error) {
   sides.push(signal?.aborted ? {target, status: 'cancelled'} : {target, status: 'failed', error: messageOf(error)});
  }
 }
 const verdict = signal?.aborted ? null : judgePair(sides);
 return {targets: pair, sides, verdict, score: scorePrediction(prediction, verdict)};
}

const isCount = n => Number.isInteger(n) && n >= 0;

/**
 * Decide which move leaves fewer signals, from the verified readings of both
 * machines. Returns null (no verdict) unless both sides completed, every count
 * is a non-negative integer, and the machines report identical counts for each
 * lane. The contract already rejects disagreeing machines, so a disagreement
 * here is treated as a malformed result, never as an outcome.
 *
 * @param {readonly PairSide[]} sides
 * @returns {PairVerdict | null}
 */
export function judgePair(sides) {
 if (!Array.isArray(sides) || sides.length !== 2 || !sides.every(s => s?.status === 'complete')) return null;
 const remaining = sides.map(s => ({target: s.target, recorded: s.evidence?.baseline?.reading?.remaining, changed: s.evidence?.alternate?.reading?.remaining}));
 const [a, b] = remaining;
 if (!remaining.every(r => isCount(r.recorded) && isCount(r.changed))) return null;
 if (a.recorded !== b.recorded || a.changed !== b.changed) return null;
 const kind = a.changed < a.recorded ? 'changed' : a.recorded < a.changed ? 'recorded' : 'same';
 return {kind, remaining};
}

/**
 * @param {string} prediction
 * @param {PairVerdict | null} verdict
 * @returns {PairScore}
 */
export function scorePrediction(prediction, verdict) {
 /** @type {PairScore['outcome']} */
 const outcome = !verdict ? 'unscored' : prediction === 'none' ? 'none' : prediction === 'unsure' ? 'unsure' : prediction === verdict.kind ? 'correct' : 'incorrect';
 return {prediction, outcome};
}
