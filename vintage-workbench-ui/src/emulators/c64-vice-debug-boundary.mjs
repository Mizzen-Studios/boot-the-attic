// Pure boundary adapter for the opt-in VICE instruction-boundary probe (see PROBE.md).
// It imports nothing and touches no worker, core, DOM or filesystem. The caller passes the
// Emscripten module. A normal VICE module has no probe exports and is reported unsupported.
//
// What it reports: where a native stop happened (before an opcode fetch) and what the CPU
// looked like after a frame finished. It never reports a source line, a complete frame it
// did not observe, or a snapshot/step-over/step-out capability.
//
// Native r3 rules mirrored here: while a frame is partial only raw `peek` and the probe calls
// are allowed. `poke`, `joystick`, `init` and every other mutation or snapshot action are
// refused. Raw `peek` reads RAM, not what the CPU sees through ROM and I/O banking, so a peek
// is never accepted as the opcode at a stop (see `verifyViceOpcodeAtStop`).

/** @typedef {'frame'|'step'|'resume'} ViceProbeEntry The native call that produced an observation. */

/**
 * Debug modes this adapter recognises. Input is an arbitrary string and is validated at the
 * boundary; anything outside this union is rejected as 'unknown-mode'.
 * @typedef {'step'|'over'|'out'|'pause'|'inspect'} ViceDebugMode
 */

/**
 * Status registers as sampled natively. `p` has N, Z and the unused bit merged in.
 * @typedef {Readonly<{a:number,x:number,y:number,sp:number,p:number}>} ViceCpuRegisters
 */

/**
 * Why a stop happened.
 * - 'step': a one-opcode step stopped before the next opcode. Exact.
 * - 'breakpoint': `sl_probe_resume` returned 1. Exact.
 * - 'call-bound': `sl_probe_resume` returned 4, or `sl_frame` stopped at an address other than
 *   the armed one (a breakpoint can only stop at its own address). Exact.
 * - 'unspecified-stop': `sl_frame` stopped at the armed address. The native frame-start return
 *   is 1 for both a breakpoint and the iteration bound, so these cannot be told apart.
 * @typedef {'breakpoint'|'step'|'call-bound'|'unspecified-stop'} ViceStopReason
 */

/**
 * The main CPU is stopped before an opcode fetch, inside an unfinished frame (probe kind 1).
 * `nextOpcodePc` is the real address of the opcode that has not run yet. It says nothing about
 * which bytes the CPU will fetch there; see `verifyViceOpcodeAtStop`.
 * `frameEndSignalled` is true when the core already ended this frame; the next step or resume
 * still executes the one pending opcode and then finishes the frame.
 * `source` is always null: this adapter knows addresses only.
 * @typedef {Readonly<{
 *   observation:'pre-opcode-stop', frame:'partial', reachedBy:ViceProbeEntry,
 *   reason:ViceStopReason, nextOpcodePc:number, registers:ViceCpuRegisters,
 *   clock:bigint, frameEndSignalled:boolean, source:null
 * }>} ViceNativeStop
 */

/**
 * A frame has finished (probe kind 2). The registers were captured after the last executed
 * instruction. `pcAfterFrame` is not a stop address and nothing can be stepped from here.
 * @typedef {Readonly<{
 *   observation:'after-frame', frame:'complete', completedBy:ViceProbeEntry,
 *   pcAfterFrame:number, registers:ViceCpuRegisters, clock:bigint,
 *   atOpcodeBoundary:false, source:null
 * }>} ViceNativeAfterFrame
 */

/** @typedef {ViceNativeStop|ViceNativeAfterFrame} ViceNativeObservation */

/**
 * Codes for a request the adapter refused before calling native code. The adapter stays usable
 * unless the code is 'adapter-failed'.
 * @typedef {'partial-frame'|'not-partial'|'invalid-argument'|'snapshot-unsupported'|
 *   'step-over-unsupported'|'step-out-unsupported'|'mode-unsupported'|'unknown-mode'|
 *   'unknown-action'|'adapter-failed'|'not-pre-opcode'|'cpu-view-unverified'|
 *   'evidence-mismatch'} ViceRejectionCode
 */
/** @typedef {Readonly<{ok:false,code:ViceRejectionCode,message:string}>} ViceRejection */
/** @typedef {Readonly<{ok:true,observation:ViceNativeObservation}>} ViceObserved */
/** @typedef {Readonly<{ok:true}>} ViceAllowed */

/**
 * Codes thrown for native contract violations. After one is thrown the adapter is failed.
 * @typedef {'bad-return'|'bad-state'|'state-mismatch'|'kind-mismatch'|'bad-register'|
 *   'clock-regressed'|'breakpoint-mismatch'|'frame-failed'} ViceBoundaryErrorCode
 */

/**
 * Fixed capability record. Only what the native probe was shown to do is true.
 * - `frameStartStopReasonExact:false`: a stop returned by `sl_frame` at the armed address is
 *   reported as 'unspecified-stop', because breakpoint and bound share one return value there.
 * - `cpuSideOpcodeRead:false`: native r3 has only raw RAM `peek`. Nothing here can read the
 *   bytes the CPU would fetch under banked ROM or I/O.
 * @typedef {Readonly<{
 *   preOpcodeBreakpoint:true, singleBreakpoint:true, instructionStep:true, resumeFrame:true,
 *   pauseMidFrame:false, stepOver:false, stepOut:false, snapshot:false, sourceLines:false,
 *   frameStartStopReasonExact:false, cpuSideOpcodeRead:false
 * }>} ViceProbeCapabilities
 */

/**
 * @typedef {Readonly<{
 *   frame:'complete'|'partial'|'failed',
 *   breakpoint:number|null,
 *   observation:ViceNativeObservation|null,
 *   setBreakpoint:(pc:number)=>ViceAllowed|ViceRejection,
 *   clearBreakpoint:()=>ViceAllowed|ViceRejection,
 *   runFrame:()=>ViceObserved|ViceRejection,
 *   step:()=>ViceObserved|ViceRejection,
 *   resume:()=>ViceObserved|ViceRejection,
 *   checkAction:(action:string)=>ViceAllowed|ViceRejection,
 *   checkDebugMode:(mode:string)=>ViceAllowed|ViceRejection
 * }>} ViceDebugBoundary
 */

/**
 * @typedef {Readonly<{supported:true,capabilities:ViceProbeCapabilities,boundary:ViceDebugBoundary}>} ViceProbeSupported
 * @typedef {Readonly<{supported:false,code:'no-module'|'probe-absent'|'probe-incomplete'|'unexpected-initial-state'|'probe-unreadable',
 *   missing:readonly string[],message:string}>} ViceProbeUnsupported
 */

/**
 * Bytes claimed to be at a stop address, with the way they were read.
 * - 'raw-ram-peek': `sl_peek`. Raw RAM. Never accepted as the opcode.
 * - 'cpu-side-read': a read that follows the CPU's own memory view (ROM, I/O and cartridge
 *   banking as configured at the stop). Native r3 offers none; the caller vouches for it.
 * @typedef {Readonly<{via:'raw-ram-peek'|'cpu-side-read', pc:number, bytes:readonly number[]}>} ViceOpcodeEvidence
 */
/** @typedef {Readonly<{ok:true, pc:number, opcode:number, bytes:readonly number[], verifiedBy:'cpu-side-read'}>} ViceVerifiedOpcode */

/** The five probe exports, without the Emscripten underscore. */
export const VICE_PROBE_EXPORTS = Object.freeze(['sl_probe_break', 'sl_probe_state', 'sl_probe_step', 'sl_probe_resume', 'sl_probe_reg']);

/** @type {ViceProbeCapabilities} */
export const VICE_PROBE_CAPABILITIES = Object.freeze({
  preOpcodeBreakpoint: true, singleBreakpoint: true, instructionStep: true, resumeFrame: true,
  pauseMidFrame: false, stepOver: false, stepOut: false, snapshot: false, sourceLines: false,
  frameStartStopReasonExact: false, cpuSideOpcodeRead: false,
});

/**
 * Bridge operations that native r3 refuses while a frame is partial. Every mutation is here,
 * including `poke`, `joystick` and `init`, and every snapshot operation.
 * @type {readonly string[]}
 */
const PARTIAL_REFUSED = Object.freeze(['frame', 'init', 'load', 'reset', 'stateSize', 'save', 'restore', 'prg', 'port', 'key', 'release', 'poke', 'joystick', 'protectDisks', 'diskFlush', 'diskWritable', 'diskAttach', 'diskDetach', 'snapshot']);
/**
 * Actions that stay allowed while partial: raw peek and the probe calls.
 * @type {readonly string[]}
 */
const PARTIAL_ALLOWED = Object.freeze(['peek', 'probeBreak', 'probeState', 'probeStep', 'probeResume', 'probeReg']);
/**
 * Probe calls that only mean something at a stop.
 * @type {readonly string[]}
 */
const NEEDS_PARTIAL = Object.freeze(['probeStep', 'probeResume']);
/**
 * Snapshot operations are never enabled through this adapter, even between frames.
 * @type {readonly string[]}
 */
const SNAPSHOT_ACTIONS = Object.freeze(['stateSize', 'save', 'restore', 'snapshot']);

const REG = Object.freeze({pc: 0, a: 1, x: 2, y: 3, sp: 4, p: 5, clockLow: 6, clockHigh: 7, frameEnd: 8, kind: 9});
const KIND_PRE_OPCODE = 1, KIND_AFTER_INSTRUCTION = 2;

export class ViceBoundaryError extends Error {
  /** @param {ViceBoundaryErrorCode} code @param {string} message */
  constructor(code, message) {
    super(message);
    this.name = 'ViceBoundaryError';
    /** @type {ViceBoundaryErrorCode} */
    this.code = code;
  }
}

/** @param {unknown} value @returns {value is number} */
export const isViceByte = value => typeof value === 'number' && Number.isInteger(value) && value >= 0 && value <= 0xff;
/** @param {unknown} value @returns {value is number} */
export const isViceProgramCounter = value => typeof value === 'number' && Number.isInteger(value) && value >= 0 && value <= 0xffff;

/** @param {ViceRejectionCode} code @param {string} message @returns {ViceRejection} */
const reject = (code, message) => Object.freeze({ok: false, code, message});
/** @type {ViceAllowed} */
const ALLOWED = Object.freeze({ok: true});

/**
 * @param {ViceProbeUnsupported['code']} code @param {readonly string[]} missing @param {string} message
 * @returns {ViceProbeUnsupported}
 */
const unsupported = (code, missing, message) => Object.freeze({supported: false, code, missing: Object.freeze(missing.slice()), message});

/**
 * Fail-closed negotiation. Requires all five probe exports plus the existing `_sl_frame`, all
 * functions, and a native probe state of 0 (no partial frame already in progress). Any other
 * outcome returns `supported:false`; this function never throws and never starts execution.
 * @param {unknown} candidate An Emscripten module (functions are `_sl_*`).
 * @returns {ViceProbeSupported|ViceProbeUnsupported}
 */
export function negotiateViceProbe(candidate) {
  if (candidate === null || (typeof candidate !== 'object' && typeof candidate !== 'function'))
    return unsupported('no-module', VICE_PROBE_EXPORTS, 'No VICE module was provided.');
  const source = /** @type {Readonly<Record<string, unknown>>} */ (candidate);
  /** @type {Record<string, (...args:number[])=>unknown>} */
  const fns = {};
  /** @type {string[]} */ const missing = [];
  for (const name of [...VICE_PROBE_EXPORTS, 'sl_frame']) {
    let value;
    try { value = source['_' + name]; } catch { value = undefined; }
    if (typeof value === 'function') fns[name] = /** @type {(...args:number[])=>unknown} */ (value);
    else missing.push(name);
  }
  const absent = VICE_PROBE_EXPORTS.filter(name => missing.includes(name));
  if (absent.length === VICE_PROBE_EXPORTS.length) return unsupported('probe-absent', missing, 'This VICE build has no instruction-boundary probe.');
  if (missing.length) return unsupported('probe-incomplete', missing, 'The VICE probe is missing: ' + missing.join(', ') + '.');
  let initial;
  try { initial = fns.sl_probe_state.call(candidate); } catch { return unsupported('probe-unreadable', [], 'The VICE probe state could not be read.'); }
  if (initial !== 0) return unsupported('unexpected-initial-state', [], 'The VICE probe must start with no partial frame.');
  return Object.freeze({supported: true, capabilities: VICE_PROBE_CAPABILITIES, boundary: createBoundary(candidate, fns)});
}

/**
 * Decides whether bytes at a stop may be treated as the opcode the CPU will run. A raw RAM peek
 * is refused: under banked BASIC/KERNAL ROM, I/O or char ROM, or a cartridge, the CPU fetches
 * something other than RAM at the same address. Only evidence from a CPU-side read at exactly
 * the stop address is accepted, and only for a pre-opcode stop. This function checks the
 * evidence is consistent with the stop; it cannot prove where the caller read the bytes.
 * @param {ViceNativeObservation|null} observation
 * @param {ViceOpcodeEvidence} evidence
 * @returns {ViceVerifiedOpcode|ViceRejection}
 */
export function verifyViceOpcodeAtStop(observation, evidence) {
  if (observation === null || typeof observation !== 'object' || observation.observation !== 'pre-opcode-stop')
    return reject('not-pre-opcode', 'Only a pre-opcode stop has an opcode to verify.');
  if (evidence === null || typeof evidence !== 'object' || !isViceProgramCounter(evidence.pc) || !Array.isArray(evidence.bytes) ||
      evidence.bytes.length < 1 || evidence.bytes.length > 3 || !evidence.bytes.every(isViceByte))
    return reject('invalid-argument', 'Opcode evidence needs a 16-bit address and one to three bytes.');
  if (evidence.via === 'raw-ram-peek')
    return reject('cpu-view-unverified', 'Raw RAM is not the CPU view: under ROM, I/O or cartridge banking the CPU fetches different bytes. Read through the CPU side first.');
  if (evidence.via !== 'cpu-side-read') return reject('invalid-argument', 'Unknown opcode evidence source.');
  if (evidence.pc !== observation.nextOpcodePc) return reject('evidence-mismatch', 'The evidence address is not the stop address.');
  const bytes = Object.freeze(evidence.bytes.slice());
  return Object.freeze({ok: true, pc: observation.nextOpcodePc, opcode: bytes[0], bytes, verifiedBy: 'cpu-side-read'});
}

/**
 * @param {unknown} module @param {Record<string,(...args:number[])=>unknown>} fns
 * @returns {ViceDebugBoundary}
 */
function createBoundary(module, fns) {
  /** @type {'complete'|'partial'|'failed'} */ let frame = 'complete';
  /** @type {number|null} */ let armed = null;
  /** @type {bigint|null} */ let lastClock = null;
  /** @type {ViceNativeObservation|null} */ let current = null;

  /** @param {ViceBoundaryErrorCode} code @param {string} message @returns {never} */
  function fail(code, message) { frame = 'failed'; throw new ViceBoundaryError(code, message); }
  /** Calls native code; any exception marks the adapter failed and propagates. @param {string} name @param {...number} args @returns {number} */
  function int(name, ...args) {
    let value;
    try { value = fns[name].call(module, ...args); } catch (error) { frame = 'failed'; throw error; }
    if (typeof value !== 'number' || !Number.isInteger(value)) return fail('bad-return', name + ' returned a non-integer.');
    return value;
  }
  /** @param {number} index @returns {number} */
  const reg = index => int('sl_probe_reg', index);
  /** @param {string} label @param {number} index @returns {number} */
  const byteReg = (label, index) => { const value = reg(index); return isViceByte(value) ? value : fail('bad-register', 'Register ' + label + ' is not a byte.'); };
  /** @param {string} label @param {number} index @returns {number} */
  const word32 = (label, index) => { const value = reg(index); return value >= -2147483648 && value <= 4294967295 ? value >>> 0 : fail('bad-register', 'Clock ' + label + ' is not a 32-bit value.'); };

  /** @returns {ViceRejection|null} */
  function failed() { return frame === 'failed' ? reject('adapter-failed', 'The VICE probe adapter failed and must be discarded.') : null; }
  /** @param {string} name @returns {ViceRejection} */
  const partialRefusal = name => reject('partial-frame', name + ' is refused while a frame is partial. Resume or step to the end of the frame first.');
  /** @returns {ViceRejection} */
  const notPartial = () => reject('not-partial', 'No frame is stopped at an opcode boundary.');

  /**
   * Reads native state and registers after a call that ran code, validates them and updates
   * the adapter. `expected` pins the native probe state, or undefined to accept either.
   * @param {0|1|undefined} expected @param {ViceProbeEntry} via
   * @param {(pc:number)=>ViceStopReason} reasonFor @param {boolean} strictClock
   * @returns {ViceObserved}
   */
  function finish(expected, via, reasonFor, strictClock) {
    const native = int('sl_probe_state');
    if (native !== 0 && native !== 1) fail('bad-state', 'sl_probe_state returned ' + native + '.');
    if (expected !== undefined && native !== expected) fail('state-mismatch', 'Native probe state ' + native + ' contradicts the call result.');
    const stopped = native === 1;
    const kind = reg(REG.kind);
    if (kind !== (stopped ? KIND_PRE_OPCODE : KIND_AFTER_INSTRUCTION)) fail('kind-mismatch', 'Register kind ' + kind + ' does not match probe state ' + native + '.');
    const pc = reg(REG.pc);
    if (!isViceProgramCounter(pc)) fail('bad-register', 'PC is not a 16-bit address.');
    /** @type {ViceCpuRegisters} */
    const registers = Object.freeze({a: byteReg('a', REG.a), x: byteReg('x', REG.x), y: byteReg('y', REG.y), sp: byteReg('sp', REG.sp), p: byteReg('p', REG.p)});
    const clock = (BigInt(word32('high', REG.clockHigh)) << 32n) | BigInt(word32('low', REG.clockLow));
    if (lastClock !== null && (strictClock ? clock <= lastClock : clock < lastClock)) fail('clock-regressed', 'The native clock did not advance.');
    /** @type {ViceNativeObservation} */
    let observation;
    if (stopped) {
      const end = reg(REG.frameEnd);
      if (end !== 0 && end !== 1) fail('bad-register', 'Frame-end flag is not 0 or 1.');
      /** @type {ViceNativeStop} */
      const stop = {observation: 'pre-opcode-stop', frame: 'partial', reachedBy: via, reason: reasonFor(pc), nextOpcodePc: pc, registers, clock, frameEndSignalled: end === 1, source: null};
      observation = Object.freeze(stop);
    } else {
      /** @type {ViceNativeAfterFrame} */
      const after = {observation: 'after-frame', frame: 'complete', completedBy: via, pcAfterFrame: pc, registers, clock, atOpcodeBoundary: false, source: null};
      observation = Object.freeze(after);
    }
    lastClock = clock;
    frame = stopped ? 'partial' : 'complete';
    current = observation;
    /** @type {ViceObserved} */
    const observed = {ok: true, observation};
    return Object.freeze(observed);
  }

  /** @param {string} name @returns {ViceAllowed|ViceRejection} */
  function checkAction(name) {
    const dead = failed();
    if (dead) return dead;
    if (frame === 'partial') {
      if (PARTIAL_REFUSED.includes(name)) return partialRefusal(name);
      if (PARTIAL_ALLOWED.includes(name)) return ALLOWED;
      return reject('unknown-action', 'Unknown action ' + String(name) + '.');
    }
    if (SNAPSHOT_ACTIONS.includes(name)) return reject('snapshot-unsupported', 'Snapshots are not enabled for probe sessions.');
    if (NEEDS_PARTIAL.includes(name)) return notPartial();
    if (PARTIAL_REFUSED.includes(name) || PARTIAL_ALLOWED.includes(name)) return ALLOWED;
    return reject('unknown-action', 'Unknown action ' + String(name) + '.');
  }

  /** @returns {ViceRejection|null} */
  function needPartial() {
    const dead = failed();
    if (dead) return dead;
    return frame === 'partial' ? null : notPartial();
  }

  /** @type {ViceDebugBoundary} */
  const boundary = {
    get frame() { return frame; },
    get breakpoint() { return armed; },
    get observation() { return current; },
    setBreakpoint(pc) {
      const dead = failed();
      if (dead) return dead;
      if (!isViceProgramCounter(pc)) return reject('invalid-argument', 'A breakpoint address must be an integer from 0 to 65535.');
      if (int('sl_probe_break', 1, pc) !== 0) fail('bad-return', 'sl_probe_break rejected a validated address.');
      armed = pc;
      return ALLOWED;
    },
    clearBreakpoint() {
      const dead = failed();
      if (dead) return dead;
      if (int('sl_probe_break', 0, 0) !== 0) fail('bad-return', 'sl_probe_break could not clear the breakpoint.');
      armed = null;
      return ALLOWED;
    },
    runFrame() {
      const dead = failed();
      if (dead) return dead;
      if (frame === 'partial') return partialRefusal('frame');
      const result = int('sl_frame');
      if (result !== 1) fail('frame-failed', 'sl_frame returned ' + result + '.');
      // sl_frame returns 1 for a breakpoint stop and for the iteration bound alike. A stop at
      // any other address than the armed one cannot be a breakpoint. At the armed address the
      // two cannot be told apart, so the reason stays neutral.
      return finish(undefined, 'frame', pc => armed !== null && pc === armed ? 'unspecified-stop' : 'call-bound', false);
    },
    step() {
      const refused = needPartial();
      if (refused) return refused;
      const result = int('sl_probe_step');
      if (result === 2) return finish(1, 'step', () => 'step', true);
      if (result === 3) return finish(0, 'step', () => 'step', true);
      return fail('bad-return', 'sl_probe_step returned ' + result + ' for a partial frame.');
    },
    resume() {
      const refused = needPartial();
      if (refused) return refused;
      const result = int('sl_probe_resume');
      if (result === 0) return finish(0, 'resume', () => 'breakpoint', true);
      if (result === 1) return finish(1, 'resume', pc => armed !== null && pc === armed ? 'breakpoint' : fail('breakpoint-mismatch', 'Native stop is not at the armed breakpoint.'), true);
      if (result === 4) return finish(1, 'resume', () => 'call-bound', true);
      return fail('bad-return', 'sl_probe_resume returned ' + result + '.');
    },
    checkAction,
    checkDebugMode(mode) {
      const dead = failed();
      if (dead) return dead;
      if (mode === 'step') return frame === 'partial' ? ALLOWED : notPartial();
      if (mode === 'over') return reject('step-over-unsupported', 'Step over is not available in the VICE probe.');
      if (mode === 'out') return reject('step-out-unsupported', 'Step out is not available in the VICE probe.');
      if (mode === 'pause' || mode === 'inspect') return reject('mode-unsupported', 'The VICE probe cannot pause mid-frame or inspect through this adapter.');
      return reject('unknown-mode', 'Unknown debug mode.');
    },
  };
  return Object.freeze(boundary);
}
