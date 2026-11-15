# Library readiness test repair · 15 November 2026

Test-only change on `70d7f7d4db99b8933b27a615e5d499a142c538ec`.

The embedded Library test helper formerly waited one fixed event-loop flush after source fetch. That does not guarantee completion of native WebCrypto hashing. The helper now uses the existing bounded state waiter until Copy is verified ready, the panel closes or verification reports an error, then asserts Copy readiness. No production behavior, security check, timeout or harness timing was relaxed.

Two new tests hold the digest pending and return an invalid digest. They verify that browse cannot finish early, unverified source stays guarded and errors are reported promptly without building or starting a runtime. Restoring the old helper against these tests produces exactly two failures; all 23 earlier tests still pass in that controlled mutation run.

Independent checks on Node v24.22.1:

- The patch applies cleanly to remote-verified main bytes; 178 materialized files remain unchanged.
- Syntax check passes. Embedded Library suite: 25 passed, zero failed/skipped/TODO.
- Combined Room/Library suite: 106 Node-reported tests passed, zero failed/skipped/TODO. This includes the separate Room harness reporting its 157 deterministic integration cases and all 77 static surface assertions. The existing configured flags are `--wasm-num-compilation-tasks=0 --no-wasm-tier-up --test --test-reporter=tap --test-concurrency=1`.
- Included files: `test_room_ui.cjs`, `test_game_library_panel.mjs`, `test_library_alignment.mjs`, `test_library_embedded_room.cjs`, `test_library_mobile_opening.mjs`, `test_room_dialog_contracts.cjs`, `test_room_dialog_contract_regressions.cjs`.

This partial hash-verified checkout does not support the complete clean-checkout product gate or full staged-file manifest updater. No aggregate pass, rendered-browser or assistive-technology acceptance is claimed. The existing manifest metadata and unrelated hashes are preserved, updating only the test and this note. Publication checks the complete expected tree and uses a non-force expected-head main update. No runtime change, hosted CI activation, protected-preview deployment or paid request is part of this repair.
