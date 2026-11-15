# Independent cell-linkage and native-trace review

Outcome: 110/110 focused tests passed (67 linkage, 43 native/validator), no skips. Final combined run took 21.45 seconds. No production source or pre-existing tests were edited by this reviewer.

Run from workbench:

`node --test tests/test_world_cell_linkage.mjs tests/test_world_cell_trace_native.mjs`

Final log: `independent-cell-tests-final.log`.

## Files added

- `workbench/tests/test_world_cell_helpers.mjs`: real bundled ca65/ld65 WASM fixture compiler and independent repair inputs.
- `workbench/tests/test_world_cell_linkage.mjs`: all 192 cells, literal source token/line coordinates, metadata-derived offsets, actual alternate-linker alignment with unchanged canonical source, duplicate ROM sequence/no-search checks, canonical source rejection, strict parser/descriptor/typed-array adversarial cases.
- `workbench/tests/test_world_cell_trace_native.mjs`: actual production trace/compiler/JSNES/result validation, native memory mutation, identity binding, snapshot copying, abort/disposal, mismatch/fault rejection, full 256-attempt boundary.

## Measured results

Four predetermined repair seeds (0, 1, 0x12345678, 0xFFFFFFFF) were independently solved and exercised. Their 71, 35, 77 and 45 native checkpoints, respectively, matched independently computed full 192-byte map states. Source, cartridge, input and final-frame hashes matched the previously verified proof. Signals remained $02 in ROM while actual inspected RAM changed from $02 to $00; a repaired floor remained $00 in source, ROM and RAM.

The 256-attempt boundary produced exactly 257 map snapshots, totaling 49,344 RAM bytes. Its last snapshot was at native frame 2,108. Cancellation at core acquisition, boot, first map inspection and later replay disposed the actual core exactly once. Injected inspect errors, malformed snapshots, invalid frame counts and native mismatch also disposed exactly once and failed closed.

The default debug compile was byte-identical to the existing compiler for all four worlds. A separate real alternate-linker alignment fixture kept canonical source unchanged while moving RODATA, showing that pure linkage follows actual metadata rather than hardcoding $0230. That alternate configuration is diagnostic only and would fail the production prior-cartridge identity check. Synthetic duplicate-table tests are explicitly labeled and are not claims of genuine compilation.

## Gaps found and rechecked

Four initially failing parser cases were reported to the implementation owner and fixed there: parented scope zero accepted as a global root; a BSS output offset accepted without an output name; ambiguous duplicate source definition records for WorldData; ambiguous duplicate reservation records for world. All four now pass. Added root-property/getter and typed-array own-property tests also pass, without invoking the getter sentinels.

## Limits

These are Node tests using real bundled compiler WASM and production JSNES, plus labeled adversarial/fault-injection cases. They do not establish browser/Worker transport, CSP, UI lifecycle, downloads, mobile, or physical-hardware acceptance. This was a focused suite, not the repository's full aggregate. Metadata and replay payload validation are not signed execution attestations.

Initial isolated toolchain experiments and original diagnostic source/debug/ROM remain unchanged in `/workspace/shared/world-byte-bridge-assessment-20261115/`.
