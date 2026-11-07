# Combined NES and Spectrum hardware checkpoint

Private integration, 6 November 2026. This joins NES MMC compatibility checkpoint
`b46ba8a` and Spectrum 48K checkpoint `aebf5c6`, both descending from `255bb37`.
All seven existing targets, the native workbench, physical controls, source
projects, Ghost Garden guide and reviewed Kiro workflow remain present.

## Preserved behavior

- NES keeps the production MMC1B/MMC3B-C bank/RAM/CIRAM and held-IRQ corrections,
  existing NROM/UxROM/CNROM/AxROM imports, the shared size validator and real Worker.
  Compilation still produces NROM. All NES runtime/mapper/compiler files are
  byte-identical to `b46ba8a`.
- Spectrum keeps strict plain-48K SNA and Z80 v1/v2/v3 snapshot parsing, the
  reviewed reproducible Z80 corrections, 69,888-T-state frames, 32-T-state INT,
  optional read-only 16 KiB local firmware and instruction-timed beeper PCM.
  Web Audio remains opt-in, muted at start and cleared on pause/mute/stop.
- Firmware stays in tab memory and is copied to a local Worker only. It is not
  uploaded, included in saved source projects, passed to other machines, or added
  to native exports. Users must be entitled to use their selected image. No
  Sinclair ROM, copied font, commercial cartridge or downloaded diagnostic was
  acquired or bundled. Original synthetic instruction fixtures are the evidence.
- The shared room retains each target's current help, import filters and
  limitations. A new regression exercises Spectrum firmware boot, switching to
  MMC3 import, then returning to Spectrum, including session cleanup, source
  isolation, firmware privacy and unchanged native export boundaries.
- Static licences/source links and complete checkpoint inventory are regenerated.
  The Spectrum production Z80 module reproduces byte-for-byte from retained
  upstream source plus explicit fixes. No other vendor changes are introduced.

## Combined validation

Fresh results are in `artifacts/nes-spectrum-integration/`:

- **390 Node tests, 58 entrypoints, zero failures/skips:** all seven CPU/compiler
  lanes, genuine NASM/v86 compilation, actual production Worker transports,
  scene/controller/workspace/Kiro/guide lifecycle and native output regressions.
- **99 focused NES/Spectrum tests:** real 6502/Z80 execution, mapper/PPU/IRQ
  probes, firmware/snapshot parsing, Workers and generated PCM/audio lifecycle.
- **103 room UI cases:** deterministic DOM/scene doubles, including both enhanced
  import paths and the new cross-family isolation regression.
- **9 licence-package tests:** 327 local notice/source/document links fetched and
  byte-verified; generated index current. Static route, DOS dependency and
  deterministic v86 scheduler-patch checks pass.
- **Independent read-only review:** no blocking merge defect. Additional checks
  covered 196 ADC/SBC boundary cases, 126 mixed DD/FD prefix sequences (lengths
  1–6), 100 consecutive IM2 frame interrupts and snapshot input immutability.
  Review also checked exact NES preservation, firmware privacy and shared UI.

The merger resolved only an adjacent help-string conflict and generated manifest
conflicts. It did not replace either implementation with an older version.

## What this does not establish

This is not seven completed emulators. NES MMC3 IRQ timing is scanline-approximate
rather than qualified PPU A12 edges, with instruction-boundary CPU IRQ sampling.
MMC1 extended/A12-dependent board wiring, battery persistence, NES audio and
other documented boards/regions remain open. Spectrum still lacks cycle-exact
ULA contention/raster/floating-bus behavior, tape loading, 128K/AY and exhaustive
Z80 qualification. Firmware mapping does not establish Sinclair BASIC or broad
software compatibility. See [NES details](NES-MMC-COMPATIBILITY.md),
[Spectrum details](BROWSER-SPECTRUM.md) and the [seven-machine plan](FULL-EMULATION-PLAN.md).

All validation here is Node-hosted or static-server validation. DOM, Canvas and
Web Audio doubles are not a browser, WebGL/mobile or heard-audio acceptance test.
No browser was attempted for this merge; inherited browser restrictions were not
retried or bypassed. Physical hardware, long-session performance, live Kiro,
commercial software and public-release compliance remain unverified or gated.
No deployment, purchase, paid Kiro call or third-party ROM acquisition occurred.

## Clean-checkout confirmation

A fresh detached checkout of merge `581077f` independently reran all 99 focused
NES/Spectrum tests, 103 room UI cases and the complete licence package (9 tests,
327 local links). All 2,478 inventory entries matched before and after tests;
git stayed clean. The evidence-only follow-up changes no runtime or test source.
