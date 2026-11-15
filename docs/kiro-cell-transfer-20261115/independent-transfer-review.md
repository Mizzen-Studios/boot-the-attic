# Guided next practice: independent review

2026-11-15 UTC. No blocking defect found in the integrated candidate. The pure helper is byte-for-byte unchanged from Kiro's `native-builder/proposal-0.mjs`.

## Results

- **83 new tests pass:** 52 core adversarial/model-selection tests, 30 fake-DOM lifecycle/privacy tests, and one real-native scenario containing two separate fresh native traces. No failures or skips.
- **346 combined tests pass:** the new suite plus existing prediction and cell-trace core/view/client/result/native/Worker-integration regressions. No failures or skips; 22.83 seconds.
- New test files and both affected production modules pass syntax checks. No production or existing test files were edited by this reviewer.

Evidence: `independent-transfer-tests.log`, `independent-transfer-combined.log`, and `independent-transfer-sha256.txt`. `independent-original-core-tests.log` records the initial 52-test run against the original proposal before integration; only import paths were redirected in temporary review copies to use the exact available dependencies.

## Concrete review findings and disposition

1. The original prose suggests counting successful predictions and then claiming two cells were checked. Retrying one cell would make that claim false. Integration omits the counter and score-like copy entirely.
2. The suggested next-button handler did not bind its callback to the result that created it. The integrated handler now guards `result === trace`, the selected cell, open/mode/current/busy/pending state and disabled status. Detached older callbacks pass inertness tests.
3. The original prose says cell 157 follows an observed value of 2, but the actual ranking excludes equal-valued uncollected signals. The helper correctly selects exit 174. Tests pin the sequence 37 → 147 → 174.
4. History is now recorded only after successful rendering. Failed render, cancelled execution and stale completion do not exclude a question. Ordinary successful traces do exclude their cell. Closing resets this panel's history.
5. Strict contrast-only semantics were confirmed: `null` means no contrasting untraced cell remains, not necessarily that every cell was traced. The integrated UI says this accurately, preserves current measured output, disables repeated next clicks and allows manual selection. Helper exceptions also preserve the measured result.

No pure-helper correctness defect was reproduced. It rejects malformed records/arrays, accessors without invoking them, out-of-range/negative-zero values, invalid worlds, invalid routes and duplicate/missing seen-cell identities. A separately implemented movement oracle agrees across bounded routes and exclusion patterns. Inputs remain unchanged; the frozen return contains only `cellIndex` and `step`.

## Fresh native evidence

Actual bundled ca65/ld65 WASM and production JSNES measure collected cell 37 as `[2,2,2,2,0]` across boot and four attempts. The helper selects cell 147 at attempt 4 without compiling or returning an answer. A separate fresh compile/core then measures cell 147 as `[2,2,2,2,2]`. Correct and incorrect guesses use that validated observed byte. Both native cores are disposed; the four prior-proof identities are retained. Corrupting the selected native snapshot causes validation to fail before feedback.

## Privacy and usefulness limits

Selecting the next question clears previous result/export content, focuses a blank guess and requires explicit recommit. Its full fake DOM, including hidden descendants, attributes, ARIA, dataset and values, is identical to manually selecting the same cell apart from explanatory status. This checks integration state and intended focus, not real-browser rendering, keyboard operation or assistive-technology behavior.

The helper uses the editor model only to choose a question. It does not authenticate imported records or supply native feedback. Comparing a prior observed byte from an earlier checkpoint with a new final-step question is well-defined; it must not be described as a same-checkpoint comparison.

This is a compact guided next practice step over already-available manual cell prediction. It reduces the effort of choosing a useful different example. It does not establish learning transfer, greater difficulty or educational effectiveness. The known contrast rule can rule out one value by inference, and the map/source/manual tracing remain available. The exercise is not a secret-answer assessment, and “untraced” is limited to this open panel's history.

Source comparison with the reviewed prediction candidate shows only the new helper and trace-view integration among materialized production sources. Existing native/compiler/result machinery is unchanged. Combined local tests are not clean-checkout CI, hosted acceptance, physical-hardware evidence or a full visual review.
