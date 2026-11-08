# Hosted own-account Kiro: implementation decision

8 November 2026. Assistant-authored engineering. **Not a working hosted Kiro connection.**

## Decision

Use the supported Kiro ACP interface in one short-lived, isolated worker per
signed-in app session. Keep all account credentials inside that user's worker.
Use the official CLI-owned device authorization flow; the user signs in on the
provider's page. Never create an unofficial OAuth client, collect a Kiro password
or API key in this app, lend the developer's account, expose the existing loopback
service, or make the fake lifecycle prototype a production provider.

The hosted preview remains static with account actions unavailable. The existing
Linux-only private integration and its fail-closed safety/free-credit checks are
unchanged. The earlier native diagnostic denial was not retried. No cloud worker,
new credentials, model call, software install or account/billing change was made.

## Verified support and remaining limits

- [Kiro ACP](https://kiro.dev/docs/acp/) explicitly describes custom integrations,
  negotiated capabilities and client-owned local or remote transport. The running
  server's capabilities remain authoritative. ACP is the appropriate supported
  interface for this editor; its existence alone does not prove this app works.
- [Kiro authentication](https://kiro.dev/docs/getting-started/authentication/)
  supports remote device flow, including Builder ID. Sign-in must be to the
  current user's fresh worker. API keys are a separate paid-plan feature and
  are not needed for this proposed flow.
- [CLI ACP sign-in](https://kiro.dev/docs/cli/acp/) requires reconnecting the ACP
  process after login, then successfully creating a session. Merely obtaining a
  device code or a successful login process exit is not a ready connection.
- [Vercel Sandbox pricing](https://vercel.com/docs/sandbox/pricing) provides Hobby
  allowances and says additional Hobby usage is not charged; creation pauses at
  quota. Pro usage can be billed after its credit is consumed. Read-only account
  inspection on 8 November showed the existing OlsOls4 project team on active
  Hobby, with displayed Sandbox usage at zero: 5,000 creates, 5 CPU hours,
  420 GB-hours memory, 20 GB transfer and 15 GB snapshots available. The display
  can lag an hour. These are observed account facts, not a permanent allowance.
- [Vercel fair use](https://vercel.com/docs/limits/fair-use-guidelines) restricts
  Hobby to personal/noncommercial use. Eligibility of this prize-bearing
  competition project has **not** been established. Do not provision it on Hobby
  until that question is resolved. A paid-plan upgrade is not authorized.
- [Sandbox SDK](https://vercel.com/docs/sandbox/sdk-reference) defaults to
  persistence, which can snapshot credentials. Always set `persistent: false`.
  The new boundary also disables network and exposed ports. Deployment OIDC
  selects the SDK's account/project; a project label by itself cannot override
  that scope. No deployment token is injected into a VM.

The two billing checks are independent: Vercel worker admission does not prove
Kiro free usage, and Kiro credits do not pay for Vercel hosting. No broader
perpetual zero-cost claim is made.

## Concrete code added

`vercel_worker_allocator.mjs` contains a real SDK allocation/release boundary,
not fake Kiro replies. It intentionally has **no execution, login, credential,
prompt or network-enable method**. It is server-only and imported by no server,
browser bundle or build configuration. No SDK dependency was installed. A future
host must pin and audit the SDK before using the module.

The only supported allocation is an empty, digest-pinned reviewed image, one vCPU,
no source repository, no host environment, no ports, no snapshots, no mounts,
network denied and a provider-enforced timeout no longer than ten minutes. The
client receives an opaque lease reference and `liveKiro: false`, never a provider
object, worker name, credential or fake connected state.

Before creation, trusted host dependencies must independently verify deployment
scope and atomically reserve a durable owner-bound lease plus fresh Hobby billing
capacity. Unknown or paid plans, mismatched scopes, stale evidence, unverified
noncommercial eligibility and insufficient reservations fail before SDK calls.
Evidence fields are a contract for trusted server code, **not proof by themselves**.
Never deserialize these objects from a browser request or use the test doubles
as app middleware.

A create has one attempt. If its outcome is uncertain, the durable unique name and
reservation remain quarantined. Cancellation, expiry or rejected commit after
allocation stops the returned VM. Failed cleanup is not reported as success.
Release requires the same issuer, tenant, subject and login session, obtains the
worker with `resume: false`, and calls only `stop()`. It does not restart a worker
to clean it up. Error responses use fixed codes, not provider exception strings.

This layer does not prove provider containment, quota atomicity, data erasure,
real authentication, pricing eligibility or SDK integration. Provider TTL bounds
orphan lifetime; it is not an exact deadline tied to the user's auth expiry when
startup or host failure intervenes. The app must reject expired leases and a
durable reconciler must stop orphaned workers. SDK stop acknowledgement is not
forensic credential-erasure evidence.

## Required host contracts before any rollout

There is deliberately no default implementation of these dependencies:

1. `verifyDeploymentScope()` verifies the current deployment's OIDC identity and
   returns its real team and project IDs. It must not just echo configuration.
2. `journal.reserve()` is a durable transaction binding `(issuer, tenant,
   subject, loginSession)` to a fresh unique name, opaque lease, absolute expiry,
   reviewed image and current billing record. It checks revocation, global/user
   quotas, active workers, reserved capacity, billing changes and previous
   uncertain outcomes. Parallel processes must not over-allocate. Failure denies.
3. `journal.bind()` atomically transitions a reserved lease to active only while
   that login and lease remain valid. Logout must tombstone the login and stop
   its current worker, including allocation/commit races.
4. `lookup`, `claimStop`, `quarantine` and `stopped` persist and compare state
   transitions. `claimStop` must be atomic. Failed/uncertain creates remain
   capacity-consuming until provider reconciliation; never delete or recycle
   their name. Confirmed stop does not refund consumed monthly usage.
5. Scheduled reconciliation handles process crashes, session expiry, revoked
   logins and provider errors independently of browser activity. Expired users
   cannot call `release`; trusted cleanup uses the durable lease records instead.

## Remaining work to make actual hosted sign-in

- Resolve Hobby eligibility or identify another explicitly approved no-charge
  provider. Revalidate actual plan and available capacity at admission.
- Implement verified app sign-in/session cookies, CSRF, logout/revocation,
  transactional durable leases/quotas and reconciliation. Vercel preview access
  control is not a substitute for end-user application authentication.
- Build and review a credential-free immutable worker image and a separate
  narrowly scoped ACP transport. Review its provenance, no-tools configuration,
  process boundary and network allowlist. Do not reuse the old one-owner service
  as an internet-facing multi-user server or weaken its isolation checks.
- Add user-initiated official device login with strict device-link validation,
  then a separate ACP reconnect, safety negotiation and authoritative free-usage
  check before any explicitly reviewed prompt. Model output is untrusted text.
  Never snapshot or reuse a signed-in profile between users. A ten-minute worker
  expiry means users may need to sign in again; explain that before consent.
- Run end-to-end verification for two different users, expiry, cancellation,
  failed login, denied consent, quota exhaustion, logout during allocation and
  prompts, cross-user access, failed cleanup and content/credential leakage.
  Only then enable a hosted account button and claim hosted Kiro works.

## Local verification

Run this independent, offline SDK contract suite:

```sh
node --test kiroween-acp-bridge/tests/test_vercel_worker_allocator.mjs
```

It uses explicit SDK and journal doubles, makes no network requests and does not
start Kiro. It verifies fixed allocation options, immutable plans, expiry,
owner/scope binding, fresh zero-cost evidence, reserved capacity, no implicit
infrastructure, no automatic retries, late cancellation, cleanup uncertainty and
release without resume. These tests must be added to the main aggregate gate
when this server-only module is integrated. The existing Python bridge suites
and UI tests are separate and unchanged.
