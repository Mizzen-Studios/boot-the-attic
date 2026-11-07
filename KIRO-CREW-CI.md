# Optional native Kiro CI review

Prepared 7 November 2026 on `2fa709a`. Assistant-authored implementation, not
Kiro output. **No live Kiro request or Crew gateway was run.** The bridge is off
by default, uses no API key and does not install, sign in, register a runner,
open a port, create a schedule, publish a comment or deploy anything.

## What works, and what remains unverified

[Native Crew](https://kiro.dev/crew/) uses Kiro credits without a separate Crew
fee. Its documented [persistent-host setup](https://kiro.dev/docs/crew/running-24-7/)
uses ordinary CLI sign-in. Kiro's
[pricing FAQ](https://kiro.dev/pricing/) supports native development automation.
A paid API key is therefore not established as necessary for every CI use.
The user's 4,000 promotional credits can be relevant to native Kiro automation;
they are not themselves a current account/expiry check.

Crew documents [one-shot CLI chat](https://kiro.dev/docs/crew/interfaces/cli-reference/)
and an authenticated [`POST /api/hooks/agent` event trigger](https://kiro.dev/docs/crew/features/cron/).
Those are genuine native interfaces. Their documented payload/flags do not
provide this project's pre-prompt accounting gate and deny-all-tools proof.
Crew's [security documentation](https://kiro.dev/docs/crew/security/) also warns
that some configured MCP auto-approvals bypass its tool gate. A prompt saying
“do not use tools” cannot supply that missing enforcement.

**This implementation dispatches through native Kiro ACP, not the Crew gateway.**
It reuses the existing private adapter and its tested protocol, Free/bonus-credit
gate, advertised configuration checks, tool denial and bubblewrap isolation.
See [ACP](https://kiro.dev/docs/cli/acp/) and the
[V3 migration contract](https://kiro.dev/docs/cli/v3/acp-migration/).
Direct Crew CLI/webhook dispatch remains a documented future option, disabled
until equivalent enforced safety is verified. No Crew token is created or read.

Real Free-plan entitlement, current credits, live accounting payload, session
configuration support and network availability remain unverified. Existing
network restrictions were not retried or bypassed. On an unsupported runtime,
missing safety or accounting fails closed rather than guessing a replacement.

## The event and useful task

The input is a completed `ci/run_kiro_offline.py` report for the same clean commit
at start/end, still checked out cleanly. The bridge extracts only known suite
names, statuses and fixed descriptions, plus the commit and completion time.
It never forwards test logs, arbitrary diagnostics, local paths, account data,
source code, external instructions or secret-bearing environment variables.

Kiro is asked to review that precise CI result: identify observed success or
failure, the most important unverified behavior, and one small next development
task with acceptance checks. It must not invent failure causes without logs.
Fake model fixtures, real CPU tests, browser acceptance and live Kiro acceptance
are explicitly distinguished. The answer is advisory text retained locally;
no generated command, patch or instruction is executed or published.

This is an event handoff, not a watcher or automatic model call. Any trusted
local build wrapper may prepare the packet after CI completes; **preparation
never grants send consent**. A report is locally generated evidence, not a signed
attestation or proof against the OS owner forging its contents. Never accept
an unreviewed PR's code/report on a machine containing credentials.

## Prepare and review without spending credits

Using the existing Python/Node/Linux prerequisites, from the checkout root:

```sh
python3 ci/run_kiro_offline.py --report-dir /tmp/second-life-ci-one
python3 ci/kiro_crew_review.py prepare \
  --report /tmp/second-life-ci-one/report.json \
  --output /tmp/second-life-review-one.json
```

Both output locations must be new. Read the whole review packet, including its
exact `prompt`, before using `consentSha256`. Do not automatically extract that
hash and chain it to a live command; the hash binds the approved content, not
proof that a person reviewed it. Packets expire after 24 hours. A new packet for
the same commit has the same event identity, preventing replays across reports.

## Optional one-time execution on an authorized host

Only after the earlier access blocker is resolved through the appropriate
approval flow, use an **existing** dedicated profile from
[private setup](vintage-workbench-ui/KIRO-PRIVATE.md), already signed in through
Kiro's supported flow. This command does not import a normal home directory,
copy OAuth tokens, start a login, create a profile or change account settings.
The profile must be outside the checkout, owned privately by the current user.
If the host has only a normal Crew login, do not copy it into this adapter.

```sh
python3 ci/kiro_crew_review.py run \
  --packet /tmp/second-life-review-one.json \
  --profile /existing/authorized/second-life-profile \
  --cli /existing/official/kiro-cli \
  --enable-live --ack-usage-may-lag \
  --consent-sha256 THE_EXACT_REVIEWED_PACKET_HASH
```

The paths above are placeholders, not discovered installations. Omission of
either enablement flag stops before profile access. Exact packet consent, a
fresh event and matching clean checkout are checked before any Kiro process.
No free-credit claim is inferred from the packet. Native ACP verifies current
account usage at connection and immediately before the prompt, and checks again
after the response. It accepts only complete Free/no-overage/no-purchased-credit
accounting with at least the existing 20-credit reserve, including valid bonus
credits. It never upgrades or purchases anything.

The CLI must be trusted, already installed and compatible. The adapter exposes
only its dedicated profile to Kiro, not the checkout or unrelated home; the
profile itself contains its own login. Its bubblewrap sandbox is filesystem/PID
isolation, **not network isolation**. Existing host network restrictions still
apply, and there is no proxy, certificate or network override added here.

## Replay, uncertain outcomes and cost bounds

- At most one prompt for each commit/event, even across process restarts.
- One OS owner and profile at a time, using both ledger and profile locks.
- A fixed ledger next to the profile, outside Kiro's mounted profile, records the
  attempted event before ACP starts and marks possible sending before prompting.
  Records are private mode-0600 files under a mode-0700 directory, fsynced on
  reservation and updates. They contain no credentials and are not committed.
- At most three attempts per UTC day per profile, with at least 15 minutes
  between attempts. Failed admission still uses an attempt slot. The ledger
  counts this bridge only; other Kiro usage is outside its view.
- Unresolved reservations, ambiguous sends, failed postflight accounting or
  unconfirmed process cleanup block **all later events** for that profile.
- A complete answer survives a failed after-response usage check. Do not resend
  it. Cleanup failure is explicit. No automatic retry or reset exists.

These are conservative attempt controls, not exact spending limits. Kiro usage
can lag, a cancelled request may consume credits, and a single request's credit
cost cannot be proven in advance. Zero incremental cost is the policy objective,
not a verified live billing guarantee. The required Free/no-overage state and
no-paid-fallback rule protect that objective without creating a paid commitment.

Review private ledger records on the host to recover the answer or investigate
an interrupted attempt. Do not delete/reset them to retry a possibly sent
request. Resolve actual usage and cleanup before considering a separately
reviewed recovery change. Deleting a ledger or choosing another profile defeats
local replay protection and is not a supported retry mechanism.

## Verification scope

`python3 -m unittest discover -s ci/tests -v` runs the offline runner tests and
new review tests. Fake peers exercise real ACP stdio negotiation, usage checks,
configuration, one prompt, tool cancellation and process cleanup. They accept a
synthetic 4,000-credit bonus but never claim to read the user's balance.

Coverage includes default-off and exact-consent gates, stale/future/tampered
packets, clean-source checks, bounded files, duplicate JSON keys, symlinks/FIFOs,
exclusive private outputs, paid/unknown/exhausted account rejection, complete
answer retention after accounting failure, replay/concurrency/cooldown/daily
limits and crash reservation blocking. Existing bridge tests remain unchanged.
The normal 16-suite offline runner discovers these tests without ever invoking
the live review command. Passing them is not live ACP or Crew acceptance.
