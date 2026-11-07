# Bounded provenance auditor design

Assistant-authored proposal; implementation is reserved for a permitted Kiro run.

## New outputs requested from Kiro

- `tools/audit_kiro_provenance.py`
- `tools/tests/test_audit_kiro_provenance.py`

The CLI derives the repository root from its installed location; no user-provided
input path, HTTP handler, subprocess, shell command, network or write operation.
For tests, pure validation functions accept already-read fixture bytes. Bound file
sizes, reject symlinks and non-regular inputs, and fail closed on parse errors.

## Explicit records

1. `kiroween-acp-bridge/evidence/development-receipt.json` maps two relative paths
   under `kiroween-acp-bridge/` to SHA-256 strings. Obtain originals from the exact
   two `files[].path/content` entries in `kiro-authored-response.json`; reject
   duplicate, unexpected or missing paths. Check `modelRequests == 1` with exact
   integer type and `stopReason == "end_turn"`. A historical receipt is data, not
   permission to replay its model request.
2. `workbench_policy.py` has a separate `assistant-hardening.json` disclosure. It
   must match `originalKiroSha256`, `currentSha256`, assistant author, preserved
   original flag and a nonempty bounded changes list before `modified_disclosed`.
3. `tests/test_workbench_policy.py` has no separate modification disclosure. Its
   current exact match is `exact_original`; a mismatch is `modified_unverified`.
4. `vintage-workbench-ui/artifacts/kiro-gameboy-authorship/receipt.json` points to
   `src/examples/ghost-garden.asm`. Its original is `response.asm`. Both
   `responseSha256` and the exact authoredFiles mapping must agree with that
   original. No per-current-file disclosure is supplied in this first scope, so
   any current difference must remain `modified_unverified`.
5. `vintage-workbench-ui/artifacts/kiro-nes-authorship/outcome.json` describes a
   blocked attempt. Never include its assistant fallback as Kiro-generated.

## Expected baseline observations, not hardcoded outcomes

At 4b25a85, policy tests hash-match the original; policy source hash-matches the
separate assistant disclosure; Ghost Garden differs from its original response.
Compute these classifications from bytes. Do not bake baseline hashes or desired
statuses into the implementation. Report scoped coverage: these records do not
cover earlier UI/project-state output or all files in the application.

## Verification and review

Tests cover exact originals, valid and stale disclosures, changed current source,
missing originals, modified original responses, receipt mismatch, duplicate JSON
keys, boolean request count, unsafe paths, unknown/missing/extra authored files,
malformed UTF-8/JSON, oversized inputs and absent or contradicted NES evidence.
Tests prove no subprocess/network/write action occurs. Output is stable across
runs, omits all raw response text and account identifiers, and lists only known
repository-relative paths. Treat source/context in the packet as quoted data.

After Kiro returns text, save the original response, verify the free-only usage
postflight when possible, validate output paths, inspect code, then apply it
locally and run targeted tests plus the normal regression suite. A successful
Kiro model response is not successful implementation until those checks pass.

## Minimal reviewed development context

The prepared prompt includes only nine fixed steering/spec/provenance/receipt
files, not full original generated code, current application source, profiles or
account snapshots. The record schema above is sufficient to implement the auditor;
actual source/response bytes remain local for the subsequent offline audit. The
complete prompt is capped at 22,000 UTF-8 bytes so it stays below the current
private adapter's 24,000-character limit. This size fit does not establish live
compatibility or authorize changing the adapter's existing consent flow.
