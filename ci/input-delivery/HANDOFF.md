# Delivery-aware native input handoff

Frozen selected delta against complete a8e7165a83f8728536b2c5f4392dd707f0a5a806, tree 6d2cc5527d6749a8b3fc77bbf1b9fe7c6d711cf6, 4,793 tracked paths. Nine changed paths, including three additions, no deletion. Original acceptance patch, v1/v2 browser harnesses, source and earlier failed reports are unchanged.

## Integrate and verify

1. Reconstruct the exact complete clean a8e7165a candidate with no remote, using the existing verified recovery chain and acceptance bundle. Do not stage omissions from any partial local checkout.
2. Run `python control/prepare_input_candidate.py candidate control` with this directory's files under control. The script verifies Git identity, strict fsck, clean state, complete path count, manifest, before-blob and SHA-256 identity, and exact patch/after hashes. It applies only these nine paths, regenerates MANIFEST in the complete checkout, commits deterministically, verifies no baseline path was removed, and emits INPUT_DELIVERY_CANDIDATE plus an incremental Git bundle.
3. Run the unchanged complete product gate on the resulting exact head. The two new test_native_tap*.mjs files must be included by ordinary discovery; do not replace that gate with local targeted counts.
4. Run both independent bounded browser modes even if either fails:
   - `node control/browser_council_followup_v3.mjs candidate`
   - `node control/browser_council_followup_v3.mjs candidate --fallback`
5. Verify the post-browser manifest and source identity. Preserve earlier and new failures. Any required failed scenario blocks publication. Root coordinates only protected preview publication after exact-source verification; no public release/submission or video.

## Review and local evidence

Patch SHA-256: d35f30dc5c3e3174db851e5b89e9d0bed33d8416a444fd3e900a357a3bec8ff8.
V3 SHA-256: 65b46585610cc965b02e07cf6c62d64b604fb2f62476de9ec5ebbfcf77cc4b5b.

REMEDIATION.md explains sampled native delivery versus DOS queued edges, ownership and the five-second unconfirmed-release cap. INDEPENDENT-REVIEW.md binds approval to final patch identity and retains both findings corrected before freeze. change-set.json contains exact before Git blobs and before/after SHA-256 values. selected-delta-verification.json records this coordinator's independent selected-path apply/hash checks. Local partial-source checks are not a complete gate or browser pass.

The prior exact a8e7165a already passed all 158 complete-gate suites and both v2 browser modes in runs 42906929722 and 42911809926 respectively. The original v1 browser failure remains a failure; its arbitrary 30-copy wait was replaced by a source-defined exact image plus separate continued-delivery tests. V2 observed software-WebGL presentation around 1.1–2.3 seconds between copies, versus roughly 16.7 ms in fallback; causality was not isolated. That pass did not close the independently reproduced click-only loss on the two control surfaces.

## Remaining limits

New source still needs the full gate and v3 browser modes. Browser programmatic semantic clicks are not actual screen-reader/device certification. Native tests use real cores with explicit scheduler/Canvas/Worker bridges. Generated physical-key coverage applies only to a real scene; intentional fallback has no generated physical controls and is explicitly identified. Scene suspension is a documented, unimplemented performance opportunity, not part of this delta.
