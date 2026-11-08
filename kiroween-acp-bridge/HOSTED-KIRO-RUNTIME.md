# Concrete Vercel Kiro runtime, still gated

8 November 2026. Assistant-authored implementation; no live Kiro execution.

## Provider setup actually completed

The owner approved creating and connecting one private bookkeeping store.
`second-life-private-pilot` (`store_eWBEdhNXfXWPyuG7`) is private, in iad1, and
connected only to the `second-life-private-preview` project's Preview environment.
Connection `spc_bhpN6nrUAPMp4Zsh` uses workload OIDC. The connection's read-write
API-token checkbox was off; only `BLOB_STORE_ID` and `BLOB_WEBHOOK_PUBLIC_KEY`
were listed. No token was inspected, exported or added to the application.
The provider may retain a default store-level token; this is not a claim that
such a token does not exist.

The authenticated dashboard showed Hobby and 3/2,000 advanced operations used,
0/10,000 simple operations, 0 B/1 GB stored, and 0 B/10 GB transferred. This is a
point-in-time observation, not application-readable billing evidence. A new
Preview deployment is needed to receive the connection variables. No production
publication, account upgrade, paid service or Kiro model request occurred.

## Concrete implementation

- `hosted_vm_runtime.py` runs one fresh per-VM `/profile`, a private Unix socket,
  and the existing `PrivateKiro` adapter. The official CLI path and command
  arguments are fixed. The process receives a minimal environment with no
  inherited cloud tokens, operator profile, or proxy credentials. Existing
  no-tools, safe-session negotiation, free-only preflight and postflight checks
  remain unchanged. It is not a replacement for provider VM isolation.
- `vercel_kiro_transport.mjs` uses the actual Sandbox 3.9.1 detached-command stdin
  interface. It retrieves without resume, verifies the original session ID,
  and calls the original Session directly. It never calls a Sandbox method
  that could auto-resume another VM under the same name. No worker port opens.
- Request text enters only the relay's stdin, not command arguments, Blob,
  runtime environment variables or application logs. The relay exports only a
  strict sanitized response schema. Raw native CLI logs, credentials and
  provider handles are not browser responses.
- The durable journal atomically binds each worker's original VM session and
  claims each operation. It permits one operation at a time, retains attempted
  IDs, caps operations at 64 for each worker, rechecks revocation on completion,
  and blocks/enqueues cleanup after uncertain results. No prompt text or answer
  is stored in the ledger.
- Host abort/deadline cancels control-plane calls, attempts to kill the relay,
  and stops the bound VM session after verifying nonpersistence. An uncertain
  stop stays cleanup-due; the application does not claim credential erasure.
  An absolute deadline travels inside each request. The VM checks it at receipt,
  before every ACP send and before each pipe write, with a terminal deadline
  timer. Delayed free-credit checks cannot start a new prompt after expiry.
  Cancellation cannot retroactively prevent a request dispatched while stop was
  pending, and does not prove an in-flight model request used no credits.
- The SDK may retry creation of an empty relay process. That process has no
  request until stdin arrives and exits after 45 seconds without it. The
  application does not resend prompts. The SDK's offset-based stdin mechanism
  is not represented as a guarantee of network-level exactly-once delivery.
- `vercel_deployment_identity.mjs` provides the real `jose.jwtVerify` and
  `@vercel/functions/oidc` binding. It pins the team issuer, audience, RS256,
  project/owner/preview claims and subject. Workload identity is neither a
  visitor account identity nor proof of a free plan.

A reviewer found and fixed a pre-existing journal issue: a quota reservation
could consume an earlier billing sample while validating a different sample.
Each transaction now uses the same verified sample for its reservation.

## What is deliberately not enabled

The existing allocator/controller remain an empty-worker private pilot, not an
exposed hosted sign-in service. New runtime modules are not mounted and have no
environment flag that turns missing evidence into permission.

Before live activation, these concrete requirements remain:

1. Resolve a genuinely reviewed immutable Kiro-capable image digest, exact
   official CLI version and Kiro-only egress allowlist. Managed mutable image
   names do not satisfy this. The runtime's root-owned gate is a provisioning
   assertion, not proof that isolation, metadata blocking, no mounts, no snapshots
   or destruction actually happened.
2. Verify the authenticated current-plan API binding described in
   HOBBY-PLAN-AND-CLEANUP.md. The new adapter reads actual Hobby identity; it
   does not require or fabricate fresh remaining quota from daily charges.
   Credentials and live account API behavior remain unverified. Workload OIDC
   does not itself establish account API authorization or the current plan.
   Cross-instance terminal-history recovery and single-use ten-minute sessions
   now have offline tests. Validate them against the actual provider before
   enabling the pilot. Failed revocation remains unconfirmed, and missing
   original IDs keep uncertain allocations blocked for manual resolution.
3. Validate actual SDK package bindings and provider behavior, then an isolated
   empty-VM create/inspect/stop test with `persistent:false`. No native Kiro
   diagnostic was retried; the earlier uncertain/denied diagnostic stays closed.
4. Mount the authorized private API, complete a user-owned official device login,
   verify free-only capabilities and one explicitly approved prompt, and test
   separate browser sessions, revocation, cancellation and cleanup. These tests
   have not been run, so hosted sign-in/inference are not claimed working.

## Verification scope

See HOBBY-PLAN-AND-CLEANUP.md for the later cost and cleanup correction.
Focused Node tests use explicit official-SDK-shaped doubles. Python tests use
fake adapters and pipes; they never execute the native CLI. They cover original
session binding, wrong owner, concurrent claims, revocation, replay prevention,
expired requests, partial/stalled stdin, safe response schemas and scope claims.
This sparse recovery workspace cannot run the repository's full committed-tree
aggregate gate. Focused checks are not full repository, browser, live-account,
provider-isolation or billing acceptance.

Official interface references:
- https://vercel.com/docs/sandbox/sdk-reference
- https://github.com/vercel/sandbox/releases/tag/%40vercel%2Fsandbox%403.9.1
- https://vercel.com/docs/sandbox/concepts/images
- https://vercel.com/docs/vercel-blob/using-blob-sdk
- https://vercel.com/docs/vercel-blob/usage-and-pricing
- https://vercel.com/docs/oidc/api
- https://vercel.com/docs/oidc/reference
