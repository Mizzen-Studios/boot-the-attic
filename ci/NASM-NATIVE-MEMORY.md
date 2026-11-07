# NASM guest compilation memory

## Change and scope

The DOS worker now sets the pinned v86 JIT's MAX_PAGES setting to 1 before
starting the guest. It bounds how many guest-code pages are translated into one
WebAssembly module. It does not disable JIT, reduce guest memory, omit source or
instructions, or change the compiler's source/output/diagnostic limits. Upstream
already uses one page for 16-bit execution; this also bounds NASM's 32-bit DPMI
compilation. Guest execution can continue across page boundaries through later
compiled blocks. The vendored JavaScript, WASM, licences and source remain
byte-for-byte unchanged.

The NASM integration shim now awaits actual Node Worker exits between guests,
counts completed exits rather than terminate requests, and no longer retains an
unused array of old wrappers. All original compile, edited-source, diagnostics,
CPU restriction, macros, oversized-output, cancellation, timeout and execution
checks remain. Read-only checks against the real WASM exports additionally prove
MAX_PAGES=1, JIT_DISABLED=0, loop safety=1 and extra-basic-block budget=250 for each
completed guest. Restoring MAX_PAGES=3 intentionally fails this new assertion.

## Why this setting

The bundled source archive `vintage-workbench-ui/src/vendor/v86/v86-source.tar.gz`
contains `v86-315b2b0b758703ef0e6cc7b4088d6068f83f3c20/src/rust/jit.rs`:

- Lines 64–70 document V8 OOMs on large generated br_table modules and set the
  default MAX_PAGES to 3.
- Line 517 already limits 16-bit code to one page.
- Lines 2505–2523 expose `set_jit_config(1, value)` and its read-back setting.
- The executed `libv86.mjs`, lines 640–641, instantiates a separate WebAssembly
  module for generated guest code.

This is a smaller native compilation batch, using the existing exported setting.
It is not a new emulator, a patched vendor binary or a security bypass.

## Retained measurements

At baseline commit `335036d0d5c7762f25a31e45250415236718a3ef`, the standalone NASM
pipeline repeatedly received SIGKILL. The instrumented baseline peaked at
892,488 KiB (871.6 MiB) RSS. Waiting for actual Worker exits alone still failed at
894,980 KiB. Fixed native allocator thresholds initially passed but failed on a
repeat, so no allocator settings or additional V8 flags were retained.

With one-page batches and the unchanged configured Node flags, three serial
runs of the final focused regression passed in 21.25, 21.34 and 21.28 seconds.
Peak child-process RSS was 470,288, 479,192 and 501,952 KiB (459.3–490.2 MiB).
The host OOM counter did not increase during those runs. Source hashes, compiled
binary hashes and lengths for both original and edited programs match the
historical pipeline receipt. No test scenario was dropped.

Receipts, the failed comparison, the expected-failure configuration mutation,
source-file hashes and measurement limits are in
`vintage-workbench-ui/artifacts/nasm-native-memory/diagnosis.json` and sibling
logs. Historical receipts have not been replaced.

`ru_maxrss` measures the largest child process, not the sum of every process.
Cgroup counters and per-process OOM attribution were unavailable; the host-wide
OOM counter corroborates resource pressure but does not prove who issued each
SIGKILL. These are configured-host Node measurements, not browser or physical
mobile measurements, a hard memory cap, arbitrary DOS software acceptance or a
full-product green claim. The exact committed candidate still needs its own
`ci/run_dev_checks.py` report. Potential throughput differences for other
32-bit guest software remain unmeasured.
