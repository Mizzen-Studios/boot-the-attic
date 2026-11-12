# 8 November 2026: genuine Box run and reviewed auditor

The owner-authorized Box login and a single bounded Kiro CLI V3 development
request have now run. The request used a verified Kiro Free account with bonus
credits, the reviewed nine-file prompt, a deny-all text-only agent, an empty tool
catalog, and verified autopilot off, memory reflection off and content collection
disabled. No V2 diagnostic or unadvertised usage method was called.

The 120-second stream deadline interrupted the trailing summary. Both requested
file objects were complete and were recovered without altering their content;
there was no end_turn response and no automatic retry. Original output and later
assistant repairs are recorded separately. The repaired auditor passes 116 tests;
all 148 development-tool tests pass. The actual-record audit deliberately returns
exit 1 because current Ghost Garden differs from its original without a per-file
disclosure. It does not erase that warning or claim whole-project authorship.

The new auditor fixture suite is wired into offline CI. The required complete
clean-checkout product gate and main publication remain pending: the surviving
local snapshots lack required repository assets, and connector binary downloads
cannot recover a required large VICE archive. No incomplete-gate push was made.
See [the run and review record](KIRO-AUDITOR-RUN.md).

The material below is the retained **7 November preparation checkpoint**, not a
statement that no Kiro request has happened since then.

# Resume genuine Kiro development safely

Prepared 7 November 2026 on source baseline `4b25a85`. This is assistant-authored
preparation, **not a new Kiro development run**. No authentication, model request,
credit check, billing change, external upload or public deployment ran here.

## Blocker at the 7 November preparation checkpoint

The retained history records a failed official Kiro device-sign-in request caused
by an environment network restriction. The exact prior command, endpoint and full
outcome were not preserved sufficiently to justify replaying that action. The
current environment's permitted destinations still do not include Kiro/AWS.
No retry or alternate network route was attempted in this increment. Neither an
old receipt nor a new general request to use Kiro demonstrates that restriction
has been removed. The installed historical CLI/profile was not launched or read
for credentials, and no current balance was inferred from old usage snapshots.

The next live step requires legitimate supported access in the authorized
development environment and resolution of the prior-operation uncertainty. Use
an official permitted CLI/IDE sign-in flow, including any required user approval.
Do not alter network/security settings, create credentials, copy profile secrets,
introduce a paid headless API key, or route around the restriction to force it.
Official network guidance: https://kiro.dev/docs/privacy-and-security/firewalls/

## Concrete development task ready for Kiro

The specification at `.kiro/specs/verified-kiro-contributions/` asks Kiro to author
a deterministic offline provenance auditor and its adversarial tests. It will
separate exact original Kiro output, later disclosed changes, changed output
without a matching disclosure, invalid evidence and missing evidence. It will
also explicitly exclude the unsuccessful NES attempt from authorship claims.
The auditor itself has **not** been implemented by this preparation step.

The three baseline observations are useful checks, not hardcoded requirements:

- Policy tests match the original Kiro-authored hash.
- Policy source differs from the original but matches the separately disclosed
  assistant hardening.
- Current Ghost Garden source differs from its preserved Kiro original, so exact
  current-file authorship must not be claimed from the original receipt alone.

This scoped audit cannot prove the provenance of every file, independently attest
the remote generator, establish competition eligibility or supply current credits.

## Prepare and inspect a packet locally

From the repository root:

```sh
python3 tools/prepare_kiro_development.py --output /tmp/second-life-kiro-task.json
python3 -m unittest discover -s tools/tests -p 'test_prepare_kiro_development.py' -v
```

Choose a new output filename. The helper refuses to overwrite files or symlinks,
writes mode 0600, reads exactly nine allowlisted regular UTF-8 files, rejects
symlinked source components, and makes no network request or subprocess call.
It retains exact source byte counts/hashes and hashes the complete quoted prompt.
The context contains steering, requirements, design, task status and bounded
historical provenance/receipt metadata. Full generated/current source and account
snapshots are omitted. The prompt is capped at 22,000 UTF-8 bytes, below the
existing private adapter's 24,000-character input limit.

The resulting JSON is explicitly `prepared_not_sent`. Review its `prompt` and
`sourceManifest`; do not upload the whole repository or account profile instead.
Preparation is not transmission, a successful model run or a live acceptance test.

## Authorized run and integration checklist after the blocker is resolved

1. Verify current official CLI compatibility, account identity privately and fresh
   free-plan accounting. Preserve the existing fail-closed credit gate: Free,
   no enterprise/purchased credits/possible or enabled overages, complete numeric
   accounting and at least 20 free credits. Never upgrade or fall back to paid.
2. Select the text-only, deny-all-tools session, verify required safety settings,
   then send the exact reviewed bounded prompt once. Do not resend an ambiguous
   failed request. Account reconnect or credential creation has its own approval
   requirements and is not implicitly performed by this checklist.
3. Preserve the original response and before/after usage evidence in a new run
   directory. If the postflight fails, preserve the answer, mark the balance
   unknown and stop further prompts. Usage can lag; an observed delta is not a
   universal per-call price or guaranteed spending cap.
4. Validate the response contains exactly the two requested new files, inspect
   them without executing the response itself, then apply and test locally.
   Record assistant repairs separately from the original Kiro output.
5. Run the auditor on actual retained records, independently verify its report,
   and add it to deterministic CI. Keep tests and fake fixtures distinct from
   real model receipts; local CI passing is not hosted CI execution.
6. Back up completed work under the repository's current approved scope. Do not
   publish, submit, claim a live tutor, or enable a public Kiro service from this
   development preparation.

## Verification of this preparation only

- 17/17 deterministic packet-generator tests pass, including missing/oversized
  input, malformed UTF-8, source symlinks, FIFO rejection, exact byte hashing,
  no-network/no-subprocess checks, protected output and failure-without-output.
- 168/168 existing offline ACP/bridge/policy tests pass.
- The actual bounded packet was generated locally. Its source manifest and honest
  blocked record are in `vintage-workbench-ui/artifacts/kiro-development-preparation/`.
- Existing browser product source and all historical Kiro receipts are unchanged.
- No new model output, live account balance, new Kiro credit consumption, hosted
  CI run or browser/device acceptance is established by these results.


## Retired historical authorship commands

The old `kiroween-acp-bridge/kiro_development_run.py` executable and
`vintage-workbench-ui/request_kiro_ui.py`, `request_kiro_gameboy.py`,
`request_kiro_nes.py`, and `request_kiro_project_state.py` now refuse execution
before reading source, writing evidence or starting Kiro. Direct construction of
their shared historical `DevSession` is also disabled. These paths predate the
isolated deny-all-tools private adapter and must not be used as an alternate live
route. Original receipts and response files remain unchanged; historical source
and pure parsing/policy helpers are retained for inspection.

For new work, prepare the bounded offline packet above, inspect it, then use the
current isolated private setup in `vintage-workbench-ui/KIRO-PRIVATE.md` only
when access, account prerequisites and exact sharing approval are established.
For a CI-summary review, use the separate opt-in flow in `KIRO-CREW-CI.md`.
Neither preparation command starts a live model request.
