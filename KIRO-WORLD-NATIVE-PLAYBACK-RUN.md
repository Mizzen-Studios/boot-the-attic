# Genuine Kiro development: guarded NES playback

A genuine text-only Kiro CLI session produced the preparation helper, expanded native-proof view, and native/UI test drafts for explicit playback of the exact route-verified NES cartridge. The workbench runtime uses no model calls; Kiro was a development contributor.

## Retained authentic generation

- Source base: `e0b827a153e1216336e6e19d5c76afb0978991b6`, tree `61d2ce86f93c1274583b15faa45100f98bc941b3`.
- Prompt: 27,438 UTF-8 bytes; SHA-256 `c7ee0dc159fcf354aae01f87e2f4e756702fa15f54ed62fd35d0f37b6c60a5ed`.
- Exact response: 68,088 bytes; SHA-256 `d39f37973f24f18208a6e15882c30c261a03903cd70e11b8af849bf862a5e494`.
- One request attempted and completed, `end_turn`, zero tool/permission events, cleanup confirmed. Completed 2026-11-13 at 12:53:49 UTC.
- The retained `packet.json`, runner, original response, extracted-file identities and redacted receipt live in `vintage-workbench-ui/artifacts/kiro-world-native-playback-authorship/`.

## Scope and independent corrections

Kiro authored the initial `world-native-playback.mjs`, expanded `world-native-proof-view.mjs`, and two test files. Separate engineering work added the room runtime bridge, callback plumbing, compact CSS and room integration tests.

The original draft was not accepted blindly. Its native tests failed before running the intended compiler, and a fake UI test waited for an unresolved callback. The initial run was interrupted rather than reported as passing. The original output and original test log are preserved unchanged.

Review corrected substantive defects: a mismatch could incorrectly pass the preparation boundary; live identity used fields absent from the actual proof; launch outcomes were ignored; verification/navigation/choose guards were incomplete; copying input arrays could invoke accessors; the fixture used unsupported world fields and omitted the real compiler callback. The native incomplete-route test now actually compiles an incomplete route. The exact correction patch is retained.

Regression tests also exercise real corrupted native observations, accessor rejection, capture-before-await, exact cartridge reuse through a fresh production NES core, normal dirty-source switching, old-runtime replacement cancellation, failed-start rollback, and late aborts. Fake DOM/runtime tests are labelled separately from genuine compiler/core execution. Browser and hosted acceptance are separate release gates, not inferred from Node results.

## Resources and isolation

The existing text-only CLI agent remained tools-disabled with empty resources/hooks/MCP/powers and no repository mount. Namespace isolation and hidden host-home checks were verified. No model gateway, usage API, account/security or billing configuration was changed.

The observed plan remained Kiro Free with bonus display 17.08 / 4000 used and 49 days remaining. Simular reported its free plan and 4,819 credits before and after the shared lifecycle; accounting may lag. These observations are not a per-prompt cost guarantee. The box was hibernated at 12:56:08 UTC after all exact originals were copied off and hash-verified. Sanitized resource evidence is retained, without account screenshots or session identifiers.

No Google Drive, competition submission, new emulator, physical-console claim, or automatic source replacement was involved.

## Final review follow-up

Actual browser review found a lingering loading label after a cancelled startup. A narrowly owned status cleanup was added without changing runtime effects. The final affected44-file run passed472 tests with no failures/skips. Independent review also exposed a test-only race between abort and the validation callback; an explicit ready latch now synchronizes that scenario, and the corrected room plus external race suites pass14/14. Publication must still check the final integrated tree and preserve the browser report’s explicit input/device limitations.
