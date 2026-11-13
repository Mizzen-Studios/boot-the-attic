# Coordinate-transfer integration, 13 November 2026

This private increment starts from commit
`eb5ba5821e21be8023e03000c757292beee9cb36`, tree
`5ebcce1e32d21e8404446b73174c84856537d88b`.

## What to try

Choose Game Boy, open Learning and expand **Can you reach a new coordinate?**
Build the original Ghost Garden, choose a target, work out both source values,
edit and build the attempt, then explicitly check its source, native bytes and
pixels. The transfer can establish its own original-build evidence without a
prediction from the guided lesson. It does not insert the answer.

The checker captures immutable build data, accepts only the canonical source with
the two supported coordinate constants changed, checks symbol/opcode locations,
restricts ROM differences and recomputes the checksum. Fresh bounded no-input
replays then verify final OAM coordinates, exact translated pixels and restoration
of the original background. The worker is disposable and does not control the
live game. Its downloaded receipt is a measurement, not editable source, a grade
or a saved lesson completion. No online service is called by this feature.

## Kiro contribution and review

The [development record](KIRO-COORDINATE-TRANSFER-RUN.md) preserves the literal
request, response, failed draft tests and reviewed results. Kiro generated the
initial requirements, design, tasks, proof module and native tests. Review
corrections, application wiring, the view/client/worker and extra regressions are
identified separately. Native built-in Spec-agent execution and command hooks
are not claimed.

Independent engineering re-review approved the corrected pixel restoration,
baseline lifecycle and specification boundaries. The final runtime/test files
were staged byte-for-byte from the reviewed 37-file deliverable; additional
integration work adds discovery links, these notes and original browser captures.
The near-cap KIRO-PROVENANCE index and existing 22KB preparation guard remain
unchanged. The full new development record is linked directly from the README
and judge guide.

## Verification

The combined 35-file Node run reports **472 passing tests**, with zero failures,
skips or TODOs. It includes the new real-WASM coordinate cases and existing
Learning, byte-proof/lens, first-creation, SNEK, import, persistence and Room
checks. The 165 development-tool tests pass normally and with optimization.
These focused suites are not a substitute for the full product/licence gate.

The [independent browser receipt](vintage-workbench-ui/artifacts/kiro-coordinate-transfer-20261113/browser-acceptance.json)
records the corrected no-prediction path, manual edit/build, measured before/after
frames and an actual downloaded receipt. Its source, cartridge and frame hashes
match the independent native proof. Wrong targets and unrelated edits reject;
changing the target/source or closing Learning clears stale success and disables
the old download. [Original captures](vintage-workbench-ui/artifacts/coordinate-transfer-browser-20261113/README.md)
show the successful measurement and rejected attempts.
All 727 locally available runtime files match the independently tested browser
copy; their complete SHA-256 inventory is retained beside the captures.

This browser pass covers the 1180×757 desktop fallback. The 820×417 compact pass
was partial, not a complete transfer journey. Portrait, browser cancellation/race
timing, physical devices and 3D are not claimed. Deterministic tests cover the
relevant cancellation and stale-result behavior. A cosmetic double period in
some negative feedback remains; it does not change the rejection result.

## Publication boundary

All 2,082 available baseline files matched the base Git identities before
staging. The 2,996 unavailable unchanged baseline paths, including nine vendor
source archives, remain represented by their existing Git references and recorded
manifest hashes. They are not deletions. The current manifest covers the complete
tree, but this is still a partial local checkout and the full aggregate is not
claimed to pass.

The intended destination is the existing login-protected preview, with unchanged
security-overlay files. Metadata identifies the actual published commit/tree
and distinguishes local browser evidence from subsequent hosted checks. No
production promotion, paid resource, billing/protection change or competition
submission is part of this increment.
