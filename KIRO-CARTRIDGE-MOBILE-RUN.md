# Cartridge Club: mobile opening Kiro contribution

## Scope and authentic authorship

This bounded UI/UX follow-up started from accepted commit `aa9d8a514f00b3203b0dc03d954bdc4d5b2d1f00`, tree `d0689459097adb641187ac3f897cce1d28b076b8`. Its goal was to put recognizable cartridges in the first narrow-screen viewport, instead of making users scroll past filters. The target was first artwork at or above y=230 CSS pixels in a 390×378 effective viewport.

One genuine Kiro CLI session (`sess_96279176-b708-4bbf-8f7b-e5e955524d37`) received the current source, actual selected Cartridge Club concept and actual current opening screenshot. It returned a concrete disclosure helper, six exact source edits, a stylesheet append, 25 regression cases and design notes. Kiro received a UI/UX specialist assignment; no native Kiro subagent, Spec-agent or hook execution is claimed.

The request completed with `end_turn` at 2026-11-13 11:11:24 UTC. The exact 103,018-byte prompt has SHA-256 `f11641017b89c56df08adc516dd56c49583cf23b5808cc6de8406dfe24418ee9`; the exact 50,395-byte response has SHA-256 `660bb2069f550dfc479d84601c180f1c92fd1d2e8757fbb342a27bb3da63b423`.

## Proposed implementation and review boundary

Kiro proposed an initially closed native details element beside Search below 640px, single-instance controls moved into the disclosure, an active-filter badge, result count at the shelf and a visible clear action for empty results. Six source edits matched once when applied to a separate candidate. The helper and controller passed syntax checks.

The unchanged generated regression file passed 2 of 25 cases. The other 23 failed because its fixture omitted `selMatch`; this is a test-fixture defect, not evidence that all 23 product behaviors failed. The literal failing log is retained.

Independent review also found substantive gaps: categories were hidden rather than included inside the disclosure; active-filter information and live results were inaccessible; recreation lost count/state; focused controls could be hidden during resize; repeated setup was not safely idempotent; and the empty-state action used inline display styling with an undersized target. These findings and the original proposal were handed to the integration engineer. Kiro's original notes are historical claims, not acceptance evidence.

Any corrected final source must distinguish the Kiro proposal from integration repairs and be independently tested and reviewed in a browser. This report does not claim final mobile acceptance, publication, full aggregate checks, 3D acceptance or competition submission.

## Input evidence and execution boundary

The selected concept was JPEG-encoded at its original dimensions, with SHA-256 `7be653c3f6b2f386ebd4cba7cbc61e8743f6493f37b700454e58e04ef3c77fe3`. The current-opening screenshot input had SHA-256 `eb8388da59b3196d33b82352849700bab6a4681599b6cc3bd7cab7c9ad26cabb`. Both were sent through the advertised image input. The browser screenshot and the image-bearing packet are excluded from this evidence bundle. Literal source hashes and image metadata are retained in the receipt.

The historical receipt's `bounded_text_only_development` label describes tool-disabled text output, not text-only input. The request included two images. Distinct mount, PID, user, IPC, UTS and cgroup namespaces were verified; the host home and candidate checkout were unavailable to Kiro. Network was shared only for the authorized Kiro service. The agent had an empty tool catalog, zero tool events, zero permissions requested or approved, and confirmed process cleanup. No uncertain request was retried.

## Allowance and evidence

The authenticated portal showed Kiro Free, 50 monthly credits used/covered and the kiroween-2026 bonus at 17.08 of 4,000 used with 49 days remaining. The refreshed post-request portal showed the same estimate; accounting may lag, so exact request consumption is unknown. No paid plan, top-up or model gateway was purchased. Simular reported its free plan with 4,853 existing credits before and after this mobile request; ongoing shared work and final hibernation are recorded separately.

`vintage-workbench-ui/artifacts/kiro-cartridge-mobile-20261113/` contains the literal prompt, response, request receipt, source manifest, original proposal, exact-edit application record and original failing test log. The inventory hashes these historical files. Integration acceptance and repairs belong in a separate publisher report so that original evidence remains unchanged.
