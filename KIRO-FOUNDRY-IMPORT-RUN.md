# 9 November 2026: cancel stale World Foundry imports

## Scope and authorship

This local development change starts from candidate `7e70e480b4b70367b94ae89b59f0ca29e332e3e9`. It fixes a confirmed race: after beginning a world-file import, closing and reopening the Foundry panel allowed the old file read to replace map, sprite and reviewed source. Delayed failures could also overwrite the current status.

One authorized, text-only Kiro CLI V3 request completed with `end_turn`. Its [exact request](vintage-workbench-ui/artifacts/kiro-foundry-import-authorship/request.txt), [unaltered response](vintage-workbench-ui/artifacts/kiro-foundry-import-authorship/response.txt) and [receipt](vintage-workbench-ui/artifacts/kiro-foundry-import-authorship/receipt.json) are retained. The response SHA-256 is `b9670c5a2675e4bd2b4a16b972d19b83ace1675597c1cbb6fecf8245ef5452ec`.

Kiro proposed the two production edits: expose `cancelPendingImport()` using the existing world import token, and call it whenever the parent `setOpen(false)` runs. Both were accepted after independent code review. The response misnamed source/test paths and proposed a faulty regression; those details were corrected or rejected, not treated as working code. Its commentary about replacing the existing equality guard was not applied. A separate six-case integrated regression was written by the assistant and independently reviewed. This is not a claim that Kiro authored World Foundry, its native generators, or the complete project.

A first initialization attempt timed out before any session or model prompt was sent. A single startup retry completed the one model request. Both receipts are retained; this was not a retry of the earlier World Foundry pathfinding-diagnostics prompt. The isolated process had no project mount, an empty tool catalog, no permission grants or tool events, and verified mount/PID/user/IPC/UTS/cgroup namespaces.

## Behavior and evidence

The fix preserves map, pixels, source review and undo history when an obsolete import settles after Close, Escape or switching support panels. A new deliberate import still works. File.text() physically continues; only the obsolete result is ignored. No compiler, native gameplay, storage, network, or source-application behavior changes.

Evidence was collected in an isolated copy of the candidate source on the dot cloud computer, not in the retained release checkout:

- Existing baseline suites: 18 passed, no failures.
- Six new lifecycle regressions on original source: all six failed on preservation assertions.
- Fixed focused suites: 24 passed, zero failures, skips or TODOs.
- Related room, first-creation, Foundry and layout suites: 56 passed, zero failures, skips or TODOs.
- Syntax checks passed for both modified production files and the new test.
- Applying the patch to pristine originals reproduced the accepted files byte for byte.

See [machine-readable validation](vintage-workbench-ui/artifacts/kiro-foundry-import-authorship/validation.json) and the adjacent TAP files. These are deterministic DOM/core tests, not real-browser, device or full aggregate release acceptance. The new test is automatically included in the development gate's discovered Node product inventory.

## Accounting and release limits

Immediately before the model request, the authenticated account portal showed Kiro Free, $0/month, and 3,982.92 available bonus credits. No plan or billing setting changed. Post-run account-page verification was unavailable, so exact credits consumed are not claimed. The free-account preflight is historical evidence for this request, not current entitlement for future requests.

The prior candidate remains unchanged. This change is committed only in a separate local candidate; no GitHub push, deployment, submission or complete gate pass is implied. A stable isolation-capable host must run the required aggregate gate before publication. Earlier failed or incomplete gate evidence remains valid and unmodified.
