# Development workflow

GitHub is the shared development record: coherent commits, tested milestones and
recorded results. The repository stays private. Public release, deployment and
live Kiro execution remain separate decisions and acceptance gates.

## Work directly on main

`main` is the current product and the development base. The owner's workflow is
to commit validated changes directly to `main`; branches and pull requests are
not required. Existing PRs were consolidated without removing their history.

Before publishing, re-read the remote `main` head. Integrate any intervening
changes, run the applicable checks on the final combined tree, and publish a
normal fast-forward update with an expected-head check. Never overwrite another
contributor's work, force-push, or delete historical branches as incidental cleanup.
Keep changes small and commit working milestones with their behavior and reason.
A local integration checkout does not establish that a commit reached GitHub.

When native authenticated Git transport is available, use ordinary fetch,
branch, commit and non-force push. Never put credentials in Git remotes or source.
When only the connector works, create one remote commit per coherent local
commit from the exact corresponding tree, use the current remote parent, verify
the complete remote tree, and record both SHAs. Connector commit IDs can differ;
never say they are identical or rewrite old history to conceal that difference.

## Run the same local gate before publishing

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

See [the dated audit](ci/GITHUB-WORKFLOW-AUDIT.md) and its main-workflow update.
