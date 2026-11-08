# Protected Kiro pilot: durable session and lease implementation

8 November 2026. Assistant-authored, based on source `2bc416e6`.

**This is not live Kiro sign-in.** The new modules are not mounted in the hosted
preview. No provider resources, credentials, Kiro process or model request were
created. Existing isolation and free-usage guards remain unchanged.

## What this implementation now does

`hosted_pilot_journal.mjs` implements the allocator's actual durable journal using
one private Vercel Blob, rather than requiring another developer to implement a
database interface. Uncached reads obtain content and its ETag together. Every
update uses an atomic conditional write. Only a definite precondition conflict
is retried, at most four attempts. An unknown write outcome is not replayed.

`hosted_pilot_controller.mjs` provides a Fetch-compatible request handler and
cleanup operation. Together with `vercel_worker_allocator.mjs`, it implements:

- Random browser-session secrets in Secure, HttpOnly, SameSite=Strict, host-only
  cookies. Only hashes of those secrets are stored. Sessions last twenty minutes.
- CSRF checks, exact HTTPS origin/route checks, bounded fixed request bodies,
  cache-disabled responses and fixed error codes. Request bodies cannot select
  another user, provider, command, profile, credentials or SDK options.
- Ownership checked from durable state on each request. A second Function
  instance can verify the same cookie without process-local state.
- One worker across the entire protected pilot, twenty lifetime allocations and
  sixty-four lifetime browser sessions. These are deliberate small-pilot limits,
  not resettable per-cookie quotas. Uncertain workers continue occupying capacity.
- Atomic worker reservation, account/project scoping and nonrefundable resource
  counters. The current allowance and every prior pilot reservation are checked
  conservatively; stopping a worker never returns consumed monthly credits.
- Logout revocation committed before provider cleanup. An in-flight allocation
  cannot bind after logout. Existing quarantine or concurrent cleanup is reported
  as unconfirmed, never as successful sign-out cleanup.
- Durable, thirty-second cleanup claims with fencing tokens. Another instance
  can reclaim a claim after a host crash. A stale completion cannot overwrite a
  newer claim. Cleanup retrieves without resuming and only stops the same worker.
  Uncertain create/lookup/stop outcomes quarantine the record for reconciliation.

The allocator remains network-denied and cannot execute Kiro. Successful worker
allocation explicitly returns `isolated_empty_worker`, `liveKiro: false` and
`signInAvailable: false`. The controller has no login or prompt endpoint.

## Identity scope: private pilot only

These cookies authenticate possession of a browser session. They do **not**
verify a human identity, a Vercel account identity or a Kiro account. All API
routes must stay behind the existing Vercel-login-protected preview, including
every alias. The global worker cap intentionally avoids relying on resettable
guest identities for quotas. Do not expose this controller publicly or describe
it as public multi-user authentication.

No second third-party login service is required for this narrow pilot. Kiro's
own official sign-in remains the intended account flow once the real worker
transport is verified. General public access would require separately reviewed
identity/abuse controls and a suitable hosting plan.

## Provider support checked

The [Blob SDK](https://vercel.com/docs/vercel-blob/using-blob-sdk) supports private
reads with caching disabled, returns the body's ETag, and supports conditional
writes. Connected private stores can use deployment OIDC instead of a static
read/write secret. The code never receives or forwards a Blob token.

[Blob Hobby pricing](https://vercel.com/docs/vercel-blob/usage-and-pricing) includes
storage and operation allowances, does not charge additional Hobby usage, and
blocks access at its limits. This is separate from Sandbox quotas. The new
journal refuses to contact a store without fresh trusted evidence of the exact
store/team/project, Hobby plan and permitted noncommercial usage. Evidence
objects are trusted host inputs, not proof created by accepting JSON from a
browser. No actual Blob store or allowance has been verified or connected here.

The [Sandbox SDK](https://vercel.com/docs/sandbox/sdk-reference) supports detached
commands with writable stdin and streamed output. A future ACP transport can
therefore use the native SDK control plane without opening a public worker port.
Writes may partially reach a process before failing; the transport must not
replay an uncertain prompt. No command APIs are called by this implementation.

## Exact next actions and approvals

Do not add another generic backend layer before resolving the following gates:

1. **Resolve hosting eligibility.** Existing account inspection showed active
   Hobby and unused displayed Sandbox allowance, but the prize-bearing project's
   eligibility under [Vercel fair use](https://vercel.com/docs/limits/fair-use-guidelines)
   is unresolved. No code or user approval can establish a provider's terms.
   If clarification from Vercel is needed, obtain approval before sending an
   external support request. Do not upgrade, start a paid trial or assume credits
   eliminate future charges.
2. **Approve the specific private storage connection.** After eligibility and
   current Blob allowance are checked, the required setup is one private Blob
   store connected only to the protected preview project through deployment
   OIDC. That grants persistent application read/write access and requires
   action-time approval. Store only session hashes, CSRF state, pseudonymous
   ownership, leases, revocation and counters. No Kiro tokens or prompts belong
   in Blob. The existing request does not waive this approval.
3. **Prepare and validate the real SDK/image binding.** Pin and install official
   SDK releases, verify their actual interfaces, approve a credential-free
   immutable worker image, and implement the real deployment-OIDC verifier and
   supported billing evidence source. The current connector's sanitized team
   response is not a usable plan/allowance API for the application. Test these
   dependencies before mounting the handler. A version string alone does not
   prove the image safe or Kiro capabilities compatible.
4. **Run a narrowly scoped isolated-provider acceptance test.** The first live
   test should allocate one empty network-denied, nonpersistent worker, verify
   its settings, stop it and inspect the result. This is not a replay of the
   earlier denied native diagnostic. No old account/profile may be imported.
   Start it only once the provider/cost/permission gates are satisfied.
5. **Implement the native ACP transport and account flow.** Use only fixed
   official CLI commands, a fresh per-session home and an explicitly reviewed
   Kiro-only network allowlist. Keep browser authentication on the official
   device page; the user personally grants the Kiro sign-in. Reconnect ACP after
   sign-in, negotiate the no-tools/safety capabilities, and verify allowed free
   usage before any explicitly reviewed prompt. Store only opaque command/session
   references in the ledger, never raw CLI logs or credentials. Do not change the
   existing free-usage gate to accept an unverified paid billing configuration.
6. **Prove the end-to-end flow before enabling the button.** Test two separate
   browser sessions, real user-owned login, free usage, a reviewed text request,
   logout during allocation/prompt, expiry, cancellation, quota failure, foreign
   handles and failed cleanup. Verify no profile reuse or snapshot. Only then
   publish a functioning hosted-sign-in claim or expose the UI controls.

The minimal user-facing permission, once step 1 is resolved, is permission to
connect that specific private store to that specific protected preview, with the
listed data and purpose. It is not permission to share their Kiro login with the
operator, create API keys, change billing or deploy a public service.

## Remaining operational limits

- All ledger access requires valid cost evidence. A plan/eligibility change,
  stale evidence, quota exhaustion or billing-source outage can block revocation
  and cleanup bookkeeping too. Provider hard TTL remains the final containment
  fallback. A reviewed, explicitly authorized cleanup plan for this failure mode
  is required before live login. The code does not silently spend to clean up.
- Record/worker caps do not cap request volume or Blob operations. Repeated
  authenticated polls still read Blob. Verify storage allowance and add suitable
  ingress limits before mounting. Private protection is not a replacement for
  rate control. No rate limit or paid firewall feature was configured here.
- Reconciliation runs explicitly and before allocation/logout; no scheduler was
  created. [Legacy Hobby Cron](https://vercel.com/docs/schedules/cron-jobs/usage-and-pricing)
  is daily and imprecise, so it is not a ten-minute cleanup scheduler. A bounded
  pilot can rely on provider TTL for VM termination plus supervised reconciliation
  for records, but cannot claim exact timed logout erasure or unattended recovery.
- A failed provider operation is quarantined rather than repeated automatically.
  A crashed cleanup claim can be reclaimed, but ambiguous provider results still
  require operator reconciliation. SDK stop acknowledgment is not forensic proof
  of credential erasure.
- The ledger is deliberately bounded and has no browser reset/delete operation.
  It will stop accepting new sessions/allocations at its lifetime caps. This is a
  short pilot, not a production retention or maintenance strategy.

## Verification

```sh
node --test kiroween-acp-bridge/tests/test_hosted_pilot.mjs
```

42 integrated offline tests pass with explicit Blob/Sandbox SDK doubles. They
exercise real controller/journal/allocator code, concurrent Function instances,
CAS conflicts, uncertain writes, owner isolation, strict requests, revocation,
logout/allocation races, cleanup failure, expiring claims, stale fencing, quota
preservation and bounded records. No provider, native Kiro or live login was
executed. The existing CI bridge Node discovery includes this test file.
