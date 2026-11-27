# Offline Kiro and Learning CI

Run `python3 ci/run_kiro_offline.py` from the repository root. It prints the new
local report directory and runs each of 17 configured commands once. Use
`--list` to inspect them without executing or `--report-dir /new/path` to choose
an unused local output directory. `--timeout` sets each suite's deadline.

Requirements: existing Linux, Python 3.11+, Node, bubblewrap at `/usr/bin/bwrap`,
working unprivileged namespaces, libseccomp and the repository's vendored assets.
No installation or Kiro account is needed. Missing prerequisites are failures,
not skipped evidence. Existing report paths are never overwritten.

The runner returns 0 only if all configured suites pass with no reported skips;
1 means a suite failed, timed out or reported skipped/TODO checks; 2 means setup/input failure.
Interrupted runs retain a report marked `running`, never a fabricated pass.

The tests use fake Kiro peers, local HTTP/pipes and real local compilers/CPU cores.
They do not run Kiro, consume model credits or verify a live account. The runner
does not enable cloud CI or install credentials. It filters inherited environment
values, but is not a filesystem/network sandbox for untrusted source.

See [architecture and remaining gates](../KIRO-DEV-CI-LEARNING.md) for the distinction between API-key CI and native Crew/ACP automation.

Optional event review: [KIRO-CREW-CI.md](../KIRO-CREW-CI.md).
`kiro_crew_review.py prepare` makes a local review packet from a completed CI
report. It never sends automatically. Its `run` command is disabled unless the
owner supplies exact packet consent, explicit live enablement and usage-lag
acknowledgment on an already authorized isolated host. This is native ACP, not
a verified Crew gateway integration. The ordinary offline runner never invokes
that live command.

## Product development gate

For a coherent product change use `python3 ci/run_dev_checks.py --typescript /absolute/path/to/typescript/bin/tsc`. It runs the
current Node product suite, bridge, CI/tool contracts and Python package checks
in a retained disposable checkout of a clean commit. See [CONTRIBUTING](../CONTRIBUTING.md)
for direct-to-main development, provenance and the dormant zero-cost Actions template.

Product Node test files run as explicit serial suites, each exactly once, with
the existing Node flags and unchanged test and product deadlines. `--timeout`
limits each suite (one product Node file), not the total time of all Node files.
The report retains the complete ordered command inventory before execution and
requires every planned result, in order, for a pass. Failures, skips, TODOs and
interruptions remain nonpassing; there is no retry or successful-subset mode.

Each suite records read-only host CPU, memory and I/O pressure observations when
available, including the percentage of host CPU ticks stolen by the hypervisor.
These measurements are host-wide, not process attribution. Missing metrics are
explicit nulls. They explain resource limits but never waive a failed assertion
or establish browser/device acceptance. Preserve failed reports; test a clean
final commit on a suitable host rather than weakening security or product timers.

The `provenance-audit` suite tests the bounded historical-evidence auditor with
synthetic fixtures. To inspect actual retained records, run
`python3 tools/audit_kiro_provenance.py --json`. Exit 1 can identify later changed
source without a matching disclosure; it is not erased to make a green check.
Missing/invalid evidence or unsafe paths also fail. No model request is made.

The product gate requires an already installed **TypeScript 5.8.3** compiler for
all `vintage-workbench-ui/tests/check_*_types.mjs` contracts. These are separate
explicit suites, including positive and deliberately invalid consumer fixtures;
they cover the snapshot-history, window-geometry, proof-worker and terminal-runtime-release contract seams, not the whole app.
The runner never installs packages. Missing compilers, wrong versions and failed
contracts fail the gate. Supply a trusted compiler path outside the repository;
it is executable code, not a downloaded dependency or sandboxed input. The report
records its resolved path, version, and hashes of the launcher, package metadata
and direct `lib` files before and after the run, and rejects changes. These hashes
record local identity and do not establish package provenance. `--list` needs no
compiler and shows a placeholder until `--typescript` is supplied.


### Historical JACK03 asset study

The offline product plan still gates `test_dmg_jack03_installed.mjs`, which
checks the actual rear-shell notch, board clearance and mounted assembly.
The old `test_dmg_jack03_scene_fit.mjs` is separately listed under
`excludedOptInAssetStudies`. It is a historical comparison, requiring
external `JACK03_GLB` and `JACK03_SEAT` inputs and the old wall geometry.
Its artifacts remain available; running it is not current installed-board acceptance.
