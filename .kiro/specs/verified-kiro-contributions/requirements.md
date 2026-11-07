# Verify Kiro contributions without inflating authorship

Status: assistant-authored development brief, 7 November 2026. **Not yet sent to
Kiro.** No Kiro authorship, hook execution or live credit use is claimed for it.

## Outcome

As the maintainer, I need a deterministic, offline report tying a small, explicit
set of historical contributions to saved Kiro responses and current source. This
will make development and CI evidence reviewable without inferring that every
later change or the complete application was written by Kiro.

## Acceptance criteria

1. Audit only the fixed policy-module, policy-test and Ghost Garden paths listed
   in the design. Never scan credentials, profiles, logs or arbitrary repositories.
2. Hash original UTF-8 response content, compare it with the historical receipt,
   and independently hash the current source. A receipt is not sufficient without
   its matching original output. Reject duplicate JSON keys and invalid schema.
3. Report `exact_original`, `modified_disclosed`, `modified_unverified`, `missing`
   or `invalid_evidence` per contribution. A disclosed modification requires both
   matching original and current hashes in the existing disclosure. Never turn a
   narrative provenance claim alone into an exact-current-source claim.
4. A valid historical contribution can have later modifications. Report those
   honestly rather than silently erasing the valid original or treating every
   difference as malicious. Missing/invalid evidence must fail the audit.
5. The blocked NES attempt is `no_authorship_evidence`, not generated source.
   The tool must not run a model, replay a request, check billing, or update files.
6. Include no credit-balance, eligibility, cryptographic-attestation, current
   authentication, browser, hosted CI or whole-project authorship claims. Hashes
   detect inconsistency in retained records; they do not independently attest
   which remote service generated them.
7. Use Python standard library, deterministic JSON and human-readable summaries,
   meaningful exit codes and fixture tests. Never execute code from a response.
8. Preserve every historical receipt byte for byte. Test fixtures must be clearly
   labelled synthetic. Record any later assistant repairs to Kiro's new output
   separately; do not overwrite the original generated response.
