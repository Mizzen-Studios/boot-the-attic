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
//
// Native r4 (optional): `sl_probe_break_set` arms up to 32 addresses at once and
// `sl_probe_reg(10)` reports the native pause reason. The adapter enables both only when the
// complete capability is present: `_sl_probe_break_set`, `_malloc`, `_free` and `HEAPU8`.
// Without it the adapter behaves exactly as for r3: one breakpoint and the neutral
// 'unspecified-stop' reason for a stop returned by `sl_frame`. With it, stop reasons are the
// native reason value, never guessed from the PC.
//
// Native r5 (optional, independent of r4): the pair `sl_probe_code` and `sl_probe_code_get`.
// The exact ABI is the comment block above `sl_probe_code` and `sl_probe_code_get` in
// bridge.c, and "Code byte query (r5)" in PROBE.md. `queryCode` is the only way this adapter
// reaches it. It reads 1 to 3 bytes at the PC of the current stop, with the CPU's own view of
// ROM and RAM and the backing of each byte. It enables only when both functions exist. If
// only one exists, the query is off and the module otherwise behaves as without the pair.
// It never reports a source line, a source identity, a snapshot, or a read at any other address.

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
 *   Only reported without the r4 capability.
 * With the r4 capability the reason is the native pause reason (`sl_probe_reg(10)`) for every
 * entry, `sl_frame` included: 1 'breakpoint', 2 'step', 4 'call-bound'. 'unspecified-stop' is
 * then never produced.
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
 *   'evidence-mismatch'|'batch-unsupported'|'allocation-failed'|'code-query-unsupported'|
 *   'stale-observation'|'code-range-overflow'|'unproven-mapping'|'query-in-progress'} ViceRejectionCode
 * 'code-query-unsupported': the module lacks the complete r5 pair. 'stale-observation': the
 * observation is not the adapter's current stop (identity, not equality). 'code-range-overflow':
 * the range would pass $FFFF. 'query-in-progress': a native call re-entered `queryCode`.
 * 'unproven-mapping' is the native answer -5: the byte is not proven RAM, BASIC ROM or KERNAL
 * ROM (I/O, character ROM, $00/$01, cartridge, expansion RAM, anything unknown). It is a normal
 * refusal. The run is untouched and the adapter stays usable.
 */
/** @typedef {Readonly<{ok:false,code:ViceRejectionCode,message:string}>} ViceRejection */
/** @typedef {Readonly<{ok:true,observation:ViceNativeObservation}>} ViceObserved */
/** @typedef {Readonly<{ok:true}>} ViceAllowed */

/**
 * Codes thrown for native contract violations. After one is thrown the adapter is failed.
 * @typedef {'bad-return'|'bad-state'|'state-mismatch'|'kind-mismatch'|'bad-register'|
 *   'clock-regressed'|'breakpoint-mismatch'|'frame-failed'|'reason-mismatch'|'bad-pointer'|
 *   'bad-code-result'} ViceBoundaryErrorCode
 * 'bad-code-result' is a `sl_probe_code_get` value outside the documented domain, or one that
 * contradicts the query, the stopped PC or the memory configuration. During a code query,
 * 'bad-return' also covers a `sl_probe_code` status other than 0 or -5, and 'state-mismatch'
 * covers a native stop that no longer matches the observation before or after the query.
 */

/**
 * Fixed capability record. Only what the native probe was shown to do is true.
 * - `breakpointList`, `maxBreakpoints`, `nativePauseReason`: true, 32 and true only with the
 *   complete r4 capability. Otherwise false, 1 and false.
 * - `frameStartStopReasonExact`: false without r4. A stop returned by `sl_frame` at the armed
 *   address is then 'unspecified-stop', because breakpoint and bound share one return value.
 *   True with r4, where the native pause reason separates them.
 * - `cpuSideOpcodeRead:false`: this flag means a CPU-side read at an arbitrary address, which no
 *   native revision offers (only raw RAM `peek`). It stays false with r5 too. The r5 pair is
 *   reported separately as `cpuViewCodeQuery`.
 * - `cpuViewCodeQuery`, `codeQueryMaxBytes`: true and 3 only when both `_sl_probe_code` and
 *   `_sl_probe_code_get` are functions (native r5, independent of r4). Otherwise false and 0.
 *   The query reads 1 to 3 bytes at the PC of the current pre-opcode stop and nowhere else.
 * @typedef {Readonly<{
 *   preOpcodeBreakpoint:true, singleBreakpoint:true, breakpointList:boolean, maxBreakpoints:number,
 *   nativePauseReason:boolean, instructionStep:true, resumeFrame:true,
 *   pauseMidFrame:false, stepOver:false, stepOut:false, snapshot:false, sourceLines:false,
 *   frameStartStopReasonExact:boolean, cpuSideOpcodeRead:false,
 *   cpuViewCodeQuery:boolean, codeQueryMaxBytes:number
 * }>} ViceProbeCapabilities
 */

/**
 * What backs one fetched byte, as classified natively (`sl_probe_code_get` 5..7: 1 RAM, 2 BASIC
 * ROM, 3 KERNAL ROM). A ROM byte and a RAM byte can have the same value; only this tells them
 * apart.
 * @typedef {'ram'|'basic-rom'|'kernal-rom'} ViceCodeBacking
 */

/**
 * Copy of one native code byte query, taken at the stop in `stop`. Every field is a frozen copy;
 * nothing aliases native storage, and nothing here changes after a later step, resume or frame.
 * `pc` equals `stop.nextOpcodePc`. `bytes[i]` is the byte the CPU will fetch at `pc + i` and
 * `backing[i]` is what backs it. `memoryConfig` is the 6510 port memory configuration, 0..7.
 * `source` is always null: this carries no source line and no source identity.
 * @typedef {Readonly<{
 *   kind:'cpu-view-code', stop:ViceNativeStop, pc:number, count:1|2|3, memoryConfig:number,
 *   bytes:readonly number[], backing:readonly ViceCodeBacking[], source:null
 * }>} ViceCodeBytes
 */
/** @typedef {Readonly<{ok:true,code:ViceCodeBytes}>} ViceCodeQueried */

/**
 * The two native r5 functions, as found on a module. Present only when both exist.
 * @typedef {Readonly<{query:(...args:number[])=>unknown, get:(...args:number[])=>unknown}>} ViceCodeExports
 */

/**
 * @typedef {Readonly<{
 *   frame:'complete'|'partial'|'failed',
 *   breakpoint:number|null,
 *   breakpoints:readonly number[],
 *   observation:ViceNativeObservation|null,
 *   setBreakpoint:(pc:number)=>ViceAllowed|ViceRejection,
 *   setBreakpoints:(addresses:readonly number[])=>ViceAllowed|ViceRejection,
 *   clearBreakpoint:()=>ViceAllowed|ViceRejection,
 *   runFrame:()=>ViceObserved|ViceRejection,
 *   step:()=>ViceObserved|ViceRejection,
 *   resume:()=>ViceObserved|ViceRejection,
 *   queryCode:(observation:unknown,count:unknown)=>ViceCodeQueried|ViceRejection,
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

/**
 * The native batch entry point and the allocator and heap it needs, as found on a module.
 * Present only when every part exists.
 * @typedef {Readonly<{set:(...args:number[])=>unknown, malloc:(...args:number[])=>unknown, free:(...args:number[])=>unknown}>} ViceBatchExports
 */

/** The five probe exports, without the Emscripten underscore. */
export const VICE_PROBE_EXPORTS = Object.freeze(['sl_probe_break', 'sl_probe_state', 'sl_probe_step', 'sl_probe_resume', 'sl_probe_reg']);

/** Largest breakpoint list the native batch accepts. */
export const VICE_MAX_BREAKPOINTS = 32;

/** Capabilities without the r4 batch: one breakpoint, neutral frame-start reason. @type {ViceProbeCapabilities} */
export const VICE_PROBE_CAPABILITIES = Object.freeze({
  preOpcodeBreakpoint: true, singleBreakpoint: true, breakpointList: false, maxBreakpoints: 1,
  nativePauseReason: false, instructionStep: true, resumeFrame: true,
  pauseMidFrame: false, stepOver: false, stepOut: false, snapshot: false, sourceLines: false,
  frameStartStopReasonExact: false, cpuSideOpcodeRead: false,
  cpuViewCodeQuery: false, codeQueryMaxBytes: 0,
});

/** Capabilities with the complete r4 batch: up to 32 breakpoints and native pause reasons. @type {ViceProbeCapabilities} */
export const VICE_PROBE_R4_CAPABILITIES = Object.freeze({
  preOpcodeBreakpoint: true, singleBreakpoint: true, breakpointList: true, maxBreakpoints: VICE_MAX_BREAKPOINTS,
  nativePauseReason: true, instructionStep: true, resumeFrame: true,
  pauseMidFrame: false, stepOver: false, stepOut: false, snapshot: false, sourceLines: false,
  frameStartStopReasonExact: true, cpuSideOpcodeRead: false,
  cpuViewCodeQuery: false, codeQueryMaxBytes: 0,
});

/** Largest code query: `sl_probe_code` accepts a count of 1 to 3. */
export const VICE_MAX_CODE_BYTES = 3;

/** r3 capabilities plus the r5 code query (no r4 batch). @type {ViceProbeCapabilities} */
export const VICE_PROBE_CODE_CAPABILITIES = Object.freeze({...VICE_PROBE_CAPABILITIES, cpuViewCodeQuery: true, codeQueryMaxBytes: VICE_MAX_CODE_BYTES});

/** r4 capabilities plus the r5 code query. @type {ViceProbeCapabilities} */
export const VICE_PROBE_R4_CODE_CAPABILITIES = Object.freeze({...VICE_PROBE_R4_CAPABILITIES, cpuViewCodeQuery: true, codeQueryMaxBytes: VICE_MAX_CODE_BYTES});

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

const REG = Object.freeze({pc: 0, a: 1, x: 2, y: 3, sp: 4, p: 5, clockLow: 6, clockHigh: 7, frameEnd: 8, kind: 9, reason: 10});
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
 * Validates a breakpoint list before any native or heap access. Copies the input once, so a
 * hostile array cannot change between the checks and the write. The list must be an array of
 * at most 32 distinct integers from 0 to 65535. Never throws.
 * @param {unknown} addresses
 * @returns {Readonly<{ok:true, list:readonly number[]}>|ViceRejection}
 */
function validateBreakpointList(addresses) {
  try {
    if (!Array.isArray(addresses)) return reject('invalid-argument', 'A breakpoint list must be an array.');
  } catch { return reject('invalid-argument', 'The breakpoint list could not be read.'); }
  const input = /** @type {readonly unknown[]} */ (addresses);
  /** @type {number[]} */
  const list = [];
  try {
    const count = input.length;
    if (count > VICE_MAX_BREAKPOINTS) return reject('invalid-argument', 'A breakpoint list holds at most ' + VICE_MAX_BREAKPOINTS + ' addresses.');
    for (let index = 0; index < count; index++) {
      const value = input[index];
      if (!isViceProgramCounter(value)) return reject('invalid-argument', 'Breakpoint ' + index + ' is not an integer from 0 to 65535.');
      list.push(value);
    }
  } catch { return reject('invalid-argument', 'The breakpoint list could not be read.'); }
  if (new Set(list).size !== list.length) return reject('invalid-argument', 'A breakpoint list may not repeat an address.');
  return Object.freeze({ok: true, list: Object.freeze(list)});
}

/**
 * Names a native pause reason (`sl_probe_reg(10)`). Only 1, 2 and 4 are stop reasons; 0 means
 * not stopped and everything else is unknown.
 * @param {number} value @returns {ViceStopReason|null}
 */
const nativeReasonName = value => value === 1 ? 'breakpoint' : value === 2 ? 'step' : value === 4 ? 'call-bound' : null;

/**
 * Inverse of `nativeReasonName` for a stop reported with a native reason.
 * @param {ViceStopReason} reason @returns {number|null}
 */
const nativeReasonCode = reason => reason === 'breakpoint' ? 1 : reason === 'step' ? 2 : reason === 'call-bound' ? 4 : null;

/** @param {unknown} value @returns {value is 1|2|3} */
const isCodeCount = value => value === 1 || value === 2 || value === 3;

/** Names for `sl_probe_code_get` backing values 1..3. @type {readonly ViceCodeBacking[]} */
const CODE_BACKING = Object.freeze(/** @type {ViceCodeBacking[]} */ (['ram', 'basic-rom', 'kernal-rom']));

/**
 * The backing a no-cartridge C64 gives one fetched address under 6510 port configuration
 * `config` (0..7), per "Code byte query (r5)" in PROBE.md. Returns null where native code must
 * refuse with -5 and so can never report success: $0000 and $0001 (CPU port), and $D000-$DFFF
 * unless it is plain RAM (`(config & 3) === 0`).
 * Returns an index into `CODE_BACKING` plus 1: 1 RAM, 2 BASIC ROM, 3 KERNAL ROM.
 * @param {number} address @param {number} config @returns {1|2|3|null}
 */
function expectedBacking(address, config) {
  if (address <= 1) return null;
  if (address >= 0xa000 && address <= 0xbfff) return (config & 3) === 3 ? 2 : 1;
  if (address >= 0xd000 && address <= 0xdfff) return (config & 3) === 0 ? 1 : null;
  if (address >= 0xe000) return (config & 2) !== 0 ? 3 : 1;
  return 1;
}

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
  const batch = findBatchExports(source);
  const code = findCodeExports(source);
  const capabilities = batch ? (code ? VICE_PROBE_R4_CODE_CAPABILITIES : VICE_PROBE_R4_CAPABILITIES) : (code ? VICE_PROBE_CODE_CAPABILITIES : VICE_PROBE_CAPABILITIES);
  return Object.freeze({supported: true, capabilities, boundary: createBoundary(candidate, fns, batch, code)});
}

/**
 * Finds the r5 code query on a module that already has the full probe. It is all or nothing:
 * `_sl_probe_code` and `_sl_probe_code_get` must both be functions. If only one exists, or
 * either is not a function, there is no query and the module behaves as without r5. Nothing is
 * called here (there is no stop to query at negotiation).
 * @param {Readonly<Record<string, unknown>>} source
 * @returns {ViceCodeExports|null}
 */
function findCodeExports(source) {
  try {
    const query = source['_sl_probe_code'], get = source['_sl_probe_code_get'];
    if (typeof query === 'function' && typeof get === 'function')
      return Object.freeze({
        query: /** @type {(...args:number[])=>unknown} */ (query),
        get: /** @type {(...args:number[])=>unknown} */ (get),
      });
  } catch { /* an unreadable property means no capability */ }
  return null;
}

/**
 * Finds the r4 batch capability on a module that already has the full probe. It is all or
 * nothing: `_sl_probe_break_set`, `_malloc` and `_free` must be functions and `HEAPU8` a
 * Uint8Array. Any part missing or wrong means no batch and no native pause reason; the probe
 * then works as r3. Nothing is called here.
 * @param {Readonly<Record<string, unknown>>} source
 * @returns {ViceBatchExports|null}
 */
function findBatchExports(source) {
  try {
    const set = source['_sl_probe_break_set'], malloc = source['_malloc'], free = source['_free'], heap = source['HEAPU8'];
    if (typeof set === 'function' && typeof malloc === 'function' && typeof free === 'function' && heap instanceof Uint8Array)
      return Object.freeze({
        set: /** @type {(...args:number[])=>unknown} */ (set),
        malloc: /** @type {(...args:number[])=>unknown} */ (malloc),
        free: /** @type {(...args:number[])=>unknown} */ (free),
      });
  } catch { /* an unreadable property means no capability */ }
  return null;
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
 * @param {ViceBatchExports|null} batch The complete r4 capability, or null for r3 behaviour.
 * @param {ViceCodeExports|null} code The complete r5 pair, or null: queryCode then refuses.
 * @returns {ViceDebugBoundary}
 */
function createBoundary(module, fns, batch, code) {
  /** @type {'complete'|'partial'|'failed'} */ let frame = 'complete';
  /** @type {readonly number[]} The breakpoint plan the adapter last armed successfully. */ let armed = Object.freeze([]);
  /** @type {bigint|null} */ let lastClock = null;
  /** @type {ViceNativeObservation|null} */ let current = null;
  const exactReasons = batch !== null;

  /** @param {ViceBoundaryErrorCode} code @param {string} message @returns {never} */
  function fail(code, message) { frame = 'failed'; throw new ViceBoundaryError(code, message); }
  /** Calls native code; any exception marks the adapter failed and propagates. @param {string} name @param {(...args:number[])=>unknown} fn @param {readonly number[]} args @returns {number} */
  function nativeInt(name, fn, args) {
    let value;
    try { value = fn.call(module, ...args); } catch (error) { frame = 'failed'; throw error; }
    if (typeof value !== 'number' || !Number.isInteger(value)) return fail('bad-return', name + ' returned a non-integer.');
    return value;
  }
  /** @param {string} name @param {...number} args @returns {number} */
  const int = (name, ...args) => nativeInt(name, fns[name], args);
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
   * `nativeReasons` lists the native pause reasons this call may leave at a stop (the other
   * stop reasons contradict the call). It is used only with the r4 capability, where a stop
   * must carry one of them and a finished frame must carry 0; otherwise `sl_probe_reg(10)` is
   * never read.
   * @param {0|1|undefined} expected @param {ViceProbeEntry} via
   * @param {(pc:number)=>ViceStopReason} reasonFor @param {boolean} strictClock
   * @param {readonly number[]} nativeReasons
   * @returns {ViceObserved}
   */
  function finish(expected, via, reasonFor, strictClock, nativeReasons) {
    const native = int('sl_probe_state');
    if (native !== 0 && native !== 1) fail('bad-state', 'sl_probe_state returned ' + native + '.');
    if (expected !== undefined && native !== expected) fail('state-mismatch', 'Native probe state ' + native + ' contradicts the call result.');
    const stopped = native === 1;
    const kind = reg(REG.kind);
    if (kind !== (stopped ? KIND_PRE_OPCODE : KIND_AFTER_INSTRUCTION)) fail('kind-mismatch', 'Register kind ' + kind + ' does not match probe state ' + native + '.');
    /** @type {number|null} */
    let nativeReason = null;
    if (exactReasons) {
      nativeReason = reg(REG.reason);
      if (!(stopped ? nativeReasons : [0]).includes(nativeReason))
        fail('reason-mismatch', 'Native pause reason ' + nativeReason + ' contradicts ' + (stopped ? 'this stop.' : 'a finished frame.'));
    }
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
      // reasonFor also carries the resume plan check, so it runs in every mode.
      const legacy = reasonFor(pc);
      /** @type {ViceStopReason} */
      let reason = legacy;
      if (nativeReason !== null) {
        const named = nativeReasonName(nativeReason);
        if (named === null) fail('reason-mismatch', 'Native pause reason ' + nativeReason + ' is not a stop reason.');
        reason = named;
      }
      /** @type {ViceNativeStop} */
      const stop = {observation: 'pre-opcode-stop', frame: 'partial', reachedBy: via, reason, nextOpcodePc: pc, registers, clock, frameEndSignalled: end === 1, source: null};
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

  /**
   * Reads the module's current heap view. Emscripten replaces `HEAPU8` when memory grows, so a
   * view taken before `malloc` can be stale. Anything but a Uint8Array fails the adapter.
   * @returns {Uint8Array}
   */
  function freshHeap() {
    let heap;
    try { heap = /** @type {Readonly<Record<string, unknown>>} */ (module)['HEAPU8']; } catch (error) { frame = 'failed'; throw error; }
    if (!(heap instanceof Uint8Array)) return fail('bad-pointer', 'HEAPU8 is not a Uint8Array after malloc.');
    return heap;
  }

  /** True while `queryCode` is inside native code. A re-entrant call is refused. */
  let querying = false;

  /**
   * Native word as an unsigned 32-bit value, or NaN when it is outside both the signed and the
   * unsigned 32-bit range. NaN never equals anything, so an out-of-range word never matches.
   * @param {number} value @returns {number}
   */
  const wordOf = value => value >= -2147483648 && value <= 4294967295 ? value >>> 0 : NaN;

  /**
   * Reads everything that identifies a stop, without validating or interpreting it: state, kind,
   * pc, a, x, y, sp, p, clock low and high, frame-end flag and, with r4, the pause reason.
   * @returns {readonly number[]}
   */
  function sampleStop() {
    const sample = [
      int('sl_probe_state'), reg(REG.kind), reg(REG.pc), reg(REG.a), reg(REG.x), reg(REG.y), reg(REG.sp), reg(REG.p),
      wordOf(reg(REG.clockLow)), wordOf(reg(REG.clockHigh)), reg(REG.frameEnd),
    ];
    if (exactReasons) sample.push(reg(REG.reason));
    return sample;
  }

  /**
   * The `sampleStop` result a live native stop must give for `stop`.
   * @param {ViceNativeStop} stop @returns {readonly number[]}
   */
  function expectedSample(stop) {
    const r = stop.registers;
    const sample = [
      1, KIND_PRE_OPCODE, stop.nextOpcodePc, r.a, r.x, r.y, r.sp, r.p,
      Number(stop.clock & 0xffffffffn), Number(stop.clock >> 32n), stop.frameEndSignalled ? 1 : 0,
    ];
    if (exactReasons) sample.push(nativeReasonCode(stop.reason) ?? NaN);
    return sample;
  }

  /** @param {readonly number[]} a @param {readonly number[]} b @returns {boolean} */
  const sameSample = (a, b) => a.length === b.length && a.every((value, index) => value === b[index]);

  /**
   * Reads and validates the getter values after `sl_probe_code` returned 0, and copies them.
   * Every value is checked against what the request, the stop address and the reported memory
   * configuration allow. Anything else is a contract violation and fails the adapter.
   * @param {ViceCodeExports} codeExports @param {ViceNativeStop} stop @param {1|2|3} count
   * @returns {ViceCodeBytes}
   */
  function readCodeResult(codeExports, stop, count) {
    /** @param {number} index @returns {number} */
    const get = index => nativeInt('sl_probe_code_get', codeExports.get, [index]);
    const reportedCount = get(0);
    if (reportedCount !== count) fail('bad-code-result', 'sl_probe_code_get(0) reported ' + reportedCount + ' bytes for a request of ' + count + '.');
    const memoryConfig = get(1);
    if (memoryConfig < 0 || memoryConfig > 7) fail('bad-code-result', 'sl_probe_code_get(1) reported memory configuration ' + memoryConfig + ', not 0..7.');
    /** @type {number[]} */ const bytes = [];
    /** @type {ViceCodeBacking[]} */ const backing = [];
    // Read in index order, all of them, so the unused slots are checked too.
    const rawBytes = [get(2), get(3), get(4)];
    const rawKinds = [get(5), get(6), get(7)];
    for (let slot = 0; slot < VICE_MAX_CODE_BYTES; slot++) {
      const byte = rawBytes[slot], kind = rawKinds[slot];
      if (slot >= count) {
        if (byte !== 0 || kind !== 0) fail('bad-code-result', 'Slot ' + slot + ' is beyond the requested count but is not zero.');
        continue;
      }
      if (!isViceByte(byte)) fail('bad-code-result', 'Code byte ' + slot + ' is not a byte.');
      if (kind !== 1 && kind !== 2 && kind !== 3) fail('bad-code-result', 'Backing ' + slot + ' is ' + kind + ', not 1, 2 or 3.');
      const expected = expectedBacking(stop.nextOpcodePc + slot, memoryConfig);
      if (expected !== kind) fail('bad-code-result', 'Backing ' + kind + ' for address ' + (stop.nextOpcodePc + slot) + ' contradicts memory configuration ' + memoryConfig + '.');
      bytes.push(byte);
      backing.push(CODE_BACKING[kind - 1]);
    }
    /** @type {ViceCodeBytes} */
    const result = {kind: 'cpu-view-code', stop, pc: stop.nextOpcodePc, count, memoryConfig, bytes: Object.freeze(bytes), backing: Object.freeze(backing), source: null};
    return Object.freeze(result);
  }

  /** @type {ViceDebugBoundary} */
  const boundary = {
    get frame() { return frame; },
    get breakpoint() { return armed.length === 1 ? armed[0] : null; },
    get breakpoints() { return armed; },
    get observation() { return current; },
    setBreakpoint(pc) {
      const dead = failed();
      if (dead) return dead;
      if (!isViceProgramCounter(pc)) return reject('invalid-argument', 'A breakpoint address must be an integer from 0 to 65535.');
      if (int('sl_probe_break', 1, pc) !== 0) fail('bad-return', 'sl_probe_break rejected a validated address.');
      armed = Object.freeze([pc]);
      return ALLOWED;
    },
    setBreakpoints(addresses) {
      const dead = failed();
      if (dead) return dead;
      if (batch === null) return reject('batch-unsupported', 'This VICE build does not offer the complete breakpoint list capability (sl_probe_break_set, malloc, free and HEAPU8).');
      const checked = validateBreakpointList(addresses);
      if (!checked.ok) return checked;
      const list = checked.list;
      const {malloc, set, free} = batch;
      // Always at least one word, so the pointer is real even for an empty list.
      const size = Math.max(4, list.length * 4);
      const pointer = nativeInt('malloc', malloc, [size]);
      if (pointer === 0) return reject('allocation-failed', 'The VICE heap could not allocate the breakpoint list. The previous breakpoints are unchanged.');
      /** Set once the pointer has been validated; only then may it be freed. */
      let owned = false;
      try {
        // HEAPU8 is replaced when the heap grows, and malloc may grow it. Read it after malloc.
        const heap = freshHeap();
        if (pointer < 0 || pointer % 4 !== 0 || pointer + size > heap.length)
          fail('bad-pointer', 'malloc returned ' + pointer + ', which is not a positive 4-byte aligned block inside HEAPU8.');
        owned = true;
        heap.fill(0, pointer, pointer + size);
        list.forEach((address, index) => {
          const at = pointer + index * 4;
          // Little-endian 32-bit; the address is at most 0xffff so the upper two bytes stay 0.
          heap[at] = address & 0xff;
          heap[at + 1] = (address >>> 8) & 0xff;
        });
        const result = nativeInt('sl_probe_break_set', set, [pointer, list.length]);
        if (result !== 0) fail('bad-return', 'sl_probe_break_set returned ' + result + ' for a validated list.');
        armed = Object.freeze(list.slice());
        return ALLOWED;
      } finally {
        if (owned) {
          try { free.call(module, pointer); } catch (error) { frame = 'failed'; throw error; }
        }
      }
    },
    clearBreakpoint() {
      const dead = failed();
      if (dead) return dead;
      if (int('sl_probe_break', 0, 0) !== 0) fail('bad-return', 'sl_probe_break could not clear the breakpoint.');
      armed = Object.freeze([]);
      return ALLOWED;
    },
    runFrame() {
      const dead = failed();
      if (dead) return dead;
      if (frame === 'partial') return partialRefusal('frame');
      const result = int('sl_frame');
      if (result !== 1) fail('frame-failed', 'sl_frame returned ' + result + '.');
      // sl_frame returns 1 for a breakpoint stop and for the iteration bound alike. Without the
      // r4 pause reason, a stop at an address other than an armed one cannot be a breakpoint.
      // At an armed address the two cannot be told apart, so the reason stays neutral. With the
      // r4 pause reason the native value decides and the PC is not consulted.
      return finish(undefined, 'frame', pc => armed.includes(pc) ? 'unspecified-stop' : 'call-bound', false, [1, 4]);
    },
    step() {
      const refused = needPartial();
      if (refused) return refused;
      const result = int('sl_probe_step');
      if (result === 2) return finish(1, 'step', () => 'step', true, [2]);
      if (result === 3) return finish(0, 'step', () => 'step', true, []);
      return fail('bad-return', 'sl_probe_step returned ' + result + ' for a partial frame.');
    },
    resume() {
      const refused = needPartial();
      if (refused) return refused;
      const result = int('sl_probe_resume');
      if (result === 0) return finish(0, 'resume', () => 'breakpoint', true, []);
      if (result === 1) return finish(1, 'resume', pc => armed.includes(pc) ? 'breakpoint' : fail('breakpoint-mismatch', 'Native stop is not at an armed breakpoint.'), true, [1]);
      if (result === 4) return finish(1, 'resume', () => 'call-bound', true, [4]);
      return fail('bad-return', 'sl_probe_resume returned ' + result + '.');
    },
    /**
     * Native r5 code query at the current stop. ABI: the comment blocks above `sl_probe_code`
     * and `sl_probe_code_get` in bridge.c, and "Code byte query (r5)" in PROBE.md. Synchronous.
     * Takes the observation the adapter last reported and a count of 1 to 3. The address is
     * never an input: it is that observation's `nextOpcodePc`. Before the native call the adapter
     * checks that the live native stop equals the observation (state, kind, pc, registers,
     * clock, frame-end flag and, with r4, the pause reason), and after it that nothing changed.
     * Native 0 gives a frozen copy that passed the domain checks in `readCodeResult`. Native -5
     * is the rejection 'unproven-mapping' and the adapter stays usable. Any other status, a bad
     * getter value, or a changed stop throws a `ViceBoundaryError` and fails the adapter. Nothing
     * is cached: every call asks native code again, and an old observation is refused before
     * any native call.
     * @param {unknown} observation @param {unknown} count
     * @returns {ViceCodeQueried|ViceRejection}
     */
    queryCode(observation, count) {
      const dead = failed();
      if (dead) return dead;
      const codeExports = code;
      if (codeExports === null) return reject('code-query-unsupported', 'This VICE build does not offer the complete code query (sl_probe_code and sl_probe_code_get).');
      if (querying) return reject('query-in-progress', 'A code query is already running.');
      if (!isCodeCount(count)) return reject('invalid-argument', 'A code query count must be 1, 2 or 3.');
      const stop = current;
      if (frame !== 'partial' || stop === null || stop.observation !== 'pre-opcode-stop') return notPartial();
      if (observation !== stop) return reject('stale-observation', 'The observation is not the current stop. Query only at the stop the adapter reported last.');
      const pc = stop.nextOpcodePc;
      if (pc + count - 1 > 0xffff) return reject('code-range-overflow', 'The code range would pass $FFFF.');
      querying = true;
      try {
        // The native query only works at a live stop, and the adapter's record must be that stop.
        const before = sampleStop();
        if (!sameSample(before, expectedSample(stop))) fail('state-mismatch', 'The native stop no longer matches the adapter observation.');
        const status = nativeInt('sl_probe_code', codeExports.query, [pc, count]);
        // Every argument was validated and the stop checked above, so -1 to -4 are not legitimate here.
        if (status !== 0 && status !== -5) fail('bad-return', 'sl_probe_code returned ' + status + ' for a validated request at a live stop.');
        const copied = status === 0 ? readCodeResult(codeExports, stop, count) : null;
        if (!sameSample(sampleStop(), before)) fail('state-mismatch', 'The code query changed the native stop.');
        if (copied === null) return reject('unproven-mapping', 'The native code could not prove every byte is RAM, BASIC ROM or KERNAL ROM. The stop is unchanged.');
        /** @type {ViceCodeQueried} */
        const queried = {ok: true, code: copied};
        return Object.freeze(queried);
      } finally {
        querying = false;
      }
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
