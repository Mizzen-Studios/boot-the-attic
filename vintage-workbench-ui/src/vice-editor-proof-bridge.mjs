// @ts-check
/**
 * Standalone controller bridge between the VICE worker r5 code observations and
 * the editor highlight. It owns no UI, worker, emulator, file or network
 * access. The host (room wiring) feeds it facts and injects two functions.
 *
 * A highlight is published only when all of this holds at the same moment:
 *  1. The build was captured with the exact compiled PRG and `[address, line,
 *     size]` debug locations, each mapped through `lineMap[line - 1]` to the
 *     original workspace `path` and `line`.
 *  2. The host-tagged run id and project version of the status equal the
 *     captured ones (`===`, never normalised).
 *  3. The status is `paused`, the frame is `partial` and the observation is a
 *     `pre-opcode-stop` with a native reason (`breakpoint`, `step`,
 *     `call-bound`). `unspecified-stop` is refused.
 *  4. `nextOpcodePc` is the first byte of exactly one mapped instruction. No
 *     query is made for any other address, so a ROM address or an operand
 *     byte never reaches the proof.
 *  5. The r5 `cpu-view-code` reply echoes the very same stop and covers
 *     exactly the instruction. `vice-source-proof.mjs` then requires every
 *     byte to be RAM-backed and equal to the PRG byte.
 *  6. `getCurrentSource()` still returns the compiled project version and the
 *     compiled source text, compared with `===`, both when the build is
 *     adopted, when the stop is observed and when the reply arrives.
 *
 * The highlight is cleared on resume, on any non-stop status, on error, on a
 * new stop, on an edit, on a project switch, on a run end and on every
 * refusal. A reply is accepted only for the one request that is still
 * outstanding for the current stop of the current build; any invalidation
 * retires it and its reply is ignored.
 *
 * @module vice-editor-proof-bridge
 */

import { captureViceSourceBuild, proveViceSourceLink, PAUSE_REASON } from './vice-source-proof.mjs';

/** Version of the state and highlight layout. */
export const EDITOR_PROOF_BRIDGE_VERSION = 1;

/**
 * Worker stop reason to the native pause reason the proof module expects.
 * `unspecified-stop` has no entry on purpose: no native reason, no proof.
 * @type {ReadonlyMap<string, number>}
 */
const REASON_CODE = new Map([
  ['breakpoint', PAUSE_REASON.BREAKPOINT],
  ['step', PAUSE_REASON.STEP],
  ['call-bound', PAUSE_REASON.BOUND],
]);

/**
 * Worker backing names (WORKER-R5.md) to `sl_probe_code_get(5..7)` codes.
 * @type {ReadonlyMap<string, number>}
 */
const BACKING_CODE = new Map([['ram', 1], ['basic-rom', 2], ['kernal-rom', 3]]);

const STOP_KEYS = ['observation', 'frame', 'reachedBy', 'reason', 'nextOpcodePc', 'registers', 'clock', 'frameEndSignalled', 'source'];
const REGISTER_KEYS = ['a', 'x', 'y', 'sp', 'p'];
const CODE_KEYS = ['kind', 'stop', 'pc', 'count', 'memoryConfig', 'bytes', 'backing', 'source'];

/**
 * @typedef {'invalid-build'|'invalid-debug-info'|'stale-source'|
 *   import('./vice-source-proof.mjs').FailureCode} BuildFailureCode
 */

/**
 * @typedef {object} BuildFailure
 * @property {false} ok
 * @property {BuildFailureCode} code
 * @property {string} message Contains no caller strings.
 */

/**
 * The compile result fields the bridge reads. Same names that
 * `createDebugSourceMap` reads from a build, plus the PRG.
 * @typedef {object} CompiledBuild
 * @property {Uint8Array} program Exact PRG that was loaded into VICE (`compileC64InWorker().program`).
 * @property {{format: string, locations: ReadonlyArray<ReadonlyArray<number>>}} debugInfo
 *   `compileC64InWorker().debugInfo`: `locations` are `[address, line, size]`, `line` one-based into `source`.
 * @property {ReadonlyArray<{path: string, line: number}>} lineMap `lineMap[line - 1]` is the original workspace file and line.
 * @property {string} source The exact source text that was compiled.
 */

/**
 * @typedef {object} AdoptInput
 * @property {CompiledBuild} compiled
 * @property {string} runId Id the host gave the run that loads this PRG.
 * @property {string} projectVersion Immutable project version the build was made from.
 */

/**
 * What the host's editor holds right now. `source` is the exact text the
 * compiler would receive now.
 * @typedef {object} CurrentSource
 * @property {string} projectVersion
 * @property {string} source
 */

/**
 * @typedef {object} ObserveReport
 * @property {string} runId Run the status was read from, as stored when that run started (not the live editor value).
 * @property {string} projectVersion Project version stored with that run.
 * @property {unknown} status The runtime `status` object (`state`, `viceProbe`).
 */

/**
 * @typedef {object} Highlight
 * @property {'verified-instruction'} kind
 * @property {string} runId
 * @property {string} projectVersion
 * @property {string} path Original workspace file path, exactly as `lineMap` reports it.
 * @property {number} line One-based original workspace line.
 * @property {number} pc Address of the instruction about to run.
 * @property {number} size Instruction length in bytes.
 * @property {ReadonlyArray<number>} bytes Proven instruction bytes.
 * @property {string} stopReason Worker stop reason (`breakpoint`, `step`, `call-bound`).
 * @property {string} clock Decimal clock of the stop.
 */

/**
 * `reason` is a stable code: a bridge code below or a `vice-source-proof.mjs` failure code.
 * Bridge codes: no-build, no-stop, pending, superseded, edited, switched, run-ended, disposed, resumed,
 * failed, frame-boundary, invalid-stop, unspecified-stop, unsupported-reason, stale-run, stale-project,
 * stale-source, stale-stop, no-mapping, query-failed, invalid-native, verified.
 * @typedef {object} BridgeState
 * @property {'idle'|'pending'|'verified'|'refused'} phase
 * @property {string} reason
 * @property {string|null} detail Error code of a rejected query (`query-failed`), else null.
 * @property {Readonly<Highlight>|null} highlight Non-null only when phase is `verified`.
 */

/**
 * @typedef {object} BridgeOptions
 * @property {string} debugFormat Expected `debugInfo.format` (the compiler's `C64_DEBUG_FORMAT`).
 * @property {() => CurrentSource|null} getCurrentSource
 * @property {(observation: unknown, count: number) => Promise<unknown>} queryCode
 *   Calls `viceProbeQueryCode(observation, count)` on the live runtime. Rejection carries `error.code`.
 * @property {(state: Readonly<BridgeState>) => void} [onChange] Called when the state changes.
 */

/**
 * @typedef {object} Stop
 * @property {unknown} raw The observation object as received; it is what `queryCode` gets.
 * @property {string} reachedBy
 * @property {string} reason
 * @property {number} pc
 * @property {Readonly<{a: number, x: number, y: number, sp: number, p: number}>} registers
 * @property {bigint} clock
 * @property {boolean} frameEndSignalled
 */

/**
 * @typedef {object} BuildRecord
 * @property {import('./vice-source-proof.mjs').ViceSourceBuild} handle
 * @property {string} runId
 * @property {string} projectVersion
 * @property {string} source
 * @property {ReadonlyMap<number, number>} sizes Instruction address to size, from the captured mapping.
 */

/**
 * @typedef {object} Ticket
 * @property {BuildRecord} build
 * @property {Stop} stop
 * @property {number} count
 */

/**
 * @param {unknown} value
 * @returns {value is Record<string, unknown>}
 */
function isObject(value) {
  return typeof value === 'object' && value !== null;
}

/**
 * @param {unknown} value
 * @param {number} min
 * @param {number} max
 * @returns {value is number}
 */
function isInt(value, min, max) {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= min && value <= max;
}

/**
 * @param {Record<string, unknown>} value
 * @param {ReadonlyArray<string>} keys
 * @returns {boolean}
 */
function hasExactKeys(value, keys) {
  const own = Object.keys(value);
  return own.length === keys.length && keys.every((key) => Object.prototype.hasOwnProperty.call(value, key));
}

/**
 * Array or Uint8Array to a plain array copy.
 * @param {unknown} value
 * @returns {unknown[]|null}
 */
function toList(value) {
  if (Array.isArray(value) || Object.prototype.toString.call(value) === '[object Uint8Array]') {
    return Array.from(/** @type {ArrayLike<unknown>} */ (value));
  }
  return null;
}

/**
 * @param {BuildFailureCode} code
 * @param {string} message
 * @returns {Readonly<BuildFailure>}
 */
function fail(code, message) {
  return Object.freeze({ ok: /** @type {false} */ (false), code, message });
}

/**
 * Read a worker `pre-opcode-stop` with the exact ProbeStop key set.
 * @param {unknown} value
 * @returns {Readonly<Stop>|null}
 */
function readStop(value) {
  try {
    if (!isObject(value) || !hasExactKeys(value, STOP_KEYS)) return null;
    const { observation, frame, reachedBy, reason, nextOpcodePc, registers, clock, frameEndSignalled, source } = value;
    if (observation !== 'pre-opcode-stop' || frame !== 'partial' || source !== null) return null;
    if (typeof reachedBy !== 'string' || typeof reason !== 'string' || !isInt(nextOpcodePc, 0, 0xffff)) return null;
    if (typeof clock !== 'bigint' || typeof frameEndSignalled !== 'boolean') return null;
    if (!isObject(registers) || !hasExactKeys(registers, REGISTER_KEYS)) return null;
    const { a, x, y, sp, p } = registers;
    if (!isInt(a, 0, 255) || !isInt(x, 0, 255) || !isInt(y, 0, 255) || !isInt(sp, 0, 255) || !isInt(p, 0, 255)) return null;
    return Object.freeze({
      raw: value,
      reachedBy,
      reason,
      pc: nextOpcodePc,
      registers: Object.freeze({ a, x, y, sp, p }),
      clock,
      frameEndSignalled,
    });
  } catch {
    return null;
  }
}

/**
 * Field-by-field equality, including the BigInt clock and all five registers.
 * @param {Stop} a
 * @param {Stop} b
 * @returns {boolean}
 */
function sameStop(a, b) {
  return a.reachedBy === b.reachedBy && a.reason === b.reason && a.pc === b.pc && a.clock === b.clock &&
    a.frameEndSignalled === b.frameEndSignalled &&
    a.registers.a === b.registers.a && a.registers.x === b.registers.x && a.registers.y === b.registers.y &&
    a.registers.sp === b.registers.sp && a.registers.p === b.registers.p;
}

/**
 * Error code of a rejected query, only when it is a short lowercase token.
 * @param {unknown} error
 * @returns {string|null}
 */
function errorCode(error) {
  try {
    const code = isObject(error) ? error.code : undefined;
    return typeof code === 'string' && /^[a-z0-9-]{1,40}$/.test(code) ? code : null;
  } catch {
    return null;
  }
}

/**
 * Create one bridge. Throws `TypeError` for bad options (a programming error);
 * every other function returns a result or changes state and never throws.
 * @param {BridgeOptions} options
 */
export function createEditorProofBridge(options) {
  if (!isObject(options) || typeof options.debugFormat !== 'string' || options.debugFormat === '' ||
      typeof options.getCurrentSource !== 'function' || typeof options.queryCode !== 'function' ||
      (options.onChange !== undefined && typeof options.onChange !== 'function')) {
    throw new TypeError('createEditorProofBridge needs debugFormat, getCurrentSource and queryCode (and optional onChange).');
  }
  const { debugFormat, getCurrentSource, queryCode, onChange } = options;

  /** @type {BuildRecord|null} */
  let build = null;
  /** Latest accepted stop of the current build; null after any invalidation. @type {Stop|null} */
  let stop = null;
  /** Stop dismissed by `noteResume`; the same stop is ignored while a stale status still shows it. @type {Stop|null} */
  let spent = null;
  /** The one request whose reply is still accepted. @type {Ticket|null} */
  let ticket = null;
  /** A query was sent and has not settled yet. The adapter allows one at a time. */
  let inFlight = false;
  /** A newer stop is waiting for the in-flight query to settle. */
  let queued = false;
  let disposed = false;
  /** @type {Readonly<BridgeState>} */
  let state = Object.freeze({ phase: 'idle', reason: 'no-build', detail: null, highlight: null });

  /**
   * @param {BridgeState['phase']} phase
   * @param {string} reason
   * @param {Readonly<Highlight>|null} highlight
   * @param {string|null} [detail]
   */
  function setState(phase, reason, highlight, detail = null) {
    if (state.phase === phase && state.reason === reason && state.detail === detail && state.highlight === highlight) return;
    state = Object.freeze({ phase, reason, detail, highlight });
    if (onChange && !disposed) {
      try { onChange(state); } catch { /* a throwing listener must not break the bridge */ }
    }
  }

  /** Forget the stop and retire any outstanding request; keep the build. @param {string} reason */
  function drop(reason) {
    ticket = null;
    queued = false;
    stop = null;
    setState('idle', reason, null);
  }

  /** Forget the build as well. A new `adoptBuild` is required afterwards. @param {string} reason */
  function retire(reason) {
    build = null;
    spent = null;
    drop(reason);
  }

  /**
   * The editor identity, only while it equals the compiled one exactly.
   * @param {BuildRecord} record
   * @returns {CurrentSource|null}
   */
  function currentSource(record) {
    try {
      const current = getCurrentSource();
      if (isObject(current) && current.projectVersion === record.projectVersion && current.source === record.source) {
        return current;
      }
    } catch { /* treated as a mismatch */ }
    return null;
  }

  /**
   * Validate the compile result and capture it. Always retires the previous build first.
   * @param {AdoptInput} input
   * @returns {{ok: true, runId: string, projectVersion: string, loadAddress: number, mappingCount: number}|Readonly<BuildFailure>}
   */
  function adoptBuild(input) {
    retire('superseded');
    if (disposed) return fail('invalid-build', 'The bridge is disposed.');
    const result = readBuild(input);
    if (!result.ok) {
      setState('idle', result.code, null);
      return result;
    }
    build = result.record;
    setState('idle', 'no-stop', null);
    return {
      ok: true,
      runId: result.record.runId,
      projectVersion: result.record.projectVersion,
      loadAddress: result.record.handle.loadAddress,
      mappingCount: result.record.handle.mappingCount,
    };
  }

  /**
   * @param {AdoptInput} input
   * @returns {{ok: true, record: BuildRecord}|Readonly<BuildFailure>}
   */
  function readBuild(input) {
    try {
      if (!isObject(input) || !isObject(input.compiled)) return fail('invalid-build', 'adoptBuild needs {compiled, runId, projectVersion}.');
      const { compiled, runId, projectVersion } = input;
      const { program, debugInfo, lineMap, source } = compiled;
      if (typeof source !== 'string') return fail('invalid-build', 'compiled.source must be a string.');
      if (!isObject(debugInfo) || debugInfo.format !== debugFormat || !Array.isArray(debugInfo.locations)) {
        return fail('invalid-debug-info', 'compiled.debugInfo has a different format or no locations array.');
      }
      if (!Array.isArray(lineMap)) return fail('invalid-build', 'compiled.lineMap must be an array.');
      if (debugInfo.locations.length === 0) return fail('invalid-debug-info', 'compiled.debugInfo has no locations.');

      // Exact identity of what the editor holds now, before any evidence is trusted.
      const current = getCurrentSource();
      if (!isObject(current) || current.projectVersion !== projectVersion || current.source !== source) {
        return fail('stale-source', 'The editor no longer holds the compiled project version and source text.');
      }

      const sourceLines = source.split('\n').length;
      const maxLine = Math.min(lineMap.length, sourceLines);
      /** @type {import('./vice-source-proof.mjs').LineMapEntry[]} */
      const rows = [];
      for (let i = 0; i < debugInfo.locations.length; i++) {
        const triple = debugInfo.locations[i];
        if (!Array.isArray(triple) || triple.length !== 3) return fail('invalid-debug-info', `Location ${i} is not an [address, line, size] triple.`);
        const [address, line, size] = triple;
        if (!isInt(address, 0, 0xffff) || !isInt(line, 1, maxLine) || !isInt(size, 1, 3)) {
          return fail('invalid-debug-info', `Location ${i} has an address, line or size outside its range.`);
        }
        const position = lineMap[line - 1];
        if (!isObject(position) || typeof position.path !== 'string' || !isInt(position.line, 1, 0xffffff)) {
          return fail('invalid-debug-info', `Location ${i} has no workspace path and line in lineMap.`);
        }
        rows.push({ address, size, path: position.path, line: position.line });
      }

      const captured = captureViceSourceBuild({ program, lineMap: rows, runId: /** @type {string} */ (runId), projectVersion: /** @type {string} */ (projectVersion) });
      if (!captured.ok) return captured;
      return {
        ok: true,
        record: {
          handle: captured.build,
          runId: captured.build.runId,
          projectVersion: captured.build.projectVersion,
          source,
          sizes: new Map(rows.map((row) => [row.address, row.size])),
        },
      };
    } catch {
      return fail('invalid-build', 'The compile result could not be read.');
    }
  }

  /**
   * Feed one runtime status. Call it after every status change of the run.
   * @param {ObserveReport} report
   */
  function observe(report) {
    try {
      observeStatus(report);
    } catch {
      drop('failed');
    }
  }

  /** @param {ObserveReport} report */
  function observeStatus(report) {
    if (disposed) return;
    if (!build) { setState('idle', 'no-build', null); return; }
    if (!isObject(report)) { drop('failed'); return; }
    if (report.runId !== build.runId) { drop('stale-run'); return; }
    if (report.projectVersion !== build.projectVersion) { drop('stale-project'); return; }
    const status = report.status;
    if (!isObject(status)) { drop('failed'); return; }
    if (status.state === 'running') { spent = null; drop('resumed'); return; }
    if (status.state !== 'paused') { drop('failed'); return; }
    const probe = status.viceProbe;
    if (!isObject(probe) || probe.frame !== 'partial') { spent = null; drop('frame-boundary'); return; }
    const next = readStop(probe.observation);
    if (!next) { drop('invalid-stop'); return; }
    if (!REASON_CODE.has(next.reason)) { drop(next.reason === 'unspecified-stop' ? 'unspecified-stop' : 'unsupported-reason'); return; }

    // A status that still shows the stop a resume just dismissed must not bring the highlight back.
    if (spent) {
      if (sameStop(spent, next)) return;
      spent = null;
    }
    // The same stop seen again (a re-render) changes nothing.
    if (stop && sameStop(stop, next)) return;

    ticket = null;
    queued = false;
    stop = next;
    if (!build.sizes.has(next.pc)) { setState('refused', 'no-mapping', null); return; }
    if (!currentSource(build)) { retire('stale-source'); return; }
    setState('pending', 'pending', null);
    if (inFlight) { queued = true; return; }
    issue();
  }

  /** Send the r5 query for the current stop. */
  function issue() {
    if (!build || !stop || inFlight) return;
    const count = build.sizes.get(stop.pc);
    if (count === undefined) return;
    /** @type {Ticket} */
    const mine = { build, stop, count };
    ticket = mine;
    inFlight = true;
    queued = false;
    /** @type {Promise<unknown>} */
    let pending;
    try {
      pending = Promise.resolve(queryCode(stop.raw, count));
    } catch (error) {
      pending = Promise.reject(error);
    }
    pending.then(
      (value) => settle(mine, { ok: true, value }),
      (error) => settle(mine, { ok: false, error }),
    );
  }

  /**
   * @param {Ticket} mine
   * @param {{ok: true, value: unknown}|{ok: false, error: unknown}} outcome
   */
  function settle(mine, outcome) {
    inFlight = false;
    try {
      // Only the outstanding request for the current stop of the current build may publish.
      if (ticket === mine && build === mine.build && stop === mine.stop) {
        ticket = null;
        finish(mine, outcome);
      }
    } catch {
      if (ticket === mine || ticket === null) setState('refused', 'failed', null);
    }
    if (queued && !ticket) {
      queued = false;
      issue();
    }
  }

  /**
   * @param {Ticket} mine
   * @param {{ok: true, value: unknown}|{ok: false, error: unknown}} outcome
   */
  function finish(mine, outcome) {
    if (!outcome.ok) { setState('refused', 'query-failed', null, errorCode(outcome.error)); return; }
    const read = readCode(outcome.value, mine);
    if (!read.ok) { setState('refused', read.code, null); return; }
    const current = currentSource(mine.build);
    if (!current) { retire('stale-source'); return; }
    const pauseReason = REASON_CODE.get(mine.stop.reason);
    const proved = proveViceSourceLink({
      build: mine.build.handle,
      current: { runId: mine.build.runId, projectVersion: current.projectVersion },
      stop: { runId: mine.build.runId, projectVersion: mine.build.projectVersion, state: 1, kind: 1, reason: /** @type {number} */ (pauseReason), pc: mine.stop.pc },
      code: read.native,
    });
    if (!proved.ok) { setState('refused', proved.code, null); return; }
    const { proof } = proved;
    setState('verified', 'verified', Object.freeze({
      kind: /** @type {'verified-instruction'} */ ('verified-instruction'),
      runId: proof.runId,
      projectVersion: proof.projectVersion,
      path: proof.path,
      line: proof.line,
      pc: proof.pc,
      size: proof.size,
      bytes: proof.bytes,
      stopReason: mine.stop.reason,
      clock: String(mine.stop.clock),
    }));
  }

  /**
   * Check the r5 `cpu-view-code` reply against the request and convert it to the proof module's native shape.
   * @param {unknown} value
   * @param {Ticket} mine
   * @returns {{ok: true, native: import('./vice-source-proof.mjs').NativeCode}|{ok: false, code: string}}
   */
  function readCode(value, mine) {
    try {
      if (!isObject(value) || !hasExactKeys(value, CODE_KEYS)) return { ok: false, code: 'invalid-native' };
      if (value.kind !== 'cpu-view-code' || value.source !== null) return { ok: false, code: 'invalid-native' };
      const echoed = readStop(value.stop);
      if (!echoed || !sameStop(echoed, mine.stop)) return { ok: false, code: 'stale-stop' };
      const { pc, count, memoryConfig } = value;
      if (pc !== mine.stop.pc || count !== mine.count || !isInt(memoryConfig, 0, 7)) return { ok: false, code: 'invalid-native' };
      const bytes = toList(value.bytes);
      const names = toList(value.backing);
      if (!bytes || !names || bytes.length !== mine.count || names.length !== mine.count) return { ok: false, code: 'invalid-native' };
      const codes = [];
      for (let i = 0; i < mine.count; i++) {
        const name = names[i];
        const backing = typeof name === 'string' ? BACKING_CODE.get(name) : undefined;
        if (!isInt(bytes[i], 0, 255) || backing === undefined) return { ok: false, code: 'invalid-native' };
        codes.push(backing);
      }
      const padded = (/** @type {number[]} */ list) => [list[0], list[1] ?? 0, list[2] ?? 0];
      return {
        ok: true,
        native: {
          status: 0,
          address: mine.stop.pc,
          count: mine.count,
          config: memoryConfig,
          bytes: padded(/** @type {number[]} */ (bytes)),
          backing: padded(codes),
        },
      };
    } catch {
      return { ok: false, code: 'invalid-native' };
    }
  }

  return Object.freeze({
    adoptBuild,
    observe,
    /** Call before issuing Step or Resume. Clears the highlight and retires the outstanding request. */
    noteResume() {
      if (disposed) return;
      spent = stop;
      drop('resumed');
    },
    /** Call on any editor change (keystroke, save, undo, rename). The build is retired until the next `adoptBuild`. */
    noteEdit() { if (!disposed) retire('edited'); },
    /** Call when another project or workspace is opened. The build is retired until the next `adoptBuild`. */
    noteSwitch() { if (!disposed) retire('switched'); },
    /**
     * Call when a run stops, restarts, errors or its runtime is replaced. Ignored when `runId` is not the adopted run.
     * @param {string} runId
     */
    endRun(runId) { if (!disposed && build && build.runId === runId) retire('run-ended'); },
    /** @returns {Readonly<BridgeState>} */
    getState() { return state; },
    dispose() {
      if (disposed) return;
      retire('disposed');
      disposed = true;
    },
  });
}
