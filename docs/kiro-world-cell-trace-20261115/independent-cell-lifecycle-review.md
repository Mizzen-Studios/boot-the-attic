# Independent cell-trace result, client and lifecycle review

Outcome: 148/148 Node test-runner entries passed, no failures, skips, cancellations or todos. This includes 106 new focused tests and 42 existing neighboring regression entries. The existing room integration entry also printed 157 internal PASS checks; those are not counted as 157 extra Node tests. Final combined run: 14.999 seconds. No production source or pre-existing test was edited by this reviewer. No reproducible production defect was found within this review's scope.

## Added tests

- `workbench/tests/test_world_cell_trace_result.mjs`: exact request/result shapes, immutable request capture, accessor/nonenumerable/symbol/prototype rejection, typed-array subtype/detachment rejection, UTF-8 metadata limit, bounded frames, full-payload copying before asynchronous hashing, shared ArrayBuffer and SharedArrayBuffer subview copying, and cancellation during validation. A real bundled ca65/ld65 and JSNES fixture provides the successful result. Shared-memory tests prove synchronous defensive copying and later mutation isolation, not arbitrary concurrent-writer atomicity or independent authenticity.
- `workbench/tests/test_world_cell_trace_client.mjs`: immutable request identity, no prior-proof buffer transfer, eligibility, malformed result/progress/error messages, construction/posting failure, callback failure, timeout, pre-abort, active abort, validation-time abort, duplicate/late events, and bounded error text. These use an explicit fake Worker transport and real successful result data.
- `workbench/tests/test_world_cell_trace_view.mjs`: explicit opt-in, no disclosure-open work, one-based selection bounds, correct index arithmetic, accessible names/status, single-flight behavior, truthful source/cartridge/RAM wording, signal collection explanation, exact JSON export, stale/detached callback suppression, cancel focus, close/edit/current/busy/dispose/retry lifecycle, and parent matched-proof/reverification/revision wiring. These are explicit fake DOM/summary tests, not rendering or real-browser keyboard acceptance.
- `workbench/tests/test_world_cell_trace_worker_integration.mjs`: unchanged production Worker through the existing file-only Node worker host, using actual bundled compilers and production JSNES. Verifies real structured cloning, transfer/detachment, unique copied snapshot buffers, one-request-only behavior, missing/corrupt assets, invalid/stale requests, actual client success, and actual worker termination on cancellation.

## Measured transport result

The real Worker fixture selected signal cell 18. Observations were `(frame 60, RAM $02)`, `(frame 68, RAM $00)`, and `(frame 76, RAM $00)`. Outgoing transfers were exactly 40,976 cartridge bytes, 245,760 RGBA frame bytes and three independent 192-byte RAM buffers. The Worker-side buffers all had length zero after transfer. The original verified proof buffers on the main side remained intact. Only local ca65.wasm and ld65.wasm assets were fetched through the file-only shim.

## Reproduction

From `workbench`:

```sh
node --wasm-num-compilation-tasks=0 --no-wasm-tier-up --test --test-concurrency=1 \
  tests/test_world_cell_trace_result.mjs \
  tests/test_world_cell_trace_client.mjs \
  tests/test_world_cell_trace_view.mjs \
  tests/test_world_cell_trace_worker_integration.mjs \
  tests/test_world_native_proof_view.mjs \
  tests/test_world_native_proof_client.mjs \
  tests/test_world_native_playback_view.mjs \
  tests/test_world_repair_dom.mjs \
  tests/test_room_ui.cjs
```

Evidence: `independent-cell-lifecycle-tests-final.log` and `independent-cell-lifecycle-sha256.txt` in the candidate root. The hash manifest identifies the production sources and new tests used in this run.

## Limits

The trust boundary remains a newly created local Worker and pinned local compiler/runtime, not an arbitrary JSON file. Node Worker transport is real, but HTTP loading, browser CSP, real DOM/CSS layout, mobile, assistive-technology behavior, actual browser downloads, deployment, and physical hardware were not accepted by these tests. The repository-wide aggregate was not run. This review complements, rather than repeats or replaces, the separate full parser/native-linkage review.
