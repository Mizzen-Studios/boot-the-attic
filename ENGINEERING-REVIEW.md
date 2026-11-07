# Principal engineering review, 2026-11-07

This review starts from local `c23791e` and the byte-equivalent private GitHub
snapshot `6dd39c4`. The existing preview is a different checkpoint (`4b25a85`);
reviewed code is not automatically deployed. This remains a private development
candidate, not production or public-release approval.

## Scope and changes

Reviewed the browser-local runtime/controller and persistence boundaries, optional
Kiro HTTP/ACP and process isolation, historical live scripts, vendored build
inputs and provenance, test runners, checkpoint integrity, Git history and the
GitHub review/Actions workflow. Findings below describe concrete code paths;
they do not claim a complete security certification or hardware compatibility.

| Priority | Finding and evidence | Change |
| --- | --- | --- |
| P1 | `private_kiro.ACP.request` returned as soon as it saw a response, leaving an already-received trailing tool/configuration warning buffered. A fake peer reproduced a subsequent prompt being sent before that warning was rejected. | Drain and validate complete frames before returning success; fail closed on pending partial or newly readable idle data before the next request. Coalesced tool, mode, config and text cases are tested. |
| P1 | Source saves replaced a same-name localStorage project without checking the version loaded by the current tab. Browsing Project disks could also advance the saved-content baseline without loading it. | Separate persistence from the room controller, retain explicit load/save baselines, reject stale/name-conflicting writes, and serialize cooperating tabs with Web Locks. Listing and storage events do not authorize overwrite. All workspace files participate. |
| P1 | A caught C64 runtime error disposed the core and cleared writable-disk metadata before a user could recover current D64 writes. | Best-effort capture before teardown, validated independent recovery bytes, error-state download and continued discard warnings. Crashes/timeouts or failed captures explicitly report possible lost writes; original imports are never substituted. |
| P2 | Emulator frame callbacks reset the flat canvas dimensions and regenerated workbench controls/source dependency identity at roughly 50–60 Hz. | Resize only on actual video-mode changes and update controls only when visible runtime state changes. Frame drawing and real error/state transitions remain active. |
| P2 | Five historical Kiro authorship entrypoints and direct `DevSession` construction retained an unsandboxed live route with older usage checks; existing receipt guards were not durable retirement. | Fail before source/evidence I/O or process launch, while preserving original response/receipt artifacts and readable helpers. Use the current isolated adapter only after its explicit prerequisites. |
| P2 | GitHub was mainly holding snapshots; the current product and old `main` had different histories, and there was no common whole-product review command. | Add a clean-commit disposable-clone gate, explicit current-product base, small-commit/draft-PR workflow, preserved local/remote SHA mappings and an inert least-privilege Actions template. |
| P2 | Test-generated artifacts and checkout identity could make review evidence ambiguous; manual manifest regeneration was easy to get wrong. | Gate against the exact source commit/tree, detect ignored/unexpected changes, retain logs separately, and provide a staged-byte manifest updater with symlink/conflict/unstaged-change rejection and atomic writes. |

P1 means important safety/data-loss prevention in the relevant opt-in path. It
is not a claim of remote compromise or that a real Kiro request was made during
this audit. P2 means a reliability, maintainability or dormant-path concern.

## Verification contract

`python3 ci/run_dev_checks.py --report-dir /new/outside/path` verifies a clean
committed tree in a disposable no-hardlinks clone. The source checkout and
historical receipts remain unchanged. It discovers current Node and Python
product tests, includes real local compiler/CPU checks and fake ACP/HTTP tests,
and fails on nonzero exits, timeouts, skips/TODOs, unexpected writes or changed
commit identity. Each report records the exact commit, commands, exclusions and
exit statuses. The final candidate's report and independent-review result belong
with its draft PR; this document alone is not a passing test receipt.

The established Node configuration disables parallel WASM compilation/tiering
and uses one test-file worker. It does not prove the default-host crashes are
fixed. Earlier overlapping aggregate runs had SIGKILL test-process exits, with
no corresponding assertion failure. Resource pressure is plausible but not
established. These red runs remain red evidence, not implicit passes or skipped
checks; the integrated candidate must be assessed using its own isolated run.

A later [NASM native-memory diagnosis](ci/NASM-NATIVE-MEMORY.md) records a
reproduced standalone SIGKILL, failed allocator experiments and smaller v86 JIT
compilation batches. It retains the earlier failures and distinguishes focused
measurements from the exact-commit product gate.

New focused regressions cover cross-tab conflicts, pending-save snapshots,
corrupt/missing storage, quota failures, idle ACP data, historical runner
retirement, canvas/state lifecycle, Git index states and manifest write failures.
Synthetic browser/lock fixtures test contracts, not real cross-tab browser QA.

## Remaining boundaries and next priorities

- **Browser/device acceptance:** real rendering, multi-tab Web Locks behavior,
  accessibility, audio, downloads and mobile/device behavior remain separate.
  The offline gate explicitly excludes five browser-acceptance scripts and three
  retired native-server/DOSBox tests. A green offline gate is not those tests.
- **Storage:** browsers without Web Locks retain stale-content checks but cannot
  provide atomic cross-tab compare-and-swap. Keep explicit source exports. This
  change preserves the existing disk-box format and does not migrate or upload
  the user's projects.
- **Kiro:** live entitlement/login-to-chat and gateway equivalence remain
  unverified. No current credentials, free balance or live inference are claimed.
  Conservative idle-notification rejection can require compatibility work with
  a real CLI. An asynchronous notification can still arrive after the preflight
  check; protocol checks are not a transactional guarantee about a remote agent.
  OS isolation and deny-all-tools checks remain necessary.
- **Runtime fault recovery:** caught C64 errors can preserve current D64 bytes
  only while the native filesystem still responds. Hard Worker crashes, timeouts
  or failed captures cannot promise recovery. Download and verify current disks
  before stopping; no autosave was added.
- **Host resilience:** Game Boy's binjgb stepping still executes on the main UI
  thread, unlike the disposable-Worker lanes. Moving it to a Worker is a larger
  lifecycle change requiring actual browser regression, not a safe claim from a
  quick adapter rewrite. The room controller remains broad; the extracted
  project-storage boundary is an incremental improvement rather than a rewrite.
- **Dependencies/rebuilds:** browser runtimes are vendored, so do not blanket
  upgrade binaries without their sources, notices, compatibility and reproducible
  builds. The Atari800 historical build script trusts a `.verified-<hash>` source
  extraction marker on cache reuse; it does not rehash later cached-source edits.
  Use a fresh, unused `A8_BUILD_ROOT` and `A8_OUT` with the bundled checksum-pinned
  archive for evidence-producing rebuilds. Historical provenance is not rewritten
  to claim a new SDK rebuild. Other pinned build/package checks are not a complete
  vulnerability or legal audit.
- **GitHub/Actions:** [draft workflow PR #1](https://github.com/Mizzen-Studios/second-life-retro-workbench/pull/1)
  establishes the reviewed workflow. Hosted Actions remains disabled because the
  organization's allowance and an enforced no-overage stop cannot be verified
  with current access. No runner registration, credentials, billing or permission
  changes were made. A dormant template and absent checks are not green CI.
- **Release/deployment:** `main` is still the old recovery checkpoint; no merge,
  force push, default-branch change or deployment is part of this review. Existing
  licensing/provenance gates in [RELEASE-READINESS.md](RELEASE-READINESS.md) remain.
  The private preview does not prove it contains these changes.

## Practical workflow

1. Start from the verified current-product or review branch, not old `main`.
2. Make one coherent change and stage its intended files.
3. Run `python3 tools/update_checkpoint_manifest.py --write`, stage the manifest,
   and commit. The tool never stages, commits, contacts a remote or modifies old
   evidence on its own.
4. Run the review gate once without overlapping memory-heavy emulator suites.
   Preserve all failures and the exact command/commit record.
5. Push a verified branch and open a draft PR with the result and remaining gates.
   Review, merging, hosted-CI activation and deployment are separate decisions.
