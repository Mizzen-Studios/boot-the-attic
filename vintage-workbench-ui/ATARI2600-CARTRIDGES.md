# Atari 2600 native cartridges

The browser-local 6502.ts CPU/TIA/RIOT integration now supports original
SECOND LIFE mapping for unbanked 2K/4K and plain-ROM F8, F6 and F4 cartridges.
The pinned upstream hardware, source, dependency and licence files are unchanged.
No commercial game, firmware, dependency download or live Kiro call was added.

## Select the board explicitly

Open **Atari 2600 import options** before importing a raw `.A26` file. The
unbanked option accepts exactly 2,048 or 4,096 bytes. F8 requires 8,192 bytes,
F6 requires 16,384 bytes and F4 requires 32,768 bytes. Headers, trailing bytes,
padding, unsupported boards and RAM variants are rejected. File size alone
cannot distinguish cartridge wiring, so banked imports never auto-detect a board.
Use the board identified by the cartridge's author and only content you may use.

The selection is captured with an import. Later selector changes affect only the
next file, not the previously imported cartridge. Changing the board invalidates
an in-flight file read. Invalid bytes are rejected before an existing runtime is
stopped. Native Run retains the imported board after switching away and back.
Diagnostics show the selected board; native export preserves every original byte.
Because raw `.A26` files contain no metadata, select the board again on reimport.
Cartridge bytes, board settings and runtime state are not source projects.

**Source builds remain independent:** the existing ca65/ld65 linker still produces
exactly 4 KiB with CODE at `$F000`, VECTORS at `$FFFA` and all three source vectors
into `$F000–$FFF9`. Native imports accept any cartridge-mapped reset vector
(A12 set); the 6507's unused external IRQ/NMI vectors are not validated for native
files. These relaxed native rules do not relax source-linker checks.

## Hardware behavior and boundaries

- A 2K cartridge mirrors its bytes in both halves of the 4K cartridge window.
- F8 uses read/write hotspots `$1FF8–$1FF9`, F6 `$1FF6–$1FF9`, and
  F4 `$1FF4–$1FFB`. The CPU's high-address mirrors behave the same way.
- A hotspot read selects the bank before returning that bank's byte. Writes
  select the bank independently of the data value. ROM writes never alter bytes.
- Debugger peeks do not change the bank. Cartridge construction owns a copy of
  input bytes, and power-on deterministically selects the final bank containing
  startup vectors. Console Reset remains a RIOT input, not a cartridge power cycle.
- Worker cancellation, input release, frame watchdogs and bounded TIA clocks
  remain in force. NTSC 160×192 output uses the existing 4:3 television display.

This supports plain-ROM board behavior, not general commercial-title acceptance.
Superchip/RAM, other board families, PAL/SECAM, paddles, a second controller,
sound output and machine-state saves remain unsupported. Browser/mobile,
Canvas/WebGL, audio-device and physical-cartridge acceptance remain open.

## Current focused verification

The current-product integration was checked with the configured-host Node flags:

```sh
node --wasm-num-compilation-tasks=0 --no-wasm-tier-up --test --test-concurrency=1 \
  vintage-workbench-ui/tests/test_atari2600*.mjs \
  vintage-workbench-ui/tests/test_browser_atari2600*.mjs
node --wasm-num-compilation-tasks=0 --no-wasm-tier-up \
  vintage-workbench-ui/tests/test_room_ui.cjs
```

The Atari suite passes **37 tests** with no skipped or TODO cases. It executes
real ca65/ld65 WASM and pinned CPU/TIA/RIOT hardware through production module
Workers under a Node bridge. It covers every F8/F6/F4 bank through actual CPU
startup and mirrored read/write hotspot execution, 2K mirroring, nonmutating
peeks, source-built bank switching with unchanged Signal Garden TIA hashes,
exact sizes, invalid boards, reset mirrors, copy ownership and lifecycle cleanup.
Added source regressions explicitly reject invalid IRQ/NMI source vectors and a
native-valid low reset mirror, preserving the stricter source-build contract.

The current Room suite passes **156 deterministic integration cases**, including
board-selection races and byte-exact native downloads for all five board sizes
across machine switches. Existing C64/VICE state, protected Atari 800 disk,
workspace, learning, saved-project and Kiro consent paths remain exercised.
DOM, Canvas and room-renderer doubles are not browser acceptance. The final
aggregate gate belongs to the consolidated main tree, not this focused report.

Adjacent machine-catalog and Room-surface checks passed (511 surface assertions),
as did three static-route tests and ten licence-package checks. A supplemental
room-scene geometry run and its isolated retry were killed; the retry reports
`SIGKILL` without an assertion or stack trace. That check is not claimed passed.
Two initial direct-script route invocations failed to import `serve`; the documented
module-discovery command from `vintage-workbench-ui` then passed. All outcomes
are retained rather than converted into a full-gate claim.

Focused logs are retained in `artifacts/atari2600-main-integration/`. Follow the
native-board checklist in `MANUAL-TESTING.md` before claiming browser acceptance.

## Semantic integration and historical provenance

This work ports the genuine missing source feature from
`feature/atari2600-banked-cartridges`, commit
`ccb4e0c5f51a16673d691617a8eb54c03749c88a`, onto the current product at remote
`6aa4496578334ed2bc79397e773ad40eac545e81` (local exact-tree equivalent
`7015093fde12ed8039f694a5e3eda9cfe1997ff4`).

The runtime and compiler changes retain the old feature's intent. Room changes
were merged field by field into the newer UI, preserving C64/VICE media and
state handling, local firmware checks, DOS workspace controls, project storage,
Atari disk guards, workspace/learning features, Kiro consent and render-path
optimizations. The old Room file was not substituted wholesale.

Historical old-branch checkpoint, manifest and generated artifacts were not
copied over current evidence or treated as fresh validation. They remain part of
the old commit's history. Current documentation describes the integrated
capability and its limits; the current staged-file manifest is regenerated using
the repository tool. No hosted workflow, deployment, release, paid service or
live-account acceptance is enabled by this integration.
