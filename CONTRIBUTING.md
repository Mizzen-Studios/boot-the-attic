# Development workflow

GitHub is the shared development record: reviewable branches and commits, test
results, and draft pull requests. A backup snapshot is not a substitute for this.
The repository stays private. Public release, deployment and live Kiro execution
remain separate decisions and acceptance gates.

## Start from the real development base

The current product is on `recovery/dos-c64-rebuilt-20261107`, not `main`.
`main` still contains the recovered four-target checkpoint. Do not silently use
it as the base for a current-product change. Keep both histories intact.

Start a short-lived `feat/<subject>`, `fix/<subject>`, `ci/<subject>` or
`docs/<subject>` branch from the verified remote development head. Keep changes
small and commit working milestones, with the behavior and reason in the message.
Push the branch regularly and verify its returned head SHA. Open a **draft** PR
against the current development base, using the template. Do not approve, merge,
enable auto-merge or publish as a side effect of preparing a PR.

When native authenticated Git transport is available, use ordinary fetch,
branch, commit and non-force push. Never put credentials in Git remotes or source.
When only the connector works, create one remote commit per coherent local
commit from the exact corresponding tree, use the current remote parent, verify
the complete remote tree, and record both SHAs. Connector commit IDs can differ;
never say they are identical or rewrite old history to conceal that difference.

## Run the same local gate before review

On the existing Linux host with Python 3.11+, Node, Git, bubblewrap and libseccomp:

```sh
python3 ci/run_dev_checks.py --list
python3 ci/run_dev_checks.py --report-dir /tmp/second-life-review-unique-name
```

The gate requires a clean committed checkout. It clones that commit locally
without hardlinks and runs tests there, retaining logs and generated evidence in
the new report directory. It never modifies the original checkout or historical
receipts. It uses the established serialized Node/WASM configuration. Existing
host-specific default Node crashes are not claimed resolved by this profile.
No dependency download, Kiro request, billing change or external CI call occurs.
Repository tests are trusted code, not sandboxed against malicious contributions.

The report fails on a suite failure, timeout, skipped/TODO tests, unexpected
non-artifact writes (apart from explicit Python bytecode caches), changed source
identity or changed disposable-checkout commit/tree. Read the report's exact scope.
Five real-browser acceptance scripts and three retired server/DOSBox tests are
explicitly excluded. Passing offline checks does not prove browser, device,
live-account, legal or public-release acceptance.

After staging the intended source/test/documentation additions, changes and
deletions, run `python3 tools/update_checkpoint_manifest.py --write`, then stage
`MANIFEST.json` and commit. The tool preserves existing manifest metadata, refuses
unstaged content and symlinks, and hashes exact staged regular-file bytes. Use
`--check` for a read-only verification. It never stages, commits or contacts a
remote. Do not silently regenerate or replace historic evidence. The product gate
checks this manifest before tests that write disposable evidence.

## Hosted Actions are prepared, not active

`ci/templates/offline-review.yml.disabled` is an inert Actions template, outside
`.github/workflows`. It cannot trigger on a push or PR. It defines read-only
permissions, a pinned checkout action without retained credentials, serialized
runs, a 20-minute timeout, the same review command, and no artifact/cache uploads,
secrets, model calls, package installation, deployment or write token.

Before activation, verify the organization's current Actions allowance and an
**enforced stop before paid overage**, including storage. A spending alert is not
a hard cap. Verify the runner has the prerequisites and the exact configured test
profile, and review any other organization/repository workflows and integrations.
Do not register a self-hosted runner or add credentials as a workaround. Activation
is a separate reviewed change after those facts are available. That change must
update the contract test that currently enforces an absent workflows directory
and a retained disabled template. Draft PR jobs are intentionally skipped in the
template; a skipped GitHub job is not evidence of tests running and must not be
presented as a passing review gate. No recurring or
paid service is authorized here. A dormant template is not a green GitHub check.

See [current audit and next steps](ci/GITHUB-WORKFLOW-AUDIT.md).
