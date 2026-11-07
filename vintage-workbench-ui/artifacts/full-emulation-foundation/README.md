# Full-emulation foundation: offline evidence

Baseline: `bdf951e`; original assistant-authored audit, adapter changes and CPU
diagnostics. No new Kiro request, deployment, proprietary ROM acquisition or
commercial-software/physical-hardware test. All 309 vendor files remain identical.

- `nes-tests.tap`: 27/27 focused tests pass. Actual original 6502 bank-switch and
  PPU CIRAM diagnostics; production Node Worker boot; actual ca65/ld65 compilation
  and unchanged existing NROM framebuffer/input tests. Captured diagnostic frames
  are blank by design; memory results, not a banked graphics demo, prove the probes.
- `all-node-tests.tap`: 337 pass, zero failures, one opt-in DOS workspace test
  skipped across the 52 baseline entrypoints plus the new mapper file. Final AxROM
  initialization/loop optimization was followed by another 27/27 focused run.
- `workspace-builds-complete.tap`: opt-in genuine NASM/v86 enabled separately;
  31/31 workspace build tests pass with zero skips, including the skipped test.
- `room-ui-tests.txt`: 96 deterministic DOM/state integration cases, including
  max-sized UxROM/AxROM and CNROM native imports with the actual validator.
- `room-final-tests.tap`: final scene/surface/room UI entrypoints all pass.
- `licence-tests.txt`: 9/9 package tests and 326 local source/licence links.
- `static-tests.txt`: 3 route tests, 56 DOS dependency hashes and deterministic
  v86 CSP patch verification.
- Four DOS JSON reports preserve fresh real-WASM results; historical artifacts
  outside this directory remain unchanged.
- `vendor-unchanged.txt`: exact-byte comparison of all tracked vendor files.

Independent read-only review found no blocking correctness issues. It checked
board sizes against upstream mapper behavior, exact file length, shared picker
limits, CIRAM mapping/startup, vendor provenance and existing NROM frames. It ran
27 focused tests and reran all nine mapper tests after the final AxROM update.
Remaining qualification gaps: no rendered banked-software/game corpus or
bus-conflict emulation, browser/mobile, live Kiro or physical-device acceptance.

Reproduce from the repository root:

    GAMEBOY_TEST_ROM="$PWD/vintage-workbench-ui/artifacts/browser-gameboy/ghost-garden.gb" node --test --test-reporter=tap --test-concurrency=2 $(cat vintage-workbench-ui/artifacts/latest-workbench-integration/node-files.txt) vintage-workbench-ui/tests/test_nes_mappers.mjs
    WORKSPACE_TEST_NASM=1 node --test vintage-workbench-ui/tests/test_workspace_builds.mjs
    python3 vintage-workbench-ui/tests/test_licence_package.py
    python3 vintage-workbench-ui/tests/test_checkpoint_manifest.py

The first two commands execute actual locally bundled emulator/compiler code with
Node transport and Canvas/DOM doubles; these are not real-browser evidence.

## Clean-checkout confirmation

A fresh detached checkout of `9096f47699fcc2b039eb9c2ecca396c22ba06ba2` verified
all 2,434 tracked manifest entries, then passed 27/27 NES tests, 96 room UI
integration cases, the static licence-index check, and 9/9 licence-package tests
with 326 fetched/hashed local links. Its Git worktree remained clean. Raw output
is in `clean-checkout.txt`. The subsequent commit adds only this evidence and
refreshes the inventory; no runtime or test source changed after this verification.
