# RGBDS resource boundary review

Reviewed 2026-11-07 against local base `0961906`.

## Finding and impact

Medium severity, browser availability: the Game Boy compiler checked the final
32 KiB ROM size only after RGBDS had built and copied its output. Short source
could select ROM bank 65535 and ask the linker to construct a 1 GiB image in
Emscripten's JavaScript filesystem. Repeated `PRINT` without a newline could also
grow its JavaScript TTY array before the application's line logger saw anything.
The disposable Worker's timeout limits elapsed time, not allocations completed
before that timeout. A tab/process crash could lose unsaved editor work.

The reproduction uses `SECTION "Huge", ROMX[$4000], BANK[65535]` followed by
`db 0`, and `REPT 100000` / `PRINT "a"` / `ENDR`. Audit guards stopped oversized
allocations; no deliberate browser crash or host exhaustion was performed.
No host execution, cross-origin access, credential disclosure or unconsented
Kiro request was demonstrated.

## Enforcement

- Every compiler stage verifies its pinned original asset hash, then reduces
  only the WASM memory-section maximum from 2 GiB to 512 MiB before instantiation.
  Compiler instructions and every other section remain unchanged. The vendored
  files and their original hashes remain unchanged on disk.
- MEMFS writes and truncation are checked before allocation, with a 2 MiB
  working-file ceiling. Output is fixed to the compiler's local in-memory files.
- All stdout/stderr writes together have a 64 KiB ceiling before Emscripten's
  TTY buffering, including text without a newline. The existing displayed
  diagnostic cap remains in place.
- The existing disposable Worker, timeout, cancellation, and final 32 KiB
  cartridge checks remain active. Ordinary ROMX bank 1 programs still work.

The pinned linker itself grows to about 300 MiB for the original Ghost Garden
example. This change does **not** promise low-memory-device support or a 64 MiB
compiler. The 512 MiB bound is per-stage linear memory, not aggregate tab/process
memory: JavaScript files, asset copies and stages awaiting garbage collection
are additional. Rebuilding/replacing the linker to reduce its normal working set is
separate work requiring compiler provenance and compatibility checks.

## Verification scope

`tests/test_rgbds_resources.mjs` exercises the actual pinned compilers on both
reproductions, rejects altered assets, checks every non-memory WASM section is
unchanged, and checks file overwrite/append/truncation and TTY boundaries.
`test_browser_rgbds.mjs`, `test_gameboy_e2e.mjs`, and `test_ghost_byte_proof.mjs`
retain the original ROM hash, real emulator behavior, debug metadata and worker
lifecycle coverage. These are configured-host Node/WASM tests, not actual browser
or mobile acceptance.

## Other reviewed boundaries

Code inspection covered project/native imports and DOS/C64 snapshots, local
project and disk-copy storage, Kiro pairing/origin/authentication and text-sharing
consent, plain-text proposal rendering, static asset routing/CSP and private-worker
cleanup. Existing dedicated regression suites exercise those boundaries. No
additional demonstrated high-impact issue was identified in this review.

This is a focused application review, not a complete upstream emulator/native
parser audit, live Kiro account test, independent billing guarantee or public
release clearance.
