# Integrated native workspace and physical workroom

Private development checkpoint, 2026-11-06. No deployment, public release, video,
real-browser/device acceptance or live Kiro login/chat verification is claimed.
Exact package identity is Git HEAD plus the root `MANIFEST.json`.

## Source histories preserved

All three branches share base `f62dd24`:

- `6a86868`: real multi-file workspace, entry/include builds, file tabs and editable
  split groups, sidebar Search/Run, syntax colors, commands and persistence.
- `67f4471`: genuine physical keyboard/controller/joystick inputs, native
  accessible equivalents, held multi-pointer input and focused-room camera return.
- `b48ff2c` (including `2fb190c` and `3d7a494`): working lamp switch, supported C64
  shelf tilt, plumb window and exterior ground, refined mug/floppies/cloth books.

Source merge `ff69ba6` retains each history; `30907e0` records the two integrated
source corrections below. Conflict resolution preserves the
workspace-aware editor focus target together with physical-control focus/refresh,
both native control and lamp buttons, all callbacks and 30 interactive scene
objects. It retains seven authentic native build/runtime lanes rather than
substituting static screenshots or canned execution.

A reviewed Spectrum assembler correction now requires exactly two operands for
`ADD HL,pair`; extra source is rejected with a file/line diagnostic. Regression
covers the valid opcode and invalid extra operand for BC, DE, HL and SP.

The combined geometry initially exceeded the existing inert-hardware batching
guard by two batches (121 versus fewer than 120). Static material batching across
both floppies and their holder reduces the count to 117, preserves both named
label meshes and disk metadata, and leaves the existing guard unchanged. Named
labels retain their sharpness, positions and parent-level Projects action.

## Feature boundaries

See [advanced workspace](ADVANCED-WORKSPACE.md), [physical controls](PHYSICAL-CONTROLS.md)
and [loft details](../design/RESTORATION-LOFT.md) for precise features and exclusions.
Workspace includes are bounded textual expansion, not a linker, package manager
or arbitrary compiler filesystem. Syntax coloring is lexical, not IntelliSense.
Kiro remains optional own-account local scaffolding, with explicit reviewed source
proposals and file/build-entry guards.

All seven lanes remain: Game Boy/binjgb, DOS/v86 + FreeDOS, C64/chips with replacement
firmware, NES/JSNES, Atari 2600/6502.ts NTSC 4 KiB, focused ROM-free Atari 800 ANTIC E/F,
and focused ROM-free Spectrum 48K. Their documented compatibility and licensing
limits still apply. Atari 800 keyboard typing, unsupported console switches,
general game compatibility, full assembler coverage and public legal clearance
are not advertised as implemented.

## Verification

Fresh combined-source aggregate: **329/329 tests in 52 files**, zero failures or
skips. A fresh detached checkout repeated all 329 tests plus bridge/routes/licences
and verified all 2,415 then-tracked manifest entries before and after the run.
The final successor changes only documentation/evidence and manifest. Results are
retained in `artifacts/latest-workbench-integration/`.
The 52-file aggregate enables real DOS NASM/v86 and uses the real bundled Game Boy
cartridge. It covers actual native assembler/CPU behavior for all seven targets,
workspace/project state, guide/Kiro guards, UI lifecycle, physical input ownership,
geometry, pointer cancellation, accessibility contracts and renderer fallback.

Scene tests use the actual bundled Three geometry, matrices and raycasts with a
renderer double. They cover 31,212 assertions, including supported key/joystick
paths across six focused viewport sizes plus existing room/screen sightlines,
all machines and geometry budgets. Surfaces contain 172 assertions, pointer
controls 58, loft detail geometry 422 and native decoration UI 16. These do not
establish GPU performance, touch behavior or native text input in a browser.

Separate verification covers the 131-test private bridge/policy suite, three static
routes, nine licence/source-package tests with 326 byte-verified local links,
DOS dependency hashes and the deterministic v86 scheduler adaptation. Independent
source-level merge review found no regressions and independently passed 93 focused
tests; its one optional DOS skip is covered by both full zero-skip aggregates.
The review is recorded alongside the results.

Fresh C64-view exports contain 294 visible meshes and 120,880 desktop / 121,944
portrait triangles. The scene suite preserves the existing 310-mesh / 125,000-
triangle limits for every tested system/viewport. These are static budgets, not
measured browser frame rates or GPU draw calls. Lights-on/off exports confirm the
same geometry and separate lamp state.

## Remaining acceptance gates

- Real desktop/phone WebGL and projected native editor controls, touch/keyboard
  editing, IME, native undo, screen-reader behavior and zoomed scrollbars.
- Real multi-touch pointer capture, joystick/fire combinations, interrupted input,
  camera return, rotation, browser text zoom and reduced-motion behavior.
- Live own-account Kiro login-to-chat and reviewed apply/build/run.
- All public-release licence/provenance gates in the root licensing documents.

No deployed preview is produced by this integration. Existing preview packages are
separate artifacts and are not evidence that this final source ran in a browser.
The user deferred video work.
