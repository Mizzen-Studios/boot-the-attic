# Selected T64 program reconstruction

For the later combined source and fresh 825-test aggregate, see [T64-FALLBACK-INTEGRATION.md](T64-FALLBACK-INTEGRATION.md). The branch-specific evidence below retains its original scope.

New local work based on consolidated commit `ff28562b26e6923bd98cbe01dcaf60070816c9d8`. This reconstructs behavior after recovery; it is not recovery of the lost historical commits. The VICE binary, firmware, native snapshot format and DOS implementation are unchanged.

## Behavior

Import a T64 in the VICE lane, then choose a PRG entry. A single supported PRG defaults automatically; multiple supported PRGs require an explicit selection. Sparse directory slots retain their original indices. Entry names are displayed as plain text and never used as filesystem paths.

The selected entry is copied to an ordinary PRG buffer with its two-byte load address, then loaded through the existing real VICE PRG path:

- Auto: BASIC RUN at `$0801`; other addresses load without starting.
- Load only: copy into native RAM without RUN/SYS.
- RUN: only `$0801` programs are accepted.
- SYS: use the explicit validated decimal address.

This bypasses T64 autostart's device-loading path, which previously failed with incomplete Open ROMs. It does not improve those replacement ROMs or claim general tape compatibility. TAP files still use the separate native tape path.

The original imported T64 and Native Export `.T64` remain byte-identical. A `.slvice` snapshot preserves the loaded program, CPU/RAM/display and machine state; it does not preserve a tape device, the directory selection or the complete original archive. Restore needs the same core and firmware, starts paused/muted and does not need the T64 again.

## Bounded format contract

- At most 16 MiB per T64 and 1,024 allocated directory slots.
- Supported signatures and versions are checked. Declared active count must match actual occupied slots.
- Every occupied entry needs a positive payload range beyond the directory and wholly within the input. Active payload ranges cannot overlap.
- Only entry type 1 and PRG file types `02`, `42`, `82`, `C2` are selectable. Other record types are not guessed as PRGs.
- An end address of zero means the exact `$10000` boundary. Missing lengths, oversized legacy placeholders and count mismatches are rejected rather than heuristically repaired.
- Selection must identify an existing supported original slot. Empty/multiple-entry and invalid-launch errors occur before native asset loading or worker construction.

## Verification

Evidence is in `artifacts/c64-t64-reconstruction/`. Real-core tests use the unchanged bundled VICE WASM, lawful existing Open ROMs and original synthetic T64/6510 fixtures. They execute Auto/RUN/SYS, check Load/Auto RAM behavior, verify selected-slot handling and original-buffer isolation, and restore a snapshot in a fresh real core. A production Worker test exercises selection, paused capture, restart, pixel-preserving restore and resume. UI tests cover sparse entries, explicit selection, disabled controls, cache invalidation and unchanged original export.

Final focused verification: 113 C64 tests and 148 deterministic Room integration cases passed, with no failures or skips. JavaScript syntax checks, the static licence index and whitespace checks passed. This does not claim the full 809-test baseline was rerun for this increment. No proprietary firmware, commercial games, remote writes or deployment are included in this task. Browser/device acceptance and a wider real-world T64 corpus remain open; strict malformed-file rejection is intentional.
