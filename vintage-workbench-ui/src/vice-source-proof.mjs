// @ts-check
/**
 * Standalone source-link proof for C64 VICE.
 *
 * Question answered: "the VICE main CPU is paused before the opcode fetch at
 * PC; is the instruction that will run provably the one the ca65 line map
 * says, and from which source line?"
 *
 * Evidence required, all of it, with no fallback:
 *  1. The exact compiled PRG bytes, including the 2-byte load header,
 *     captured once and copied (later changes to the caller's array are
 *     ignored).
 *  2. A ca65 line map entry `{address, size, path, line}` for that PC. Every
 *     entry is checked when the build is captured: exact integer address and
 *     size, inside the PRG payload, size equal to the 6502 length of the opcode
 *     stored in the PRG, no duplicate address, no overlapping ranges.
 *  3. Identical run id and project version in the capture, in the currently
 *     live run, and in the pause report. They are compared with `===` and are
 *     never normalised.
 *  4. A live pre-opcode stop (`state` 1, `kind` 1, reason breakpoint, step or
 *     iteration bound) whose `pc` is the first byte of exactly one mapping.
 *  5. The native `sl_probe_code` / `sl_probe_code_get` answer for that same PC
 *     (see PROBE.md, "Code byte query (r5)"): status 0, one byte and one
 *     backing per instruction byte, every backing RAM, every byte equal to
 *     the PRG byte at that address.
 *
 * ROM is never accepted, even when its bytes equal the PRG bytes. Equal values
 * cannot show that the CPU runs the program, so the per-byte backing decides.
 *
 * Nothing here touches the emulator, UI, worker, files or network. All
 * functions return a result object and do not throw on bad input.
 *
 * @module vice-source-proof
 */

/** Version of the proof object layout. */
export const VICE_SOURCE_PROOF_VERSION = 1;

/** Per-byte backing codes of `sl_probe_code_get(5..7)`. */
export const BACKING = Object.freeze({ NONE: 0, RAM: 1, BASIC_ROM: 2, KERNAL_ROM: 3 });

/** Pause reasons of `sl_probe_reg(10)` that mean "stopped before an opcode". */
export const PAUSE_REASON = Object.freeze({ BREAKPOINT: 1, STEP: 2, BOUND: 4 });

/**
 * @typedef {'invalid-input'|'invalid-run'|'invalid-program'|'invalid-mapping'|
 *   'unknown-size'|'size-mismatch'|'out-of-bounds'|'duplicate-mapping'|
 *   'ambiguous-mapping'|'stale-run'|'stale-project'|'not-paused'|'no-mapping'|
 *   'native-refused'|'invalid-native'|'rom-backing'|'unproven-backing'|
 *   'bytes-changed'} FailureCode
 */

/**
 * @typedef {object} Failure
 * @property {false} ok
 * @property {FailureCode} code Stable machine-readable reason.
 * @property {string} message Human-readable reason. Contains no caller strings.
 */

/**
 * One ca65 line map entry: the first byte of one instruction.
 * @typedef {object} LineMapEntry
 * @property {number} address CPU address of the opcode byte, 0..65535.
 * @property {number} size Instruction length in bytes, 1..3.
 * @property {string} path Source file path as the compiler reports it.
 * @property {number} line One-based source line.
 */

/**
 * @typedef {object} CaptureInput
 * @property {Uint8Array} program Exact compiled PRG: 2-byte little-endian load address, then the payload.
 * @property {ReadonlyArray<LineMapEntry>} lineMap Instruction mappings for this PRG.
 * @property {string} runId Identifier of the run this build belongs to.
 * @property {string} projectVersion Immutable project version the build was made from.
 */

/**
 * Opaque, frozen handle returned by {@link captureViceSourceBuild}. Only
 * handles created by that function are accepted by {@link proveViceSourceLink}.
 * @typedef {Readonly<{
 *   version: number, runId: string, projectVersion: string,
 *   loadAddress: number, lastAddress: number, mappingCount: number
 * }>} ViceSourceBuild
 */

/**
 * @typedef {object} RunIdentity
 * @property {string} runId
 * @property {string} projectVersion
 */

/**
 * Pause report, from `sl_probe_state()` and `sl_probe_reg(0, 9, 10)`, tagged
 * with the run it was read from.
 * @typedef {object} PauseReport
 * @property {string} runId
 * @property {string} projectVersion
 * @property {number} state `sl_probe_state()`; must be 1.
 * @property {number} kind `sl_probe_reg(9)`; must be 1 (real pre-opcode values).
 * @property {number} reason `sl_probe_reg(10)`; must be 1, 2 or 4.
 * @property {number} pc `sl_probe_reg(0)`.
 */

/**
 * Native answer of `sl_probe_code(address, count)` plus `sl_probe_code_get`.
 * `bytes` and `backing` always have three elements, as `sl_probe_code_get(2..4)`
 * and `(5..7)` return them. Elements at index `count` and above must be 0.
 * @typedef {object} NativeCode
 * @property {number} status Return value of `sl_probe_code`; must be 0.
 * @property {number} address The address passed to `sl_probe_code`.
 * @property {number} count `sl_probe_code_get(0)`.
 * @property {number} config `sl_probe_code_get(1)`, the 6510 memory configuration 0..7.
 * @property {ReadonlyArray<number>} bytes `sl_probe_code_get(2..4)`.
 * @property {ReadonlyArray<number>} backing `sl_probe_code_get(5..7)`.
 */

/**
 * @typedef {object} ProofInput
 * @property {ViceSourceBuild} build Handle from {@link captureViceSourceBuild}.
 * @property {RunIdentity} current The run and project version that are live now.
 * @property {PauseReport} stop
 * @property {NativeCode} code
 */

/**
 * @typedef {object} SourceProof
 * @property {number} version {@link VICE_SOURCE_PROOF_VERSION}
 * @property {string} runId
 * @property {string} projectVersion
 * @property {number} pc Paused PC, equal to the mapped instruction address.
 * @property {number} size Instruction length in bytes.
 * @property {string} path
 * @property {number} line
 * @property {number} loadAddress PRG load address from the captured header.
 * @property {number} config Native memory configuration at the stop.
 * @property {number} pauseReason Native pause reason at the stop.
 * @property {ReadonlyArray<number>} bytes The proven instruction bytes (equal to the PRG bytes).
 * @property {ReadonlyArray<number>} backing One entry per byte, always 1 (RAM).
 */

/** @typedef {{ok: true, build: ViceSourceBuild}} CaptureSuccess */
/** @typedef {{ok: true, proof: Readonly<SourceProof>}} ProofSuccess */

const MAX_PRG_BYTES = 0x10002;
const MAX_ENTRIES = 0x10000;
const MAX_ID_LENGTH = 200;
const MAX_PATH_LENGTH = 1024;
const MAX_LINE = 0xffffff;
// Any C0 control character or DEL is refused in identifiers and paths.
const SAFE_TEXT = /^[^\u0000-\u001f\u007f]+$/;

/**
 * Length in bytes of every official NMOS 6502 opcode (151 opcodes). 0 marks an
 * opcode that is not an official instruction, so its length is unknown. ca65
 * with `--cpu 6502` emits only official opcodes.
 */
const OPCODE_SIZE = (() => {
  const table = new Uint8Array(256);
  /** @param {number} size @param {number[]} opcodes */
  const fill = (size, opcodes) => {
    for (const opcode of opcodes) {
      if (table[opcode] !== 0) throw new Error(`Duplicate opcode $${opcode.toString(16)} in length table.`);
      table[opcode] = size;
    }
  };
  // Implied and accumulator.
  fill(1, [0x00, 0x08, 0x0a, 0x18, 0x28, 0x2a, 0x38, 0x40, 0x48, 0x4a, 0x58, 0x60, 0x68, 0x6a, 0x78,
    0x88, 0x8a, 0x98, 0x9a, 0xa8, 0xaa, 0xb8, 0xba, 0xc8, 0xca, 0xd8, 0xe8, 0xea, 0xf8]);
  // Immediate, zero page, indexed zero page, indirect, relative branches.
  fill(2, [0x10, 0x30, 0x50, 0x70, 0x90, 0xb0, 0xd0, 0xf0,
    0x01, 0x05, 0x09, 0x11, 0x15, 0x21, 0x25, 0x29, 0x31, 0x35, 0x41, 0x45, 0x49, 0x51, 0x55,
    0x61, 0x65, 0x69, 0x71, 0x75, 0x81, 0x85, 0x91, 0x95, 0xa1, 0xa5, 0xa9, 0xb1, 0xb5,
    0xc1, 0xc5, 0xc9, 0xd1, 0xd5, 0xe1, 0xe5, 0xe9, 0xf1, 0xf5,
    0x06, 0x16, 0x26, 0x36, 0x46, 0x56, 0x66, 0x76, 0x86, 0x96, 0xa2, 0xa6, 0xb6, 0xc6, 0xd6, 0xe6, 0xf6,
    0x24, 0x84, 0x94, 0xa0, 0xa4, 0xb4, 0xc0, 0xc4, 0xe0, 0xe4]);
  // Absolute, absolute indexed, JSR, JMP.
  fill(3, [0x20, 0x4c, 0x6c,
    0x0d, 0x19, 0x1d, 0x2d, 0x39, 0x3d, 0x4d, 0x59, 0x5d, 0x6d, 0x79, 0x7d,
    0x8d, 0x99, 0x9d, 0xad, 0xb9, 0xbd, 0xcd, 0xd9, 0xdd, 0xed, 0xf9, 0xfd,
    0x0e, 0x1e, 0x2e, 0x3e, 0x4e, 0x5e, 0x6e, 0x7e, 0x8e, 0xae, 0xbe, 0xce, 0xde, 0xee, 0xfe,
    0x2c, 0x8c, 0xac, 0xbc, 0xcc, 0xec]);
  return table;
})();

/**
 * Length of an official 6502 instruction, or 0 when the opcode is not one.
 * @param {number} opcode 0..255
 * @returns {number} 0, 1, 2 or 3
 */
export function officialOpcodeSize(opcode) {
  return Number.isInteger(opcode) && opcode >= 0 && opcode <= 255 ? OPCODE_SIZE[opcode] : 0;
}

/**
 * @typedef {object} CaptureRecord
 * @property {Uint8Array} program Private copy of the whole PRG.
 * @property {number} loadAddress
 * @property {ReadonlyMap<number, Readonly<LineMapEntry>>} byAddress
 * @property {ReadonlyArray<Readonly<LineMapEntry>>} sorted Entries by ascending address.
 */

/** @type {WeakMap<object, CaptureRecord>} */
const CAPTURES = new WeakMap();

/**
 * @param {FailureCode} code
 * @param {string} message
 * @returns {Readonly<Failure>}
 */
function fail(code, message) {
  return Object.freeze({ ok: /** @type {false} */ (false), code, message });
}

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
 * @param {unknown} value
 * @param {number} maxLength
 * @returns {value is string}
 */
function isText(value, maxLength) {
  return typeof value === 'string' && value.length >= 1 && value.length <= maxLength && SAFE_TEXT.test(value);
}

/**
 * Realm-independent Uint8Array check (also true for Node Buffer).
 * @param {unknown} value
 * @returns {value is Uint8Array}
 */
function isUint8Array(value) {
  return Object.prototype.toString.call(value) === '[object Uint8Array]';
}

/**
 * @param {number} address
 * @returns {string}
 */
function hex(address) {
  return `$${address.toString(16).toUpperCase().padStart(4, '0')}`;
}

/**
 * Validate and copy a compiled build. The result handle is immutable, and the
 * PRG bytes it relies on are a private copy.
 *
 * Any bad entry rejects the whole capture: a line map with a duplicate,
 * overlap, unknown size or out-of-range entry is not trusted for any address.
 * Pass only instruction mappings (not data or `.res` lines).
 *
 * @param {CaptureInput} input
 * @returns {CaptureSuccess|Readonly<Failure>}
 */
export function captureViceSourceBuild(input) {
  try {
    if (!isObject(input)) return fail('invalid-input', 'Capture input must be an object.');
    const { program, lineMap, runId, projectVersion } = input;
    if (!isText(runId, MAX_ID_LENGTH)) return fail('invalid-run', 'runId must be a non-empty string without control characters.');
    if (!isText(projectVersion, MAX_ID_LENGTH)) return fail('invalid-run', 'projectVersion must be a non-empty string without control characters.');
    if (!isUint8Array(program) || program.length < 3 || program.length > MAX_PRG_BYTES) {
      return fail('invalid-program', 'program must be a Uint8Array holding a 2-byte load header and at least one payload byte.');
    }
    const copy = new Uint8Array(program);
    const loadAddress = copy[0] | (copy[1] << 8);
    const lastAddress = loadAddress + copy.length - 3;
    if (lastAddress > 0xffff) return fail('invalid-program', 'PRG payload runs past $FFFF.');
    if (!Array.isArray(lineMap) || lineMap.length > MAX_ENTRIES) {
      return fail('invalid-mapping', `lineMap must be an array of at most ${MAX_ENTRIES} entries.`);
    }
    const rows = Array.from(lineMap);

    /** @type {Readonly<LineMapEntry>[]} */
    const entries = [];
    for (let i = 0; i < rows.length; i++) {
      const row = rows[i];
      if (!isObject(row)) return fail('invalid-mapping', `Mapping ${i} is not an object.`);
      const { address, size, path, line } = row;
      if (!isInt(address, 0, 0xffff)) return fail('invalid-mapping', `Mapping ${i} has no integer address in 0..65535.`);
      if (!isInt(size, 1, 0x10000)) return fail('unknown-size', `Mapping ${i} at ${hex(address)} has no known instruction size.`);
      if (!isText(path, MAX_PATH_LENGTH)) return fail('invalid-mapping', `Mapping ${i} has an invalid path.`);
      if (!isInt(line, 1, MAX_LINE)) return fail('invalid-mapping', `Mapping ${i} has an invalid line number.`);
      if (address < loadAddress || address + size - 1 > lastAddress) {
        return fail('out-of-bounds', `Mapping ${i} at ${hex(address)} size ${size} is outside the PRG payload ${hex(loadAddress)}..${hex(lastAddress)}.`);
      }
      const expected = OPCODE_SIZE[copy[2 + address - loadAddress]];
      if (expected !== size) {
        return fail('size-mismatch', expected === 0
          ? `Mapping ${i} at ${hex(address)} does not start at an official 6502 opcode.`
          : `Mapping ${i} at ${hex(address)} says size ${size} but the opcode is ${expected} bytes.`);
      }
      entries.push(Object.freeze({ address, size, path, line }));
    }

    const sorted = entries.slice().sort((a, b) => a.address - b.address);
    let end = 0;
    for (let i = 0; i < sorted.length; i++) {
      const entry = sorted[i];
      if (i > 0) {
        const previous = sorted[i - 1];
        if (entry.address === previous.address) {
          return same(entry, previous)
            ? fail('duplicate-mapping', `Address ${hex(entry.address)} is mapped more than once.`)
            : fail('ambiguous-mapping', `Address ${hex(entry.address)} maps to different sources.`);
        }
        if (entry.address < end) return fail('ambiguous-mapping', `Mappings overlap at ${hex(entry.address)}.`);
      }
      end = Math.max(end, entry.address + entry.size);
    }

    const build = Object.freeze({
      version: VICE_SOURCE_PROOF_VERSION,
      runId,
      projectVersion,
      loadAddress,
      lastAddress,
      mappingCount: sorted.length,
    });
    CAPTURES.set(build, {
      program: copy,
      loadAddress,
      byAddress: new Map(sorted.map((entry) => [entry.address, entry])),
      sorted,
    });
    return { ok: true, build };
  } catch {
    return fail('invalid-input', 'Capture input could not be read.');
  }
}

/**
 * @param {LineMapEntry} a
 * @param {LineMapEntry} b
 * @returns {boolean}
 */
function same(a, b) {
  return a.address === b.address && a.size === b.size && a.path === b.path && a.line === b.line;
}

/**
 * Compare a run identity with the captured build.
 * @param {ViceSourceBuild} build
 * @param {Record<string, unknown>} who
 * @param {string} label
 * @returns {Readonly<Failure>|null}
 */
function checkIdentity(build, who, label) {
  const { runId, projectVersion } = who;
  if (!isText(runId, MAX_ID_LENGTH) || !isText(projectVersion, MAX_ID_LENGTH)) {
    return fail('invalid-run', `${label} has no valid runId and projectVersion.`);
  }
  if (runId !== build.runId) return fail('stale-run', `${label} belongs to a different run than the captured build.`);
  if (projectVersion !== build.projectVersion) return fail('stale-project', `${label} belongs to a different project version than the captured build.`);
  return null;
}

/**
 * Memory class the 6510 port configuration implies for a RAM-backed byte, as
 * PROBE.md describes it for a machine without cartridge. Used only to reject a
 * native answer that contradicts itself.
 * @param {number} address
 * @param {number} config 0..7
 * @returns {boolean} true when RAM is a possible backing
 */
function ramPossible(address, config) {
  if (address < 2) return false;
  if (address >= 0xa000 && address <= 0xbfff) return (config & 3) !== 3;
  if (address >= 0xd000 && address <= 0xdfff) return (config & 3) === 0;
  if (address >= 0xe000) return (config & 2) === 0;
  return true;
}

/**
 * Prove that the paused PC runs RAM bytes of the captured PRG and name the
 * source line. Returns `{ok: false, code, message}` on the first failed check.
 *
 * @param {ProofInput} input
 * @returns {ProofSuccess|Readonly<Failure>}
 */
export function proveViceSourceLink(input) {
  try {
    if (!isObject(input)) return fail('invalid-input', 'Proof input must be an object.');
    const { build, current, stop, code } = input;
    const record = isObject(build) ? CAPTURES.get(build) : undefined;
    if (!record) return fail('invalid-input', 'build must be a handle returned by captureViceSourceBuild.');
    const captured = /** @type {ViceSourceBuild} */ (build);
    if (!isObject(current) || !isObject(stop) || !isObject(code)) {
      return fail('invalid-input', 'current, stop and code must be objects.');
    }

    // Run and project version: live run and pause report must both match the capture.
    const stale = checkIdentity(captured, current, 'The current run') || checkIdentity(captured, stop, 'The pause report');
    if (stale) return stale;

    // Live pre-opcode stop and exact PC.
    const { state, kind, reason, pc } = stop;
    if (state !== 1 || kind !== 1 || (reason !== PAUSE_REASON.BREAKPOINT && reason !== PAUSE_REASON.STEP && reason !== PAUSE_REASON.BOUND)) {
      return fail('not-paused', 'The CPU is not stopped before an opcode (state 1, kind 1, reason 1, 2 or 4 required).');
    }
    if (!isInt(pc, 0, 0xffff)) return fail('invalid-native', 'The paused PC is not an integer in 0..65535.');

    const entry = record.byAddress.get(pc);
    if (!entry) {
      const inside = record.sorted.some((other) => pc > other.address && pc < other.address + other.size);
      return fail('no-mapping', inside
        ? `PC ${hex(pc)} is inside a mapped instruction, not at its first byte.`
        : `No mapping exists for PC ${hex(pc)}.`);
    }

    // Native answer, read once.
    const { status, address, count, config } = code;
    const rawBytes = code.bytes;
    const rawBacking = code.backing;
    if (status !== 0) return fail('native-refused', `The native code query refused with status ${typeof status === 'number' ? status : 'unknown'}.`);
    if (address !== pc) return fail('invalid-native', 'The native query was not made for the paused PC.');
    if (count !== entry.size) return fail('invalid-native', `The native query covered ${typeof count === 'number' ? count : 'an unknown number of'} bytes; the instruction has ${entry.size}.`);
    if (!isInt(config, 0, 7)) return fail('invalid-native', 'The native memory configuration is not an integer in 0..7.');
    if (!Array.isArray(rawBytes) || rawBytes.length !== 3 || !Array.isArray(rawBacking) || rawBacking.length !== 3) {
      return fail('invalid-native', 'The native bytes and backing must each have exactly three elements.');
    }
    const bytes = [rawBytes[0], rawBytes[1], rawBytes[2]];
    const backing = [rawBacking[0], rawBacking[1], rawBacking[2]];
    for (let i = 0; i < 3; i++) {
      if (!isInt(bytes[i], 0, 255) || !isInt(backing[i], 0, 3)) {
        return fail('invalid-native', `Native byte or backing ${i} is not a valid value.`);
      }
      if (i >= entry.size && (bytes[i] !== 0 || backing[i] !== 0)) {
        return fail('invalid-native', `Native byte or backing ${i} is set beyond the instruction.`);
      }
    }

    // Backing is judged before values, so a ROM byte that equals the PRG byte is still refused.
    for (let i = 0; i < entry.size; i++) {
      if (backing[i] === BACKING.BASIC_ROM || backing[i] === BACKING.KERNAL_ROM) {
        return fail('rom-backing', `Byte ${i} at ${hex(pc + i)} is ROM; ROM is never proof of program code.`);
      }
    }
    for (let i = 0; i < entry.size; i++) {
      if (backing[i] !== BACKING.RAM) return fail('unproven-backing', `Byte ${i} at ${hex(pc + i)} has no proven RAM backing.`);
    }
    for (let i = 0; i < entry.size; i++) {
      if (!ramPossible(pc + i, config)) {
        return fail('invalid-native', `Native RAM backing at ${hex(pc + i)} contradicts memory configuration ${config}.`);
      }
    }

    const offset = 2 + pc - record.loadAddress;
    for (let i = 0; i < entry.size; i++) {
      if (bytes[i] !== record.program[offset + i]) {
        return fail('bytes-changed', `Byte ${i} at ${hex(pc + i)} differs from the compiled PRG.`);
      }
    }

    return {
      ok: true,
      proof: Object.freeze({
        version: VICE_SOURCE_PROOF_VERSION,
        runId: captured.runId,
        projectVersion: captured.projectVersion,
        pc,
        size: entry.size,
        path: entry.path,
        line: entry.line,
        loadAddress: record.loadAddress,
        config,
        pauseReason: /** @type {number} */ (reason),
        bytes: Object.freeze(bytes.slice(0, entry.size)),
        backing: Object.freeze(backing.slice(0, entry.size)),
      }),
    };
  } catch {
    return fail('invalid-input', 'Proof input could not be read.');
  }
}
