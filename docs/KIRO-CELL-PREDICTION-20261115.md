# Predict a RAM byte before revealing it

## What changed

Inside **Follow a map cell**, **Predict first** adds a short retryable exercise: select an attempt and guess the cell's RAM byte, then **Commit & check**. A fresh native trace reports whether that guess matched the actual replayed RAM. The generated source, linked ROM byte and measured RAM remain distinct and inspectable. It is not a skill score.

Base: `9047bd5c1a03695047b891639ada00646c62d6a7`, tree `0c59707d288a606186e5303207db5c67d75cddf3`.

Only the prediction core, trace view, two scoped CSS rules, four test files (three new, one harness import) change. Compiler, Worker, native-result validation and download schemas are unchanged. [Baseline identities](kiro-cell-prediction-20261115/baseline-identities.json) pin the three existing files.

## Try it

1. Open Create, choose **Playable signal quest**, then **Test map**.
2. On the default map, move right four times and **Verify route on NES**. This collects the first signal; it is an incomplete route, not a win.
3. Open **Follow a map cell**. The default selected signal is row 3, column 6 (index 37).
4. Choose **Predict first**, keep attempt 4, select Signal `$02`, then **Commit & check**. The guess differs: actual RAM is floor `$00`, while the source and ROM remain `$02`.
5. Choose Floor `$00`. Old output disappears. Explicitly commit again for a fresh matching observation. **Return to tracing** clears the exercise without running a trace.

The starting map is visible context, and only attempts 1–N are offered. Prior route/proof information can provide clues. This is practice, not a secret answer bank or anti-cheating mechanism.

## Actual browser evidence

Local Chrome on the authorized Simular box exercised the real production Worker/compiler/emulator at loopback port 8790. All [751 materialized runtime identities](kiro-cell-prediction-20261115/local-runtime-hashes.json) matched the tested candidate. The local 3D room backdrop was unavailable; the workbench fallback and native replay worked. This is not protected-hosted acceptance.

The first guess `$02` differed and the retry `$00` matched actual RAM `$00` after attempt 4, frame 92. Source token `$02` was at line 292, character 27. Linked ROM offset `$0255` held `$02`, CPU ROM address `$8245`; the live map cell was read at RAM `$0325`. Two signals remained and the exit was not reached.

Keyboard commit focused Cancel while pending, then returned to Commit after completion. Changing a guess removed old output before another commit. Return restored ordinary Trace focus, close/reopen cleared the exercise, and an actual pending Cancel suppressed the result. An unsaved Game Boy editor marker remained unchanged. [Observed UI record](kiro-cell-prediction-20261115/browser-acceptance.json), [pre-commit screenshot](kiro-cell-prediction-20261115/browser-before-commit.jpeg), [actual RAM screenshot](kiro-cell-prediction-20261115/browser-observed-ram.jpeg).

The [downloaded trace](kiro-cell-prediction-20261115/browser-world-cell-trace.json), SHA-256 `e5ac1b71d77e4e52c25f201a95f7c2327eff00bfcd38904567240ceb99eedb02`, contains measured state and identities, no guess or feedback. It is unsigned historical data, not importable verified proof.

## Verification

- **114 new tests:** 64 pure-boundary, 43 DOM/lifecycle/focus and 7 actual ca65/ld65 + production JSNES checks. All passed locally and again on Simular, no skips.
- **263 combined tests:** independent new tests plus adjacent trace client/result/view/native/Worker checks, all passed. [Independent report](kiro-cell-prediction-20261115/independent-test-report.md), [handoff](kiro-cell-prediction-20261115/final-independent-handoff.md), [log](kiro-cell-prediction-20261115/independent-tests-final.log).
- **1,047 Node test entries:** all 59 materialized `test_*.mjs` / `test_*.cjs` files, all passed without skips. The Room harness also reports its 157 internal deterministic cases. This is a materialized regression subset, not all repository tests or clean-checkout CI. [Log](kiro-cell-prediction-20261115/final-materialized-regression.log).
- [Simular rerun](kiro-cell-prediction-20261115/simular-prediction-tests.log) and [independent tested hashes](kiro-cell-prediction-20261115/independent-test-file-sha256.txt).

From `vintage-workbench-ui`:

```sh
node --wasm-num-compilation-tasks=0 --no-wasm-tier-up --test --test-concurrency=1 tests/test_cell_prediction.mjs tests/test_cell_prediction_view.mjs tests/test_cell_prediction_native.mjs
```

Tests cover strict bounds, accessors, sparse/extra fields, negative zero, frozen ownership and four-hash binding. DOM checks inspect hidden children/ARIA/dataset as well as visible text before commitment. Selection changes, close/cancel, stale success/rejection, retries, rendering failures and lost/moved focus cannot publish a stale answer. Native tests directly read RAM with the real local compiler/emulator; no model expectation is substituted for observed evidence.

## Actual Kiro contribution and review

Kiro CLI **3.1.0** first returned a pure-module proposal in one bounded tool-free development prompt. This session was not a native subagent. [Exact input](kiro-cell-prediction-20261115/kiro-generation-input.json), [original response](kiro-cell-prediction-20261115/kiro-generation-response.txt), [original module](kiro-cell-prediction-20261115/kiro-original-core.mjs).

A separate CLI V3 parent then invoked the native named child **second-life-prediction-reviewer** exactly once. Its actual tool events show `pending`, `in_progress` and `completed` for one `agent-subtask`, not a relabeled independent session. The parent exposed only `subagent/second-life-prediction-reviewer`; file, shell, web, MCP and unrelated capabilities were denied. The child had no tools and reviewed source embedded in its prompt. No permissions were approved during execution. [Parent configuration](kiro-cell-prediction-20261115/kiro-parent-agent.json), [child configuration and exact source](kiro-cell-prediction-20261115/kiro-child-agent.json), [native events](kiro-cell-prediction-20261115/kiro-native-subagent-events.jsonl), [original child review](kiro-cell-prediction-20261115/kiro-child-review-original.md), [provenance summary](kiro-cell-prediction-20261115/kiro-provenance-summary.json). This follows the [official Kiro subagent model](https://kiro.dev/docs/custom-agents/subagents/).

The Kiro review led to excluding the trivial initial-state question, labeling the map as starting-state context, explicit pending focus and conditional focus restoration, clearer retry wording, and a displayed scope limit. Independent review additionally reproduced a negative-zero checkpoint-validation gap and verified the fix; it also protected against partial output after rendering failure. The native child did not identify that negative-zero issue, and neither Kiro session ran tests or performed integration. Original responses are preserved, including rejected hypotheses. Final tests ran after the integration changes.

The child’s suggested linkage-spread issue was not supported by the actual bounded linkage parser. A live-proof mutation fails closed under the identity/lifecycle checks, not as a wrong native answer. Its native/model discrepancy concern is a scope distinction: existing validation must pass before a guess is evaluated; **differed** means the guess differed, not that the native core disagreed with the model.

Account/usage snapshots and session-bearing receipts are excluded from this publication. Their original hashes are retained in the provenance summary. No paid plan or billing change was made. Runtime use remains local and account-free; the feature sends no model request and stores no prediction history.

## Limits and remaining acceptance

No physical-console test, screen-reader audit, controlled learner study, competitive score, or educational-effectiveness claim. The pure prediction helper is not an authenticity verifier and must not be fed imported JSON as proof. Prior map/route/frame data can reveal clues, and users may retry. Native matching checks one captured program and route.

Publication, protected deployment and independent hosted acceptance are separate steps. No public release, video, submission or external contact occurred for this package.
