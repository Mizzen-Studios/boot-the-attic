# Independent capsule integration review

Reviewed the frozen 32-file feature package whose manifest SHA-256 is `1d09cfd7c5981d0a5956650281639a62ef2bc28c9e5bc7a234764e975c187f03`, integrating on main `19d9d43151b52a45b15414406b58a3839d830f96`. Every supplied file's size and SHA-256 matched. The two preceding test-only repairs remain intact.

The reviewer inspected strict capsule schema/size checks, local-only download/import, staged review, explicit replacement, stale success/error cancellation, controller postconditions, separate map/drawing undo, and native-proof invalidation. No network sender, proof import, automatic compilation or live-game/source replacement is introduced by this feature. Screenshots were visually reviewed and text artifacts screened for credential-bearing patterns before private repository upload.

Independent Node v24.22.1 results on the final candidate:

- 59 new core/view/controller-double cases pass.
- All 4 new actual-native compiler/JSNES cases pass: fresh roundtrip identity, changed drawing, incomplete non-winning route and forged-proof rejection.
- A broader World/Library run reports 203 tests in 12 suites, all passed with zero failures, skips or TODOs. It includes capsule core/view/room/native, world-foundry view, playtest core/view, native-playback core/view/room and embedded Library.
- A separate combined Room/Library/capsule run reports 102 tests passed, zero failures, skips or TODOs; its Room harness additionally reports 157 deterministic integration cases. Overlapping runs are not summed as unique tests.
- Commands use `--wasm-num-compilation-tasks=0 --no-wasm-tier-up --test --test-reporter=tap --test-concurrency=1`.

Existing native assets were copied only when their Git blob identities matched the remote base. Nine unchanged vendor source archives remain absent locally and are retained by their existing remote blob identities. This is not a full clean-checkout aggregate-gate pass. Historical failed runs and their narrower scope remain in the supplied evidence, unchanged.

Publication preserves the complete existing remote tree and only changes the frozen package, this review note and checkpoint manifest. Manifest metadata and unrelated hashes are preserved. The expected full-tree hash and a fresh main-head lease protect unrelated work. Hosted Actions remain disabled; absent checks are not a CI pass. Protected-preview publication and hosted-browser acceptance are separate steps and are not claimed by this record.
