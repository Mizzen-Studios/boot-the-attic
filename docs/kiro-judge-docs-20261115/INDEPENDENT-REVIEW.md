# Independent judge-guide documentation review

Reviewed against base commit `b66414218d908e15655f62aebdfb8a0698538469`, tree `fedfa003280bc3ef227be73f3b0e9155674c9e1a`.

**Result:** No remaining documentation blocker in the three reviewed candidates. Publication must include the two new evidence targets listed below. This review made no production edits and is not hosted or browser acceptance.

## Independent checks

- Compared the journey with current source for Start here, active-machine selection versus source-generation target, sprite/map seeds, playtest focus and buttons, verification, challenge staging/cancellation/replacement, downloads and live playback. All 13 checked source files in the publication materialization match the exact base Git blob identities. `INDEPENDENT-REVIEW-SOURCES.json` records their paths, sizes, Git blob SHA-1s and SHA-256s.
- Independently checked all 81 Markdown relative-link occurrences across the three candidates against the complete 5,507-file base tree: 79 point to existing base targets. The remaining two are intended new deliverables, `docs/kiro-judge-docs-20261115/native-journey.log` and `docs/KIRO-JUDGE-GUIDE-20261115.md`, which the publisher will include. Both README milestone-history anchor occurrences resolve. This is a repository-path check, not a network accessibility check.
- README changes are an introductory pointer and historical framing; its previous text and milestone history remain unchanged.
- Independently executed the exact seed route through the production editor-simulation/capsule modules: 28 attempts, 27 successful moves, one blocked attempt, no remaining signals and victory. Setting drawing row 1, column 1 to index 3 changes the original seed. Capsule serialization/parsing preserved the input, contained no proof, and rejected an added forged `proof` field. The check was repeated on the hash-verified base materialization. This was a small simulation/schema sanity check, not a security audit or native/browser test.
- Inspected `test_judge_journey_native.mjs` and the retained successful `native-journey.log`. The test assertions cover production ca65/ld65 and JSNES, 29 matching checkpoints, all three signals, victory, two fresh compilations, identical input/source/cartridge/frame hashes and identical cartridge/frame bytes after capsule round-trip. This reviewer did not independently rerun the native test. The log is evidence of the supplied native run, not browser downloads, launch or hosted UX acceptance.
- The final text separates editor simulation from native replay, imported challenge inputs from unsigned historical receipts, and replay finale from live playback at reset. It preserves source and replacement protections, requires fresh proof after challenge restoration and does not present ordinary Build & run as verified-cartridge playback.

Review corrections removed the extra optional move that would invalidate fixed counts, corrected the base-SHA typo, made challenge controls explicit, put exports before leaving Foundry, removed the universal machine-switch invalidation claim, and changed the protected-preview sentence to neutral navigation wording. Historical evidence and Kiro attribution remain scoped; no score or unverified hosted claim was added.

## Final reviewed candidate SHA-256s

- `JUDGE-START-HERE.md`: `376ed2b53c870da11b5756ec982148a6e88e5feab353691b013146d4e9232653` (882 words).
- `START-HERE.md`: `d2f39d9d7e5a21e074848defffa2bdcd1dbf1f475e0efc65276b82380ebcc987` (303 words).
- `README.md`: `cfd117aabd5fb5511932b8ec8a78a4dd346369c65d9286e9e4223e6c179a80cc` (2336 words).

Full clean-checkout verification, this exact browser journey, hosted UX, physical devices, assistive technology and learner effectiveness are outside this review. Later changes require rechecking the affected claims and hashes.
