# Tasks and evidence

Evidence below comes from measured runs reported to this spec. The spec-writing session itself had no shell and no Git. The publisher did not deploy, merge or submit anything.

## Done and verified

- [x] `requirements.md` written before any product file.
- [x] `design.md` written before any product file, including the threshold and test-strategy decisions made by Kiro.
- [x] `src/world-replay-sample.mjs`: import-free fixture and `createSampleReplayInput`. Verified by the Node run below, after the start-position fix.
- [x] `src/world-replay-view.mjs`: `pairIsAvailable` option, cold-start layout, sample fieldset, table, abort paths, shared `verdictMessage`. Verified in Node and in the browser run below.
- [x] `src/world-playtest-view.mjs`: passes `pairIsAvailable: available`.
- [x] `src/world-foundry.css`: `[hidden]` rule, fixed-layout compact table, 44 px sample button. The table did not overflow at 1440, 390 or 320 px.
- [x] `tests/test_world_replay_sample.mjs`: fixture tests, fake-DOM view tests with a fake runner, CSS source checks.

## Verified: Node 24

Command, run from the workspace root:

```
node --test tests/test_world_replay_sample.mjs tests/test_world_replay_pair.mjs tests/test_world_foundry_view.mjs tests/test_world_foundry_native.mjs tests/test_world_foundry_ui.cjs
```

Result: 39/39 passed, 0 failures.

### Issue found by the written test

The first run passed 33 of 39 tests. It exposed two real defects:

1. **Sample spawn.** The fixture assumed the sample world's start tile was 17. The real `createWorld()` plus `validateWorld` produced 33. The design had listed this as an unverified assumption, because `world-foundry-core.mjs` was outside the paths readable at spec time, and the first tests in the sample test file were written to check it directly. They did, and the failure named both values (`33 != 17`). A route derived by hand from start 17 would have been wrong from the first step.
2. **Test double.** The fake `select` element had no default value, so the view tests failed when the sample picker was read before a selection.

Both were fixed in code. No assertion was weakened, removed or skipped. After the fixes the same five files passed 39/39.

### How the spec helped

- `design.md` named the start tile and the expected counts as assumptions to be asserted against the real playtest model, not trusted. That is why the test compared the fixture to the real world and failed on the actual mismatch, not later in a worker run with an unexplained verdict.
- `requirements.md` fixed the expected outcome (recorded 1, changed 2, verdict "recorded"). The fix therefore had a target, and the data was corrected, not the expected values.
- The test labels below kept the fake-DOM failure (item 2) separate from the fixture failure (item 1), so each was fixed at its own layer.

## Verified: sandbox Chrome

Served by the loopback static room fallback. The new World mode needs no file, import or playtest step.

- [x] 1440 px, keyboard: NES + Atari 2600, and Atari 800 + NES.
- [x] 390 px, touch: Game Boy + ZX Spectrum.
- [x] 320 px, touch: DOS + C64.
- [x] Two real replay workers per pair. Each read 1 signal as recorded `Right` and 2 as changed `Up`. The prediction was marked correct.
- [x] DOS evidence showed VGA. Atari 2600 evidence showed packed RAM.
- [x] No uncaught page errors and no external requests.
- [x] Editor source unchanged by the replay.
- [x] The separate map Test button remained available.
- [x] The table did not overflow at any tested width.

## Remaining gates (local, not done)

- [ ] Physical phone: not tested. Touch results above come from sandbox Chrome emulation only.
- [ ] Hosted preview: not tested. Only the loopback static fallback was used.
- [ ] Unrelated release scope: not tested. `tests/test_room_ui.cjs` and the rest of the existing suite were not part of the 39-test run. A room test that expects the replay details hidden on a fresh world, with no route, would now fail by design.
- [ ] Native Kiro hooks: none configured, none tested, none claimed.
- [ ] Mobile/landscape and WebGL room QA (`boot-the-attic-3d-qa`): not run.
- [ ] Forced-colors and focus-order review: not run.
- [ ] Live-account acceptance and any release: out of scope, not done.

## Test labels

- Fixture tests use the real world, drawing and playtest model.
- View tests use a fake DOM and a deterministic fake runner. They are not WASM/CPU tests.
- The browser run used real replay workers in sandbox Chrome. It is not live-account or physical-device evidence.
