# Coordinate-transfer implementation status

Kiro generated the original requirements, design, proof code and proof tests in one completed custom-agent request. The raw response is retained separately. These statuses describe the reviewed integration, not actions the text-only Kiro agent performed.

- Complete: three frozen targets, canonical source normalization, immutable build and goal capture, source/workspace/ROM digest verification, symbol/opcode checks, changed-byte allowlist and actual checksum validation.
- Complete: fresh bounded no-input binjgb replay, final hardware OAM readings, exact frame hashes and a union-of-two-boxes pixel translation check. No intermediate CPU/WRAM trace is claimed.
- Complete: real local WASM unit tests, independent mutation regressions, disposable worker/client lifecycle tests and room/controller UI integration tests. See the run report for exact counts and commands.
- Complete: optional Learning UI with target selection, manual edit/build handoff, cancellation, actual frame rendering and an explicit minimal receipt download. No source insertion, automatic source save, remote service call or saved lesson completion.
- Complete: static worker/module integration. This app serves native modules directly; the original draft's Vite/Rollup entry-list task was inapplicable.
- Complete within scope: independent engineering re-review and Chromium fallback acceptance of the exact source hashes, including the no-prediction journey, real measured frames, disk receipt and negative cases. Full responsive matrix and browser race/cancel timing remain unrun; see the acceptance summary.
- Not claimed: native built-in Spec agent task execution or command hooks, physical hardware testing, general arbitrary-source debugging, learner mastery, full repository aggregate gate, publication or submission.

Run from the repository root:

```sh
node --wasm-num-compilation-tasks=0 --no-wasm-tier-up --test --test-reporter=tap --test-concurrency=1 vintage-workbench-ui/tests/test_coordinate_transfer_proof.mjs vintage-workbench-ui/tests/test_coordinate_transfer_view.mjs vintage-workbench-ui/tests/test_coordinate_transfer_ui.cjs
```

Both pinned RGBDS and binjgb assets must be present. All new proof inputs and output remain local to the application; only the separate development request was sent to Kiro.
