# 13 November 2026: preserve reviewed source on rejected drawing imports

This bounded improvement is based on private repository commit `f6c0704e72a44a5f4f239a60b73c69b1a24f6064`, tree `8213f01f2624505f8b13ff5efad26a1e06307446`. It was implemented in a separate copy of already available, verified source files. It is not a full release-gate result.

## User benefit

Sprite Foundry now keeps a reviewed source proposal, its visible review and Apply/Download controls when a drawing import is oversized, malformed, the wrong format, unreadable or identical to the current drawing. A valid different drawing still invalidates the old proposal and remains undoable. Existing guards reject imports superseded by newer artwork, source preparation, target changes or closing/reopening the panel. Cancelling Apply leaves an already requested import available to finish normally.

The production change removes premature review clearing from the start of the import handler. The existing change() function remains responsible for invalidating source after actual pixel changes. Pending source preparation is still cancelled and rendered correctly. No source application, compiler, native gameplay, runtime, storage or network behavior is added.

## Genuine Kiro contribution and corrections

One text-only Kiro CLI V3 request completed with end_turn on the authorized Simular box. The [exact request](vintage-workbench-ui/artifacts/kiro-sprite-import-20261113/request.txt), [unaltered response](vintage-workbench-ui/artifacts/kiro-sprite-import-20261113/response.txt) and [receipt](vintage-workbench-ui/artifacts/kiro-sprite-import-20261113/receipt.json) are retained. The response SHA-256 is `9de9f9aa7dddf3a61e32e10e83a9d2c417026d4ac321be6bf1f8840a6c9c9fc5`. The request was sent once, with no retries, tool events or permission grants. Fresh checks verified separate OS namespaces and no project mount. The work used existing verified files.

Kiro supplied the initial handler proposal and an eleven-case integration test. They did not pass unchanged. Its removal of pending=false left Prepare disabled after an import superseded source preparation and then failed. The assistant retained that cancellation/render step, removed redundant clearing before change(), corrected an incorrect close/reopen expectation, made snapshots and assertions stronger, and added two integration cases. The unmodified proposal fails one of the final thirteen regression tests. A separate five-case check independently reproduces the original review-loss bug. These adjustments are disclosed rather than attributed to Kiro.

An exploratory timing test initially assumed cancelling Apply must also cancel an already requested valid drawing import. That was not the product contract. The final test instead verifies the reviewed proposal remains usable while the import is pending, then a valid import can finish and be undone. This exploratory assertion is not presented as a verified product defect.

## Verification

- Existing baseline Sprite Foundry suite: 14/14 passed.
- Independent preservation checks on original source: 0/5 passed, reproducing the bug.
- Unmodified Kiro proposal against the final regression tests: 12/13 passed; the pending-preparation regression failed.
- Reviewed final code: 38/38 focused tests and 88/88 related tests passed, with zero failures or skips.
- Both changed/new JavaScript files passed syntax checks.

See [machine-readable validation](vintage-workbench-ui/artifacts/kiro-sprite-import-20261113/validation.json) and adjacent TAP files. These are deterministic DOM/core tests, not real-browser, device, live workbench inference or complete aggregate acceptance. The pending/checkpoint manifest must be updated in the complete integration tree, and its required aggregate gate remains necessary before publication.

## Accounting and publication

Fresh authenticated account pages before and after the request showed Kiro Free ($0/month), with 3,982.92 estimated bonus credits available. No billing setting was changed. Unchanged displayed usage does not prove zero credit consumption; exact consumption remains unknown.

No paid service, GitHub push, deployment or submission was performed for this patch. Existing historical evidence remains unchanged. Kiro is not claimed to have authored the whole project or the final files without assistant corrections.
