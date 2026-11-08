# Hosted Kiro companion: offline lifecycle prototype

**8 November 2026. Fake workers only. Disabled by default. Not deployed.**

This prepares one piece of a future own-account hosted companion: how the app
would bind, limit and destroy a temporary user's worker. It does **not** add
hosted Kiro login or chat. The current hosted UI still disables account actions;
`serve_kiro.py` remains the separate one-owner, loopback-only service. Neither
server imports this prototype. No existing isolation or free-only check changes.

## What exists

`hosted_kiro_prototype.py` is a pure in-memory Python library and an unmounted
JSON request contract. Constructing `HostedSessionPrototype()` leaves it disabled.
Only explicit Python `enabled=True` enables inert fake workers. There is no
environment toggle, provider factory, HTTP listener or deployment configuration.
It cannot import/launch Kiro, provision a machine, use the network, read a profile,
store a credential, install software or change billing. Its response is always
the same `[FAKE WORKER]` literal with `mode: fake-only` and `liveKiro: false`.

Implemented contracts:

- Trusted app middleware supplies a `VerifiedAppSession`. Identity is the tuple
  `(issuer, tenant, subject, login_session)`. Request bodies cannot select a user,
  profile, CLI, provider, command, worker or another account. User quotas use
  `(issuer, tenant, subject)`, so another login session does not reset them.
- Opaque 256-bit session handles are only references, never authorization.
  Unknown and other-owner handles both return the same 404. Each request resolves
  the app login anew. Exact HTTPS origin, same-origin fetch checks and per-login
  CSRF token matching guard the unmounted request contract. The fake resolver in
  tests is not real authentication.
- Defaults: one active worker/user, three creates/hour, twenty prompt attempts/
  hour/user and twenty/session, 128 session records and 128 quota records.
  Limits are positive integers with hard upper bounds. Allocation and counters
  are atomic within this single process. Failed dispatched attempts count;
  duplicates and concurrent prompts cannot dispatch twice. No automatic retries.
- Maximum session lifetime is ten minutes and never exceeds the initial app
  session expiry. Idle expiry is two minutes. Status polls do not extend it.
  The host scheduler seam `sweep()` destroys expired fake workers without new
  user traffic. There is deliberately no deployed scheduler or background idle
  reaper here. Expiry is also checked on API access and response completion.
- In-flight prompts have a thirty-second maximum, a real cancellation timer and
  a final absolute-deadline check that rejects late replies even if the timer
  callback was delayed. Input is capped at 24,000 characters. A trusted request
  disconnect event, explicit cancellation, logout/revocation, expiry or shutdown
  destroys the fake worker and suppresses its late response.
- Destruction clears the fake worker's temporary state. A false/exceptional
  cleanup result quarantines the record and blocks further allocation for that
  principal, even after login/window changes. It still occupies global capacity;
  cancel/reconnect never treats unknown cleanup as success. Shutdown reports
  whether every cleanup was confirmed.
- Revocation records a login tombstone under the lifecycle lock before cleanup.
  Requests whose authentication resolved just before logout cannot allocate a
  new worker afterward. Tombstones remain for the process lifetime and are
  capped at the user-record limit. Exhaustion closes the entire prototype and
  reports cleanup results rather than forgetting revocations. Ordinary logout
  churn can therefore make this demo unavailable; this is intentionally not
  production revocation infrastructure.
- Response envelopes contain only approved fields. Auth/session objects have no
  diagnostic repr, raw exceptions are never returned, error codes/statuses are
  allowlisted, arbitrary worker output is rejected and prompts are never echoed
  or retained in the fake worker. No logs or persistent audit store are created.
  `Cache-Control: no-store` and no CORS headers are returned. This is not a general
  secret scrubber for future real model text; that path does not exist here.

The contract accepts only create/status/delete and an explicitly consented text
prompt under `/prototype/kiro/sessions`. These strings are **not installed web
routes**. There is no fake login flow that could be confused with AWS consent.

## Verification

From `kiroween-acp-bridge`:

```sh
python3 -m unittest discover -s tests -p 'test_hosted_kiro_prototype.py' -v
```

52 focused tests pass against fake workers and fake verified-session middleware.
Coverage includes concurrent creates/prompts, tenant/issuer/user/login binding,
expiry with no new user requests, shortened auth lifetime, idle polling,
reconnect-resistant quotas, bounded records, revocation, cancellation/late results,
actual one-second timeout, delayed-timer rejection, timer-start failure,
cleanup uncertainty, logout/allocation races, bounded revocation tombstones,
unexpected worker envelopes, error redaction, duplicate JSON/
headers, exact origin/CSRF and default-off/unmounted invariants. The regular
`ci/run_dev_checks.py` bridge suite discovers these tests automatically.

Independent review identified a delayed-timer race and error-class diagnostic
leak and confirmed the logout/allocation race; all have targeted regression
tests. This proves only the stated offline
contracts. It does not prove provider behavior, actual process destruction,
credential erasure, real authentication, browser acceptance, distributed quotas,
hosted tenant isolation or zero-cost production operation.

## Integration seams and production gates

Do not expose the existing loopback service through a reverse proxy or tunnel.
Do not point this fake module at a CLI, import an operator's account, or remove
the hosted UI block to make the prototype look functional. A reviewed production
implementation needs all of the following before a real-account test:

1. **App authentication and transport:** verified issuer/audience/session expiry
   and revocation; secure HttpOnly SameSite cookies, CSRF provisioning/rotation,
   TLS, strict proxy trust, Host/header/body/framing limits and request timeouts.
   The middleware alone derives tenant/user/login IDs. It calls the trusted
   `revoke_login()` hook when logout/revocation occurs, including for an in-flight
   request, and supplies the actual request disconnect event.
2. **Durable ownership and limits:** transactional distributed quotas and worker
   leases, replay protection, bounded ingress concurrency, scheduled expiry
   sweeps and authoritative restart recovery. In-memory state resets on restart
   and is not a production quota or orphan-worker control. Cleanup failures need
   operator reconciliation, not deletion of the quarantine record.
3. **Real isolated workers:** a separately reviewed launcher with distinct
   UID/container or VM boundary, no shared home/profile, encrypted per-user
   credential storage and keys, minimal operator access, filesystem/PID/resource
   isolation, egress controls, hard worker TTL and verified destruction. Preserve
   the current tool-less agent, denied file/terminal/tool capabilities and safe
   session settings; never use unsandboxed fallback. Test cross-tenant access and
   hostile worker output, not just cooperative Python objects.
4. **Own-account Kiro authorization:** each AWS device authorization belongs only
   to its authenticated user's worker. Passwords/tokens never enter the browser
   app. Verify the currently supported hosted usage and licensing, actual CLI
   login/config/usage/prompt flow, account changes, expiration, revoke/logout,
   safe output filtering and deletion behavior. No real Kiro flow is tested here.
5. **Two separate cost boundaries:** Kiro free-plan/no-overage checks remain
   mandatory, and hosting itself needs a verified allowance plus an enforced
   stop before charges. A credit reserve, free tier, alert or one successful
   prompt is not a hard zero-cost guarantee. This prototype adds no paid service
   or model call, but does not establish that a real hosted service can cost £0.

Only after those gates should a new authenticated hosted API be connected to a
separately designed UI mode. The private loopback pairing token must never be
sent to a hosted origin. Compilers and emulators remain browser-local.
