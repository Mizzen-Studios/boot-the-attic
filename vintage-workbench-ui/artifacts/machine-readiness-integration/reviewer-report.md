# Independent combined machine-readiness review

Reviewed the integration based on `b25c909`, including the subsequently merged
Learning expansion `faf0a10` and the uncommitted reset fix below. This is a
targeted semantic integration review, not the parent's full aggregate run.

## Finding and fix

One confirmed cross-feature defect was found: a successful C64 hardware reset
before a compiled run's first displayed frame left that run eligible for Learning
evidence. A later reset/firmware frame could therefore be credited as a compiled
run. `reviewer-pre-fix.log` preserves the reproduction. That initial log also
contains an unrelated test-fixture lesson-ID typo, corrected before final tests.

The parent authorized the smallest fix:

- `c64-workbench.mjs` invokes an optional `onReset` callback only when the adapter
  accepts the hardware reset.
- `room.js` records that epoch and suppresses only its still-pending compiled
  frame evidence. Display callbacks and the runtime epoch remain unchanged.
- Source, native export, already-earned evidence, cancelled/rejected resets, and
  a subsequent deliberate rebuild are preserved.

No remaining blocker was found in the reviewed combinations.

## Targeted verification

`tests/test_machine_readiness_integration.cjs` adds 11 combined probes:

1. All seven systems, unique HTML IDs, C64 controls, the separate DOS page, and
   Learning/Guide/Kiro/fullscreen/split controls remain present.
2. Seven six-lesson paths and all 42 challenges remain passive while a C64 runs.
3. Restored C64 frames and stale old-runtime callbacks cannot borrow retained
   compiled Learning evidence or change source/native exports.
4. A failed state preflight preserves the original runtime's genuine evidence.
5. Successful reset invalidates pending evidence; a later rebuild works.
6. Successful reset preserves already-earned evidence and screen callbacks.
7. Cancelled/rejected resets leave genuine evidence intact.
8. Late C64 restore cannot replace a newer dirty Atari disk; the Learning machine
   switch still honors the writable-ATR guard.
9. Kiro readiness failures preserve the local draft, clear sharing consent, and
   never retry or bypass free-only failure.
10. Unsafe-cleanup diagnostics block lesson handoff and connection/send attempts.
11. The production DOS page, disk library, IndexedDB store, and snapshot container
    keep saved-disk revisions and imported machine states independent; stale state
    downloads are suppressed after back/forward page restoration.

Final command after the Learning merge:

```
node --test tests/test_machine_readiness_integration.cjs tests/test_c64_workbench.mjs tests/test_seven_system_learning_integration.cjs tests/test_learning_ui.cjs
```

Result: **35/35 passed**, including the 11 new probes. Full output:
`reviewer-post-learning-tests.log`. Earlier 17/17 pre-expansion focused results
remain in `reviewer-combined-tests.log`.

Ten selected Python private-Kiro fake-agent tests also passed. They cover consent,
paid-usage denial, fresh pre-send usage checks, preservation of already-returned
answers when accounting fails, terminal cleanup blocks, passive status, and no
authentication-error retry. Exact test names/results: `reviewer-kiro-policy.log`.

`git diff --check`, `node --check src/room.js`, and
`node --check src/c64-workbench.mjs` passed on the final reviewed tree.

## Scope limits

DOM, runtime, and IndexedDB protocol doubles are explicitly used in the combined
tests. The DOS snapshot container and storage logic are production modules, but
these probes do not establish browser IndexedDB persistence, real downloads,
browser layout, WebGL projection, touch, screen-reader behavior, or real devices.
No browser retry, deployment, Vercel upload, live Kiro/account request, third-party
transmission, or commit was performed. The parent owns the final aggregate run.
