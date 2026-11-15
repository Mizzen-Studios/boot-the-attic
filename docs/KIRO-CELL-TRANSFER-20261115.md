# Try another cell, then check it afresh

After a checked RAM prediction, **Try a new cell** chooses a different, not-yet-traced cell in this open panel. The old result clears, the guess is blank and focused, and **Commit & check** runs a fresh native trace. The editor model only chooses a useful next question; actual NES RAM still supplies feedback.

This is a compact guided next step over existing manual cell prediction, not a new execution-verification mechanism or evidence of learning transfer. No score, storage, runtime AI request, imported proof, automatic compile or source replacement is added.

Base: `42110aee4b5388ce187f7e5765db58cc9fcfe83a`, tree `dde8dc629f4b58c939d0bb20e9a051fb9a254f3a`. Only the new helper and trace view change production code. A Room harness import and three new test files accompany them. Compiler, Worker, validation, styles and download schemas are unchanged. [Existing-file baseline identities](kiro-cell-transfer-20261115/baseline-identities.json).

## Try it

1. Create → **Playable signal quest** → **Test map**. Move right four times and **Verify route on NES**. This is incomplete: two signals remain, with no win.
2. Open **Follow a map cell**, choose **Predict first**, keep attempt 4 and commit Floor `$00` for the default signal at row 3, column 6. Fresh RAM matches `$00`.
3. **Try a new cell** selects row 10, column 4. Choose a value and explicitly check it. Floor `$00` differs from its actual uncollected signal `$02`. Try another cell to check the exit at row 11, column 15, which measures `$03` without implying victory.

You can still choose a cell manually. The model prefers signals, then exit, wall and floor, selecting a final value different from the last observation. When no contrasting untraced cell remains, the result stays visible and the status explains why no next suggestion is offered. Closing resets this local history. Earlier checkpoints can be compared with a new final-step question, but no same-checkpoint contrast is promised.

## Actual Kiro contribution and corrections

Installed Kiro CLI 3.1.0 delegated once to the native named child **second-life-transfer-builder**. Actual events show pending, in-progress and completed states for that child, not a relabeled standalone session. The restricted parent exposed only this child. The child had no tools and worked from supplied source. It proposed the full pure selector and a view-integration snippet; it did not edit files, run tests or inspect a browser. [Original response](kiro-cell-transfer-20261115/kiro-builder-original.md), [native events](kiro-cell-transfer-20261115/kiro-native-events.jsonl), [provenance](kiro-cell-transfer-20261115/kiro-provenance-summary.json).

The selector is byte-for-byte Kiro's original. Integration rejected a counter that could falsely claim two distinct cells after same-cell retries, added captured-result guards against detached handlers, recorded history only after successful rendering, and preserved measured output on exhaustion/error. Kiro's prose incorrectly suggested cell 157 after 147; the actual contrast rule correctly chooses exit 174. Its claim that this tests transfer is treated as a design opinion, not evidence of educational effectiveness. The unchanged original proposal remains available for inspection. Independent tests verified these decisions and found no further blocking defect.

## Verification

- **83 new tests:** 52 bounded-input/model-selection, 30 DOM/lifecycle/privacy, one real-native scenario with two separate fresh compilations/cores. All pass locally and on Simular without skips.
- **346 combined checks:** new tests plus adjacent prediction/trace regressions pass. [Independent report](kiro-cell-transfer-20261115/independent-transfer-review.md), [combined log](kiro-cell-transfer-20261115/independent-transfer-combined.log).
- **1,130 Node entries** across all 62 materialized test files pass; the Room harness additionally reports its 157 internal cases. This is not all repository tests or clean-checkout CI. [Log](kiro-cell-transfer-20261115/final-materialized-regression.log).
- Actual ca65/ld65 and JSNES read cell 37 as `[2,2,2,2,0]`, then freshly read cell 147 as `[2,2,2,2,2]`. Selecting the question performs no native run. Corrupt observations fail validation before feedback.
- Actual Simular Chrome, using **752 matching runtime files**, checked cells 37 → 147 → 174. Fresh results were `$00`, `$02`, `$03`; both intervening prompts were blank with Commit disabled. An unsaved Game Boy source marker remained unchanged. [Observed browser record](kiro-cell-transfer-20261115/browser-acceptance.json), [blank focused prompt](kiro-cell-transfer-20261115/browser-before-commit.jpeg), [unsigned trace download](kiro-cell-transfer-20261115/browser-world-cell-trace.json).

From `vintage-workbench-ui`:

```sh
node --wasm-num-compilation-tasks=0 --no-wasm-tier-up --test --test-concurrency=1 tests/test_cell_transfer.mjs tests/test_cell_transfer_view.mjs tests/test_cell_transfer_native.mjs
```

## Limits and 3D blocker

The browser acceptance used a loopback server and the fallback workbench, not the protected hosted preview. Simular Chrome reported disabled WebGL/OpenGL/Vulkan and no GPU device; the app failed WebGL context creation with `BindToCurrentSequence failed` before scene creation. The exact hosted URL also reached Vercel sign-in there. No security/GPU flags, authentication protection or billing settings were changed. A WebGL-capable authenticated browser is still needed for hosted 3D acceptance.

The contrast rule itself offers an inference clue, and existing map, route and source remain inspectable. No screen-reader audit, physical-console test, learner study or competition score is established. No new route is generated. The local trace download is unsigned historical data, not importable verified proof. Account usage and session-bearing receipts remain private; source prompts, original responses and capability evidence are retained. No paid action, public release, video or submission occurred for this package.
