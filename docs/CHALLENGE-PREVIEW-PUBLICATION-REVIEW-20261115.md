# Independent staged-preview publication review

The publisher independently reviewed frozen package `ee77839c4a7163bf6ed6232e8a165a0524d9c2e20295adf16814b106b5bb6bfa` on remote main `1d4f85d4dbba1690d9c670306a338ee56f5d316d`. Its verified Git tree is `87bf9c3b6490c668fc352f5eaa7dace4a286bd92`. The original Kiro receipt's descriptive `baseTree` field is preserved as historical evidence and is not treated as a Git identity.

All 20 package file sizes and SHA-256s matched. The screenshot was visually inspected; textual artifacts were screened for credential-bearing patterns. Runtime review covered strict revalidation before rendering, deeply immutable derived state, bounded SVG geometry, no active/network/embed controls, safe text-only content, simulation/native-proof separation, physical removal of stale previews and narrowly scoped focus recovery. The Room harness changes only add namespace-aware element construction and the new module binding; no old assertions were removed.

Independent Node v24.22.1 verification on the final combined candidate:

- Syntax checks passed for the changed/new JavaScript files.
- 261 tests in 12 suites passed, with zero failures, cancellations, skips or TODOs. This includes all 99 capsule data/preview/view/controller-double cases, four real ca65/ld65 WASM and JSNES cases, adjacent World/playtest/native-playback/Library suites and dialog mutation contracts. The included Room harness separately reports its 157 deterministic integration cases. These overlapping counts are not summed as unique tests.
- The configured flags remained `--wasm-num-compilation-tasks=0 --no-wasm-tier-up --test --test-reporter=tap --test-concurrency=1`.

The original capsule feature, both test repairs and all unrelated remote files are retained. Complete candidate-tree hashing and a non-force expected-head update guard publication. The manifest preserves existing metadata and unrelated hashes, updating only the supplied package and this note.

This remains a partial hash-verified materialization, not a full clean-checkout aggregate-gate pass. Nine unchanged vendor source archives retain their existing remote identities. Hosted Actions remain inactive. Supplied local browser evidence is not hosted, physical-mobile, screen-reader, forced-colors or WebGL acceptance. The new protected-preview deployment and its hosted acceptance are separate steps, not a result claimed by this record.
