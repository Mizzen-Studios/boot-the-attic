# Kiroween 2026 council: private release checkpoint

Reviewed on 2026-11-21: judge material at `5c9eaf0`, protected runtime at `48d2d4e` (tree `0c6796d312693fe01cdd5df4166857eb6699154d`). No submission or public deployment. The [official rules](https://kiroween.devpost.com/rules) put the deadline at 22:00 UTC on December 4. Target **Resurrection** ($5,000 cash category; also eligible for overall consideration). Best Demo is $1,000 cash and requires a top-10% overall entry; blog and Social Blitz award credits or subscriptions, not cash.

## Decision

**Lead with a learner's first NES change, not seven machines.** A beginner edits two sprite pixels, predicts what a tile will contain after a pickup, and observes actual NES RAM. Source, cartridge, and mutable memory are distinct. This is more defensible than pitching a general emulator collection or a generic legacy-code revival. [Lazarus](https://devpost.com/software/lazarus-bef4it) and [NecroSpec AI](https://devpost.com/software/necrospec-ai) pitch legacy-code revival and verification respectively; those are claims on their public entry pages, not hands-on comparisons or scores.

## Independent assessments

Three separate named Kiro CLI specialists supplied evidence-only reviews: skeptical judge, user experience/simulated beginner, and principal engineering. Each completed one native delegation. They had separate briefs and no access to one another's verdicts. They did not test the browser, speak to users, or see a finished video. Ranges below are internal and reflect their different scopes.

| Official criterion | Internal range | Most important opportunity |
| --- | --- | --- |
| Potential impact | 5–7/10 | Observe a beginner completing the learning task without coaching; do not claim measured learning improvement. |
| Technological implementation | 5–9/10 | Make the spec, the exact source Kiro wrote, the app action and the independent verification easy to trace. Ratings diverged on Kiro breadth because the supplied excerpts were incomplete. |
| Design | 5–7/10 | Clarify the two-pixel edit, show progress and make the touch path discoverable. |
| Innovation | 6–8/10 | Demonstrate the difference between cartridge bytes and live RAM visibly, not as a list of features. |
| Presentation | Unscored | Reserve scoring for the complete working video; assess the guide separately. |

No overall score is claimed. The council's suggestions to tie sprite color to the collected tile's RAM would be misleading: these are separate effects. The current guide explains them separately.

## Gates and verification

- **Public repository and licence:** current GitHub repository is private and the API reports licence `NOASSERTION`. The root MIT text is present and `.kiro` is tracked (36 entries in the reviewed tree). Detection, public snapshot contents, dependency notices/source delivery and rights are not cleared. Keep private history private. Review a clean snapshot first with the [release checklist](../RELEASE-READINESS.md) and [compliance notes](../RELEASE-COMPLIANCE.md). Verify About licence detection on the actual authorized public candidate.
- **Working demo:** protected preview is live for existing authorized testers. Devpost's [overview](https://kiroween.devpost.com/) permits private judge access instructions when login is required. That does not show that this team's Vercel login is accessible to judges. Prefer a separately authorized, account-free judge build after the rights review. Validate access from a fresh logged-out browser without sharing any personal account.
- **Kiro contribution:** the `second-life-transfer-builder` native event, the byte-for-byte matching `cell-transfer.mjs`, and the **Try a new cell** consumer form a traceable example. See [the contribution record](KIRO-CELL-TRANSFER-20261115.md). Distinguish Kiro's shipped selector, a rejected counter proposal, integration changes and independent tests. A present specs directory is not itself proof of a hook run; no score or eligibility ruling inferred.
- **Repeatable proof:** the full winning seed route reaches the exit with 28 attempts and 29 native comparisons, no signals remaining, and matching input/source/cartridge/frame identities across two builds. The new [fixed reference receipt](../vintage-workbench-ui/tests/fixtures/judge-winning-replay.json) prevents a deterministic but changed result from silently passing this checkpoint. Latest exact runtime already passed 282 configured suites. This new check is a scoped native rerun, not hosted browser acceptance or physical testing.
- **Video:** public YouTube demonstration still required; aim below three minutes. Deferred until Olly accepts the app. Do not publish or submit on the strength of this review.

## Next pass

Run the revised guide end to end in a fresh protected browser, including touch navigation, save/reopen and play from reset. Separately, cold-test the candidate as a judge would after release access is authorized. Score presentation only after watching the actual recording. Before adding another emulator, close the release/access gates and use Kiro on one concrete, independently testable product improvement with its resulting evidence.

## Local packaging rehearsal (not a release)

Extracting private checkpoint `ee658b2` into a new repository with no remote and staging normally selected only 5,703 of its 5,873 paths. The 170 omissions included 169 vendored paths, such as JSNES and VICE source archives. Staging from the exact NUL-delimited source path list recovered the original Git tree byte for byte. This rehearsed the mechanics only; the full private tree is not a public allow-list.

For a later authorized public release, review an explicit path allow-list for licence obligations and disclosure first. Stage only those approved paths, including required ignored vendor files, and compare staged paths, modes and blob identities to the reviewed release manifest. Run the licence and browser checks from a fresh clone of that candidate, not the private worktree.

The read-only release-index checker is available for that rehearsal:

```sh
python3 tools/verify_release_index.py --source path/to/private-source \
  --commit FULL_REVIEWED_COMMIT --paths reviewed-paths.nul \
  --target path/to/local-release-candidate
```

Use a manually reviewed NUL-delimited allow-list outside the candidate tree. The checker refuses missing, extra or changed staged entries; it does not create a release, approve disclosure or replace clean-clone checks.

[Current judge release and manual test checklist](JUDGE-RELEASE-CHECKLIST-20261121.md).
