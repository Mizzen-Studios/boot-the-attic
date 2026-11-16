# Independent terminal provider-login review

Date: 16 November 2026. Scope: the new `vintage-workbench-ui/login_kiro.py`
helper only, plus its use of the unchanged production `Profile` isolation.
This is an independent review of integration-authored code. It is not a claim
that Kiro authored this helper or that a live provider-login test passed.

## Result: confirmed defect corrected; 53 independent tests pass

Final reviewed helper SHA-256:
`7bc5540af0d81093cef50fad13ef74727c90d1f0f2544e07a289579618d210bf`.

Independent test-file SHA-256:
`0156a0a145eea2945ec036b37f97eaab0287353d8bd6585468a02653854d1e69`.

There is no remaining confirmed blocker within this helper's narrow, offline
tested scope. This is not live authentication acceptance or model E2E clearance.

## Defect found and correction verified

The first reviewed helper, SHA-256
`0b4913c77e1a3de0bc78b24a6c4bb9fed6269cd69b4899f4fcb25b2b7c968f0b`,
passed the owner's terminal directly to the official CLI but did not snapshot
and restore its terminal attributes. A terminal-menu process that
turns off ECHO and ICANON and then exits unsuccessfully leaves the owner's
terminal in that state. This is reproduced with a real local pseudo-terminal
and a tiny Python subprocess, not inferred from a simulated DOM or live Kiro.
The test cleans up and restores its own test terminal afterwards.

The integrator corrected this by capturing terminal settings before Profile
construction and restoring them after child cleanup and profile closure, inside
an outer `finally`. Capture/restore errors use fixed actionable messages.
Main also handles SIGTERM and SIGHUP through the same cancellation path and
restores its previous signal handlers on exit.

Five real-PTY tests now verify terminal restoration after success, nonzero exit,
timeout, KeyboardInterrupt, and a reported cleanup error. Two more start the
actual helper `main` in another process with a local Python menu peer, wait
for that peer to change the tty flags, and send SIGTERM or SIGHUP. Each verifies
exit 130, the peer reaped, tty flags restored, and exactly one login command
with no identity follow-up. Uncatchable SIGKILL, power loss and hostile
same-OS-user interference are not covered by this restoration guarantee.

The integrator's later review also identified missing partial-login disclosure
when whoami fails unexpectedly after successful login. New independent tests
verify that whoami spawn/read errors and cleanup errors now disclose that login
may be saved while withholding raw exception details. These failures never
become successful account verification.

## Other checks passed

The independent suite also checks:

- Every standard stream must be a terminal before profile construction or even
  profile-path resolution. An actual piped helper invocation creates no profile.
- Only fixed `login --use-device-flow`, followed by
  `whoami --format json`, is invoked. There is no forced `--social` selection,
  ACP session, usage/model command, automatic retry or accounting fallback.
- Provider identity is not inferred from the email or login exit. The same
  fixture email is correctly distinguished as Google/SocialGoogle or Builder ID.
- Identity parsing rejects invalid, duplicate-key, non-finite, deeply nested,
  oversized and inconsistent input. Only provider and a bounded terminal-safe
  email are returned; arbitrary extra identity fields are not printed.
- Real subprocess pipes verify fragmented output, the 8,192-byte limit,
  overflow, nonzero exit, a silent process, and EOF before process exit. Both
  silent and EOF/live-process cases respect the identity deadline.
- Terminal environment permits only allowlisted TERM additions to the existing
  Profile environment. Production command inspection preserves bubblewrap,
  namespace/capability restrictions and the private mount; host credentials and
  display environment are not inherited.
- Existing general directories, symlink profiles and locked profiles are refused
  before subprocess launch. Private permissions and successful lock release are
  checked with real production Profile objects, without executing bubblewrap.
- Timeout, interrupt, spawn error, malformed identity and uncertain cleanup do
  not retry or print a successful identity. Partial login is disclosed as
  potentially saved. Unexpected top-level errors are sanitized; umask is restored.

## Reproduction

From `repository/kiroween-acp-bridge`:

```sh
PYTHONDONTWRITEBYTECODE=1 python3 -m unittest discover -s tests -p 'test_login_kiro_provider.py' -v
```

Initial result: **40 tests run, 39 passed, 1 failed**, identifying the terminal
restoration defect. After the correction and expanded cancellation tests:
**53 tests run, 53 passed, zero failures or skips**, in 1.885 seconds.

The existing `private_kiro.py`, `workbench_policy.py`, `serve_kiro.py` and
`src/kiro-workbench.js` hashes still match the previously reviewed source.
This helper does not change browser origin handling, account gates, model
sending, or source application. Earlier broader audit results are not counted
as a new regression run for this helper.

A full comparison against the 865 original materialized baseline identities
found 864 unchanged files. The sole changed original was `KIRO-PRIVATE.md`,
the documentation being updated by the integrator. The new helper and new tests
are additions, not changes to those baseline files.

## Limits and ownership

Only the new independent test file and this report were written. Production
files and existing tests were not edited. No Kiro, Simular, browser, account,
credential store, billing or network operation was performed by this reviewer.

These tests use terminal doubles for most orchestration, local Python peers for
pipe/TTY behavior, and production Profile objects for command/permission/lock
checks. They do not prove the official CLI menu works under the actual sandbox,
that a user selected a provider, or that fresh authentication succeeded. A live
identity check still does not verify plan, credit balance or connected chat.
The existing model-sending/free-account gates remain outside this change and
must remain unchanged.
