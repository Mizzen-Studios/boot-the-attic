# MMC1/MMC3 production integration: offline evidence

Based on `255bb3742910b79f18da99656e9f817e30d12765`. New mapper integrations,
CIRAM/IRQ-level corrections, validator/picker coverage and diagnostics are original
assistant work, not newly attributed Kiro output. No proprietary ROM, downloaded
third-party diagnostic, vendor modification, paid service or deployment.

- `nes-tests.tap`: 56/56 pass across the six NES entrypoints. Includes 29 new
  MMC1/MMC3 cases, genuine 6502/PPU/APU execution, rendered CIRAM/CHR pixels,
  production Worker boot, previous NROM compiler/frame/controller regressions
  and UxROM/CNROM/AxROM probes. Zero skips.
- `all-node-tests.tap`: 367/367 pass across 56 entrypoints, with opt-in genuine
  NASM/v86 workspace compilation enabled and the bundled original Game Boy test
  ROM supplied. Zero failures or skips. Full suite ran after the final runtime
  correction for unconditional MMC1 PRG-RAM disable.
- `room-ui-tests.txt`: 98 deterministic DOM/state integration cases, including
  max-sized standard MMC1/MMC3 imports through the actual shared validator.
- `licence-tests.txt`: static licence index verified; 9/9 tests and 326 local
  licence/source/document links fetched and byte-verified.
- `static-tests.txt`: 3 local route tests, 56 DOS dependency hashes and unchanged
  deterministic v86 CSP source patch verification.
- `vendor-unchanged.txt`: every one of the 309 tracked vendor files is byte-identical
  to the foundation. Notices, source packages and provenance remain intact.
- Four DOS JSON reports retain newly generated real-WASM results here without
  replacing the historical reports in earlier checkpoint directories.

Independent read-only review passed the 29 new tests and inspected the production
core, exact Worker path, serial protocol, bank/RAM behavior, IRQ sources and
rendered caches. Its SNROM mixed-enable finding now fails explicitly at actual
RAM access; unconditional PRG-register disable takes precedence. No blocker was
found within the stated scope. The narrower standalone MMC3 development evidence
in `../nes-mmc3-hardware/` predates the complete production integration recorded here.

## Reproduce

From the repository root:

    GAMEBOY_TEST_ROM="$PWD/vintage-workbench-ui/artifacts/browser-gameboy/ghost-garden.gb" WORKSPACE_TEST_NASM=1 node --test --test-reporter=tap --test-concurrency=2 $(cat vintage-workbench-ui/artifacts/latest-workbench-integration/node-files.txt) vintage-workbench-ui/tests/test_nes_mappers.mjs vintage-workbench-ui/tests/test_nes_mmc1.mjs vintage-workbench-ui/tests/test_nes_mmc3.mjs vintage-workbench-ui/tests/test_nes_mmc_integration.mjs
    node --test vintage-workbench-ui/tests/test_browser_nes.mjs vintage-workbench-ui/tests/test_nes_e2e.mjs vintage-workbench-ui/tests/test_nes_mappers.mjs vintage-workbench-ui/tests/test_nes_mmc1.mjs vintage-workbench-ui/tests/test_nes_mmc3.mjs vintage-workbench-ui/tests/test_nes_mmc_integration.mjs
    node vintage-workbench-ui/tests/test_room_ui.cjs
    python3 vintage-workbench-ui/scripts/build-licence-index.py --check
    python3 vintage-workbench-ui/tests/test_licence_package.py
    python3 vintage-workbench-ui/tests/test_checkpoint_manifest.py

Run the manifest check before tests that intentionally regenerate timing-bearing
DOS artifacts. The focused NES/room/licence checks do not modify tracked files.

## Remaining acceptance

Read `../../NES-MMC-COMPATIBILITY.md` for exact board and accuracy limitations.
MMC3 clocks remain scanline-approximate and CPU IRQ polling instruction-boundary;
SNROM A12-dependent enable wiring and expanded boards are not implemented.
Battery persistence, audio, accessories and further mapper/region coverage remain
open. These tests prove targeted hardware behavior, not full commercial-game
compatibility. All execution is Node-hosted with transport/Canvas/DOM doubles,
not browser Worker/CSP/WebGL/audio, mobile, live Kiro or physical-hardware evidence.
The seven-machine completion plan remains open. No denied browser or C64 operation
was retried or worked around.

## Clean-checkout confirmation

A fresh detached checkout of `421d0c101f2321364e85dcb948010ee8a780e4cc`
verified all 2,457 inventory entries, passed 56/56 focused NES tests, all 98 room
UI cases, the static licence-index check and all 9 licence-package tests with
326 local links. Git remained clean. `clean-checkout.txt` contains the raw result.
The final follow-up commit adds only this evidence/summary and refreshes the
manifest. No runtime or test source changed after the clean-checkout verification.
