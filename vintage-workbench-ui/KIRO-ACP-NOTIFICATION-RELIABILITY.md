# ACP notification reliability and account-state correction

10 November 2026. Assistant-authored change against frozen candidate
`b0b9e618885b56eeb076fc201b25effd262109c6`. This is a separately tested local
candidate, not a new Kiro contribution, live-account acceptance, deployment or
complete final-commit release gate.

## Actual transport defect and fix

The prior adapter accepted a current-session `available_commands_update` when
it arrived in the same pipe read as an RPC response, but rejected the identical
notification when it arrived after that response and before the next request.
A fragmented valid notification could fail for the same reason. An actual
Python subprocess reproduced this timing dependency without starting Kiro.

`private_kiro.py` now uses the same JSON-RPC envelope and notification validator
during active requests and while draining queued data before the next RPC.
The drain is bounded by 250 milliseconds, 256 notifications and 256,000 bytes.
Fragmented frames must complete inside those limits. Truncated or malformed
data blocks the next RPC; it is not silently discarded or retried.

Session identity, tool/permission denials, verified safety settings and rejection
of unsolicited answer text remain enforced. Pending permissions receive a
cancellation, never an approval. Unknown optional notifications remain safely
ignorable. The drain is not a background listener: notifications that arrive
after it finishes are handled by the active request's shared validator.
Free-credit checks, consent, prompt limits, no automatic retries and profile
isolation are unchanged.

## Current account-state diagnosis

This section supersedes the sign-in diagnosis in the dated
[7 November ACP contract checkpoint](KIRO-ACP-CONTRACT.md), without changing
its historical record or tests-as-run evidence.

An advertised `authMethods` list describes available authentication methods,
not the account's current signed-in state. The retained real 3.1.0 startup
investigation found those methods even after a successful saved-login check.
Missing `_kiro/account/getUsage` therefore now returns
`free_usage_capability_not_advertised`, with no signed-in or signed-out claim.
An actual ACP authentication-required error remains separately diagnosed.

The [official V3 migration guide](https://kiro.dev/docs/cli/v3/acp-migration/)
requires runtime capability negotiation and maps usage to the advertised
`_kiro/account/getUsage` extension. Version numbers and auth descriptors do not
replace that advertisement. No alternative usage API is invented here, and no
slash command is sent as a model prompt to obtain account information.
Documentation checked 10 November 2026.

## Offline verification

- 13 new subprocess test methods pass, covering coalesced, delayed and fragmented
  notifications, split UTF-8, foreign sessions, unsafe settings, tools, permission
  cancellation, malformed envelopes, stray RPC responses, oversized data and
  notification floods.
- Three selected regression methods on the original source produced five
  expected failing subcases before this fix.
- All 259 bridge Python tests pass, with zero failures or skips. This includes
  the ACP/HTTP and existing private-adapter regressions.
- The patch applies to the frozen extraction and changed Python files parse.
  No existing model response, receipt or provenance record was edited.

Run the focused suite from the repository root:

```sh
python3 -B -m unittest discover -s kiroween-acp-bridge/tests \
  -p test_private_kiro_notifications.py -v
```

These tests launch only synthetic Python protocol peers. They do not launch
Kiro, sign in, use a model, inspect an account, spend credits or establish
real-browser acceptance. A final full-source aggregate gate and independent
review are separate requirements.

## Remaining live gap

The observed Kiro 3.1.0 runtime did not advertise the required usage extension.
That remains blocking. Historical [auditor](../KIRO-AUDITOR-RUN.md) and
[Foundry](../KIRO-FOUNDRY-IMPORT-RUN.md) developer requests used separately
authorized authenticated-portal preflight; they are not proof that this product
account-admission path works or that entitlement is current.

The product still needs an available authorized runtime with supported usage
verification, or a separately reviewed legitimate free-entitlement integration,
followed by an explicitly authorized end-to-end acceptance test. No billing,
authentication, runtime-fallback or free-only-policy change is part of this fix.
