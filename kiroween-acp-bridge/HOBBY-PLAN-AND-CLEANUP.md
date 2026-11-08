# Hobby admission and emergency cleanup

Offline engineering correction, 8 November 2026. This supersedes the earlier
claim that the app needs a 60-second remaining-quota or billing-charges feed.
No provider or Kiro execution is evidence for this change.

## The correct cost distinction

Vercel documents that Sandbox and Blob on Hobby stop at the free allowance
instead of charging additional usage. A verified current Hobby plan therefore
establishes the relevant no-paid-overage policy. Published monthly allowances
are not the remaining allowance, and daily billing charges cannot establish a
fresh current plan or a spend cap.

`vercel_hobby_plan.mjs` reads the authenticated official
`GET https://api.vercel.com/v2/teams/{teamId}` response, checks the exact team and
`billing.plan === "hobby"`, and emits a small plan observation. The observation
uses request start time conservatively and expires after 60 seconds; it does not
assert any future period of guaranteed Hobby eligibility. Redirects, cached
responses, wrong/missing plans and malformed/oversized responses fail closed.

The reader needs a separately approved credential for that official API. It
neither creates one nor assumes deployment OIDC grants account API access.
The currently connected tool's sanitized team result omits billing information
and cannot replace that response. This adapter is unmounted and was tested only
against fake responses, so the account API binding is not operationally verified.

`hosted_pilot_journal.mjs` now takes `planEvidence`, checks the same fresh plan
sample before each store operation and reserves against small **local lifetime
pilot limits**, not claimed live provider quotas. These are at most twenty
workers, one at a time, ten minutes each; usage never refunds on stop. They bound
this application, not other team usage. Provider quota exhaustion means capacity
unavailable, never permission to upgrade or use a paid fallback. Kiro's own
account/free-credit gate is separate and unchanged; its live schema remains
unverified until a compatible official runtime advertises the extension.

This is not an unconditional monetary guarantee against an administrator changing
the account to a paid plan between the check and operation, or while a VM runs.
The approved pilot workflow must remain Hobby and must not change billing. The
software never upgrades, buys credits or switches to a paid fallback. A plan
change stops admission; existing VM cleanup remains necessary.

## Cleanup must not wait for admission

There are three separate logout outcomes:

1. **Local cookie cleared.** A strictly same-origin logout removes the cookie even
   when account/Blob access fails. This does not invalidate a copied cookie.
2. **Original worker stop acknowledged.** A trusted process-local registry retains
   only an already verified original nonpersistent Session handle, opaque owner
   hashes and expiry. Cookie and CSRF hashes must both match. It can stop that
   original session without Blob, plan/quota reads, a new VM lookup, resume or
   commands. It validates the returned session identity and terminal status;
   errors, unexpected snapshots and hard Promise deadlines remain unconfirmed.
   Token refresh cannot leave the stop wait unbounded. It does not
   blindly repeat an uncertain stop or claim forensic credential erasure.
3. **Durable revocation confirmed.** Only a successful permitted Blob transaction
   establishes this. Unknown or paid plans still prohibit Blob reads/writes,
   including cleanup bookkeeping, rather than silently spending to clean up.

`vercel_kiro_transport.mjs` registers a verified Session when the optional shared
emergency registry is supplied by the host. Without that registry it retains
its existing direct stop on in-flight failure. The controller can use the same
registry on logout before trying the ledger. Transport awaits bounded stop
completion before returning so a Function does not freeze a merely queued stop.
Its error result distinguishes
local cookie clearing, durable revocation and stop acknowledgment.

The registry is deliberately not a durable store or a new authentication system.
A cold/different Function instance has no such handle and reports cleanup
unconfirmed. A failed durable revoke can leave a copied cookie authorized for
its **existing original worker** until stop, revocation or immutable expiry.
This is not immediate revocation and must not be presented as successful logout.

Cross-instance recovery now reads the provider's supported `listSessions`
history for the exact original persisted session ID. It never resumes, executes
commands or repeats an uncertain create/stop. A verified terminal session without
a snapshot lets one CAS transaction mark the lease stopped and revoke its owner
login. Missing, ambiguous, snapshotted or nonterminal evidence remains unresolved
and consumes the global single-worker capacity. At most four pages of fifty
sessions are inspected under a five-second deadline. An uncertain create/bind
with no durably recorded original session ID still requires manual verified
resolution; absence or a guessed identity cannot release its reservation.

New browser cookies are issued only after the user's explicit consent and a
successful durable worker allocation/bind. Internal drafts never expose a secret
on failure. Every login has one-ever worker reservation, a ten-minute absolute
lifetime, no renewal, and expiry checks on allocation, binding and runtime work.
Legacy cookies without the new creation timestamp are rejected. A copied cookie
cannot allocate a replacement after its original worker stops. This closes the
unused-cookie allocation case without pretending that disconnected storage can
provide instantaneous global revocation. No scheduler or global outage latch is
claimed. These recovery rules have offline evidence, not live Kiro acceptance.

## Older empty-worker cleanup is also session-bound

The allocator now verifies the created worker is nonpersistent and records its
actual original session ID during bind. Release and reconciliation use that ID,
verify current nonpersistence, and require a terminal response for that same
session without a snapshot. A named-worker lookup alone is not enough. Legacy
records without an original session ID remain unconfirmed for manual review;
they are never guessed safe or stopped under a replacement identity. The
allocator makes one application create call but does not claim the SDK makes
only one HTTP attempt.

## Image and egress remain separate gates

An archive SHA-256 is not a VM-image digest or evidence of process isolation.
The allocator stays network-denied. No new Kiro egress rules, TLS trust roots,
transform credentials, binary installation or diagnostic execution are enabled.
SNI-only domain allowlisting must not be treated as protection against domain
fronting without verification of the provider's TLS/HTTP enforcement and the
native client's supported CA trust behavior.

## Evidence and sources

Focused tests use explicit fake team responses, Blob/Sandbox doubles and existing
fake Kiro adapters. They cover missing/paid/stale plan, no quota inference,
provider-source failure, strict original-handle cleanup, wrong-owner and CSRF
rejection, local cookie clearing versus durable revocation, stalled credential and Blob
operations, late writes after timeout, and zero Blob I/O on
unknown/paid plans. No full repository, browser, SDK/account, live Kiro or VM
isolation acceptance is claimed.

- https://vercel.com/docs/sandbox/pricing
- https://vercel.com/docs/vercel-blob/usage-and-pricing
- https://vercel.com/docs/rest-api/teams/get-a-team
- https://vercel.com/docs/sandbox/sdk-reference
