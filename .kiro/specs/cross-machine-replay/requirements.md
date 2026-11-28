# Cross-machine replay: offline sample (cold start)

Goal: a newcomer can run the same game on two machines without importing a file and without first recording a route in their own map.

## Requirements

1. **Sample fixture.** A compact offline sample uses the QA fixture: 192 tiles, all wall except floor at 17, 18, 19, 20, 33, 34, 35; then 18 is exit and 19 and 35 are signals. Start is 17. Drawing is 64 original pixels (`i%9===0 || i%8===0 ? 3 : 0`). Route is down, right, right. The comparison is attempt 3 with alternate `up`, measured at cell 19.
2. **Same engine.** The sample runs through the existing `runWorldReplayPair` and the existing native replay runner (the same `run` the compare-your-map flow uses). No new runner, endpoint or dependency.
3. **Optional prediction.** The sample offers the existing prediction choices (none, recorded, changed, same, unsure). Scoring comes from the existing `scorePrediction`.
4. **Compact side-by-side result.** The two machines appear in one semantic table. Both signal counts and the verdict come before the evidence details. At a 320 CSS px viewport nothing overflows horizontally.
5. **Fresh world.** With no recorded route, the existing details element shows only the "Try the sample" path and its paired controls. The single-target flow (Machine, Attempt, Try, Row, Column, Compare runs) is hidden and cannot run without a real recorded route.
6. **Route present.** The existing compare-your-map flow is unchanged. The sample stays available as a separate, optional choice that does not use the route.
7. **No side effects.** The sample never changes the authored map, drawing, game route, editor source, selected vintage machine or local storage.
8. **Abort and fail closed.** The sample aborts when the details are closed, the playtest is reset, ended or changed, the map revision changes, or the pair becomes unavailable. A failed or cancelled side gives no verdict. Late results after an abort are ignored.
9. **Availability.** The playtest view injects `pairIsAvailable`, which is separate from "a playtest is active". The default is unavailable.
10. **Compatibility.** Existing tests and the single-target and compare-your-map behavior are preserved.

## Out of scope

New dependencies, releases, hook claims, real-worker or browser acceptance claims that were not actually run.

## Writable paths

This spec folder (`requirements.md`, `design.md`, `tasks.md`), `vintage-workbench-ui/src/world-replay-view.mjs`, `src/world-playtest-view.mjs`, `src/world-replay-sample.mjs`, `src/world-foundry.css`, `tests/test_world_replay_sample.mjs`, `tests/test_room_ui.cjs`.
