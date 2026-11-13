// coordinate-transfer-proof.mjs
// =====================================================================
// Machine proof for the Ghost Garden coordinate-transfer challenge.
// Three selectable placement goals; each proved by compilation, ROM diff
// analysis, global checksum recomputation, and no-input WASM replay.
//
// This module reuses sha256, CANONICAL, captureByteBuild, validateByteBuild,
// TARGET_TICKS, RUNTIME_VERSION, RUNTIME_SHA256 from ghost-byte-proof.mjs.
// It does NOT modify that module and does NOT import replayByteBuild
// (the replay loop here tracks both X and Y axes).
// =====================================================================
import {
  sha256,
  CANONICAL,
  captureByteBuild,
  validateByteBuild,
  TARGET_TICKS,
  RUNTIME_VERSION,
  RUNTIME_SHA256,
} from './ghost-byte-proof.mjs';
import { parseRGBDSSymbols } from './compilers/rgbds-symbols.mjs';

export { RUNTIME_VERSION, RUNTIME_SHA256, TARGET_TICKS };

export const RECIPE = 'ghost-garden-coordinate-transfer-v1';

// OAM coords = screen coords + hardware offset (X+8, Y+16).
// Baseline screen: 72,56  =>  OAM: 80,72.
export {TRANSFER_GOALS} from './coordinate-transfer-goals.mjs';
import {TRANSFER_GOALS} from './coordinate-transfer-goals.mjs';

const BASELINE_OAM_X = 80;
const BASELINE_OAM_Y = 72;
const BASELINE_SCREEN_X = 72;
const BASELINE_SCREEN_Y = 56;

// ---------------------------------------------------------------------------
// Internal helpers
// ---------------------------------------------------------------------------

const requireProof = (condition, message) => {
  if (!condition) throw new Error(message);
};

const aborted = signal => {
  if (signal?.aborted) throw new DOMException('Coordinate-transfer proof cancelled.', 'AbortError');
};

/**
 * Recompute the Game Boy global checksum for a 32 768-byte ROM.
 * The checksum is the 16-bit sum of every byte except 0x014E and 0x014F.
 */
function computeGlobalChecksum(program) {
  let sum = 0;
  for (let i = 0; i < program.length; i++) {
    if (i === 0x014e || i === 0x014f) continue;
    sum = (sum + program[i]) & 0xffff;
  }
  return sum;
}

// ---------------------------------------------------------------------------
// inspectTransferSource
// ---------------------------------------------------------------------------

/**
 * Parse START_X and START_Y from the learner's source.
 *
 * Returns { x, y, normalizedSource } where:
 *   - x, y are the parsed OAM coordinate integers;
 *   - normalizedSource replaces only those two numeric tokens with 80/72
 *     so that sha256(normalizedSource) === CANONICAL.original.source.
 *
 * Throws on any ambiguous, missing, non-decimal, out-of-range, or
 * otherwise unsafe input.
 */
export async function inspectTransferSource(source) {
  requireProof(
    typeof source === 'string' && source.length > 0 && source.length <= 32768,
    'Source must be a non-empty string of at most 32 768 characters.',
  );

  // Null-byte check: reject anything that could confuse the compiler worker.
  requireProof(!source.includes('\0'), 'Source must not contain null bytes.');

  const lines = source.split('\n');

  // Strip comment portion and trim; return the code content of a line.
  const codeOf = line => line.split(';')[0].trimEnd();

  // We need to find exactly one definition line for each constant.
  // The pattern matches: DEF START_X (whitespace) EQU (whitespace) (digits)
  // at the start of the code content, with nothing after the number.
  const defXPattern = /^(DEF START_X\s+EQU\s+)(\d+)\s*$/;
  const defYPattern = /^(DEF START_Y\s+EQU\s+)(\d+)\s*$/;

  const xMatches = [];
  const yMatches = [];

  for (let i = 0; i < lines.length; i++) {
    const code = codeOf(lines[i]);
    const mx = defXPattern.exec(code);
    if (mx) xMatches.push({ lineIndex: i, prefix: mx[1], token: mx[2] });
    const my = defYPattern.exec(code);
    if (my) yMatches.push({ lineIndex: i, prefix: my[1], token: my[2] });
  }

  requireProof(
    xMatches.length === 1,
    xMatches.length === 0
      ? 'Source is missing a DEF START_X EQU definition.'
      : 'Source contains multiple DEF START_X definitions; exactly one is required.',
  );
  requireProof(
    yMatches.length === 1,
    yMatches.length === 0
      ? 'Source is missing a DEF START_Y EQU definition.'
      : 'Source contains multiple DEF START_Y definitions; exactly one is required.',
  );

  const xMatch = xMatches[0];
  const yMatch = yMatches[0];

  // Reject leading zeros (except the bare value '0').
  const noLeadingZero = token => token === '0' || !token.startsWith('0');
  requireProof(noLeadingZero(xMatch.token), 'START_X value must not have leading zeros.');
  requireProof(noLeadingZero(yMatch.token), 'START_Y value must not have leading zeros.');

  const x = parseInt(xMatch.token, 10);
  const y = parseInt(yMatch.token, 10);

  // Sanity: parseInt on a pure-digit string should equal the Number conversion.
  requireProof(String(x) === xMatch.token, 'START_X value is not a canonical decimal integer.');
  requireProof(String(y) === yMatch.token, 'START_Y value is not a canonical decimal integer.');

  // OAM X ∈ [9, 160], OAM Y ∈ [17, 152]  (hardware-valid range).
  requireProof(x >= 9 && x <= 160, `START_X value ${x} is outside the valid OAM X range [9, 160].`);
  requireProof(y >= 17 && y <= 152, `START_Y value ${y} is outside the valid OAM Y range [17, 152].`);

  // Build normalizedSource by replacing only the two numeric tokens.
  const normalizedLines = lines.slice();
  normalizedLines[xMatch.lineIndex] = lines[xMatch.lineIndex].replace(
    new RegExp('(DEF START_X\\s+EQU\\s+)' + xMatch.token + '(\\s*(?:;[^\\n]*)?)$'),
    (_, pre, suffix) => pre + '80' + suffix,
  );
  normalizedLines[yMatch.lineIndex] = lines[yMatch.lineIndex].replace(
    new RegExp('(DEF START_Y\\s+EQU\\s+)' + yMatch.token + '(\\s*(?:;[^\\n]*)?)$'),
    (_, pre, suffix) => pre + '72' + suffix,
  );
  const normalizedSource = normalizedLines.join('\n');

  // Assert the normalised source is exactly the canonical baseline.
  const normalizedHash = await sha256(normalizedSource);
  requireProof(
    normalizedHash === CANONICAL.original.source,
    'The normalised source does not match the canonical Ghost Garden baseline. ' +
    'Only canonical Ghost Garden with altered START_X and START_Y is supported.',
  );

  return { x, y, normalizedSource };
}

// ---------------------------------------------------------------------------
// Internal replay loop (dual-axis)
// ---------------------------------------------------------------------------

async function replayTransferBuild(build, recipe, options = {}) {
  const {
    runtimeFactory,
    signal,
    now = () => performance.now(),
    maxSteps = 100000,
    maxWallMs = 6000,
  } = options;

  aborted(signal);
  const started = now();
  requireProof(typeof runtimeFactory === 'function', 'The local byte replay runtime is unavailable.');

  const m = await runtimeFactory();
  let rom = 0, emulator = 0, joypad = 0;
  try {
    aborted(signal);

    rom = m._malloc(build.program.length);
    requireProof(rom, 'Replay ROM allocation failed.');
    m.HEAPU8.set(build.program, rom);

    emulator = m._emulator_new_simple(rom, build.program.length, 48000, 4096, 2);
    requireProof(emulator, 'Replay could not initialize this cartridge.');

    joypad = m._joypad_new();
    requireProof(joypad, 'Replay input allocation failed.');
    m._emulator_set_default_joypad_callback(emulator, joypad);
    m._emulator_set_builtin_palette(emulator, 79);

    const read = address => m._emulator_read_mem(emulator, address);
    const ticks = () => m._emulator_get_ticks_f64(emulator);

    const guard = () => {
      aborted(signal);
      requireProof(
        now() - started <= Math.min(6000, maxWallMs),
        'Byte replay exceeded its time budget.',
      );
    };

    // Run the program forward until TARGET_TICKS.
    let completed = false, frames = 0, steps = 0;
    for (let events = 0; events < 512; events++) {
      guard();
      requireProof(
        steps++ < Math.min(100000, maxSteps),
        'Byte replay did not reach the required tick within its budget.',
      );
      const previousTicks = ticks();
      const event = m._emulator_run_until_f64(emulator, TARGET_TICKS);
      requireProof(Number.isFinite(ticks()) && ticks() > previousTicks && ticks() <= TARGET_TICKS, 'Replay stopped advancing monotonically.');
      requireProof(!(event & 0x10), 'Invalid instruction during frame replay.');
      if (event & 1) frames++;
      if (event & 4) { completed = true; break; }
    }

    requireProof(
      completed && frames > 0 && ticks() === TARGET_TICKS,
      'The replay did not produce a complete frame at the requested tick.',
    );

    const ptr = m._get_frame_buffer_ptr(emulator);
    const length = m._get_frame_buffer_size(emulator);
    requireProof(
      Number.isInteger(ptr) && ptr >= 0 &&
      length === 160 * 144 * 4 &&
      ptr + length <= m.HEAPU8.length,
      'Invalid replay framebuffer.',
    );

    const frame = m.HEAPU8.slice(ptr, ptr + length);
    const oamX = read(0xfe01);
    const oamY = read(0xfe00);
    const finalTicks = ticks();

    // Verify OAM coordinates match expectations.
    requireProof(
      oamX === recipe.expectedOamX,
      `OAM X mismatch: expected ${recipe.expectedOamX}, got ${oamX}.`,
    );
    requireProof(
      oamY === recipe.expectedOamY,
      `OAM Y mismatch: expected ${recipe.expectedOamY}, got ${oamY}.`,
    );

    return {
      frame,
      frameSha256: await sha256(frame),
      final: { ticks: finalTicks, oamX, oamY },
      frames,
      steps,
    };
  } finally {
    try {
      if (emulator) m._emulator_delete(emulator);
    } finally {
      try {
        if (joypad) m._joypad_delete(joypad);
      } finally {
        if (rom) m._free(rom);
      }
    }
  }
}

// ---------------------------------------------------------------------------
// compareTransferFrames
// ---------------------------------------------------------------------------

/**
 * Compare two replay frame buffers for a valid coordinate translation.
 *
 * Verifies:
 * 1. No pixels changed outside the union of old 8×8 and new 8×8 sprite boxes.
 * 2. At least one pixel changed.
 * 3. The full 8×8 sprite region translated exactly by (dx, dy).
 * 4. OAM coordinates in editedTrace match the goal.
 *
 * Returns the picture object on success; throws on any violation.
 */
export function compareTransferFrames(originalTrace, editedTrace, goal) {
  requireProof(TRANSFER_GOALS.some(g => g.id === goal?.id && g.oamX === goal.oamX && g.oamY === goal.oamY && g.screenX === goal.screenX && g.screenY === goal.screenY), 'Unsupported transfer goal.');
  const a = originalTrace?.frame;
  const b = editedTrace?.frame;
  requireProof(a instanceof Uint8Array && a.length === 92160, 'Missing or invalid original replay frame.');
  requireProof(b instanceof Uint8Array && b.length === 92160, 'Missing or invalid edited replay frame.');

  requireProof(
    editedTrace.final.oamX === goal.oamX && editedTrace.final.oamY === goal.oamY,
    `Edited replay OAM coordinates (${editedTrace.final.oamX}, ${editedTrace.final.oamY}) ` +
    `do not match goal (${goal.oamX}, ${goal.oamY}).`,
  );
  requireProof(
    originalTrace.final.oamX === BASELINE_OAM_X && originalTrace.final.oamY === BASELINE_OAM_Y,
    `Original replay OAM coordinates (${originalTrace.final.oamX}, ${originalTrace.final.oamY}) ` +
    `do not match baseline (${BASELINE_OAM_X}, ${BASELINE_OAM_Y}).`,
  );

  const oldScreenX = BASELINE_SCREEN_X;  // oamX - 8 = 72
  const oldScreenY = BASELINE_SCREEN_Y;  // oamY - 16 = 56
  const newScreenX = goal.screenX;       // oamX - 8
  const newScreenY = goal.screenY;       // oamY - 16
  const dx = newScreenX - oldScreenX;
  const dy = newScreenY - oldScreenY;

  // Validate box bounds are within the 160×144 screen.
  requireProof(
    oldScreenX >= 0 && oldScreenX + 8 <= 160 && oldScreenY >= 0 && oldScreenY + 8 <= 144,
    'Baseline sprite box is outside screen bounds.',
  );
  requireProof(
    newScreenX >= 0 && newScreenX + 8 <= 160 && newScreenY >= 0 && newScreenY + 8 <= 144,
    'Goal sprite box is outside screen bounds.',
  );

  const pixelIndex = (px, py) => (py * 160 + px) * 4;
  const samePixel = (ia, ib) => a[ia] === b[ib] && a[ia+1] === b[ib+1] && a[ia+2] === b[ib+2] && a[ia+3] === b[ib+3];

  const inBox = (px, py, x, y) => px >= x && px < x + 8 && py >= y && py < y + 8;

  let changedPixels = 0;
  let minX = 160, minY = 144, maxX = -1, maxY = -1;

  for (let py = 0; py < 144; py++) {
    for (let px = 0; px < 160; px++) {
      const i = pixelIndex(px, py);
      if (!samePixel(i, i)) {
        requireProof(
          inBox(px, py, oldScreenX, oldScreenY) || inBox(px, py, newScreenX, newScreenY),
          `Pixel changed outside the two sprite positions at (${px}, ${py}).`,
        );
        changedPixels++;
        if (px < minX) minX = px;
        if (px > maxX) maxX = px;
        if (py < minY) minY = py;
        if (py > maxY) maxY = py;
      }
    }
  }

  requireProof(changedPixels > 0, 'No visible sprite change was measured.');

  // Verify exact 8×8 translation: every pixel in the new box must equal
  // the corresponding pixel in the old box.
  for (let py = newScreenY; py < newScreenY + 8; py++) {
    for (let px = newScreenX; px < newScreenX + 8; px++) {
      const srcI = pixelIndex(px - dx, py - dy);
      const dstI = pixelIndex(px, py);
      requireProof(
        a[srcI] === b[dstI] && a[srcI+1] === b[dstI+1] &&
        a[srcI+2] === b[dstI+2] && a[srcI+3] === b[dstI+3],
        `The complete sprite pixels did not translate exactly by (${dx}, ${dy}) pixels.`,
      );
      requireProof(samePixel(dstI, srcI), 'The vacated sprite position did not restore the original background.');
    }
  }

  return {
    changedPixels,
    oldScreenX,
    oldScreenY,
    newScreenX,
    newScreenY,
    dx,
    dy,
    bounds: { minX, maxX, minY, maxY },
  };
}

// ---------------------------------------------------------------------------
// proveCoordinateTransfer
// ---------------------------------------------------------------------------

/**
 * Full asynchronous coordinate-transfer proof.
 *
 * @param {{ original: object, edited: object, goalId: string }} pair
 * @param {object} options  runtimeFactory, signal, now, maxSteps, maxWallMs
 * @returns {Promise<TransferProof>}
 */
export async function proveCoordinateTransfer(pair, options = {}) {
  const { signal } = options;
  aborted(signal);

  // Capture both builds before any await — mutations after this point are
  // isolated from the proof.
  const goalId = pair.goalId;
  const original = captureByteBuild(pair.original);
  const edited   = captureByteBuild(pair.edited);

  // --- Validate original build (reuses existing gate) ---
  // This checks compiler version, symbol format, source/ROM hashes,
  // workspace identity, and LD A, START_X instruction bytes.
  const originalRecipe = await validateByteBuild(original, 'original');

  // --- Resolve goal ---
  const goal = TRANSFER_GOALS.find(g => g.id === goalId);
  requireProof(goal, `Unknown transfer goal: ${JSON.stringify(goalId)}.`);

  // --- Inspect edited source ---
  const { x: editedX, y: editedY } = await inspectTransferSource(edited.source);
  requireProof(
    editedX === goal.oamX,
    `Edited START_X (${editedX}) does not match goal oamX (${goal.oamX}).`,
  );
  requireProof(
    editedY === goal.oamY,
    `Edited START_Y (${editedY}) does not match goal oamY (${goal.oamY}).`,
  );

  // --- Verify edited build hashes ---
  requireProof(
    typeof edited.source === 'string' && edited.source.length <= 32768 &&
    edited.program instanceof Uint8Array && edited.program.length === 32768,
    'Invalid captured source or cartridge for edited build.',
  );
  requireProof(
    edited.sourceSha256 === await sha256(edited.source),
    'Edited source SHA-256 does not match the captured value.',
  );
  requireProof(
    edited.binarySha256 === await sha256(edited.program),
    'Edited ROM SHA-256 does not match the captured value.',
  );

  // --- Verify edited workspace identity ---
  requireProof(
    typeof edited.workspaceIdentity === 'string' && edited.workspaceIdentity.length <= 65536 &&
    await sha256(edited.workspaceIdentity) === edited.workspaceSha256,
    'Edited workspace identity no longer matches this build.',
  );
  let editedWorkspace;
  try { editedWorkspace = JSON.parse(edited.workspaceIdentity); } catch {
    throw new Error('Invalid captured edited workspace identity.');
  }
  requireProof(
    editedWorkspace?.machineId === 'gameboy' &&
    Array.isArray(editedWorkspace.files) && editedWorkspace.files.length === 1 &&
    editedWorkspace.entryFileId === editedWorkspace.files[0]?.id &&
    editedWorkspace.files[0]?.source === edited.source &&
    typeof editedWorkspace.files[0]?.path === 'string',
    'Only one captured Ghost Garden entry file is supported in the edited build.',
  );

  // --- Compiler/format match ---
  requireProof(
    edited.compilerVersion === original.compilerVersion,
    'Edited build uses a different compiler version than the original.',
  );
  requireProof(
    edited.debugInfo?.format === original.debugInfo?.format,
    'Edited build uses a different debug symbol format than the original.',
  );

  // --- Symbol text must be byte-identical (constant-only change) ---
  requireProof(
    edited.debugInfo.symbols === original.debugInfo.symbols,
    'Debug symbol text differs between original and edited builds; ' +
    'only constant value changes are supported.',
  );

  // --- Locate START_Y instruction address via debug symbols ---
  // originalRecipe already gave us the START_X load address.
  // We replicate the symbol lookup for START_Y.
  const { symbols, lines } = parseRGBDSSymbols(original.debugInfo.symbols);
  const sourceLines = original.source.split('\n');

  const anchor = (text) => {
    const matches = sourceLines.flatMap((value, index) =>
      value.trim().split(';')[0].trim() === text ? [index + 1] : []
    );
    requireProof(matches.length === 1, `Source anchor is missing or ambiguous: '${text}'.`);
    const lineAddr = lines[matches[0]];
    requireProof(
      lineAddr?.bank === 0 && lineAddr.address < 32768,
      `Source instruction has no unambiguous cartridge address: '${text}'.`,
    );
    return { line: matches[0], address: lineAddr.address };
  };

  const loadY = anchor('ld a, START_Y');

  // Verify original ROM bytes for START_Y.
  requireProof(
    original.program[loadY.address] === 0x3e && original.program[loadY.address + 1] === BASELINE_OAM_Y,
    'Original ROM does not contain LD A, START_Y (0x3E, 72) at the symbol address.',
  );

  // Verify edited ROM bytes for both axes.
  requireProof(
    edited.program[originalRecipe.load.address] === 0x3e &&
    edited.program[originalRecipe.load.address + 1] === goal.oamX,
    `Edited ROM does not contain LD A, ${goal.oamX} at the START_X address.`,
  );
  requireProof(
    edited.program[loadY.address] === 0x3e &&
    edited.program[loadY.address + 1] === goal.oamY,
    `Edited ROM does not contain LD A, ${goal.oamY} at the START_Y address.`,
  );

  // --- ROM diff constraint ---
  const differences = [];
  for (let addr = 0; addr < original.program.length; addr++) {
    if (original.program[addr] !== edited.program[addr]) {
      differences.push({ address: addr, before: original.program[addr], after: edited.program[addr] });
    }
  }

  const allowedAddresses = new Set([
    originalRecipe.load.address + 1,
    loadY.address + 1,
    0x014e,
    0x014f,
  ]);
  requireProof(
    differences.every(d => allowedAddresses.has(d.address)) &&
    differences.some(d => d.address === originalRecipe.load.address + 1) &&
    differences.some(d => d.address === loadY.address + 1),
    'Unexpected ROM diff: this recipe requires only the two immediates and any changed global checksum bytes.',
  );

  // --- Validate global checksum ---
  const computedChecksum = computeGlobalChecksum(edited.program);
  const romChecksum = (edited.program[0x014e] << 8) | edited.program[0x014f];
  requireProof(
    computedChecksum === romChecksum,
    `Edited ROM global checksum mismatch: computed 0x${computedChecksum.toString(16).padStart(4,'0')}, ` +
    `stored 0x${romChecksum.toString(16).padStart(4,'0')}.`,
  );

  aborted(signal);

  // --- Replay original ---
  const originalTraceRaw = await replayTransferBuild(
    original,
    { expectedOamX: BASELINE_OAM_X, expectedOamY: BASELINE_OAM_Y },
    options,
  );

  aborted(signal);

  // --- Replay edited ---
  const editedTraceRaw = await replayTransferBuild(
    edited,
    { expectedOamX: goal.oamX, expectedOamY: goal.oamY },
    options,
  );

  aborted(signal);

  // --- Pixel comparison ---
  const picture = compareTransferFrames(originalTraceRaw, editedTraceRaw, goal);

  // --- Assemble proof result ---
  const originalTrace = {
    frame: originalTraceRaw.frame,
    frameSha256: originalTraceRaw.frameSha256,
    final: originalTraceRaw.final,
    sourceCoordinates: { x: BASELINE_OAM_X, y: BASELINE_OAM_Y },
    operandLocations: {
      loadXAddress: originalRecipe.load.address,
      loadYAddress: loadY.address,
    },
    identity: {
      sourceSha256: original.sourceSha256,
      binarySha256: original.binarySha256,
      workspaceSha256: original.workspaceSha256,
    },
  };

  const editedTrace = {
    frame: editedTraceRaw.frame,
    frameSha256: editedTraceRaw.frameSha256,
    final: editedTraceRaw.final,
    sourceCoordinates: { x: goal.oamX, y: goal.oamY },
    operandLocations: {
      loadXAddress: originalRecipe.load.address,
      loadYAddress: loadY.address,
    },
    identity: {
      sourceSha256: edited.sourceSha256,
      binarySha256: edited.binarySha256,
      workspaceSha256: edited.workspaceSha256,
    },
  };

  return {
    recipe: RECIPE,
    goal: { id: goal.id, oamX: goal.oamX, oamY: goal.oamY, screenX: goal.screenX, screenY: goal.screenY },
    original: originalTrace,
    edited: editedTrace,
    picture,
    differences,
    runtimeVersion: RUNTIME_VERSION,
    runtimeSha256: RUNTIME_SHA256,
    targetTicks: TARGET_TICKS,
    input: 'none',
  };
}
