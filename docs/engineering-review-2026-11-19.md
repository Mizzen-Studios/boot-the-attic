# Runtime terminal-release review — 2026-11-19

Base: f686817d9082d67e160c67408bb14f66b859242b.

## Latent terminal-ownership mismatch and bounded fix

Room abandoned adapters with reusable stop(). The current Room UI does not call enableSpeaker or expose a PC-speaker control, so a user-reachable Room audio leak or exhaustion was not substantiated. Only the standalone browser-dos-page currently enables the speaker, and that page retains its adapter for reuse. The counter regression explicitly supplied Room with an API-enabled DOS adapter; in that setup reusable stop reset output but retained its AudioContext and oscillator. The baseline recorded zero context-close calls where terminal ownership required one. This confirms a latent owner/adapter-contract mismatch, not a measured production Room leak. The earlier report overstated its present UI impact; this paragraph corrects that classification.

New strict releaseRuntime selects and awaits dispose() where supplied, otherwise stop(), preserving the method receiver. It never invokes both paths or silently retries disposal failures. Room applies it at ordinary stop/replacement, stale-start completion and unadopted C64 restore-candidate cleanup. All six non-DOS adapters already alias dispose to stop. DOS stop-reuse behavior remains unchanged. Writable-media confirmation precedes release as before; failed-start disk-retention policy was not changed.

## Verification and test-harness correction

- 164 deterministic room cases pass, including repeated Stop/replacement/switch audio ownership, pending-start supersession and existing writable-ATR cancellation guards.
- Four helper tests cover awaiting teardown, receiver binding, stop fallback, disposal error propagation, actual DOS reusable speaker ownership and idempotent terminal release.
- Strict TypeScript5.8.3 helper/positive consumer passes; three invalid contracts are rejected. Aggregate inventory includes the fourth strict suite exactly once; it passes through offline.run_suite with unchanged compiler identity.
- Existing DOS adapter suite:59 checks plus assertions pass. Seven already-local prerequisites (all below3MB) were SHA256-matched against exact-main MANIFEST before reuse; no transfer was attempted. These are fake Worker protocol tests, not native v86/browser execution.
- Security reviewer and root independently verified the helper/contracts. Root independently reran final164room cases. Security/root also verified six GameBoy tests with genuine pinned binjgb WASM and original GhostGarden RGBA at the review base; see the separate coverage map.

Root observed an existing NES mapper test fail after ten fixed event-loop flushes, before runtime release. A controlled deferred real SHA256 digest reproduced that assumption: validation remained pending, then unchanged product code completed after digest resolution. Mapper tests now use the existing bounded wait for imported identity and running status, with the deferred-digest case retained. No production import logic changed. Original failure and diagnostic evidence remain retained; this was a test timing defect, not a product import failure.

## Provenance and limits

One genuine native Kiro static review confirmed the lifecycle mismatch. Kiro wrote no implementation and ran no runtime tests. Its speculative double-teardown sketch was not adopted; independent adapter-contract inspection supported one terminal operation. Evidence: /workspace/shared/kiro-lifecycle-review-20261119/ASSESSMENT.md.

This is resource-counter evidence, not browser heap measurement or hardware-audio acceptance. The reconciled original-brief coverage is docs/engineering-coverage-2026-11-19.md. Complete exact-current checkout/aggregate, full WebGL and physical-mobile gates remain unchanged and were not reprobed. Denied63MB transfer untouched. No submission or billing change.

Local evidence: /workspace/shared/runtime-release-20261119/{baseline-room.log,delayed-digest-repro.log,room-tests.log,release-tests.log,strict-types.log,strict-inventory.json,strict-results/,dos-tests.log,local-dos-fixture-receipt.json}. Root verified the protected205ee24c preview in the actual browser: DOS Build Run → Stop Idle → rebuild Run → Stop Idle passed, with KEYPROOF.ASM unchanged and no save/import/export. Room has no speaker-enable control, so this smoke does not assert audible audio or AudioContext closure. Browser evidence: /workspace/shared/lifecycle-import-review-20261119/BROWSER-VERIFICATION.md. The docs-only impact correction leaves deployed runtime205ee24c unchanged.
