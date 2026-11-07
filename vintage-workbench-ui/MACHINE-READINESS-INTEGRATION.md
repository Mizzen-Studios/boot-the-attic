# Machine-readiness integration

Private integration on `525d071` of DOS `0d386dd` → `31ba832` → `1a998e5`,
C64 `8f176ba`, private Kiro readiness `d67494c` and Learning courses `faf0a10`.
All original histories/evidence are retained. No deployment, Vercel upload,
proprietary firmware acquisition, live Kiro/account call, spending or video work
was performed. No denied browser, authentication or deployment route was retried.

## Combined scope

- **DOS:** protected explicit browser-local 2.88 MB disk copies, revision checks,
  full CPU/RAM/device/disk state capture, paused restore, confirmed reset and real
  PS/2 mouse input. Existing NASM/.COM, MZ/file sets, FreeCOM and PC-speaker paths
  remain. See DOS-MACHINE-COMPLETION.md and DOS-DISK-STORAGE.md.
- **C64:** bounded native PRGs at non-wrapping addresses, explicit load/Auto/RUN/SYS,
  tab-local entitled firmware, confirmed reset and exact-core/firmware snapshots.
  Candidate restore validates before replacing the old session and starts paused
  and muted. Source compilation retains SYS2061; source and original native files
  stay separate. See C64-MACHINE-WORKFLOW.md.
- **Kiro:** passive connection stage and sanitized failure guidance, strict ACP
  parsing/profile checks, conservative possible-credit-use warnings and no automatic
  retry. Existing source/diagnostic consent, reviewed application and free-only
  boundaries remain. Tests use fake agents, not live Kiro. See KIRO-READINESS.md.
- **Learning:** 42 challenges, six for each of seven machines, path navigation and
  explicitly saved course progress. Real assembler/runtime evidence, self-reported
  observations and optional Kiro questions stay distinct. See LEARNING-COURSES.md.
- **Preserved:** all seven runtimes/compilers, full-window and split editing, native
  fallback, First creation guide, protected Atari ATR state and screen-visible
  joystick interaction with independent Fire.

## Integration and review

Source merged without manual textual conflicts; the Learning panel automatically
combined with C64 controls. The inherited manifests were incomplete or stale, so
the integration regenerated every tracked path and hash rather than combining
partial lists. Initial verified manifests cover 3,136 paths before Learning.

Independent combined review reproduced a C64 reset/evidence defect: a compiled
session reset before its first frame could credit a later firmware frame as
Learning execution. A successful-reset hook now disqualifies only that runtime
epoch's pending evidence. It does not change rendering, source/export, existing
earned evidence, cancelled/failed resets or later deliberate rebuilds. The failing
probe and passing regression are retained.

The first 84-entrypoint aggregate ran 652 tests: 651 passed and one stale catalog
test failed because its VM fixture still supplied the old strict C64 validator.
That harness now asserts the new native validator, separately from the unchanged
compiler contract. No validator was weakened to make a test pass. This working-
tree run began before review was finished and is intermediate evidence only.

The first pinned clean-clone run of `1a85f11` passed 726 test records but failed
the DOS lesson entrypoint with a Node SIGSEGV before its six results were reported.
An unchanged isolated retry passed all six. The test was found to await Worker
termination only at file end, allowing old isolate teardown to overlap later
worker startup. A test-only follow-up awaits termination between compilation and
runtime sessions and asserts zero live Workers. This is a concrete lifecycle
improvement, not proof of the crash's root cause or that it cannot recur. Both
the failed aggregate and the unchanged retry are retained. The first awaited-exit
trial also failed with a native allocator error; two later default trials passed.
One isolated run with `--wasm-num-compilation-tasks=0 --no-wasm-tier-up` passed.
The final full suite uses those recorded host flags. Neither the flags nor
awaited exits are claimed to resolve default-host reliability.

The machine coverage registry and implementation audit were refreshed to remove
older claims that mature Atari, broader NES/Spectrum imports, DOS persistence
and C64 state controls were absent. This does not promote any system to complete.
## Final configured-host verification

A fresh no-hardlinks clone of test/source checkpoint `c16f5ca` passes **732/732
Node tests across all 87 offline entrypoints**, with zero failures, cancellations
or skips. The exact host is Node 24.22.1 / V8 13.6.233.17-node.58, with
`--wasm-num-compilation-tasks=0 --no-wasm-tier-up`. These flags limit background
WASM compilation and optimizing tier-up; validation and sandboxing remain intact.
This validates the executed configuration, not default-host reliability or browser
performance. The earlier crashes and all follow-up outcomes remain disclosed.

Real NASM, the supplied Game Boy fixture, fresh 42-lesson native/runtime evidence
and joystick geometry evidence were enabled. DOS lesson evidence verifies 13
Workers created/exited and maximum one live Worker. All 148 bridge/policy tests,
three product routes, nine licence/package tests with 387 verified links, five
Atari source-package tests, C64 firmware/source-index/DOS hash/v86 patch checks
pass. The 148-case Room suite passes three sequential repeats. JavaScript syntax
checks cover 20 changed product modules plus the changed DOS test; Python
compilation also passes. Focused/repeated assertions overlap the aggregate.

All 3,245 source-checkpoint manifest entries match before and after tests.
Seventeen generated historical reports/ATR fixtures were retained before restoring
the original paths, and the clone ends clean. Final changes after `c16f5ca` are
documentation, evidence and manifest only. Exact commands, independent review,
preservation checks and failed runs are in `artifacts/machine-readiness-integration/`.

## Remaining gates

Real browser Worker/CSP/WebGL/Canvas, IndexedDB multi-tab persistence, actual
download completion, native dialogs, pointer capture, mobile keyboards, screen
readers and audio-device acceptance remain unverified. Genuine own-account Kiro
login, free-credit availability and a consented live response remain open.

DOS lacks arbitrary disk geometry/hard-disk/CD import, full PC sound and broad
software qualification. C64 lacks true 1541 drives, disks/tapes/cartridges, NTSC
and complete replacement BASIC or broad compatibility. Other machine/mapper,
peripheral and save-state limits in FULL-EMULATION-PLAN.md remain. The historical
DOS Node/V8 teardown crash, Atari full-memory intermittent test mismatch and
known Acid800 failures are not declared fixed by passing integration tests.

Machine-state files can hold private guest RAM/data. Exact hashes detect corruption,
not authenticity or every malicious state; no exhaustive hostile-state assurance
is claimed. Firmware selection does not confer distribution rights. The bundle
is not MIT-only, and existing combined licensing/source-provenance release gates
remain. Keep this checkpoint/history private. This is substantial progress, not
seven completed emulators or competition submission. Video remains deferred.
