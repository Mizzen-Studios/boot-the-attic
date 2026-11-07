# VICE checkpoint verification

Node 24.22.1, `--wasm-num-compilation-tasks=0 --no-wasm-tier-up` throughout.
These retain the prior host configuration and do not resolve historical default
Node/V8 native crashes.

- `all-node-tests.log`: 58 MJS entrypoints, 581 pass, 1 conditional NASM case
  skipped, no failures.
- `all-cjs-tests.log`: 35 CJS entrypoints, 170 pass, 1 conditional Game Boy case
  skipped, 2 existing actual-browser entrypoints fail before page loading because
  Chromium cannot create its process-singleton socket in this environment. This
  aggregate was not fully green. No alternative browser route or permissions change was attempted.
- `conditional-fixtures-tests.log`: both skipped fixture paths explicitly enabled
  in their files: 37 pass, no skips/failures.
- `final-focused-tests.log`: 44 pass, including 21 new VICE cases and existing
  chips adapter/workbench regression. Native binaries are the canonical rebuild.
- `vice-room-tests.log`: two additional real-Room-source integration cases with
  DOM/runtime doubles, verifying T64 import/export naming, engine-switch refusal,
  local firmware and NTSC forwarding. Not browser or actual-tape-loader evidence.
- `room-final-tests.log`: all 148 deterministic Room cases plus three VICE controls
  cases pass. The final fixture also loads the actual new media validator.
- `source-package-tests.log`: 3 pass, including every sanitized VICE file hash,
  no ROM payload directories, C++ runtime notices and binary/input correspondence.
- `license-tests.log`: 9 pass; 416 same-origin source/licence/document links fetched
  and byte-verified. `routes-tests-corrected.log`: 3 static-server route tests pass.
- `regenerated/`: fresh outputs of unrelated existing tests, preserved separately
  while original historical files are restored. Exact mapping: `regenerated.json`.

Two clean native builds produce identical runtime hashes; the source manifests,
full notices and reproducibility record ship in src/vendor/vice/source. See
C64-VICE-INTEGRATION.md for the allowed media, firmware requirements and open work.

## Clean-checkout regression

`clean-checkout/` records a fresh local clone of source checkpoint `96d8d009`:
all 755 records pass, with no skips/failures, across 92 offline Node entrypoints.
The previously failed actual-browser entrypoints are explicitly excluded in
`run.json`. Optional NASM and Game Boy fixtures were enabled. Source-package
(3), licence-package (9) and static-route (3) checks pass separately. Regenerated
historical test artifacts are retained in `regenerated/`, with exact paths and
hashes in `regenerated.json`; the original clone was then restored and all 3,367
manifest paths verified. This is pre-final embedded-data removal evidence; see
the final packaging audit and retest records for the distributed binary.

## Final embedded-data audit and retest

The final distributed source and binary remove the unverified Compute!
MUS/SIDplayer drivers, internal Commodore font bytes and bundled EasyFlash EAPI.
The MUS loader rejects that unsupported format, internal font glyphs are blank,
and cartridge-provided EAPI is preserved. Both clean native rebuilds match.
The source and binary audit checks 6,865 distinctive 64-byte windows from the
removed arrays and finds no matches; its report contains hashes, not payloads.
See `src/vendor/vice/source/EXCLUDED-ARRAY-AUDIT.json`.

`audited-final/` records tests of the distributed binary:
- 46 focused Node cases pass, including all 23 new VICE cases and legacy C64
  adapter/workbench regression cases.
- Four source/package tests pass, including fingerprint-only binary regression.
- Nine licence tests pass; 418 same-origin links are fetched and byte-verified.
- Three route tests pass in `routes-corrected.log`. The initial `routes.log`
  records a wrong test filename, corrected without changing product code.

The earlier source checkpoint and binary hashes in historical logs are superseded
by final provenance. Only the audited source archive and binary are distributed.
These tests do not close the real-browser, broad lawful-media, persistence or
whole-project release gates.

## XZ packaging checkpoint

The audited source is now distributed as a 10,809,612-byte `.tar.xz`, below
12 MiB. Two deterministic generations match. Its decompressed USTAR stream
is byte-identical to the audited gzip package, preserving all 4,116 source
entries and notices. A clean build from XZ reproduces the same JS/WASM.
`source/SOURCE-REPACK.json` records exact hashes and equivalence.

`xz-packaging/` contains five passing source/package checks, nine passing licence
checks and three passing route checks. The source compression regression verifies
size, extension, uncompressed hash and absence of the old gzip. The preserved
source-file manifest and runtime hashes remain unchanged; no runtime code changed.
Previous functional test results therefore remain applicable.
