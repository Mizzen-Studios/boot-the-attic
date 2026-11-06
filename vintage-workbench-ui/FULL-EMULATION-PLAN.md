# Complete-machine emulation: implementation audit and engineering plan

Audit: 6 November 2026, baseline `bdf951e`. The goal is seven usable emulators,
not seven restricted sample players. This report separates what the machine
emulates, what the adapter permits, what firmware is needed, and what has been
proved. A working original demo is not commercial-software compatibility.

The initial foundation added tested banked imports; the latest
[MMC1/MMC3 follow-up](NES-MMC-COMPATIBILITY.md) and [Spectrum 48K expansion](BROWSER-SPECTRUM.md) add tested compatibility steps. They do **not** finish that
goal. No deployment, new Kiro invocation, paid service, third-party firmware
acquisition or commercial cartridge download occurred. Tests execute real emulated
CPUs under Node; no physical vintage hardware was tested.

## Current seven-target audit

### Atari 800

- **Hardware:** pinned MIT 6502.ts CPU; original, limited ANTIC/GTIA/PIA glue.
  48 KiB RAM, all ANTIC 2–F text/bitmap modes at narrow/normal width, RAM
  character sets and CHACTL, cached mode lines, live DLIST/JVB, a subset of
  GTIA color registers, joystick
  port A, WSYNC and VCOUNT. DMA timing and the NTSC palette are approximations.
- **Missing machine:** OS/BASIC ROM mapping, wide playfields and GTIA special modes,
  player/missile graphics and collisions, DLI/VBI/IRQ/NMI integration, scrolling,
  POKEY audio/timers/keyboard/serial, full PIA, SIO and disk/tape peripherals.
  Unsupported accesses throw; this is not just a restricted file picker.
- **Adapter/media:** XEX requires exactly one $2000-$BFFF segment and RUNAD;
  INITAD and normal multi-segment loader behavior are absent. Controls expose
  joystick and Start, not a working Atari keyboard.
- **Firmware/licensing:** no Atari OS/BASIC is bundled. Full hardware emulation
  can be developed independently, but normal software needs compatible firmware
  or a lawful user-supplied image. Open replacement and original firmware have
  different compatibility and distribution implications.
- **Core research:** Atari800 is the strongest mature-core candidate reviewed.
  Upstream is GPL-2.0-or-later, with separate permissive-notice Altirra 400/800
  replacement firmware. Neither core nor firmware was bundled. See
  [research and integration requirements](ATARI800-ANTIC-COMPATIBILITY.md).
- **Proof:** original CPU/input tests plus all fourteen modes, RAM character
  attributes, mode-line caching, widths/address wraps and production Worker
  source-edit/native-reimport tests. No ordinary Atari software
  compatibility is established. This requires substantial core work or integration
  of a mature Atari 800 core, not relaxation of the XEX validator.
- **Sources:** `src/emulators/atari800-core.mjs`, `atari800-format.mjs`,
  `BROWSER-ATARI800.md`, `tests/test_atari800_hardware.mjs`.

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

- **Hardware:** actual pinned 6502.ts CPU/TIA/RIOT; considerably broader than
  the current adapter. Upstream source includes cartridge/controller facilities
  not exported by the current hardware bundle.
- **Adapter/media:** only 4 KiB unbanked cartridges, vectors restricted to
  $F000-$FFF9, NTSC 160x192 crop. No selectable PAL/SECAM or bank-switch board.
  Player 1 joystick plus console Reset/Select; no player 2, paddles or gamepad API.
  Audio is explicitly disabled, not delivered to the browser.
- **Firmware/licensing:** no BIOS required; hardware core is MIT with retained
  dependency notices. A lawful cartridge may be used without bundling commercial
  games. Other core choices still require their own license review.
- **Next:** re-export upstream board factories, select board explicitly when
  ambiguous, test 2K/4K/F8/F6/F4 and RAM variants with genuine hotspot execution,
  then additional formats; add TIA audio, TV models and controllers. Rebuild
  deterministically and update per-file provenance, not just size checks.
- **Sources:** `native/atari2600/build-core.mjs`, `src/vendor/6502ts/entry.ts`,
  `src/emulators/atari2600-core.mjs`, `atari2600-format.mjs`.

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

- **Hardware:** chips WASM provides 6510, VIC-II, SID and CIAs, PAL timing.
  Upstream documents VIC timing and CIA TOD/serial gaps. This is not VICE-equivalent.
- **Adapter/media:** exact $0801/10 SYS2061 PRG startup only, code starts $080D,
  payload below $A000. No arbitrary BASIC/SYS program, disk/tape/cartridge chain,
  drive emulation, NTSC selection, audio output or machine state. Physical keyboard
  and joystick port 2 exist; broader devices remain absent.
- **Firmware:** actual reset runs legal Open ROMs replacement BASIC/KERNAL/font,
  then real RUN/SYS. The replacement BASIC is incomplete; original-ROM-dependent
  software cannot be promised to work. A more capable core does not fix that.
- **Licensing:** chips zlib, Open ROMs LGPL-3.0-or-later plus per-file terms;
  public-release source/firmware review remains open. No earlier denied C64 upload
  is retried or worked around by this task.
- **Next:** separate unrestricted PRG loading/entry controls from compiler output;
  choose a mature disk/drive-capable C64 core after licensing/build review, then
  firmware selection and lawful local import, D64/T64/TAP/CRT, SID audio and drives.
  Verify compatibility with both replacement and authorized original firmware,
  reporting which was used. Do not label replacement BASIC as complete.
- **Sources:** `src/emulators/c64-core.mjs`, `c64-format.mjs`,
  `native/c64/c64-wasm.c`, `BROWSER-C64-RUNTIME.md`.

### IBM-compatible DOS PC

- **Hardware:** real v86 x86/VGA/PC hardware, SeaBIOS and a FreeDOS guest.
  This is not an instruction interpreter limited to the sample's opcodes.
- **Adapter/media:** creates one temporary FAT12 guest disk and launches one
  1-65,280-byte .COM. No normal .EXE/program-directory import, DOS shell workspace,
  persistent disks or arbitrary disk mount interface. Worker disables mouse and
  speaker; keyboard scancodes work. VGA is exported through a custom renderer.
- **Compatibility:** FreeDOS is not identical to MS-DOS; broad game support,
  timing-sensitive software, VGA modes and PC audio peripherals require testing.
  A 32 MiB virtual PC is not a cycle-accurate original 8088.
- **Licensing:** v86 principally BSD, SeaBIOS LGPL, FreeDOS/FreeCOM GPL with
  additional runtime/per-file notices. NASM/DJGPP and build-correspondence release
  gates in `../RELEASE-COMPLIANCE.md` are still open.
- **Next:** general file-set and EXE launch, persistent mounted disks and save
  export, real mouse, PC audio path and selectable configuration, plus licensed
  software compatibility tests. Keep network disabled unless deliberately needed.
- **Sources:** `src/emulators/browser-dos.js`, `v86-dos-worker.js`,
  `dos-fat12.js`, `BROWSER-V86-PROTOTYPE.md`.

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
   starts here; Atari 2600 bank switching is the next similar high-value task.
   Add Game Boy battery/RTC, NES battery and DOS disk persistence before accepting
   save-dependent workflows. Independently review every mapper family, unusual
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
   no adoption or license compatibility decision is made here. Extending the current
   tiny Atari 800/Spectrum hardware by scattered stubs is not the recommended route.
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
