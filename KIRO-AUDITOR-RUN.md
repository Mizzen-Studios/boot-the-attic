# Bounded Kiro auditor development, 8 November 2026

Kiro CLI V3 generated two complete source-file objects for the provenance auditor
and tests on the owner's authorized Simular Box. The response stream was stopped
at its 120-second deadline while the prose summary was still arriving. No
`end_turn` response was received. This is an interrupted model request with
usable recovered files, not a fabricated completed-run receipt.

## What ran

- One exact reviewed prompt: nine fixed files, 20,080 UTF-8 bytes, SHA-256
  `79f0a819f96e3cb523e550e527d0b26d0e9490d62f0a812629e9127aa99a37f0`.
- Official Kiro CLI 3.1.0, V3 ACP, with the already approved account login.
- Bubblewrap mount, user, PID, IPC and UTS isolation; host home and source tree
  hidden. Direct outbound access remained available for Kiro, not network-isolated.
- The selected custom agent had no tools, resources, hooks, powers or MCP servers,
  with deny-all rules. The runtime reported an empty tool catalog.
- Autopilot and memory reflection were verified off; content collection disabled.
- One model request, zero tool events, zero permission approvals, confirmed cleanup.
  The old denied/uncertain V2 diagnostic was not repeated.

The immutable partial stream is
[original-response.txt](vintage-workbench-ui/artifacts/kiro-provenance-auditor-20261108/original-response.txt).
It is 65,548 bytes, SHA-256
`2d53159e39cf8ae41b1882d24526ac9fc8f7fe02afa919fd55d72acc8491d5d5`.
The complete `files` member was parsed before the truncated `summary`; each
content string was preserved exactly in
[recovered-files.json](vintage-workbench-ui/artifacts/kiro-provenance-auditor-20261108/recovered-files.json).
Neither file was applied or executed before review.

## Accounting and limits

Authenticated portal observations at 18:29:07 UTC and 18:40:21 UTC both showed
Kiro Free, $0/month, and 17.08 of 4,000 Kiroween bonus credits used, leaving
3,982.92 displayed credits with 54 days remaining. Monthly credits were 50/50.
The portal described overages as a paid-plan feature; no billing settings changed.
These are UI observations, not invented API booleans. The running ACP server did
not advertise `_kiro/account/getUsage`, and that method was never called.

The portal labels usage as estimated. An unchanged display does not prove that
this request consumed zero credits. No paid plan, top-up, API key, overage setting,
second model request, public service or submission was created.

## Review and assistant repairs

The original auditor and tests were not acceptance-ready. The current files are
**Kiro-generated foundations with explicitly disclosed assistant repairs**.
The repair record includes original and final hashes:
[assistant-repairs.json](vintage-workbench-ui/artifacts/kiro-provenance-auditor-20261108/assistant-repairs.json).

Repairs cover per-object duplicate-key validation, the correct retained-response
path, descriptor-relative no-follow bounded reads, strict evidence schemas,
sanitized error output, independent policy-test evidence, standard-library
unittest conversion, additional adversarial cases and CI wiring.

## Verified behavior

- 116 auditor tests pass, including under optimized Python.
- All 148 tools tests pass.
- Independent code review found no remaining blocker within the bounded scope.
- Actual retained evidence is classified without hardcoded hashes:
  - policy source: `modified_disclosed`;
  - policy tests: `exact_original`;
  - Ghost Garden: `modified_unverified`;
  - blocked NES attempt: `no_authorship_evidence`.
- No parse/safety errors were found in the retained records. The actual audit
  returns exit 1 for Ghost Garden's undisclosed current-file changes. This warning
  is preserved, not relabelled a pass.

Run `python3 tools/audit_kiro_provenance.py --json` for machine-readable output,
or omit `--json` for a readable summary followed by stable JSON. The auditor only
reads a fixed allowlist; it does not call Kiro, check billing, write source, run a
subprocess or use the network. Hash consistency does not independently attest the
remote generator, competition eligibility or the whole application.

## Complete-source validation and baseline repair

The complete private repository was recovered through GitHub's authenticated
Download ZIP flow. Its 4,717 tracked files reconstruct tree
`b21bcf71ca159b2bb3a5b65906f166e34f21285e`, exactly matching remote main
`2854dacbd8ec140959b6b86ea770368ac17f2c9c`. The reviewed bundle was checked against
its recorded SHA-256 hashes and replacement blob IDs before being applied to a
separate local checkout. The original archive and source snapshot were retained.

The first complete aggregate run exposed a baseline offline-dependency failure:
the Preview plan-probe module imported deployment-only `@vercel/oidc` and `jose`
packages at module load, before its injected offline tests could run. The local
CI runner deliberately installs no dependencies. An **assistant-authored baseline
repair** makes only the default SDK adapters load lazily after the existing
request, Preview-environment and expiry guards. Key construction is awaited, with
the hard-timeout check repeated before verification. Identity checks, fixed API
endpoint, closed admission, response bounds and sanitized errors are retained.
No package was installed and no live probe or Kiro request was made for this fix.

The probe regressions cover rejected requests without deployment SDKs, successful
asynchronous key construction, late key construction after the hard timeout, and expiry during asynchronous
key construction. All 20 focused probe tests pass. This repair is separate from the retained original
Kiro output and does not alter its receipt, original response or repair history.
The first aggregate attempt also encountered a fixed ten-second Node fixture
startup timeout; that limit and the gate code were not relaxed.

## Publication gate

The deterministic auditor suite is added to `ci/run_kiro_offline.py`; the broader
`ci/run_dev_checks.py` discovers all tools tests. Publication requires a complete
successful aggregate report for the final clean committed tree, a fresh check of
remote main, and a normal expected-head fast-forward. Focused test results do not
replace that gate. The report retains its explicit browser/retired-test exclusions
and does not claim live-account, browser/device or public-release acceptance.
