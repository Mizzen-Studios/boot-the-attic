# DOS lesson Worker lifecycle hardening and unresolved host failure

Production base: `1a85f11` (combined DOS/C64/Kiro and 42 lessons).
Host: Node 24.22.1, V8 13.6.233.17-node.58, Linux x64.

## Change and reason

Only `test_learning_expansion_dos.mjs` changes. No product adapter, compiler,
Worker implementation, lesson, assertion or timeout was changed.

The Node test bridge previously requested Worker termination but did not await
its asynchronous exit promise before the next compiler/runtime session. It now:

- tracks an idempotent termination promise for every owned Worker;
- awaits reported Node exit after the original compile, every edited compile,
  and every runtime disposal;
- rejects a new Worker if a prior one has not reported exit;
- verifies created/exited counts and the maximum tracked live Worker count;
- offers opt-in lifecycle trace output with `LEARNING_DOS_TRACE=1`.

This corrects a test lifecycle gap. **It is not a proven fix for the native host
crash.** Node-reported Worker exit does not establish that every internal V8
background activity is gone.

## All attempted hardened runs, in order

1. Default host, `run-1.log`: failed before any lesson subtest completed, at about
   2.95 seconds. The trace reported `exited worker 1`, followed by the native
   allocator diagnostic `corrupted size vs. prev_size`. This failure persists
   despite the awaited termination promise. The spec reporter did not identify
   the underlying child signal. Do not turn it into an assertion failure or
   claim a particular native crash root cause from this log.
2. Default host, `run-2.log`: all **6/6** lessons passed. Evidence records **13
   created / 13 exited**, with maximum tracked live Workers **1**.
3. Default host, `run-3.log`: all **6/6** lessons passed, again **13/13**, maximum **1**.
4. One bounded diagnostic with `--wasm-num-compilation-tasks=0 --no-wasm-tier-up`,
   `serialized-wasm.log`: all **6/6** lessons passed, **13/13**, maximum **1**. The
   tests, inputs, timeouts and assertions are unchanged. These declared Node/V8
   host flags limit background WASM compilation and optimizing tier-up; they do
   not disable sandboxing or validation. This is acceptance only of this executed
   configuration, not evidence that the flags eliminate the intermittent crash.

The integration's earlier unmodified default-host aggregate failure and its
unchanged-source retry are retained separately by the integration checkpoint.
Those results and this first hardened failure must not be erased by later passes.
No further blind default-host retries were performed after these three runs.

`host.json` identifies the exact test-source hash and diagnostic flags. Per-pass
JSON retains actual compiled hashes, guest output and lifecycle counts. The
original expansion's `dos-evidence.json` was restored after copying new results
here, preserving that earlier evidence.

## Reproduce

From the repository root:

```sh
LEARNING_DOS_TRACE=1 node --test --test-reporter=tap \
  vintage-workbench-ui/tests/test_learning_expansion_dos.mjs
LEARNING_DOS_TRACE=1 node --wasm-num-compilation-tasks=0 --no-wasm-tier-up \
  --test --test-reporter=tap \
  vintage-workbench-ui/tests/test_learning_expansion_dos.mjs
```

Add `LEARNING_EXPANSION_WRITE_EVIDENCE=1` only when intentionally regenerating the
expansion's DOS JSON report; copy it to a new evidence path before restoring the
historical tracked report. The flag is not necessary to execute any test.

## Scope still open

Default Node host reliability remains an unresolved gate. The allocator error and
SIGSEGV observed elsewhere warrant native-host investigation; their common cause
has not been established. No browser, real device, live Kiro, public release or
deployment validation is claimed. The final integration should rerun its complete
suite under its explicitly recorded host configuration and retain all failures.
