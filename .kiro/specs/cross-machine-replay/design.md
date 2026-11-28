# Design: offline sample for cross-machine replay

## Components

- `src/world-replay-sample.mjs` (new, no imports): `SAMPLE_REPLAY` (start, route, attempt, alternate, cell) and `createSampleReplayInput(baseWorld)`. The function returns fresh copies each call: `{world: {...baseWorld, tiles}, pixels, route, attempt, alternate, cell}`. The room VM test inlines it, so it must stay import-free.
- `src/world-replay-view.mjs`: new option `pairIsAvailable` (default `() => false`). Adds a "Try the sample" fieldset with its own First machine, Second machine, prediction, run and cancel controls, a status line and a result table. It calls `runWorldReplayPair(createSampleReplayInput(createWorld()), {targets, prediction, run, signal})` with the same injected `run` as the existing flow. The verdict wording moves into one `verdictMessage` helper shared by both pair flows, with the same strings as before.
- `src/world-playtest-view.mjs`: passes `pairIsAvailable: available`, meaning the editor is available and not busy, whether or not a playtest is active. The existing `isAvailable` still requires an active playtest.
- `src/world-foundry.css`: `[hidden]` rule for the details content, a compact fixed-layout table.

## Visibility

`flow = route.length > 0`. `section.hidden = !flow && !pairIsAvailable()`.
When `!flow`: the summary reads "Try the sample · compare machines", and the intro, toolbar, single-target readout and output, and the existing pair box are hidden. Only the sample box shows. Single-target and route-pair handlers still check `isAvailable()` and a non-empty route, so hiding is not the only guard.
When `flow`: existing UI unchanged, with the sample box below it.

## Run lifecycle

One run at a time across single, route-pair and sample (`busy` covers all three). The sample captures `getRevision()` at start. `current()` requires the same controller, not aborted, `pairIsAvailable()`, and the same revision. Abort triggers: `invalidate()` (called by the playtest on start, move, restart, end and restore), details closed, revision change, `pairIsAvailable()` false, and Cancel. Output is cleared on abort. Errors show the message and no table.

## Result table

`<table>` with a caption and a header row of the two machine names. Rows are: recorded signals left, changed signals left, then evidence kind. The verdict status line sits above the table. Cells for failed or cancelled sides show "Failed: …" or "Not completed." and the verdict says none. CSS: `table-layout: fixed; width: 100%; overflow-wrap: anywhere; font-size: 13px`.

## Decisions made by Kiro (session sess_fe40a8d7-84e9-4b71-b7a1-433c2371ee69)

The prompt fixed the fixture and paths. Kiro chose these thresholds and the test strategy, not the requester:

- Width target 320 CSS px: the table is fixed-layout, three columns, no min-width, so scrollWidth cannot exceed clientWidth. The test checks the CSS source for these rules. It does not measure a browser layout.
- Text size at least 12 px; the sample run button min-height 44 px, matching other playtest buttons. Select and cancel use the existing 36 px pair-control rule.
- Defaults: NES and Atari 2600 (`DEFAULT_PAIR_TARGETS`), prediction `none`.
- No timeout added. The existing client and AbortSignal handle cancellation.
- Test strategy, in three labeled layers:
  1. Pure fixture tests (Node ESM): tile counts, indexes, pixel formula, `validateWorld` and `validateFoundryPixels` accept it, the real `createWorldPlaytest` model gives start 17 and recorded versus changed remaining counts, and each call returns fresh copies.
  2. View tests with a minimal fake DOM and a deterministic fake runner. These are not real WASM or CPU tests. They cover the cold-start layout, the hidden single-target flow, the table order, no mutation, and abort on close, revision change and unavailability.
  3. `test_room_ui.cjs` only gains the new module in the replay VM closure, so existing room tests exercise the new view code.
- Not covered by anything written here: a real-worker run, browser layout at 320 px, and live acceptance. These are reported as unverified in `tasks.md`.

## Risks

- `createWorld()` internals were not readable under the path limit. The fixture assumes `createWorld()` plus a replaced `tiles` array validates and that the start is 17. The pure test checks this, but it has not been run.
- Showing the details on a fresh world may change an existing room test that expects the section hidden without a route.
