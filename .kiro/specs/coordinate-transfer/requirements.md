> Reviewed integration specification, derived from the retained Kiro draft. Corrections and actual verification are recorded in KIRO-COORDINATE-TRANSFER-RUN.md.

# Coordinate-Transfer Challenge — Requirements

## Scope

This document covers the **coordinate-transfer proof module** only.
UI rendering, learner progress storage, and model-assisted hints are
out of scope and handled by separate specifications.

---

## Glossary

| Term | Meaning |
|------|---------|
| OAM coordinate | The raw byte written to the Game Boy OAM table (X = screen X + 8, Y = screen Y + 16) |
| Screen coordinate | Visible pixel position (OAM minus the hardware offsets) |
| Canonical baseline | The exact Ghost Garden source whose SHA-256 matches `CANONICAL.original.source` in `ghost-byte-proof.mjs` |
| Goal | One of three named target positions the learner may attempt |
| Proof | A machine-generated, fully deterministic record produced by compiling and replaying the learner's edit without any network call or model involvement |
| Receipt | The UI-renderable subset of a proof (no raw source, no full frame buffer) |

---

## Goals

| id | OAM X | OAM Y | Screen X | Screen Y |
|----|-------|-------|----------|----------|
| `south-east` | 112 | 104 | 104 | 88 |
| `south-west` | 48 | 104 | 40 | 88 |
| `north-east` | 112 | 40 | 104 | 24 |

Baseline OAM values: X = 80 (screen 72), Y = 72 (screen 56).
All targets differ from baseline by exact multiples of 32 in screen space.
All targets preserve checkerboard background phase (column-parity of
screen X is unchanged mod 2: 72 → 104/40 all even; 56 → 88/24 all even).

---

## EARS-Style Acceptance Criteria

### AC-1 Source Inspection

WHEN `inspectTransferSource` receives a string,
THEN it SHALL return `{x, y, normalizedSource}` where:
- `x` and `y` are integers matching exactly one `DEF START_X EQU <decimal>` and
  `DEF START_Y EQU <decimal>` line in the source respectively;
- `normalizedSource` replaces the numeric tokens in those two lines with `80` and
  `72` respectively and leaves every other byte of the source unchanged.

WHEN the source contains zero or more than one `DEF START_X` or `DEF START_Y`
definition (after stripping comments and whitespace),
THEN `inspectTransferSource` SHALL throw without returning a value.

WHEN the numeric token is not a plain decimal integer (e.g. hex, arithmetic
expressions, negative, leading zeros beyond `0`),
THEN `inspectTransferSource` SHALL throw without returning a value.

WHEN the parsed X value is outside `[9, 160]` or the parsed Y value is outside
`[17, 152]`,
THEN `inspectTransferSource` SHALL throw without returning a value.

WHEN `inspectTransferSource` succeeds,
THEN the SHA-256 of `normalizedSource` SHALL equal `CANONICAL.original.source`
from `ghost-byte-proof.mjs`.

### AC-2 Source Normalisation Safety

WHEN `inspectTransferSource` constructs `normalizedSource`,
THEN only the decimal numeric tokens on the `START_X` and `START_Y` definition
lines SHALL differ from the input; all other characters INCLUDING whitespace,
comments, and line endings SHALL be preserved byte-for-byte.

IF the input is already the canonical baseline,
THEN `normalizedSource` SHALL equal the input string exactly.

### AC-3 Original Build Validation Gate

WHEN `proveCoordinateTransfer` is called,
THEN it SHALL call `validateByteBuild(original, 'original')` from
`ghost-byte-proof.mjs` before constructing any WASM runtime.

IF `validateByteBuild` throws,
THEN `proveCoordinateTransfer` SHALL propagate that error without initialising
any emulator.

### AC-4 Separately Compiled Build Verification

WHEN the original build passes validation,
THEN the proof module SHALL verify the separately compiled learner build supplied by the workbench. The proof does not compile or patch source.

THE source, native bytes and captured workspace digests SHALL be recomputed. Compiler and symbol formats SHALL match the pinned baseline, and each captured workspace SHALL contain exactly its supplied Game Boy source entry. Source normalization is a validation operation only.

### AC-5 ROM Diff Constraint

WHEN the proof computes the byte-level diff between original and edited ROMs,
THEN both immediate operands SHALL change, and the diff SHALL contain no addresses outside the following allowlist:
- The immediate operand byte of `LD A, START_X` (address verified via debug symbols);
- The immediate operand byte of `LD A, START_Y` (address verified via debug symbols);
- Global checksum bytes `0x14E` and `0x14F`, only when their recomputed values change. Opposing coordinate changes can leave both checksum bytes unchanged.

IF the diff contains any other addresses,
THEN `proveCoordinateTransfer` SHALL throw before starting either replay.

### AC-6 Checksum Validation

WHEN the proof measures the edited ROM,
THEN it SHALL recompute the Game Boy global checksum over bytes `0x0000–0x014D`
and `0x0150–0x7FFF` and verify it matches bytes `0x14E:0x14F` in the edited ROM.

IF the checksum does not match,
THEN `proveCoordinateTransfer` SHALL throw.

### AC-7 Symbol Byte-Identity

WHEN the edited build is compiled from source that differs only in two constant
definition values,
THEN the debug symbol text from the edited build SHALL be byte-identical to the
debug symbol text from the original build.

IF the symbol texts differ,
THEN `proveCoordinateTransfer` SHALL throw before starting either replay.

### AC-8 Operand Location Verification

WHEN the proof verifies the original build,
THEN it SHALL use `validateByteBuild` to confirm the `LD A, START_X` and
`LD A, START_Y` ROM addresses via debug line symbols and check that the opcode
bytes at those addresses match `[0x3E, expected_X]` and `[0x3E, expected_Y]`
respectively.

FOR the edited build, the same addresses SHALL contain `[0x3E, goal_X_oam]`
and `[0x3E, goal_Y_oam]`.

### AC-9 No-Input Replay

WHEN `proveCoordinateTransfer` runs each replay,
THEN it SHALL use the actual unchanged `binjgb` WASM exports as obtained from
the caller-supplied `runtimeFactory`.

THE replay SHALL be bounded by:
- Wall-clock time: max 6 000 ms;
- Event loop iterations: max 512;
- Tick count: exactly `TARGET_TICKS` from `ghost-byte-proof.mjs`;
- No CPU register writes, no RAM writes, no breakpoint injection, no joypad
  button injection.

IF any bound is exceeded or an invalid instruction event (`0x10`) is raised,
THEN the proof SHALL throw, release all WASM allocations, and return no result.

### AC-10 OAM Coordinate Read

WHEN the replay reaches `TARGET_TICKS`,
THEN the proof SHALL read the final OAM X from hardware address `0xFE01` and
the final OAM Y from hardware address `0xFE00` using `_emulator_read_mem`.

FOR the original build replay the proof SHALL verify OAM X = 80 and OAM Y = 72.
FOR the edited build replay the proof SHALL verify OAM X equals the goal's OAM X
and OAM Y equals the goal's OAM Y.

IF either check fails, the proof SHALL throw.

### AC-11 Goal Coordinate Validation

WHEN `proveCoordinateTransfer` receives a `goalId`,
THEN it SHALL look up the goal in `TRANSFER_GOALS` and reject any `goalId` that
is not an exact string match.

THE parsed X/Y from `inspectTransferSource` SHALL equal the goal's OAM X/Y.

IF they do not match, the proof SHALL throw before replaying.

### AC-12 Frame Capture

WHEN the replay completes,
THEN the proof SHALL capture exactly `160 × 144 × 4 = 92 160` RGBA bytes from
the emulator framebuffer via `_get_frame_buffer_ptr` / `_get_frame_buffer_size`.

IF the returned pointer is out of bounds or the size is not exactly 92 160,
THEN the proof SHALL throw.

### AC-13 Frame Comparison

WHEN `compareTransferFrames` is called with two completed replays and a goal,
THEN it SHALL:
1. Verify no pixels changed outside the union of the old 8×8 OAM box and the
   new 8×8 OAM box;
2. Verify at least one pixel changed;
3. Verify both the full 8×8 sprite region and restored old-position background match the phase-preserving translation by (dx, dy) in screen
   space where dx = goalScreenX − 72 and dy = goalScreenY − 56;
4. Verify the OAM coordinates in both replays match expectations.

IF any check fails, `compareTransferFrames` SHALL throw without returning a value.

### AC-14 Immutable Captures

WHEN `proveCoordinateTransfer` begins,
THEN it SHALL call `captureByteBuild` on both the original and edited builds
before any `await` or WASM interaction.

Mutations to the caller's build objects after the call SHALL NOT affect the proof
or its output.

### AC-15 Allocation Cleanup

WHEN the WASM runtime is used,
THEN all allocations (ROM buffer, emulator, joypad) SHALL be freed in the
`finally` block regardless of success or failure.

THE cleanup order SHALL be: `_emulator_delete`, `_joypad_delete`, `_free`.

IF `_joypad_new` returns zero (allocation failure), `_emulator_delete` and
`_free` SHALL still be called.

### AC-16 Cancellation

WHEN an `AbortSignal` is passed and already aborted,
THEN `proveCoordinateTransfer` SHALL throw `DOMException('AbortError')`
before constructing any WASM runtime.

WHEN the signal is aborted during an async step,
THEN the proof SHALL throw `AbortError` at the next `aborted()` check and
release all allocations.

### AC-17 Determinism

WHEN `proveCoordinateTransfer` is called twice with identical inputs,
THEN the returned proof objects SHALL be deep-equal including all SHA-256 values
and the full frame buffer.

### AC-18 Proof Result Shape

WHEN `proveCoordinateTransfer` succeeds,
THEN it SHALL return an object whose shape exactly matches the contract in
`design.md` section "Proof Result Shape".

THE `recipe` field SHALL be `'ghost-garden-coordinate-transfer-v1'`.

### AC-19 No Remote Services

THE proof module SHALL NOT make any network request, `fetch`, WebSocket,
or external storage call.
All WASM binaries are supplied by the caller via `runtimeFactory`.

### AC-20 No Answer Insertion

THE proof module SHALL NOT contain hardcoded goal-coordinate values in any
path that modifies learner source.
Goal coordinates are only used for post-hoc verification, never to construct
or patch the edited build.

### AC-21 Separation of Machine Proof from Self-Report

THE proof receipt SHALL be derived exclusively from measured emulator state
(OAM registers, framebuffer pixels, ROM bytes, SHA-256 hashes).
Self-reported claims from the learner (e.g. chat messages, form fields) SHALL
have no effect on proof validity or the values in the proof result.

### AC-22 No Mastery Claim

THE proof module SHALL NOT assert, log, or return any statement to the effect
that the learner has mastered a concept, completed a course, or earned a
certificate.
The proof receipt is a factual record of a measurement; pedagogical
interpretation belongs to the UI layer.

### AC-23 Bounded Replay Inputs

WHEN a separately built cartridge reaches the proof,
THEN the proof SHALL accept only the exact canonical source except for the two decimal coordinate tokens, and only the verified native operand/checksum changes. All checks SHALL complete before an emulator is created.

THE normal workbench compiler retains its separate existing source/resource limits. The proof SHALL NOT execute source as JavaScript, shell commands or compiler instructions; it operates on captured source text and native bytes.

### AC-24 Lifecycle — No Persistent Side-Effects

THE proof module SHALL NOT write to IndexedDB, localStorage, sessionStorage,
cookies, or any filesystem path.
All intermediate state SHALL be GC-eligible after the returned Promise resolves
or rejects.
