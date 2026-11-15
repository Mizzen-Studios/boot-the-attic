# Current judge/start documentation: Kiro contribution and verification

## Scope and source
Updated root JUDGE-START-HERE.md and START-HERE.md into concise current entry guides, with a short current-path pointer and historical framing at the top of README.md. Existing historical reports and README body remain unchanged. No production code, UI, emulator, access setting, video or submission changed.

Base: b66414218d908e15655f62aebdfb8a0698538469, tree fedfa003280bc3ef227be73f3b0e9155674c9e1a. All three replaced documents were read through GitHub and their baseline Git blob identities checked against the publisher's verified tree. The first-use source labels, Foundry/playtest/capsule/proof source and exact evidence records informed the instructions. Hosted UX acceptance was pending when this documentation packet was reviewed; no localhost check is relabelled as hosted evidence.

## Genuine Kiro session
Kiro CLI 3.1.0 ran one bounded text-only documentation session on the owner's Simular box at 2026-11-15 15:19:24–15:20:21 UTC. It received current source/document excerpts, the exact native recipe and scoped evidence, then returned complete judge/start replacements and a README insertion. One prompt completed. No Kiro tools, filesystem changes, external actions or tests were executed in that session. The unmodified input packet, response and receipt are retained in kiro-judge-docs-20261115/.

The integrator applied and shortened the proposal, corrected a base-SHA typo and an extra-move suggestion that would change the fixed counts, supplied exact challenge labels, placed exports before leaving Foundry, distinguished active console from source-generation target, and removed an overbroad machine-switch invalidation statement. An independent reviewer checked source alignment, links, source hashes, simulation/schema behavior and native-log claims. This is documented Kiro-assisted authorship, not a claim that Kiro executed specs/hooks or developed the entire product.

The authenticated account portal displayed Kiro Free at $0/month: monthly 50/50 used and bonus usage 26.08/4000 before, 27.18/4000 afterward, approximately 3,972.82 bonus credits remaining. Usage estimates can lag. Simular remained on its free plan, showing 4,489 credits at postflight. No plan, billing, paid overage or payment setting changed.

## Exact repeatable native recipe
The guide starts with a fresh Signal spark drawing, paints player row 1, column 1 with index 3, and retains the seed map. Its playtest route is Left1(blocked), Right4, Down7, Left2, Down1, Right10, Up1, Down1, Right1. The new test is vintage-workbench-ui/tests/test_judge_journey_native.mjs.

Production ca65/ld65 and JSNES passed this actual native test: 28 attempts, 27 successful moves, one blocked move, 29 matching state checkpoints, all three signals collected and exit reached. Capsule serialization/parsing followed by a second real compilation/replay produced identical input, source, cartridge and frame identities and bytes. Final cartridge SHA-256: db1351e87d76381603112e788abda3ecb62d5247c1c03b4c0ce6113d6e12916b. Final frame SHA-256: 25e1c35888f0780d88c2a5c769ea092163b2877bc7f78cd83b6dd919f3a33506.

A dependency audit found three fixture modules had one extra final blank line compared with GitHub. Executable content was identical. The exact published bytes were restored in the test fixture and the native test passed again with unchanged result identities. Both initial and final logs are retained, with the final log named native-journey.log. All 59 traversed relative-module/native-asset identities then matched b6641421; see native-input-identities.json. No repository production file needed repair.

Run from vintage-workbench-ui:

    node --wasm-num-compilation-tasks=0 --no-wasm-tier-up --test --test-concurrency=1 tests/test_judge_journey_native.mjs

This proves the recipe's native behavior and fresh recompile/replay, not browser file-dialog, download, live-launch, WebGL, physical-hardware or all-route acceptance. The independent reviewer also checked simulation/schema behavior but did not rerun the native toolchain. Existing broader product results remain separately attributed to their reports.

## Documentation checks and limits
81 relative Markdown links across the three candidate documents resolve against the verified base path inventory plus the two new report/log links. README milestone-history anchors, baseline blob identities, whitespace, bounded word counts and the original Kiro response hash pass. An independent review checked the links and 13 exact source identities using the publisher's materialization. The judge guide is 882 words; Start here is 303. README's old body remains unchanged under historical framing.

The full clean-checkout gate and checkpoint-manifest tool were not run in this partial documentation workspace. Publisher must verify the final candidate, retain unrelated files, update MANIFEST.json, and use a fresh expected-head lease. Native recipe evidence is not a competition score, target-user study, public-release clearance, video or submission. No result promises winning or 9/10 scores.
