## Change and reason

Describe the user-visible result and the smallest coherent change.

## Git provenance

- Base branch and commit:
- Remote head commit and tree:
- Local commit mapping, if connector transport created a different commit:
- No force-push, unrelated rewrite, release, deployment or visibility change.

## Verification on this exact tree

- [ ] Clean-commit `python3 ci/run_dev_checks.py` completed; report status and source SHA included below.
- [ ] Skips, failures and unrun browser/device/live-account checks are stated, not presented as passes.
- [ ] Generated evidence is separate from historical receipts; MANIFEST.json covers the change.
- [ ] Source, manifests and test artifacts contain no account credentials or secrets.
- [ ] Licences, provenance and rollback implications reviewed.

Results and unresolved gates:

## Cost and review

- [ ] No live Kiro request, new service or hosted CI activated without a verified zero-cost boundary.
- [ ] If Actions activation is proposed, current allowance and enforced no-overage behavior are independently verified. Alerts alone do not qualify.
- [ ] Draft until review and applicable checks are complete. No automatic approval, merge, deployment or public release.
