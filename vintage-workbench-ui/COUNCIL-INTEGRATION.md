# Council upgrade integration

Historical integration milestone. The later [Council follow-ups](COUNCIL-FOLLOWUPS.md)
repair source reveal and VICE notices; the counts and findings below retain their
original scope.

Private integration on verified base `413c43425d000fb21999213d40fdac5889c12d3a`.
This is new assistant-authored work on the recovered source history. It is not
recovery of missing later commits, a new Kiro-authored contribution, a deployment
or permission to publish the package.

## Combined changes

- **First success:** a visible workbench-header **Build & run** action becomes
  **View running screen**. The compact header stays visible while scrolling.
  Neither completion nor navigation captures the keyboard or completes a lesson.
  The first Ghost Garden Learning edit selects only the numeric `80`, including
  when its definition lives in an included file.
- **Follow this byte:** the optional exact Ghost Garden 80 → 96 recipe connects
  captured source and actual RGBDS bytes to fresh binjgb register/memory observations
  and genuine framebuffer pixels. It includes the changed cartridge checksum,
  fails closed on unsupported/stale inputs, cancels old work and leaves the live
  game alone. It is not a general debugger or physical-hardware certification.
- **Release review:** a current short judge path, component obligations and
  unresolved provenance are separated from historic test reports. The retained
  VICE source notice gaps and other release gates are not marked resolved.
- **Own-account Kiro:** safer ACP authentication-advertisement/error handling and
  HTTP-to-stdio contract tests. Those tests launch a fake agent, not the official
  CLI or a model. Live sign-in, billing and conversation acceptance remain open.

The input milestones were `4fdd9c1c0115aef5a4ba3ee2088c839ef783de9e`
(first success), `237583a` and `1529ca3` (byte lens),
`81e438e922d3d34339255e8777f67d89104b2dc9` (release audit), and
`89f71a2a80e39244beb3bb4999f59c4833676fa6` (offline Kiro ACP).
Shared manifest and milestone-document conflicts were reconciled; source merged
without textual conflicts. The licence index and combined manifest were regenerated.
All 396 preexisting vendor files remain unchanged.

## Combined verification

Fresh no-hardlinks validation of `0a51324c2333d86d4f65bd5d0abb77aca5da3636`
passed **850/850 Node tests across 106 offline entrypoints**, with zero failures,
skips or cancellations. The aggregate ran for 507.48 seconds on Node v24.22.1 using
`--wasm-num-compilation-tasks=0 --no-wasm-tier-up --test-concurrency=1`.

All **168 Python ACP bridge/policy tests**, 7 release-documentation tests,
route/package/firmware/licence/syntax checks, repeated Room checks and both
manifest checks passed. Genuine new lens replays measured a 16-pixel move and
108 changed RGBA pixels, with both instruction and checksum cartridge changes.
The current run's deterministic measurements are in
`artifacts/council-integration/full/ghost-byte-wasm-evidence.json`.

Of 78 recorded commands, the sole initial failure was diff whitespace checking:
six trailing-space blank lines in inherited red-baseline logs. Exact raw logs
are preserved in gzip archives; their display copies were normalized and the
package check was rerun. No runtime code, test assertion or timeout changed.
The original full-run record deliberately retains that failure instead of
rewriting its result. Commands, exclusions and generated outputs are under
`artifacts/council-integration/full/`; final packaging evidence is in `artifacts/council-integration/package/`.

A fresh package checkout at `e7de939` then passed **all 79 recheck commands**,
including 65/65 focused Node tests, the 168 bridge tests again, all companion
checks, raw-log integrity and clean manifests. Product source and test files
were verified byte-unchanged since the full 850-test run. The final commit adds
only these package records and this closeout; it does not imply a second full
850-test aggregate or a real-browser run.

The fresh runner explicitly points Python imports and fixture paths to this
validation checkout, not an older checkout named in retained historical scripts.
Generated runtime evidence is preserved under the current run's directory;
tracked historical evidence is restored before the final manifest check.
Four browser acceptance scripts and three retired native-server/DOSBox suites
are explicitly excluded in the run record, not silently treated as passed.

The fresh independent source review found no blocking correctness, security or
lifecycle issue, and independently passed 12 first-success/byte-lens lifecycle
tests. It identified stale judge-guide wording that described the package as
runtime-identical to the old base; `0a51324` corrected it. A second documentation
check passed 7/7. The complete record is in
`artifacts/council-integration/full/independent-review.txt`.

## Acceptance and release boundaries

- Browser Worker/CSP/network execution, real rendered 320/390px layouts,
  sticky-header focus, screen-reader use, GPU/3D, physical mobile and device
  audio/download acceptance have not passed through this integration run.
  Prior host browser-launch/loopback failures remain historical evidence only.
- The configured Node pass does not settle earlier default-host allocator/segfault
  failures. No assertions or timeouts were weakened to claim a pass.
- Offline fake-agent ACP tests do not establish official Kiro login, free-plan
  accounting, actual runtime policy negotiation or live tutoring behavior.
- Licensing, corresponding-source/runtime provenance, changed-source notices,
  original-work authority and asset/trademark decisions remain release gates.
  See `../RELEASE-READINESS.md` and `../RELEASE-COMPLIANCE.md`.
- No deployment, GitHub push, external publication or live Kiro request was made
  by this integration task. Keep the source, evidence and Git history private.
