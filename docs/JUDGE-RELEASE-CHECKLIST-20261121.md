# Second Life: judge release checklist

Private working plan for the December 4, 22:00 UTC deadline. No release, change of visibility, invitation, video publication or submission authorized by this document. The existing preview remains protected; keep the private repository and its history private.

| Gate | Current evidence | Required before marking complete |
| --- | --- | --- |
| Delegated walkthrough | Passed locally with Chrome desktop mouse input from the 3D room and with emulated portrait taps in fallback. [Delegated QA result](KIRO-PLAYTEST-PROGRESS-20261121.md#delegated-browser-walkthrough). | This clears the local walkthrough. Hosted access and physical-phone operation remain unverified; do not require Olly to repeat the local checks. |
| Release scope and rights | The [component review](../RELEASE-READINESS.md#component-review) and [asset inventory](../ASSET-PROVENANCE.md) exist, but are not clearance. | Agree exactly which machines, examples, assets and Kiro evidence are being delivered. Record the applicable licences/notices and corresponding-source delivery where required for those exact bytes. Resolve, replace or deliberately omit unresolved components; do not just hide their UI while still shipping the files. Review the official Kiro toolbar SVG, which also appears when its panel is closed, separately from the procedural spirits and before recording. Preserve it in the current private preview. |
| Public source repository | The private tree has an MIT text with an original-work scope note; GitHub reported `NOASSERTION`. A local rehearsal proved normal staging silently dropped vendor files. | After scope and rights review and explicit publication go-ahead, create a **separate snapshot** from a newly reviewed allow-list. Keep unapproved logs, credentials, downloaded ROMs, local state, and private history out. Preserve required vendor files and the reviewed root `.kiro` materials. Verify the staged paths, modes and blobs, then recheck the actual public clone and GitHub About licence detection. Do not remove scope limitations just to influence detection. |
| Judge demo | Vercel login is required and access by a judge has not been verified. | After rights clearance, prefer a separate testable, account-free judge URL. In a fresh logged-out browser, complete the same journey, with the licence/source routes present. If using the organizer’s private access-instructions option instead, test that exact flow with a separate authorized test identity. Never share Olly’s account or make the current private preview public. |
| Kiro evidence | The [cell transfer](KIRO-CELL-TRANSFER-20261115.md) and [playtest feedback](KIRO-PLAYTEST-PROGRESS-20261121.md) records separate generated source, integration, and independent checking. | Include the shortest reproducible evidence: spec or request, generated artifact, shipped behavior, independent checks. Disclose relevant pre-existing work. Do not claim Kiro ran checks it did not run. |
| Video and submission | Deferred by Olly until manual acceptance. | Record the released journey, use clear narration and captions, aim below three minutes, verify public YouTube visibility, and check every judge link from a fresh session. Submit only when Olly authorizes it. |

Rules checked November 21: [official Kiroween requirements](https://kiroween.devpost.com/rules) and [Devpost access guidance](https://kiroween.devpost.com/).

## Manual test: the evidence that matters

1. From the protected preview, select **Nintendo NES → Full workspace → Start here → Draw a game**. On a phone, note the device, browser, orientation and any error. You need not change browser settings or install anything.
2. Use the [two-pixel route](../JUDGE-START-HERE.md#three-steps). After four moves right, report whether you see **one collected, two remaining**. Check the RAM prediction and compare it with the native result; the cartridge byte must not be presented as the changing RAM value.
3. Save the challenge, reopen it, explicitly replace, verify again and play from reset. Imported challenges must not carry verification forward. Report the first step that fails, or “passes” if all three work.

## Scope choice if a component remains unresolved

Default: keep all systems in the private preview and prepare the full seven-system review. If that cannot clear in time, ask Olly before pursuing a smaller judge build. An NES-first alternative would need to be built and tested as a separate deliverable, remove unreviewed binaries and routes rather than merely hiding them, and accurately disclose the narrower scope. The judge path still needs its own review of JSNES, cc65/WASI, graphics, example, and source delivery. This is a risk-reduction option, not an assumption of permission or clearance.
