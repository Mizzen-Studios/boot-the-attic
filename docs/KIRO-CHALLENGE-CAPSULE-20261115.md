# Challenge capsule: Kiro development and verification

## New capability

World Foundry can now save and reopen an original map, player drawing and exact recorded route. A file opens into review. Explicit **Replace map, drawing and route** restores editable state while keeping source and the live game unchanged. Imported data never carries native verification; the learner must explicitly compile and replay the restored route again.

This makes a challenge reusable across reloads and suitable for handing to another learner without trusting an unsigned historical proof. It is local file interchange, not an online sharing service.

## Genuine Kiro contribution

Kiro CLI 3.1.0 ran on the owner's Simular computer. Four successful isolated sessions were used: two independent baseline reviewers, one implementation contributor and one independent postimplementation reviewer. Each was given a frozen evidence packet; no session had tools or external-action permission. These are separately launched Kiro sessions, **not** claimed native Kiro subagent-tool calls. Original responses and unsigned execution records are retained in `kiro-capsule-evidence-20261115/`.

The implementation session generated the original `world-challenge.mjs` and `world-challenge-view.mjs` modules plus integration advice. Engineering then inspected and amended them, integrated the real controllers, and independently tested behavior. Corrections included nested enumerable schema enforcement, stale-read success/error protection, explicit focus recovery, honest separate undo scope, a map-inclusive replace label, and applied-state postconditions. No Kiro-authorship claim is made for the independent tests, CSS, controller integration or final specification records.

Two initial reviewer attempts and a diagnostic stopped before a model prompt because CLI authentication was required. They are recorded as failures, not counted as Kiro reviews. Authentication was completed through the approved Google flow. No credentials or login URLs are included in the repository evidence.

## Honest judging

Baseline Kiro reviewer A: Impact 5.5, Implementation 6, Design 6, Innovation 6. Reviewer B: 6, 6, 6, 7. Both offered provisional Presentation 4 with low confidence because no video was supplied; this is **not a measured video score**. They saw a limited source packet and screenshot, not a complete live evaluation.

The later reviewer rated this **bounded feature readiness 7/10**, not the entire project. It confirmed the data/proof trust boundary and requested the label/postcondition improvements now implemented. It lacked some caller source; its concern about arbitrary proof input was checked against the actual production Worker→proof-view→guarded playback path. The capsule does not add a proof import. No fresh whole-project score or official winning probability is claimed.

## Verification

- 59 independent data/DOM/actual-controller-double tests passed: 25 core, 26 view, 8 room integration. These test bounded hostile data, delayed success/error races, repeated replacement, focus, sprite/route edits, source/live-runtime preservation, separate undo, and invalidation of old proof even for identical state.
- Four real-native tests passed with actual pinned ca65/ld65 WASM and bundled production JSNES. A six-attempt route checks a locked exit, detour, signal collection and victory. Save→parse→fresh compile/replay reproduces all four identities. Changed art changes identities; a matched partial route is not a win; forged proof fields never compile.
- Existing 157-case deterministic room baseline passed with new module bindings.
- Final scoped regression on the reconstructed native runtime passed 152/152, zero skips: capsule suites, native tests, prior world/playtest suites, guarded native playback and embedded Library. This is not a full repository gate.
- Real Chrome at 1280×800 on Linux, using the no-WebGL fallback: a 673-byte challenge with right/right/up/up was downloaded. Staging left editor and prior native proof intact. Explicit restore cleared old proof. Fresh production Worker compile/replay matched all five checkpoints. Reloading the page and reopening the same file reproduced the route and exact native identities. GARDEN.ASM remained unchanged and Idle.

Fresh replay identities for the browser route:
- Input: `2b2eda3d0c0b873dce7ee8729caebf1b21eca237c77e5d31447c86eb2b93551e`
- Source: `326c58ee56a7c9f948efd8ecfcdfc2456e7524d8177ee9533efe8075d7193466`
- Cartridge: `6ab528742b52507d1fd004dc515a1144427f34b553fde599c191d0d055022733`
- Native frame: `546e7965475880bf7b6f1342fa7ec0b43c772db590cb44d34bc83e551dd883a3`

Browser acceptance preceded the final label/postcondition refinements; final revised modules were separately tested in the controller and native suites. The browser verification-receipt download encountered Chrome's multiple-download permission prompt. It was dismissed, not granted; the receipt file was not downloaded. The challenge file itself was downloaded successfully, and full proof identities were read from the visible UI. No download success is inferred merely from a button click.

## Runtime provenance and limits

The runtime was reconstructed locally from 634 existing files whose Git blob IDs matched baseline `fdfc7c1ef48964ebef04c3ce21d0cd33f803261d`, plus 114 current source paths verified against the same tree, then overlaid with reviewed feature changes. This is not a complete Git checkout or clean release build. All compilation used the bundled pinned assets; no denied archive operation was retried.

The feature is based on fdfc7c1 and is intended to integrate on top of the unrelated test-only main commit `70d7f7d4db99b8933b27a615e5d499a142c538ec`. No production preview, public release, submission or physical-console result is implied. A broader scoped run initially passed 149/150 with an existing intermittent embedded-Library readiness assertion. Its test helper assumed a fixed event-loop flush settled WebCrypto verification. A separate test-only repair now waits for bounded actual readiness/error/closure. A deliberately held real digest reproduced the old failure; the repaired test and wrong-hash rejection passed. Final scoped regression passed 152/152. Earlier failed output is retained rather than omitted. Early attempts also exposed missing test-fixture dependencies before they were copied into the reconstructed runtime.

## Free-plan accounting

Authenticated Kiro portal showed Free, $0/month, 50/50 monthly credits used and promotional credits rising from 17.08 to 23.27 of 4,000 across this work (3,976.73 remaining, 47 days). Usage is an estimate and can lag; no per-request exact cost is inferred. Simular showed free plan, 4,665 credits at the recorded check versus 4,717 initially. No billing settings, upgrades or paid overages were enabled.

## Reproduce

From `vintage-workbench-ui`, run the three `test_world_challenge` data/view/room suites with Node's test runner. Run `tests/test_world_challenge_native.mjs` with actual native assets present; it fails rather than skipping absent assets. This host used `--wasm-num-compilation-tasks=0 --no-wasm-tier-up --test --test-concurrency=1` for reproducible resource use.

For browser acceptance, serve the normal app, open Create → Playable signal quest, record a route, save the challenge, reload, reopen the file, review and explicitly replace, then press Verify route on NES. The restored capsule should never display a native match before this new verification completes.
