# Independent repair challenge review

Reviewed 15 November 2026, against the exact working-tree hashes in `independent-repair-sha256.txt`. This is a source-bound review, not a claim about a Git commit or hosted deployment.

## Decision

No blocking defect reproduced in the new repair challenge observer, map assessment, or lifecycle. The feature makes a substantive exercise from the existing native verification pipeline: the learner must repair a generated map and discover a winning route, rather than replay a supplied answer. Multiple legal repairs work. Editor reachability and editor victory do not award native completion.

Added one test-only file, `workbench/tests/test_world_repair_observer.mjs`. No production edits, uploads, repository writes, deployment, paid action, or submission were performed by this review.

## Verification actually run

- `independent-repair-final.log`: 99/99 passing, zero skips. Files: repair challenge, view, native, observer, and room tests.
- `independent-repair-neighbour-regression.log`: 131/131 passing, zero skips. Files: playtest view, Foundry view, import lifecycle, capsule core/view/room/native, and native playback view/room.
- These are 230 passing tests across separate files, not a claim that the entire repository test suite passed.
- The new observer file alone is 16/16 passing. Twelve explicitly labelled fake lifecycle cases and four actual-native cases are kept distinct.
- Test command uses Node `--wasm-num-compilation-tasks=0 --no-wasm-tier-up --test --test-concurrency=1`. Bundled ca65 and ld65 WASM are read from the current source tree. Missing native assets fail instead of skipping.
- All five reviewed production module hashes and the added test hash were checked again after the runs and remained unchanged.

## Genuine native result, including alternative repairs

Existing independent native tests ran four predetermined seeds: 0, 1, 305419896, and 4294967295. Each builds actual generated assembly with bundled ca65/ld65, executes production JSNES, and compares every native map byte, position, signal count, and victory flag to a separate test oracle. All three signal collections, blocked movement, and stable post-victory state were checked. This oracle does not import the production playtest, repair assessor, or proof engine.

The added observer test goes through actual `proveWorldRoute`, actual `validateWorldNativeResult`, and the production proof-view to repair-view callback. Two distinct repairs for seed zero both complete:

- Remove wall 34: 70 attempts, 71 native checkpoints. Cartridge SHA-256 `57116f529d8ca6ab1b1950fc91c4f8468731645134a9c0aec5e0677b5247c36e`.
- Remove wall 131: 72 attempts, 73 native checkpoints. Cartridge SHA-256 `b16bc237e7dd6f6928e970dd8850a14d4d125620843ab449f767fdb5509c9e65`.

Both finish with zero signals and native victory 1; every observed checkpoint also matches the independent test oracle. Full input/source/cartridge/frame hashes are in `independent-repair-observer.log`. A real compiled/replayed one-attempt route matches correctly but has native victory 0 and cannot award completion.

The bounded exhaustive pure-data search covers 128 seeds, 128 distinct mazes, 15,872 candidate single-wall changes, and 1,285 legal repairs. For each candidate the production assessor agrees with independent BFS over position and collected-signal mask. This is strong sampled coverage, not exhaustive testing of all uint32 seeds.

## Lifecycle and trust boundary

- `world-native-proof-view.mjs:356-359` emits the callback only after generation, abort, availability/busy, and revision checks. Start, cancellation, invalidation, stale refresh, and current-run failure send a null notification. Observer exceptions are isolated at line 37.
- `world-repair-view.mjs:72-85` independently requires the active regenerated challenge, exactly one legal wall removal, current revision, matching map/pixels/route, NES matched verdict, complete ordered matched checkpoints, zero remaining signals, and actual final native victory.
- `world-playtest-view.mjs` clears proof before route moves, reset, end, and restore. Route changes do not have to increment the Foundry revision to cancel an obsolete run.
- `world-foundry-view.mjs:16-22` consumes challenge replacement explicitly and clears the route/proof even when the map happens to equal current state. `cancelPendingImport` clears on panel close. Mode changes, map history, sprite edits, import, and subsequent challenge use are covered by real-controller tests with fake proof transport.
- Added tests verify late success and late failure after cancel, old completion racing a newer generation, unrefreshed revision/availability/busy changes, observer exceptions, changed map/pixels/route without a revision change, and editing then restoring exact input after explicit invalidation. None restores completion improperly.
- The callback is a trusted internal observer, not a parser for imported receipts. Its caller defaults to the existing Worker client, which invokes the result validator before resolving. Directly invoking the exported observer with a fabricated payload in a unit test does not establish an external exploit. There is no new file, message, or network import route into this callback.

## Scope and limitations to preserve

- These tests use DOM doubles. Actual native execution happened in Node, not a browser Worker. Browser/CSP/focus/layout/download acceptance must be reported separately by the browser worker.
- Native completion is local evidence for this exact route and generated cartridge. It is unsigned, not anti-cheat certification, an assessment of every route, or physical NES evidence.
- The open source document and live runtime are intentionally separate. Editing unrelated source text need not invalidate a Foundry proof, because that source is not the proof's captured input. Current wording explicitly distinguishes them.
- Repair challenge identity/completion is session-local. The generic saved capsule retains map/drawing/route, not a persisted repair seed award. Do not claim durable repair progress or imported certification.
- New challenge previews do not replace the map. Actual replacement requires Use; failure to apply the requested map is checked. Generated markup uses text content, not HTML injection. Generation, array shapes, route length, and map sizes are bounded.
- The reviewed files do not require a service, network transmission, payment, added runtime dependency, or automatic native execution. No new mandatory first-use path is introduced.

## Remaining action

Include the added observer test in the scoped change and retain the logs/source hashes. Independently finish browser acceptance and any protected-preview verification before describing the feature as deployed. No production fix is requested by this review.
