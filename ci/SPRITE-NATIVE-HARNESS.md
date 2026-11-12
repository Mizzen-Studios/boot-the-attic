# Sprite Foundry native test workload

The native sprite test is a functional production-compiler/CPU/video check on a
configured Node host. It is not browser, physical-device, or latency acceptance.

The earlier clean `98c27ae21a78d7022190bb12498288675f253573` aggregate report
completed its exact inventory but failed: 149 of 150 suites passed. The first
Game Boy sprite case exceeded its single 30,000 ms test deadline at 30,328.627 ms.
Its async body continued and later logged successful framebuffer, control, and
reimport assertions. That later log does not turn the failed test into a pass.
The suite recorded 33.833% host CPU steal; the old log cannot attribute delay to
a particular compilation or prove that cold setup was responsible. Preserve that
failed report rather than replacing it with a successful subset.

## Explicit functional phases

Each of the original six cases retains all its original native operations and
assertions: five real compiler pipelines, six native core instances, and 418
frame calls. Runtime counters check those totals. The nine ordered phases are:

1. Prepare source and validate all four pixel indices.
2. Compile the transparent baseline.
3. Compile the authored drawing and check source/binary identities.
4. Start baseline/drawing cores and render their initial frames.
5. Compile and render palette control 1.
6. Compile and render palette control 2.
7. Compile and render palette control 3.
8. Verify every framebuffer pixel, native controls, export, and reimport.
9. Dispose all remaining cores and verify all six were disposed.

Each phase retains a 30-second functional watchdog. Startup, transitions, and
result delivery are also bounded. Phase durations are emitted as diagnostics;
complete ordered stage receipts are required before a case can pass. The outer
configured gate retains its per-file process-group kill deadline. This replaces
an unrelated 30-second sum across five builds and six cores, not a production
operation's deadline. No production source, security policy, or build timer is
changed. In particular, browser RGBDS still uses its 15-second default build
limit, clamped to at most 30 seconds. Its separate timeout/cancellation contracts
remain in the full inventory; this native test still does not prove browser cold
build latency.

## Cold execution and cancellation

The first invocation remains cold. There is no warm-up, precompiled ROM, shared
fixture build, omitted operation, or timing work hidden outside an unbounded
setup. A reusable test-only worker loads the same compiler/core modules and
retains their natural reuse across successful cases, as the original process did.

Compiler calls and native execution are in-process WASM/JavaScript, not child
OS processes. Parent-side watchdogs can terminate even a synchronous stuck WASM
stage. On timeout, error, or cancellation, the parent awaits actual worker exit
before rejecting the case or accepting the next invocation. The failed case is
never retried. A later distinct case may start a fresh worker. Cooperative abort
checkpoints and a core registry provide ordinary failure cleanup; hard worker
termination reclaims any remaining thread-owned state. Successful cases verify
all six core disposals before returning their receipt.

Synthetic real-worker regressions cover bounded startup, phases, transitions
and result delivery, strict stage inventory and duration validation, cancellation,
errors, worker reuse, and absence of post-timeout work or next-case overlap.
A clean final-tree full gate is still required after this harness change.
