# Guarded NES playback evidence

`original-response.txt`, `packet.json`, `run-bounded.py`, preflight files, and `redacted-receipt.json` retain the genuine Kiro session and exact source inputs. Only the receipt session identifier was removed. `review-corrections.patch` records independent changes to the four generated files.

`kiro-original-tests.log` is the incomplete failed initial draft run, interrupted at an unresolved fake UI callback. It is not passing evidence. `full-affected-playback.log` records an initial configured-host mismatch affecting five old Library entrypoints; `library-configured-host-recheck.log` passes those with the established V8 profile. `full-affected-before-copy-assertion.log` records one stale help-text assertion. The corrected final `full-affected-playback-final.log` passes472 tests in44 files,24 suites, no failures/skips.

`independent-review-receipt.json`, focused log and race log report separate read-only review. `independent-race-review.cjs` is retained unchanged from its original temporary review directory, where its relative repository lookup was valid; it is an audit artifact, not a repo test entrypoint. Seven race cases passed independently and are not added to the472 count.

Node native execution and fake DOM/room transport are distinguished in each test. Actual local and hosted browser acceptance remains separate and is attached to the final release record. No claim of a new complete-checkout aggregate, physical NES, physical mobile device, or all-route proof.
