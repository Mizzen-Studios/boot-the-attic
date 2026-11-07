# VICE changed-file notice repair and rebuild

Prepared and rebuilt 2026-11-07 from Council integration `0b87f3e`, locally only.
**Engineering verification completed; no legal or public-release clearance.**

## Authorized rebuild follow-through

After authorization, the official Emscripten 4.0.10 SDK was installed locally.
Its release hash is `8103ffedfb0c42d231c6af6859a5a1a832260b43`, compiler revision
`b7dc6e5747465580df5984e723b9d1f10d8e804b`. The SDK runtime-source archive and
all 4,416 file records match the bundled runtime-source package byte for byte.

Two fresh extractions and complete builds from the notice-updated source archive
produce identical core static archives, JS and WASM. Both runtime outputs also
match the previously shipped files, so there is no binary behavior change:

- JS: `bcd2680fc690dc9d1b5d051c30408185626d69bb41dabaff303e64d207d82435`
- WASM: `5140c731e95bedd2a00e4f5a3dc0221028cacd0a959fd03416d1bdf3ad8817f2`

`package-tests-final.log`: 7/7 source/package integrity tests pass, including
binding current source, runtime, notice-repair, SDK and excluded-array records.
`native-writable.log`: actual native D64 opt-in, write protection, sector
persistence, flush, remount, bounds and disguised-format rejection pass with
lawful replacement firmware. The test-only link is not shipped.

`build-1.log.gz` and `build-2.log.gz` retain the complete independent build logs.
`sdk-install.log` and `sdk-activate.log` retain official SDK setup output. Current
records are in `src/vendor/vice/source/SOURCE-NOTICE-REPAIR.json`,
`SDK-PROVENANCE.json`, `REPRODUCIBILITY.json`, `EXCLUDED-ARRAY-AUDIT.json` and
`src/vendor/vice/BUILD-PROVENANCE.json`. The earlier compression-only record is
explicitly historical, not a hash claim about the current source archive.

The preparation-stage evidence below is retained as history. Its previously
blocked state and intentionally failing package test were resolved by the
verified rebuild, not by bypassing the check. No deployment or remote write was
performed. The evidence does not settle the unknown original edit dates or
release-specific licence questions.

## Fresh-clone full regression

`full/summary.json` records a fresh no-hardlinks validation checkout at
`a3cefa3b265365e9852d621ccaced5d97a51f181`: all commands passed. The 106 configured
offline Node entrypoints pass 850/850 cases, with no failures or skips. The
168-test offline ACP bridge suite, package/firmware/licence/route/documentation
checks, repeated room checks, syntax checks and before/after manifest checks
also pass. Complete logs, regenerated test evidence and inventory are retained
under `full/`; any display-log whitespace normalization preserves exact bytes in
an adjacent `.raw.gz` file and is listed in `full/log-normalization.json`.

These configured tests use Node 24.22.1 with the recorded V8 stability flags.
The native writable test used the SDK's Node 22.16.0 with those same flags.
Neither is default-host or actual browser/device acceptance. The two compiler
logs contain retained upstream warnings (148 `warning:` occurrences each) and
no `error:` occurrences; this was not a warning-free build or general upstream
code cleanup. Final evidence/documentation and manifest updates do not change
product code or emulator binaries. All other release gates remain open.

## Historical preparation checkpoint (before SDK authorization)

- Two independent deterministic archive generations match SHA-256
  `a9a96b9ae991c9db2dfd2cc7a7b989d16e8fad51e1faf664d61201c3672fcc3e`.
- All 4,116 paths, modes and notices are retained. Exactly two files differ:
  `Makefile.common` and `include/config.h`, solely by prepended dated notices.
  The other 4,114 files are byte-identical. Zero tar timestamps are retained.
- The new notices date their actual addition, not the original behavior changes.
  Original edit dates are unknown in the retained evidence. The other three
  existing changed-file dates remain unchanged. No legal conclusion follows.
- Source/hash, changed-file notice, runtime-source and excluded-fingerprint
  checks pass. The six-test package suite has **five passes and one failure**:
  the unchanged previous BUILD-PROVENANCE does not match the candidate inputs.
  That failure is deliberately retained, not bypassed or rewritten as a pass.
- `candidate-source-existing-wasm-array-audit.json` finds zero distinctive
  64-byte windows from either MUS driver, the removed font or EAPI in the
  candidate source or existing WASM. It does not establish a new build.
- 43 VICE runtime/Worker/persistence/room cases pass against the **existing**
  binary, not a candidate rebuild. Node uses the established V8 stability flags
  `--wasm-num-compilation-tasks=0 --no-wasm-tier-up` and concurrency 1. This is
  neither default-host nor browser/device acceptance.

## Historical blocker and planned steps (resolved by the rebuild above)

Emscripten 4.0.10 is absent from PATH and searched local SDK locations. The
recovery receipt `second-life-upstream-recovery/recovery-research.json` likewise
records missing emcc/emmake/clang, not a newly completed build. No SDK was
installed or executed, and no remote write/publication/deployment occurred.

An authorized official SDK installation or an existing pinned SDK location is
needed to rebuild twice from the candidate archive. Then compare outputs,
regenerate BUILD-PROVENANCE, refresh the excluded-array audit for the exact
rebuilt WASM, rerun package/runtime checks, regenerate the served licence index
and root manifest, and review before integration. The historical SOURCE-REPACK
and EXCLUDED-ARRAY-AUDIT records in source/ still describe previous artifacts.
They are not current candidate acceptance evidence.

The original upstream VICE archive remains outside the repository. It contains
excluded firmware and must not be published. The new sanitized archive retains
the existing firmware-directory and MUS/font/EAPI removals. The checks are
specific exclusion evidence, not a guarantee about every possible payload or a
general licensing clearance. All other release gates remain open.
