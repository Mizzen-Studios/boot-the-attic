# Complete-machine emulation: implementation audit and engineering plan

Audit: 6 November 2026, baseline `bdf951e`. The goal is seven usable emulators,
not seven restricted sample players. This report separates what the machine
emulates, what the adapter permits, what firmware is needed, and what has been
proved. A working original demo is not commercial-software compatibility.

Updated 7 November 2026 for the combined DOS/C64 machine workflows. Earlier
audit history remains; current implemented features and open gates are distinguished
below. See MACHINE-READINESS-INTEGRATION.md for the exact combined checkpoint.

The initial foundation added tested banked imports; the latest
[MMC1/MMC3 follow-up](NES-MMC-COMPATIBILITY.md) and [Spectrum 48K expansion](BROWSER-SPECTRUM.md) add tested compatibility steps. They do **not** finish that
goal. No deployment, new Kiro invocation, paid service, proprietary firmware
acquisition or commercial cartridge download occurred. Tests execute real emulated
CPUs under Node; no physical vintage hardware was tested.

## Current seven-target audit

### Atari 800

- **Hardware:** production now uses source-built Atari800 7.2.1, the mature C
  CPU/ANTIC/GTIA/POKEY/PIA core, including interrupt, scrolling and player/missile
  paths. Fixed 48 KiB Atari 800 NTSC configuration; not every hardware diagnostic
  passes. The old original limited core remains only as historical test coverage.
- **Adapter/media:** replacement BASIC boot, segmented XEX/INITAD loader up to
  2 MiB, keyboard/console versus joystick mode and user-enabled mono POKEY audio.
  Compiler output remains the original single-file ca65 lane independently of
  broader native import. ATR D1 boot, read-only default or explicit writable copies,
  exact current-disk export and integrity/CAS-protected browser-local copies now work.
  No tapes, cartridges, multiple drives, hot swapping or machine snapshots.
- **Firmware/licensing:** exact GPL-2.0-or-later Atari800 source and original
  bridge, bundled permissive Altirra replacements with complete source/notices.
  Original Atari firmware is absent and upstream ROM downloading is compiled out.
  Emscripten 4.0.10 is pinned. Public distribution review remains open.
- **Proof:** real WASM/native tests, actual BASIC/loader/input and framebuffer/audio
  probes, production workers, exact native reimport, bounded lifecycle and seven-
  target regressions. Acid800: 24 passed, 32 failed, 2 skipped on 800/NTSC. Its
  upstream XL/PAL baseline is not an equivalent hardware/configuration comparison.
- **Remaining:** additional disk formats/drives, tape/cartridge workflows, machine
  states, region
  and firmware selection, controller 2, broader lawful software corpus and actual
  browser/audio/mobile acceptance. Do not equate integration with full compatibility.
- **Sources:** `BROWSER-ATARI800.md`, `src/emulators/atari800-machine.mjs`,
  `native/atari800-mature/`, `src/vendor/atari800/` and
  `artifacts/atari800-mature/`.

### ZX Spectrum 48K

- **Hardware:** pinned MIT Z80 core with explicit reviewed fixes, 48 KiB RAM,
  optional read-only user-supplied 16 KiB ROM, ULA bitmap/attributes/FLASH,
  keyboard matrix and Kempston. 69,888 T-states at 3.5 MHz, 32-T-state INT level.
  Real speaker/MIC port writes generate 44.1 kHz PCM; Web Audio playback is
  user-enabled and bounded. Timing remains instruction-level and rendering uses
  frame-end RAM/border rather than a complete raster history.
- **Missing machine:** ULA contention/floating bus/cycle-exact display, native
  tape loading and tape input, exact analog speaker behavior, and a broad
  diagnostic/game corpus. 128K/AY remains a separate, unsupported model.
- **Adapter/media:** 48K SNA and compressed/uncompressed plain-48K Z80 v1/v2/v3,
  with exact page/register/size validation and explicit peripheral rejection.
  Firmware selection, boot and forgetting are tab-local. Export preserves the
  original imported snapshot, not live memory. The source assembler remains a
  strict Z80 subset, separately from CPU support.
- **Firmware/licensing:** no Sinclair ROM is bundled or acquired. Local firmware
  must be supplied by someone entitled to use it and is never uploaded or saved
  in source projects. No assumption that emulator licensing covers its ROM files.
- **Core research:** JSSpeccy 3 (https://github.com/gasman/jsspeccy3) offers a
  GPL-3.0 browser-native WASM worker, cycle-accurate scanline effects, beeper/AY
  and 48K/128K/Pentagon support. Researched but not downloaded or adopted here.
  Source/build pinning, firmware inventory, distribution obligations and a lawful
  diagnostic corpus are required for a possible mature-core integration.
- **Proof:** real CPU interrupt/HALT/indexed/arithmetic tests, strict compressed
  format fixtures, synthetic original firmware boot, worker audio/video transport,
  playback lifecycle tests and room import/firmware races. No Sinclair BASIC,
  commercial game, actual browser audio or physical hardware acceptance claim.
- **Sources:** `BROWSER-SPECTRUM.md`, `src/emulators/spectrum-core.mjs`,
  `spectrum-format.mjs`, `spectrum-audio.mjs`, `src/vendor/minzx/cpu-fixes.json`,
  `tests/test_spectrum_hardware.mjs`, `tests/test_spectrum_audio.mjs`.

### Atari 2600

- **Hardware:** actual pinned 6502.ts CPU/TIA/RIOT, byte-identical to the previous
  integration. Original SECOND LIFE cartridge-interface mapping now supplies
  unbanked mirrored 2K/4K and F8/F6/F4 plain-ROM boards; no upstream board files
  were fetched or claimed as bundled. The old source inventory only includes 4K.
- **Adapter/media:** raw .A26 up to 32 KiB, exact board sizes. Banked imports
  require explicit board selection because file size does not identify wiring.
  Selection stays with the imported bytes; subsequent selections apply to the
  next import, and stale reads cannot reinterpret or overwrite prior cartridges.
  Native reset vectors allow all cartridge mirrors; source compilation remains
  strict 4K/$F000 independently. Export preserves exact original bytes, not state.
- **Proof:** actual CPU startup and mirrored read/write hotspots reach every
  F8/F6/F4 bank; debugger peeks are nonmutating. Original source-built banked
  cartridges run in the production Worker with expected TIA frames. Tests cover
  2K mirroring, validation, lifecycle and Room races. These are original probes,
  not a broad software corpus, browser or physical-hardware qualification.
- **Limits:** NTSC 160x192 crop; final bank selected deterministically at power-on.
  No Superchip/RAM or other bank schemes, PAL/SECAM, second controller, paddles,
  gamepad API, sound output or machine-state saves. Audio remains disabled.
- **Firmware/licensing:** no BIOS required; pinned core MIT with retained notices.
  New board code is original assistant-authored; vendor bytes remain unchanged.
  Commercial cartridges remain user-provided under the user's rights.
- **Next:** RAM variants and further explicitly identified boards, TIA audio,
  regions/controllers and licensed diagnostic/software coverage. Do not infer
  broad commercial compatibility from correctly executed hotspots.
- **Sources:** `ATARI2600-CARTRIDGES.md`, `src/emulators/atari2600-cartridge.mjs`,
  `atari2600-format.mjs`, `atari2600-core.mjs` and original cartridge tests.

### Game Boy

- **Hardware:** binjgb WASM executes CPU/PPU/APU and cartridge controllers.
  Boot firmware is not shipped; the core enters a post-boot state. Header-size
  validation allows 32 KiB-8 MiB, then the real core decides cartridge support.
- **Adapter gap:** sample buffers are not delivered as audio. Battery-backed
  cartridge RAM/RTC and machine state are not persisted/exported. Link cable,
  model selection, supported-controller inventory and color-model behavior are
  not exposed or qualified. The runtime currently executes on the UI thread,
  unlike the disposable Workers used for most other systems.
- **Input:** eight standard buttons and physical room controls. Browser gamepads
  and touch/mobile behavior need acceptance beyond synthetic event tests.
- **Firmware/licensing:** MIT core with Emscripten/musl notices; pinned binary
  provenance is recorded, but no new reproducible build is claimed.
- **Next:** audit exact WASM exports and controller support, implement battery/RTC
  storage and audio, move execution into a Worker, then run a licensed diagnostic
  corpus across the supported models. Do not promise every controller on the basis
  of header acceptance alone.
- **Sources:** `src/emulators/browser-gameboy.js`, `src/vendor/binjgb/`,
  `BROWSER-GAMEBOY.md`, `tests/test_gameboy_e2e.mjs`.

### NES

- **Hardware:** JSNES 2.1.0 CPU/PPU/APU/controllers. Upstream contains 21 mapper
  classes, but their presence is not evidence each is correct. Original local
  MMC1B/MMC3B/C integrations now replace incomplete upstream register handling
  without changing any vendored bytes.
- **Baseline and current import:** baseline `bdf951e` allowed NROM only. The first
  foundation admitted UxROM (2), CNROM (3) and AxROM (7). The latest follow-up adds
  standard MMC1B (1) and MMC3B/C (4), with mapper-specific power-of-two PRG/CHR
  limits and a 786,448-byte shared maximum. Four-screen is allowed for mapper 4.
  Source compilation remains NROM until board/linker configuration is implemented.
- **Corrected hardware:** MMC1 serial/reset/RMW behavior, immediate PRG/CHR modes,
  RAM control and CHR-RAM aliases. MMC3 immediate bank-mode changes, even CHR
  banks, RAM protection, four-screen override, IRQ latch/reload and held IRQ levels
  across masked CPU instructions/RTI without clearing unrelated APU IRQ sources.
  Shared physical CIRAM/decoded-cache correction covers H/V/single-screen layouts
  and `$3000` mirrors. Original CPU/PPU probes now include actual rendered pixels.
- **Important gaps:** MMC3 receives approximate scanline IRQ clocks, not qualified
  PPU A12 edges; CPU interrupt polling is instruction-boundary, not cycle-correct.
  MMC1 mixed SNROM 4 KiB enable bits report unsupported RAM access. Extended MMC1
  wiring, MMC3A/MMC6/TQROM/TLSROM and broad commercial-software coverage remain
  unqualified. Legacy iNES cannot identify every chip/board variant.
- **Remaining product work:** battery RAM, saves/states, audio output, second
  controller, gamepads/accessories, PAL/Dendy, NES 2.0/submappers/trainers and other
  boards. Battery flags still fail explicitly until progress can be saved.
  Simple-board bus conflicts remain unmodeled; their probes use `$FF` ROM data
  at the write address rather than certifying conflicting-write correctness.
- **Firmware/licensing:** no BIOS required; Apache-2.0 JSNES, not MIT. Commercial
  cartridges remain user-provided under the user's rights, never bundled by default.
- **Sources:** `BROWSER-NES-RUNTIME.md`, `NES-MMC-COMPATIBILITY.md`,
  `src/emulators/nes-format.mjs`, `nes-core.mjs`, `nes-mmc1.mjs`, `nes-mmc3.mjs`,
  `nes-nametable.mjs` and the corresponding mapper/MMC diagnostic tests.

### Commodore 64

- **Hardware:** chips PAL remains the default homebrew lane. Optional source-built VICE x64sc adds mature cycle-oriented VIC-II/6510/CIA/SID, PAL/NTSC, true-drive code and upstream cartridge/tape hardware.
- **Firmware:** VICE requires entitled local BASIC (8 KiB), KERNAL (8 KiB) and chargen (4 KiB); disk images also require a 16 KiB 1541 ROM. No fallback proprietary firmware or automatic download. The default chips lane retains incomplete lawful Open ROMs.
- **Adapter:** PRG load/Auto/RUN/SYS, D64/G64, T64/TAP and CRT, both joystick ports, keyboard, reset, opt-in SID and bounded disposable Workers. VICE Auto uses real BASIC RUN for $0801 PRGs. Disk writes and EasyFlash writes are protected. Other cartridge saves remain temporary and Stop discards them. VICE states and disk-write export remain open; chips SLc64 state workflow remains intact.
- **Evidence:** ROM-free sanitized source builds twice to identical JS/WASM. Real PAL/NTSC boot, arbitrary SYS, keyboard, SID PCM/CIA joystick, original 8 KiB CRT cold-start and ca65-to-real-VIC tests. Broad disk/tape/game compatibility with original firmware and actual browser/audio/mobile acceptance remain unverified.
- **Licensing:** VICE/bridge GPL-2.0-or-later, upstream per-file dependency notices and exact linked C/C++ runtime source retained. Both upstream firmware payload directories are removed before the delivered build. Whole-project release gates remain.
- **Sources:** `C64-VICE-INTEGRATION.md`, `native/c64-vice/`, `src/vendor/vice/`, `src/emulators/c64-vice-core.mjs`.

### IBM-compatible DOS PC

- **Hardware:** real v86 x86/VGA/PC hardware, SeaBIOS and a FreeDOS guest.
  This is not an instruction interpreter limited to the sample's opcodes.
- **Adapter/media:** the dedicated DOS workspace now imports bounded root-level
  file sets with COM/real-mode MZ EXE launch or a real FreeCOM shell. Explicit
  complete 2.88 MB disk download/reimport preserves guest-written files across
  reboot. No nested-directory import, arbitrary disk geometry, hard disks,
  or CD media. Explicit revision-protected browser-local disk copies and
  CPU/RAM/device/disk snapshots now work; restores start paused. The room source
  flow remains COM-only. Keyboard scancodes, real PS/2 mouse packets, confirmed
  reset and approximate PIT mode-3 PC-speaker tones are connected. A guest mouse
  driver remains the software's responsibility; Sound Blaster/OPL/DAC are not
  connected. VGA uses a custom renderer. No automatic storage or uploads.
- **Compatibility:** FreeDOS is not identical to MS-DOS; broad game support,
  timing-sensitive software, VGA modes and PC audio peripherals require testing.
  A 32 MiB virtual PC is not a cycle-accurate original 8088.
- **Licensing:** v86 principally BSD, SeaBIOS LGPL, FreeDOS/FreeCOM GPL with
  additional runtime/per-file notices. NASM/DJGPP and build-correspondence release
  gates in `../RELEASE-COMPLIANCE.md` are still open.
- **Next:** directory/hard-disk/CD media, fuller PC audio, selectable configuration,
  state robustness and long-run performance, licensed software compatibility and
  real-browser storage/download/input acceptance. Keep network disabled unless
  deliberately needed.
- **Sources:** `src/emulators/browser-dos.js`, `v86-dos-worker.js`,
  `dos-fat12.js`, `dos-state.mjs`, `DOS-MACHINE-COMPLETION.md`,
  `DOS-DISK-STORAGE.md`.

## Prioritized delivery sequence

These are engineering stages, not a claim that seven complete emulators can be
finished by removing validation or within one short session. Effort should be
re-estimated after the diagnostic/core evaluation stage; complete cross-browser
qualification is a multi-week project, not seven demo additions.

1. **Define and measure complete machines.** Keep the seven named systems, with
   explicit model/region selections. Add a capability schema that distinguishes
   CPU/chips, firmware, media, audio, controllers, saves, proven tests and known
   failures. Use licensed/open diagnostic suites and original probes, with pinned
   hashes and expected output. Source-build limitations must not restrict legal
   native software imports. Completion requires ordinary software use, not only
   original demo success.
2. **Recover broad coverage already in existing cores.** NES board qualification
   starts here; initial Atari 2600 F8/F6/F4 bank switching now has original probes,
   while RAM variants and broader board qualification remain.
   Add Game Boy battery/RTC and NES battery before accepting those save-dependent
   workflows. DOS now has explicit protected disk persistence; browser/multi-tab
   acceptance remains open. Independently review every mapper family, unusual
   firmware/boot condition and migration path. Do not silently discard saves.
3. **Implement shared audio, input and state infrastructure.** User-gesture audio
   activation; bounded Worker-to-AudioWorklet buffers and explicit mute/volume;
   correct sample clock, underrun policy, pause/blur/restart behavior. Connect
   existing APU/SID/TIA/binjgb audio rather than synthesizing sample-game sounds.
   Add controller 2/gamepads, keyboard layouts and touch; persist machine-specific
   battery data/RTC separately from versioned full snapshots and source projects.
4. **Replace or complete the partial computer cores.** Evaluate mature Spectrum
   and Atari 800 implementations against the same diagnostic corpus, then integrate
   the best proven source build. Evaluate a fuller C64/drive implementation in
   parallel. Candidate projects to investigate include Fuse, Atari800, and VICE;
   Atari800 adoption is now implemented with documented GPL/replacement-firmware
   boundaries. Spectrum and C64 still need their own evaluation. Extending partial
   hardware through scattered stubs is not the recommended route.
5. **Add firmware/media workflows and creation tools.** Local-only lawful firmware
   import, hashes/model identification, explicit missing-ROM prompts, and separate
   opt-in persistence. Bundle only firmware with verified applicable rights and
   notices/source obligations. Real disk/tape loaders and writable media with
   explicit export; general launch/reset controls. Upgrade Spectrum assembly and
   cartridge linker configurations without disabling existing simple examples.
6. **Qualify the product, not just cores.** Clean-checkout builds, actual browser
   Worker/CSP/WebGL/audio, desktop/mobile keyboards/touch, frame pacing and thermal
   limits, 30-minute sessions, interrupted starts, repeated switching, save/reload,
   storage quota/failure and offline reuse. Test legally available representative
   software per model/media/mapper and publish passed/failed/untested cases. Physical
   hardware comparisons are a separate future test activity, never inferred from
   emulated instruction execution.

A release gate applies throughout: preserve dependency notices and corresponding
source, inspect current distribution obligations, and keep the existing history
private. There is no permissive-only requirement, and avoiding proprietary bundled
ROMs does not justify restricting the product to ROM-free samples forever.

## Kiro creation workflow

The requested creation/learning experience should target the completed machine
capabilities: choose a machine, describe the program, review real Kiro changes,
compile, run, diagnose and iterate while retaining user source. Machine-specific
compiler/linker and media constraints must be part of the reviewed proposal
context. Native program import remains separate from generated source.

The existing optional own-account service and reviewed proposals are scaffolding;
real account login-to-generation acceptance is still unverified. Preserve original
receipts and label new assistant changes honestly. Do not attribute this audit,
NES fix or original diagnostic code to Kiro, retry a denied account route, or
spend paid credits without the corresponding authorization. These infrastructure
changes do not satisfy the live Kiro acceptance gate.

## Verification of the first foundation checkpoint

- `tests/test_nes_mappers.mjs`: original CPU bank switches, CHR reads, AxROM
  independent CIRAM pages/mirrors, malformed-board rejection, production Worker
  startup and exact native-import size limit. No commercial cartridge bytes.
- `tests/test_browser_nes.mjs` and `tests/test_nes_e2e.mjs`: existing lifecycle,
  cancellation/watchdog tests plus actual ca65/ld65 and unchanged Lantern Patrol
  CPU/PPU/controller frame hashes. 27 focused tests pass across all three files.
- Broader suite and package checks are recorded in
  `artifacts/full-emulation-foundation/`; distinguish those offline results from
  browser/mobile, live Kiro and physical-hardware acceptance, which were not run.

## Latest MMC1/MMC3 verification

The follow-up adds 29 hardware/production tests to the previous 27 focused NES
cases, preserving the NROM compiler/frame regressions. See
[NES-MMC-COMPATIBILITY.md](NES-MMC-COMPATIBILITY.md) and
`artifacts/nes-mmc-compatibility/` for exact fresh suite results, source inventory
and clean-checkout checks. This is offline emulation evidence, not browser,
commercial-game or physical-hardware certification.
