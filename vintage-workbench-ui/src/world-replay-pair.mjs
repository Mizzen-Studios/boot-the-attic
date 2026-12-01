import {captureWorldReplay,validateWorldReplay,observedBy,REPLAY_MACHINES,CHECKPOINT_TARGETS} from './world-replay-contract.mjs';
import {MAX_CHECKPOINT_INPUTS} from './world-route-comparison.mjs';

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
 const wantTrace = input?.checkpoints === true;
 if (input?.checkpoints !== undefined && typeof input.checkpoints !== 'boolean') throw Error('Invalid checkpoint option.');
 const {checkpoints: _ignored, ...plain} = {...input};
 const captured = captureWorldReplay({...plain, target: pair[0]});
 // Checkpoints are requested per machine for every replay target, within the input bound.
 const asked = target => wantTrace && CHECKPOINT_TARGETS.includes(target) && captured.route.length <= MAX_CHECKPOINT_INPUTS;
 /** @type {PairSide[]} */
 const sides = [];
 for (const [index, target] of pair.entries()) {
  if (signal?.aborted) { sides.push({target, status: 'cancelled'}); continue; }
  const checked = {...structuredClone(captured), target, ...(asked(target) ? {checkpoints: true} : {})};
  const request = deepFreeze(structuredClone(checked));
  try {
   onProgress({target, index, stage: 'start'});
   const raw = await run(request, {signal, onProgress: p => {
    if (!signal?.aborted && (p?.stage === 'build' || p?.stage === 'replay')) onProgress({target, index, stage: p.stage});
   }});
   signal?.throwIfAborted();
   sides.push({target, status: 'complete', evidence: validateWorldReplay(raw, structuredClone(checked), {signal})});
  } catch (error) {
   sides.push(signal?.aborted ? {target, status: 'cancelled'} : {target, status: 'failed', error: messageOf(error)});
  }
 }
 const verdict = signal?.aborted ? null : judgePair(sides);
 const result = {targets: pair, sides, verdict, score: scorePrediction(prediction, verdict)};
 if (wantTrace) result.trace = signal?.aborted ? null : judgeTrace(sides);
 return result;
}

const isCount = n => Number.isInteger(n) && n >= 0;

/**
 * Compare the two machines' observed checkpoints and report the first step where the recorded and
 * changed routes differ. Machines are compared with each other on position and signal count; the cell
 * tile is not comparable across devices. DOS observes only VGA signals, so any pair with DOS compares
 * signals only and reports position as null with positionMeasured false. Returns null unless both sides
 * completed with checkpoints that agree on every step.
 *
 * @param {readonly PairSide[]} sides
 */
export function judgeTrace(sides) {
 if (!Array.isArray(sides) || sides.length !== 2 || !sides.every(s => s?.status === 'complete')) return null;
 const lanes = s => [s.evidence?.baseline?.checkpoints, s.evidence?.alternate?.checkpoints];
 const [[ar, ac], [br, bc]] = [lanes(sides[0]), lanes(sides[1])];
 const lists = [ar, ac, br, bc];
 if (!lists.every(l => Array.isArray(l) && l.length >= 1 && l.length <= MAX_CHECKPOINT_INPUTS + 1)) return null;
 if (ar.length !== ac.length || ar.length !== br.length || ar.length !== bc.length) return null;
 // DOS observes only the VGA signal count. Position is compared only when both machines measure it.
 // A null position is accepted from DOS alone; it is never borrowed from the other machine.
 const measured = sides.every(s => s.target !== 'dos');
 const positionOk = c => measured ? Number.isInteger(c.reading.position) : c.reading.position === null || Number.isInteger(c.reading.position);
 const key = c => `${c.step}|${c.direction}|${measured ? c.reading.position : ''}|${c.reading.remaining}`;
 for (const [side, lists] of [[sides[0], [ar, ac]], [sides[1], [br, bc]]]) {
  if (side.target === 'dos' && !lists.every(l => l.every(c => c.reading.position === null))) return null;
  if (side.target !== 'dos' && !lists.every(l => l.every(c => Number.isInteger(c.reading.position)))) return null;
 }
 for (let i = 0; i < ar.length; i++) {
  if (key(ar[i]) !== key(br[i]) || key(ac[i]) !== key(bc[i])) return null;
  if (!isCount(ar[i].reading.remaining) || !isCount(ac[i].reading.remaining)) return null;
  if (!positionOk(ar[i]) || !positionOk(ac[i])) return null;
 }
 const point = c => ({direction: c.direction, position: measured ? c.reading.position : null, remaining: c.reading.remaining});
 const steps = ar.map((c, i) => ({
  step: c.step, recorded: point(c), changed: point(ac[i]),
  same: (!measured || c.reading.position === ac[i].reading.position) && c.reading.remaining === ac[i].reading.remaining,
 }));
 const first = steps.find(s => !s.same) ?? null;
 return {targets: [sides[0].target, sides[1].target], positionMeasured: measured, steps, divergence: first && {step: first.step, recorded: first.recorded, changed: first.changed}};
}

const SPLIT_DIRECTIONS = Object.freeze(['up', 'down', 'left', 'right']);
const isCell = n => Number.isInteger(n) && n >= 0 && n < 192;

/**
 * Where the recorded and changed routes ended up spatially, for a DOS plus Game Boy pair only.
 * DOS measures signal counts, so the position comes from the Game Boy checkpoints alone and is never
 * attributed to DOS or shared. Returns null unless judgeTrace accepts both sides, DOS and Game Boy report
 * their own observation kind, the counts first differ at some step, and the Game Boy positions are
 * identical before that step and different at it. The step and directions must agree across both machines.
 *
 * @param {readonly PairSide[]} sides
 * @returns {{machine: 'gameboy', step: number, recorded: {direction: string, position: number}, changed: {direction: string, position: number}} | null}
 */
export function judgeRouteSplit(sides) {
 try {
  const trace = judgeTrace(sides);
  if (!trace || trace.positionMeasured !== false || !trace.divergence) return null;
  const dos = sides.find(s => s.target === 'dos'), gb = sides.find(s => s.target === 'gameboy');
  if (!dos || !gb || sides.length !== 2) return null;
  if (dos.evidence?.observation !== observedBy('dos') || gb.evidence?.observation !== observedBy('gameboy')) return null;
  const d = trace.divergence;
  const [rec, alt] = [gb.evidence.baseline.checkpoints, gb.evidence.alternate.checkpoints];
  const [dosRec, dosAlt] = [dos.evidence.baseline.checkpoints, dos.evidence.alternate.checkpoints];
  const at = rec.findIndex(c => c.step === d.step);
  if (at < 0) return null;
  for (let i = 0; i < rec.length; i++) {
   if (rec[i].step !== i || alt[i].step !== i || !isCell(rec[i].reading.position) || !isCell(alt[i].reading.position)) return null;
   if (rec[i].reading.remaining !== dosRec[i].reading.remaining || alt[i].reading.remaining !== dosAlt[i].reading.remaining) return null;
   if (i < at && rec[i].reading.position !== alt[i].reading.position) return null;
   if (i === at && rec[i].reading.position === alt[i].reading.position) return null;
  }
  if (at !== d.step || rec[at].direction !== d.recorded.direction || alt[at].direction !== d.changed.direction) return null;
  if (!SPLIT_DIRECTIONS.includes(rec[at].direction) || !SPLIT_DIRECTIONS.includes(alt[at].direction)) return null;
  return {
   machine: 'gameboy', step: d.step,
   recorded: {direction: rec[at].direction, position: rec[at].reading.position},
   changed: {direction: alt[at].direction, position: alt[at].reading.position},
  };
 } catch {
  return null;
 }
}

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
