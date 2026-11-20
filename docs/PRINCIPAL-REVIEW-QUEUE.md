# Second Life principal review queue

Base 4b5483b; first integrated slice 976dc0b. Not an acceptance or release checklist.

| Area | State | Next gate |
|---|---|---|
| Compiler transport and replay clients | Two findings reproduced and patched; 44 focused/adjacent passing | Check remaining cleanup parity and result contracts; avoid combining protocols blindly |
| IDE window manager and responsive logic | Kiro review received; Escape rollback implemented and both axis regressions pass locally | Verify in the real scene and run broader IDE tests |
| DOS/Atari storage and C64 media | Kiro hypotheses received | Validate fail-closed behavior and measure copy cost before changing integrity/conflict contracts |
| Kiro browser integration | Proposal-format finding checked: downstream replaceActiveSource validates; no duplicate guard added | Review request cancellation in callers and independently audit optional bridge |
| Room rendering, input and surfaces | Broad Kiro lane got a summary, not full source; targeted surface review delegated | Keep scene correctness separate from perf, measure real WebGL and phone, then address hotspots |
| Learning and project state | Workspace lesson now rejects incomplete build evidence without throwing; regression passes | Check reload, persistence, and other lesson variants |
| Emulators and build/toolchain wrappers | Open beyond earlier seven-machine smoke | Per-family functional and resource ownership matrix, inspect hand-written code only |
| Game library and proof UI | Copy reports success after commit even if a view callback throws; regression passes | Assess reset/re-entry, data integrity and name deduplication |
| Repository build, CI and verification | Local Python unittest discovery cannot pass with zero cases; offline runner now writes terminal failure or interruption reports | Exact clean checkout aggregate, stricter independent inventory for Node tests, and full type checks |
| Release tooling and private plan service | Open beyond preview baseline | Review supported deployment inputs, identity/permissions and failure behavior without enabling hosted changes |

Completion requires recording concrete evidence and disposition per area; verified corrections reach main, and environmental or nonblocking deferred items are explicit. Do not infer no findings from an agent that did not receive source.

## Follow-up verification

- Library copy and ZX Spectrum audio fixes were independently reproduced before remediation and are in `e2c2d59`. The new private preview serves that exact browser-only runtime. There was no judge submission or production promotion.
- Kiro's suggestion to accept pointer-generated clicks in `createNativeClickGuard` was rejected: native controls already process pointer down, up, and cancellation separately, and accepting the generated click would duplicate input. Release-error cleanup needs a test with the actual controller contract before adjustment.
- Local Firefox/WebGL exercised the exact candidate runtime, with a projection observer for framing. Real-phone touch and the hosted interactive run remain unverified. The optional private plan service is not enabled in the preview.

- Test-runner follow-up: Kiro identified false passes under zero-case unittest discovery and stale status after interruption. Three new regressions passed, including real empty and nonempty discovery, plus 32 existing selected runner tests. The standalone assertion scripts and the full product suite were not reclassified or rerun for this CI-only change.

- Kiro camera review separated the play view's screen-plus-controls geometry from the screen-only readability contract. The scene gate passed with preserved raycast, bounds and homography checks. Firefox covered all seven machines at three sizes. See [console framing](CONSOLE-FRAMING-20261120.md).
- Kiro browser storage review flagged no-op saves advancing the revision. Two storage handles reproduced the false invalidation. Identical saves now keep the revision and skip the record write. Real edits still invalidate the stale token, and explicit recovery decisions are still persisted. All 29 storage tests passed. No IndexedDB schema change.
