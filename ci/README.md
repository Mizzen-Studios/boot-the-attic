# Offline Kiro and Learning CI

Run `python3 ci/run_kiro_offline.py` from the repository root. It prints the new
local report directory and runs each of 16 configured commands once. Use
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

For a coherent product change use `python3 ci/run_dev_checks.py`. It runs the
current Node product suite, bridge, CI/tool contracts and Python package checks
in a retained disposable checkout of a clean commit. See [CONTRIBUTING](../CONTRIBUTING.md)
for direct-to-main development, provenance and the dormant zero-cost Actions template.
