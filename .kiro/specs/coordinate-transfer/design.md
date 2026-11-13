> Reviewed integration design, derived from the retained Kiro draft. The original eight-checkpoint description was not implemented and has been corrected.

# Coordinate-Transfer Challenge — Design

## 1. Overview

The coordinate-transfer proof module extends the existing Ghost Garden byte-proof
infrastructure to support three selectable placement goals.  It reuses every
verified primitive from `ghost-byte-proof.mjs` and adds only the coordinate-
specific surface described here.

---

## 2. Module Boundaries

```
 coordinate-transfer-proof.mjs
 ├── imports from ./ghost-byte-proof.mjs:
 │     sha256, CANONICAL, captureByteBuild, validateByteBuild,
 │     TARGET_TICKS, RUNTIME_VERSION, RUNTIME_SHA256
 │     (replayByteBuild is NOT imported; this module has its own replay
 │      loop because it needs dual-axis OAM verification)
 └── exports:
       TRANSFER_GOALS
       inspectTransferSource(source)
       proveCoordinateTransfer({original, edited, goalId}, options)
       compareTransferFrames(originalTrace, editedTrace, goal)
```

The module does NOT modify `ghost-byte-proof.mjs`.
The module does NOT import from any other local file beyond
`ghost-byte-proof.mjs`, `./compilers/rgbds-symbols.mjs` and `./coordinate-transfer-goals.mjs`.

---

## 3. TRANSFER_GOALS

```js
export const TRANSFER_GOALS = Object.freeze([
  Object.freeze({ id: 'south-east', oamX: 112, oamY: 104, screenX: 104, screenY: 88 }),
  Object.freeze({ id: 'south-west', oamX:  48, oamY: 104, screenX:  40, screenY: 88 }),
  Object.freeze({ id: 'north-east', oamX: 112, oamY:  40, screenX: 104, screenY: 24 }),
]);
```

Baseline OAM: X = 80, Y = 72 (screen 72, 56).
All OAM values derive from screen values + hardware offset (X+8, Y+16).

---

## 4. inspectTransferSource(source)

### Purpose

Accepts the learner's edited source string and returns the parsed OAM
coordinates plus the normalised (baseline) source, without compiling anything.

### Algorithm

1. Verify `source` is a non-empty string ≤ 32 768 bytes.
2. Split on `'\n'`.
3. Find all lines whose stripped, comment-removed content matches
   `/^DEF START_X\s+EQU\s+(\d+)$/`.
   - Exactly one match required; throw otherwise.
4. Find all lines matching `/^DEF START_Y\s+EQU\s+(\d+)$/`.
   - Exactly one match required; throw otherwise.
5. Parse the captured group as a decimal integer.
   - Reject leading zeros (except bare `0`).
   - Reject values outside OAM X ∈ [9, 160], OAM Y ∈ [17, 152].
6. Build `normalizedSource` by replacing only the numeric token on each
   matched line.  The replacement preserves the surrounding whitespace and
   uses `'80'` for START_X and `'72'` for START_Y.
7. Assert `sha256(normalizedSource) === CANONICAL.original.source`
   (async; must `await` before returning).
8. Return `{ x: parsedX, y: parsedY, normalizedSource }`.

### Rejection conditions (all throw, no partial return)

- Not a string, or length > 32 768
- Zero or ≥ 2 START_X definitions
- Zero or ≥ 2 START_Y definitions
- Non-decimal token (hex `$`, arithmetic `+/-*`, spaces inside number)
- Leading zeros on value > 0
- Out-of-range value
- Normalised source does not hash to canonical baseline

### Note on "exact one decimal DEF" detection

The regex is applied after stripping the comment portion (`; …`) from each
line and trimming whitespace.  A line must match the full stripped content;
a definition embedded in a macro body or after a label does not match.

---

## 5. proveCoordinateTransfer({original, edited, goalId}, options)

### Options

```ts
interface ProveOptions {
  runtimeFactory: () => Promise<BinjgbModule>;
  signal?: AbortSignal;
  now?: () => number;          // defaults to performance.now
  maxSteps?: number;           // cap per inner loop; default 100 000
  maxWallMs?: number;          // cap per replay; default 6 000
}
```

### Steps

1. `aborted(signal)` — fail fast on pre-aborted signal.
2. `captureByteBuild(original)` and `captureByteBuild(edited)` — both before
   any `await`. Capture the goal ID at the same point.
3. `validateByteBuild(capturedOriginal, 'original')` — reuse existing gate;
   this also verifies compiler version, symbol format, source/ROM hashes,
   workspace identity, and instruction bytes for START_X.
4. Look up `goalId` in `TRANSFER_GOALS`; throw `'Unknown transfer goal.'` if
   absent.
5. Run `inspectTransferSource(capturedEdited.source)` — this yields `{x, y,
   normalizedSource}`.  Confirm `x === goal.oamX` and `y === goal.oamY`;
   throw `'Edited source coordinates do not match the requested goal.'`
   otherwise.
6. Verify `capturedEdited.sourceSha256` matches `await sha256(capturedEdited
   .source)`.
7. Verify `capturedEdited.binarySha256` matches `await sha256(capturedEdited
   .program)`.
8. Verify workspace identity round-trip: parse JSON, check machineId, single
   file, entry file source matches, `await sha256(identity) ===
   capturedEdited.workspaceSha256`.
9. Verify debug symbol text of edited build is byte-identical to that of
   original build (`capturedEdited.debugInfo.symbols ===
   capturedOriginal.debugInfo.symbols`).
10. Locate `LD A, START_X` and `LD A, START_Y` ROM addresses from original
    debug symbols (reuse `validateByteBuild` output for START_X address;
    find START_Y address analogously).
11. Verify edited ROM immediates at those addresses equal `goal.oamX` and
    `goal.oamY`.
12. Require both immediate operands to change. Permit no other differences except changed checksum bytes `0x14E` and `0x14F`; checksum bytes need not differ.
13. Recompute Game Boy global checksum over edited ROM and verify it matches
    `rom[0x14E] << 8 | rom[0x14F]`.
14. `aborted(signal)` before runtime creation.
15. Run two independent replay loops (original then edited), each mirroring
    the structure of `replayByteBuild` in `ghost-byte-proof.mjs` but tracking
    final X and Y OAM values.
    - For original: verify final OAM X = 80, OAM Y = 72.
    - For edited: verify final OAM X = goal.oamX, OAM Y = goal.oamY.
16. `compareTransferFrames(originalTrace, editedTrace, goal)` — pixel proof.
17. Return proof result object (see §6).

### Replay loop internals

Identical constraints to `replayByteBuild`:
- 512 max event-loop iterations (optionally reduced by maxSteps), monotonic finite ticks,
  wall-clock ≤ 6 000 ms, `TARGET_TICKS` exactly.
- No `_emulator_set_PC`, `_emulator_write_mem`, `_emulator_set_breakpoint`,
  `_emulator_clear_breakpoints`, or `_set_joyp_*` calls.
- Allocations freed in `finally`: `_emulator_delete`, `_joypad_delete`,
  `_free`.

The replay runs to one emulated second and records final hardware OAM plus the actual framebuffer. It does not trace intermediate CPU/WRAM checkpoints. Consuming source-line symbols and exact immediate opcode bytes are checked separately before either runtime starts.

---

## 6. Proof Result Shape

```ts
interface TransferTrace {
  frame: Uint8Array;             // 92 160 raw RGBA bytes
  frameSha256: string;
  final: { ticks: number; oamX: number; oamY: number };
  sourceCoordinates: { x: number; y: number };   // parsed from source
  operandLocations: { loadXAddress: number; loadYAddress: number };
  identity: {
    sourceSha256: string;
    binarySha256: string;
    workspaceSha256: string;
  };
}

interface TransferProof {
  recipe: 'ghost-garden-coordinate-transfer-v1';
  goal: { id: string; oamX: number; oamY: number; screenX: number; screenY: number };
  original: TransferTrace;
  edited: TransferTrace;
  picture: {
    changedPixels: number;
    oldScreenX: number; oldScreenY: number;
    newScreenX: number; newScreenY: number;
    dx: number; dy: number;
    bounds: { minX: number; maxX: number; minY: number; maxY: number };
  };
  differences: Array<{ address: number; before: number; after: number }>;
  runtimeVersion: string;
  runtimeSha256: string;
  targetTicks: number;
  input: 'none';
}
```

---

## 7. compareTransferFrames(originalTrace, editedTrace, goal)

1. Validate both frames are `Uint8Array` of length 92 160.
2. Derive screen coordinates:
   - `oldScreenX = 72`, `oldScreenY = 56` (baseline)
   - `newScreenX = goal.screenX`, `newScreenY = goal.screenY`
3. Scan all 160×144 pixels; for each changed pixel verify it lies inside
   `union(old 8×8 box, new 8×8 box)`; throw on any outlier. Also compare edited old-box pixels against the original destination background, so a duplicate ghost or old-box corruption cannot pass.
4. Verify `changedPixels > 0`.
5. For each pixel `(px, py)` in the new 8×8 box, verify that
   `original.frame[pixel(px - dx, py - dy)]` equals
   `edited.frame[pixel(px, py)]` where dx = `newScreenX - oldScreenX`,
   dy = `newScreenY - oldScreenY`.  This confirms an exact translation.
6. Verify `editedTrace.final.oamX === goal.oamX` and
   `editedTrace.final.oamY === goal.oamY`.
7. Return the picture object.

---

## 8. UI Integration Contract

The UI layer SHALL:
- Capture `original` only after the loaded Game Boy sample receives start and frame events for the same current compiled build and epoch. This baseline is independent of the lesson prediction and saved lesson progress.
- Compile the learner's edited source independently and supply it as `edited`.
- Call `proveCoordinateTransfer({original, edited, goalId}, {runtimeFactory,
  signal})` and await the result.
- Render actual frames plus goal, coordinates, changed-pixel count and identities. On an explicit download, export a minimal receipt with goal, picture, byte differences, runtime identity, ticks, and each trace’s hashes/final OAM. Do not include private source or full frame buffers.
- Never mutate the proof result object after receipt.
- Treat a thrown error as "proof not yet obtained" — not as failure evidence.

The UI layer SHALL NOT:
- Pass pre-aborted signals to simulate success.
- Substitute fabricated build objects.
- Modify `TRANSFER_GOALS`.
- Interpret the proof as a mastery claim.

---

## 9. Restrictions

- No remote fetch, WebSocket, or external service from this module.
- No write to any persistent storage.
- No dynamic `eval` or `Function` constructor.
- Compiler and runtime versions pinned to values in `ghost-byte-proof.mjs`.
- Source changes restricted to two constant values; any other byte difference
  in the ROM causes an immediate throw.
- The module file is self-contained; it does not dynamically import any
  module that is not statically listed at the top.
