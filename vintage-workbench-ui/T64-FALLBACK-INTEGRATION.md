# Selected T64 and fallback navigation integration

Private integration on the recovered DOS ISO checkpoint `ff28562b26e6923bd98cbe01dcaf60070816c9d8`, dated 2026-11-07. This combines new reconstruction work; it does not recover lost later Git history.

## Included changes

- Selected C64 T64 PRG launch and snapshot workflow from `a9ccd22f81f22dee788c5d88561ec5f874af58e4`. The original archive remains unchanged. Sparse slots, explicit multi-entry selection, Auto/Load/RUN/SYS and paused machine snapshots retain the bounded contract in [C64-T64-RECONSTRUCTION.md](C64-T64-RECONSTRUCTION.md).
- WebGL fallback navigation from `70de67e57f831915cccb1bf81b0dc2bb22d154a2`. Machine/project changes retain a usable screen; Back, Escape and Close retain an accessible editor when no 3D scene exists. Working-scene overview behavior remains unchanged. See [FALLBACK-NAVIGATION-FIX.md](FALLBACK-NAVIGATION-FIX.md).
- The overlapping `room.js` changes merged independently. The checkpoint manifest was regenerated rather than taking either branch's manifest.

The frozen combined source/test candidate is `b1756eac60acff4e1a3fd645981e5c202fd8dfac`. Later integration changes only add documentation, evidence and its manifest. Seven machine lanes, local project/disk protections, the bounded FAT16/ISO implementation and existing licence/source records remain present.

## Fresh combined verification

A separate no-hardlinks checkout of the candidate passed all 63 configured commands. Exact commands, environment, exit codes, entrypoints and logs are in `artifacts/t64-fallback-integration/full/`.

- **825/825 Node tests across 103 offline entrypoints**, with zero failures, skips or cancellations. Includes the new T64 and fallback regressions, real bundled compiler/emulator runs and native Learning evidence.
- **148 bridge/policy tests**, three routes, ten licence tests with 466 same-origin links byte-verified, five Atari800 package tests and five VICE package tests.
- Replacement firmware, licence index, 56 DOS dependency hashes, deterministic v86 patch and 48 JavaScript syntax checks passed.
- Three repeated Room runs each passed all 148 deterministic integration cases and seven C64 Room tests.
- Independent combined review found no blockers. Its separate 36-record focused run passed, including real VICE selected-T64 execution, fresh-core and worker snapshot restoration, and 511 surface assertions.
- All 3,757 candidate manifest paths matched before testing and after preserving regenerated evidence and restoring the test-produced files. The validation checkout then ended clean. The final package has a separately regenerated manifest covering the additional integration records.

The aggregate used Node v24.22.1 with `--wasm-num-compilation-tasks=0 --no-wasm-tier-up --test-concurrency=1`, the real Game Boy fixture, and explicit NASM/Learning/joystick evidence settings recorded in `summary.json`. This is a configured-host result. Earlier default-host crash reports remain unresolved; the independent default-flag focused pass is not a full default-host acceptance claim.

Generated evidence is kept under this integration's `regenerated-artifacts/` and `generated-untracked/` directories with hash inventories. Earlier checkpoint evidence remains unchanged and retains its original scope.

## Open acceptance gates

The offline aggregate explicitly excludes `test_spectrum_browser.cjs`, `test_private_kiro_browser.cjs` and `test_room_fallback_browser.cjs`. No browser acceptance test was run during this integration. The fallback branch's earlier local Chromium startup failed on a denied process socket; its failure log and reproducible desktop/compact-viewport script remain included. Deterministic visibility/focus tests are not actual CSS, pointer, mobile, GPU or device acceptance.

Broad real-world T64/firmware compatibility, actual 3D/mobile acceptance, live Kiro and public-release provenance/licensing gates remain open. The unchanged VICE binary and strict T64 parser do not claim general tape compatibility. No remote write, preview upload, deployment, proprietary acquisition or spend was performed by this integration task.
