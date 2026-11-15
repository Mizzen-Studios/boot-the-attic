# Prediction-before-reveal independent verification

Date: 2026-11-15 UTC

## Final result

The final combined run passed **263 of 263 tests**, with no failures, skips, cancellations or TODOs, in 22.21 seconds. The candidate was tested after the native review changes: prediction checkpoints begin at attempt 1, the visible map is starting-state context, pending execution focuses Cancel, completion preserves a user's later focus, and feedback includes a concise scope statement and observed-byte outcome.

Final evidence is `independent-tests-final.log`. Exact tested source/test SHA-256 identities are recorded in `independent-test-file-sha256.txt`. The focused view run is `independent-view-final.log`. Earlier logs are explicitly named as pre-review or transition runs and are not the final acceptance result.

## Added independent tests

Only these new test files were edited by this reviewer; no production source or existing tests were edited:

- `workbench/tests/test_cell_prediction.mjs`: 64 pure-boundary tests.
- `workbench/tests/test_cell_prediction_view.mjs`: 43 fake-DOM lifecycle, leakage and accessibility-contract tests.
- `workbench/tests/test_cell_prediction_native.mjs`: 7 actual bundled ca65/ld65 WASM and production JSNES tests.

All three new files also pass `node --check`. The remaining 149 tests are the existing cell-trace view, client, result, native and Worker-integration suites.

## Coverage and findings

- Immutable bounded commitments bind cell, checkpoint, guess, route length and all four prior-proof SHA-256 identities. Malformed records, accessors, sparse arrays, invalid bytes, negative zero, noncanonical UI values and oversize routes/checkpoint arrays fail closed. Accessors in inspected fields are rejected without invocation.
- The pure helper still supports checkpoint 0 for a validated trace. The exercise UI offers only attempts 1 through the route length and rejects programmatic step 0, since the starting map is visible context. Ordinary trace inspection still offers initial state after execution.
- Opening the disclosure, entering the exercise and choosing a guess run no compiler or replay. A valid explicit commit is required. Hidden ordinary-trace controls cannot bypass this gate.
- Starting the exercise removes earlier source/RAM results and invalidates old export/checkpoint handlers. Pre-commit checks inspect the entire fake DOM, including hidden descendants, attributes, ARIA, dataset, values and class names; no answer-derived trace output remains.
- Changed cell, checkpoint or guess, cancellation, closure, parent revision/reverification, busy state, explicit invalidation and disposal suppress stale progress, success and rejection. A newer run cannot be cleared by an older completion.
- Cancel is visible, enabled and focused while execution is pending. Success and failure restore Commit or Trace only while focus still belongs to Cancel. Moving focus to the disclosure summary is preserved. Cancellation and Return to tracing also restore the appropriate trigger.
- Matched/differed feedback and live status name the actual observed byte. A concise statement limits the check to one guess and one replay. There are no persistent scores or efficacy claims. A malformed display field cannot leave partial checked feedback or an export behind; retry runs again.
- Actual native tests compile freshly, inspect production JSNES RAM and validate the trace before evaluation. For the selected signal, readings are `[2, 2, 0, 0, 0]` across boot, a blocked attempt, collection, exit and a post-win attempt. ROM remains `$02`, while the committed collection checkpoint observes `$00`. Both matching and differing guesses are tested. Floor, wall, exit, first/last-cell bounds, changed identities and corrupted native snapshots are also covered.
- The independently reproduced negative-zero checkpoint issue is fixed and regression-tested. Defensive cleanup after display exceptions is also regression-tested.

## Reproduction

Run from `workbench`:

```sh
node --test tests/test_cell_prediction.mjs tests/test_cell_prediction_view.mjs tests/test_cell_prediction_native.mjs tests/test_world_cell_trace_view.mjs tests/test_world_cell_trace_client.mjs tests/test_world_cell_trace_result.mjs tests/test_world_cell_trace_native.mjs tests/test_world_cell_trace_worker_integration.mjs
```

## Limits

Fake-DOM tests establish labels, state transitions and intended focus targets, not rendered layout, actual keyboard activation or screen-reader behavior. Native tests use real local compiler/emulator code, and existing integration tests exercise production Worker code through the Node host. They do not establish hosted browser/CSP/Worker acceptance, actual downloads, physical NES behavior or educational effectiveness. Browser acceptance is a separate workstream. No network access, publication or external changes were performed by this reviewer.
