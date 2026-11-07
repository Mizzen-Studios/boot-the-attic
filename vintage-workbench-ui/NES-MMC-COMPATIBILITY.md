# NES MMC1/MMC3 compatibility checkpoint

Private follow-up to `255bb37`, 6 November 2026. The goal remains complete,
usable emulators, not ROM-free demonstrations. This step corrects and exposes
standard MMC1B and MMC3B/C cartridge hardware in the actual NES production path.
It does not certify general commercial-game compatibility or finish the seven
machines. No deployment, paid service, new Kiro call, proprietary ROM acquisition
or physical-hardware test occurred. All new mapper glue and diagnostic programs
are original assistant work; every vendored file and licence remains unchanged.

## Implemented hardware and imports

The pinned JSNES 2.1.0 CPU, PPU, APU and controller remain the execution core.
New instance-local implementations derive shared I/O and bank-loading primitives
from Mapper0 rather than relying on incomplete upstream MMC1/MMC3 implementations.
The source compiler still emits NROM; native import is a separate capability.

- **MMC1B, mapper 1:** 16–256 KiB power-of-two PRG ROM; 8–128 KiB power-of-two
  CHR ROM or 8 KiB CHR RAM. Five-write serial protocol, fifth-write register
  selection, reset on any ROM address, consecutive-cycle RMW data suppression,
  immediate PRG-mode changes, 32/16 KiB PRG windows and full five-bit CHR selection.
  Both 4 KiB CHR-RAM windows preserve and alias their physical banks correctly.
  PRG-RAM disable returns CPU open bus and ignores writes without discarding data.
- **MMC1 mirroring:** both single-screen pages, horizontal and vertical layouts
  resolve to stable physical CIRAM. `$3000–$3EFF` mirrors and decoded tile caches
  are kept consistent. Standard CHR-RAM mapper 1 uses SNROM enable wiring.
- **MMC3B/C, mapper 4:** 32–512 KiB power-of-two PRG ROM; 8–256 KiB power-of-two
  CHR ROM or 8 KiB banked CHR RAM. Immediate PRG/CHR mode remaps, six-bit PRG bank
  masking, even-aligned 2 KiB CHR banks, correct 1 KiB RAM aliases, RAM enable and
  write protection. Four-screen cartridges retain all four pages and ignore
  the mirroring register; ordinary boards retain physical CIRAM across changes.
- **MMC3 IRQ registers and level:** correct latch/reload/enable/acknowledgment
  semantics, counting while disabled, MMC3B/C zero behavior, and a held mapper
  IRQ until acknowledgment. An instruction-boundary wired-OR integration preserves
  independently asserted mapper, APU frame and DMC sources through masked CPU
  instructions and RTI. Reset and already pending NMI retain priority.
- **Production integration:** the exact shared validator and native picker admit
  these boards, up to 786,448 bytes including the iNES header. The Worker installs
  the new implementations before CPU execution. MMC3 startup explicitly warns
  that its IRQ timing is scanline-approximate. Existing NROM, UxROM, CNROM and
  AxROM remain supported; AxROM now shares the dynamic-CIRAM correction.

## Deliberate limits, not completed work

**MMC3 timing is still approximate.** The pinned PPU invokes a mapper clock once
per rendering-enabled scanline, not on qualified PPU A12 edges. Correct counter
registers alone cannot fix CPU-driven PPU traffic, pattern-table arrangements,
8x16 sprite fetches, rendering toggles, extra/missing edges or exact split-screen
IRQ placement. The held-line fix samples at instruction boundaries, not the
6502's hardware polling cycle. CLI/SEI/PLP latency, NMI/IRQ races or hijacking,
and DMA-cycle IRQ timing remain unqualified. Manually injected external normal
IRQ pulses outside the mapper/frame/DMC sources are not retained.

MMC1 CHR-RAM SNROM configurations with differing bit-4 RAM-enable values in the
two 4 KiB CHR windows depend on the PPU A12 bus state. The core does not expose
that stream. Actual PRG-RAM access therefore reports an explicit unsupported
configuration instead of guessing. Transient register setup remains allowed;
PRG-register bit 4 still disables RAM unconditionally. Extended SUROM/SOROM/SXROM
wiring, outer PRG banks, banked PRG RAM, MMC1A and board-specific open-bus variants
are not implemented. Standard header sizes cannot uniquely identify every board.

MMC3A, MMC6, TQROM/TLSROM and mixed CHR ROM/RAM boards are not implemented. iNES
1.0 cannot fully distinguish chip revision or wiring; mapper 4 here explicitly
means the standard MMC3B/C model, not an automatic guarantee for every mapper-4
image. Deterministic initial bank registers are emulator defaults, not a claim
about undefined physical power-on values.

Battery-backed cartridges still fail explicitly until battery data can be
persisted and exported. No silent loss of saves is acceptable. Save-state methods
throw rather than serialize incomplete mapper state. Audio output, controller 2,
gamepads/accessories, PAL/Dendy, NES 2.0/submappers, trainers and other boards remain
open. The earlier simple-board bus-conflict limitation also remains. These are
engineering follow-ups, not a policy that the final product should remain narrow.

## Evidence and acceptance boundary

`artifacts/nes-mmc-compatibility/` contains the final offline logs. The focused
six-file NES suite has 56 tests, including 29 new MMC tests:

- `test_nes_mmc1.mjs`: 10 cases. Original RAM-resident 6502 probes exercise every
  PRG mode while banks move, actual INC read-modify-write cycles, CHR selection,
  PPU buffered reads/writes, RAM disable and unsupported SNROM wiring. Rendered
  pixel checks distinguish the two physical CIRAM pages after horizontal mapping.
- `test_nes_mmc3.mjs`: 9 cases. Original CPU probes program banks/RAM/PPU and
  actual frame/DMC IRQ registers. Held IRQ tests execute over 50,000 masked CPU
  cycles, then CLI and repeated RTI before acknowledgment. An explicit clock test
  supplements real IRQ-handler execution; a deliberately injected pending NMI
  isolates priority and does not prove PPU NMI edge timing.
- `test_nes_mmc_integration.mjs`: 10 cases. Production core and exact Worker boot
  standard MMC1/MMC3 images, preserve caller-owned bytes and lifecycle behavior,
  and show the MMC3 warning. Actual rendered pixels verify physical CIRAM and
  attribute-cache retention after H→V→H changes, plus distinct CHR-ROM bank data.
- Existing NROM ca65/ld65 compilation, frame hashes, controller interaction,
  lifecycle/watchdogs and UxROM/CNROM/AxROM probes remain regression tests.

Pixel probes examine actual PPU output in an 8×7 patch below the upstream dummy
first row, with background and both left-edge mask bits enabled. They demonstrate
bank/cache behavior, not complete PPU rendering, left-edge clipping or raster
accuracy. No third-party test ROM or commercial game was acquired. Header-boundary
tests are not evidence that every accepted size or title is software-compatible.

All execution is Node-hosted, including a worker-threads bridge to the exact
production module Worker and Canvas/DOM doubles. Actual browser Worker/CSP/WebGL,
audio, mobile, long-session performance, live Kiro and physical NES comparisons
remain unverified. Existing browser access restrictions were not bypassed.
Independent read-only review checked production integration, IRQ sources, serial
protocol, rendered caches and exclusions; its identified SNROM edge was resolved
with explicit unsupported behavior and an additional real-CPU regression.

## Next highest-value work

1. Implement or integrate a complete PPU-bus/A12 source and cycle-correct IRQ
   polling, using legally available timing diagnostics and documented build/
   licence provenance. Compare a mature alternative core against the same tests
   before deciding whether more local patching is worthwhile.
2. Add persistent/exportable battery RAM and RTC where applicable, with failure,
   quota and migration tests; only then admit save-dependent cartridges. Shared
   browser audio and controller work should cover all seven machines.
3. Run a lawfully obtained compatibility corpus across mapper families and record
   passed, failed and untested titles. Do not label accepted headers as compatible.
4. Continue the seven-machine plan: Atari 2600 banking, mature Atari 800/Spectrum
   and disk-capable C64 hardware, DOS media workflows, and real browser/device QA.

References: [MMC1 registers and board wiring](https://www.nesdev.org/wiki/MMC1),
[mapper 1 board identification](https://www.nesdev.org/wiki/INES_Mapper_001),
[MMC3 registers and IRQ behavior](https://www.nesdev.org/wiki/MMC3), the retained
JSNES source/provenance, and [FULL-EMULATION-PLAN.md](FULL-EMULATION-PLAN.md).
Hardware references describe register behavior; their prose/code is not bundled.
