# Engineering acceptance checkpoint — 2026-11-19

Review base: f686817d9082d67e160c67408bb14f66b859242b. This checkpoint reconciles the original modularity, duplication, performance, security, separation-of-concerns, strict-typing, test-coverage and IDE-window brief. It supersedes stale “pending” and “deferred” statements in earlier chronological reports; it is not whole-project certification.

## Original brief and coverage

| Requirement | Integrated evidence before this pass | Remaining actionable code/test work |
| --- | --- | --- |
| Modularity and separation of concerns | Shared compiler runner, proof-worker ownership, document storage, snapshot history, private Kiro transport and pure window geometry/ranking seams. Feature-specific validation remains with its feature. | Room orchestration and Kiro/UI controllers are still substantial; identify a concrete ownership/duplication failure before another extraction. Rich proof-result validators and remaining emulator contracts merit bounded strict checking. |
| Duplicate-code reduction | Shared progress parser in f686817d; snapshot history and Kiro transport; common pane geometry/controls. | Audit remaining adapter lifecycle/error handling for semantic duplication; do not merge deliberately different hardware/media rules merely because code looks alike. |
| Performance and resource lifecycle | Disabled syntax avoids unnecessary work; unchanged search avoids rescanning; frame status/layout work bounded; scene cleanup attempts every independent release and deduplicates geometry. | This pass samples room/emulator ownership. Browser-scale editor/catalog profiling and repeated adapter/resource stress remain useful test work; no unmeasured speedup claimed. |
| Defensive security and recovery | Static/private-server path boundary, same-origin redirect-rejecting Kiro transport, cc65 verified-byte ownership, bounded selected media parsers, project CAS and recovery. | Project/media error-recovery and adapter inputs remain sampled. Broader malformed-format/property tests and dependency/provenance review are not complete. No exploit or vulnerability-free claim. |
| Strict types without any or suppressions | Strict checked helper seams: snapshot history, window geometry/rank and generic proof transport/parser; positive/negative consumer contracts included in aggregate inventory. Existing compiler/replay contracts retained. | Whole application and complete rich proof validators/DOM controllers are not strict-checked. Expand from meaningful boundaries; current helpers do not certify their untyped callers. |
| Test coverage and reproducibility | Focused regressions, baseline failures, compiler/replay fixtures, room doubles, selected actual-browser checks; strict suites now included in aggregate planning. | Missing targeted stress/recovery/property tests can be developed in permitted partial fixtures. Complete current checkout/aggregate evidence remains a separate environment gate. No coverage percentage or complete suite pass claimed. |
| Consistent IDE windows/full manager | Shared dock resizing; floating/movable/resizable panes; simultaneous support windows; bounded MRU; layout persistence; numeric pointer alternatives; compact suspension and accessible controls. | No newly confirmed window defect in this pass. Exhaustive keyboard/screen-reader/touch/orientation and transformed-scene interactions remain acceptance work. “Full window manager” is bounded to implemented IDE pane behavior, not every desktop-window feature. |

## Reconciled historical findings

- Window MRU among3+ panes, anchored right/bottom resizing, Adjust-trigger Escape and modified arrows were fixed in7694aa06. The old coverage map's “deferred” entries are closed, not remaining code defects. Layout read batching has structural tests, not measured timing.
- Library→Kiro focus handoff was incomplete in761c4280, corrected in49164332 and passed actual desktop reopen checks at460→800→460. The intermediate failure is retained.
- Cross-tab save conflict/recovery passed actual two-tab browser checks on7694aa06. No lost-write defect was substantiated in that bounded review. This is prior-build evidence, not a current rerun.
- f686817d passed105 proof/client/native tests,162 room cases and strict positive/five negative contracts. Its protected browser passed one native NES route proof and one cell trace while leaving source unchanged. Earlier “pending browser” text is resolved for those exact flows, not for all emulators or cancellation journeys.
- Scene cleanup, server/media/parser, editor and Kiro transport results remain attributed to their original reports/commits; they are not silently counted as newly rerun here.

## Environment-dependent acceptance (unchanged; not reprobed)

1. Complete exact-current clean checkout and aggregate run: no configured authenticated normal Git checkout route was available in either existing environment in the preceding pass. Partial fixtures and hashes without file bytes are insufficient. Denied63MB transfer remains untouched.
2. Current full WebGL scene: existing cloud app reported unavailable; no approved newly available GPU/renderer route established. No security-setting changes or historical SwiftShader pass substitution.
3. Physical mobile/touch/orientation and assistive-technology acceptance: desktop/emulated-width evidence does not cover real hardware.
4. Full deployed-file byte inventory: Vercel listing is partial. Retained full source-reference manifest and matching listed/changed files do not verify omitted bytes.

No confirmed release-blocking product defect is asserted merely from these verification gaps. They block a claim of complete release acceptance. Current-pass findings and exact new tests are recorded separately before publication.

## Current-pass import validation evidence

Exactf686817d Game Boy adapter review found no confirmed defect. Six tests passed, including real pinned binjgb WASM execution producing RGBA from the original compiler-produced GhostGarden ROM. The ROM and JS/WASM bytes already existed locally and match exact-main Git blob hashes; no transfer was attempted. Root independently reran all six. Header/size/checksum, async cancellation, unsupported cartridge cleanup, newest-start ownership and frame-gap/event bounds are covered. Broad mapper/controller acceptance, native allocation/fuzzing and a main-thread native-call watchdog remain actionable test/architecture gaps; no hang was reproduced. Evidence: /workspace/shared/import-validation-20261119/REVIEW.md and SOURCE-RECEIPT.json.

## Current-pass latent lifecycle ownership gap and remediation

At basef686817d, room discarded DOS adapters with reusable stop(). Current Room UI has no PC-speaker enable control or enableSpeaker call; only the standalone DOS page enables it and retains its adapter for reuse. Therefore no currently reachable Room audio leak or exhaustion was substantiated. The regression explicitly injects an API-enabled DOS adapter into room ownership; in that setup stop retains the speaker context/oscillator after the owner discards the adapter, and the baseline observed0close calls where terminal ownership required1. This is a latent ownership-contract gap; the initial review overstated its present UI impact. New strictly typed releaseRuntime selects terminal dispose() where supplied, otherwise awaits stop(), preserving receiver and propagating errors without a second teardown. Room uses it at ordinary terminal stop/replacement, stale-start completion and unadopted C64restore candidate cleanup. All six non-DOS adapters expose dispose as their stop alias; DOSdispose additionally releases speaker resources. ReusableDOSstop itself is unchanged.

The actual DOS adapter and speaker are exercised with AudioContext counters; these establish resourceownership/release, not measured browserheap exhaustion or hardwareaudio acceptance. Source/disk discard guards remain before release. No lostwrite or broader startupfailure policy change is claimed. Candidate-specific final counts and publication SHA are in the release report; originalf686 baseline remains explicit.

One genuine native Kiro static review confirmed the owner/reusable-method mismatch, with exact source/excerpt identities and zero permission approvals. Kiro did not write the patch or execute tests. Its speculative stop-then-finallydispose sketch was not adopted; independent adapter-contract review established the appropriate single terminal operation. Evidence: /workspace/shared/kiro-lifecycle-review-20261119/ASSESSMENT.md.

Final room verification: root reviewed controlled delayed-digest regression and bounded waits for imported result/runtime running, then independently reran all164room cases successfully. The old fixed10flush assumption fails with digest held; unchanged production import completes when released. This is a test timing defect, not a production import bug. Final source changes remain terminalrelease only; no data validation policy change.
