# Boot the Attic: browser-local vintage workroom

**Start with the [judge/reviewer guide](../JUDGE-START-HERE.md)** for the current capabilities, a short local demo and the exact evidence boundary. The [release-readiness checklist](../RELEASE-READINESS.md) separates documented obligations from unresolved provenance. This remains a private checkpoint, not a public release.

[World Foundry](WORLD-FOUNDRY.md) turns one painted 16×12 world and authored player
into original native games for all seven supported machines. Real compiler and
CPU/video tests cover collision, signals, locked exit, victory and restart.
Hardware-specific colour/shape changes and controls are shown before source
review. All-platform browser/device and the full final product gate remain separate.

[Sprite Foundry](SPRITE-FOUNDRY.md) adds original 8×8 artwork for Game Boy and NES:
draw once, inspect both native byte layouts, review editable source, then build,
play and export real cartridges. Exact native framebuffer checks pass; rendered
browser/manual acceptance and the final consolidated aggregate gate remain open.

The optional [Follow this byte lens](GHOST-BYTE-LENS.md) connects canonical Ghost Garden source to real instruction bytes, measured CPU/memory values and actual replay pixels. It is a bounded browser-local lesson, not a general debugger. Browser/device acceptance remains open.

[Combined Council verification](COUNCIL-INTEGRATION.md): 850/850 offline Node tests, 168 bridge tests and genuine byte-lens measurements. Browser/device, live Kiro and public-release gates remain open.

[Council follow-ups](COUNCIL-FOLLOWUPS.md) integrate the byte-lens source reveal and dated VICE source notices with a verified, byte-identical SDK rebuild. Fresh combined verification passes 854/854 configured Node tests, 168 bridge tests and all 72 checks. Browser/device, live Kiro and public-release acceptance remain separate.

## Milestone history

The reports below retain their checkpoint-specific scope. “Latest” and test counts inside older reports refer to those milestones; use the guide above and the current machine registry for the combined state.

The [bounded FAT16 C: reconstruction](DOS-FAT16-RECONSTRUCTION.md) adds private 8/16/32 MiB data disks, explicit import/export and A:/B:/C: machine states. Actual FreeDOS write-after-restore checks pass; Later bounded read-only ISO/CD-ROM reconstruction is included; browser acceptance remains open.

The [new DOS/C64 disk reconstruction](REBUILT-DISK-INTEGRATION.md) combines five DOS FAT12 floppy sizes and A:/B: snapshots with opt-in VICE D64 writes, current-disk export and paused `.slvice` snapshots. This is new work on the exact recovered f4ffa40 source tree, not recovery of the lost later Git history. Later FAT16 and read-only ISO reconstruction is included. Browser/device, genuine 1541 DOS guest saves and release gates remain open.

The [reconstructed DOS floppy checkpoint](DOS-MEDIA-RECONSTRUCTION.md) adds five bounded FAT12 sizes, an optional writable B: data floppy and verified write-after-restore capture. It is newly rebuilt code on the recovered source snapshot, not recovered later history. Later FAT16 and read-only ISO reconstruction is included; browser acceptance remains open.

The current [machine-readiness integration](MACHINE-READINESS-INTEGRATION.md) combines protected DOS disks and machine states, C64 native/firmware/state controls, safer private Kiro readiness and 42 local lessons across all seven systems. The full workbench, joystick play, consent and disk protections remain. Offline checks are separate from still-open browser/device, live Kiro, full-emulation and release-provenance gates. The full passing run uses the recorded Node settings; default-host crashes remain unresolved.

The [expanded Learning paths](LEARNING-COURSES.md) now provide **42 practical
challenges, six for every machine**, with course navigation, explicit local
completion records and real native compiler/runtime regression checks. Browser,
mobile and live-Kiro acceptance remain separate open gates.

The earlier [seven-system Learning integration](SEVEN-SYSTEM-LEARNING-INTEGRATION.md) combines the DOS/C64 capabilities, eight local learning challenges and screen-visible joystick play with the full-window workbench and protected Atari disks. Offline verification and the independent review are recorded separately from still-open browser/device, live Kiro and release-provenance acceptance. This is a private checkpoint, not seven completed emulators.

[Screen-visible joystick play](JOYSTICK-SCREEN.md) allows direct handle dragging in the room and keeps the CRT with the controls in focused play. Offline geometry and real hardware input checks are recorded; browser/device acceptance remains open.

The latest [combined DOS/C64 checkpoint](DOS-C64-INTEGRATION.md) adds DOS file sets, MZ EXE/shell/disk workflows and PC-speaker tones alongside C64 SYS media, firmware boot, input modes and SID PCM. All seven runtimes, full-window editing and protected Atari disks remain. Browser/device acceptance and release-provenance gates are still open.

The latest [clean workbench and mature Atari integration](CLEAN-MATURE-INTEGRATION.md) combines full-window editing and the accessible Room menu with protected ATR persistence, mature Atari controls and the expanded NES/Spectrum history. Browser and live-Kiro acceptance remain open.

The latest [Atari ATR disk workflow](ATARI800-DISK-WORKFLOW.md) adds real disk boot and sector writes, exact updated-disk export and explicit browser-local saved copies with revision protection. Imported originals and source projects remain separate; no autosave or automatic upload is performed.

The latest [Atari 800 mature-core integration](BROWSER-ATARI800.md) runs source-built Atari800 7.2.1 with permitted Altirra replacement OS/BASIC, segmented XEX loading, keyboard/console input and opt-in POKEY audio. Remaining media/save/browser limits and known diagnostic failures are documented.

The latest [focused workbench](CLEAN-WORKBENCH.md) removes redundant controls, adds full-window editing and Split/Unsplit icons, and moves the main action row behind one accessible Room menu. Browser acceptance remains pending.

The latest [multi-file native workspace](ADVANCED-WORKSPACE.md) adds real file tabs, editable split groups, sidebar Search/Run, syntax colors and explicit entry/include builds. All project files persist together; remaining browser/device acceptance is documented separately.

The [complete-machine audit and implementation plan](FULL-EMULATION-PLAN.md) distinguishes actual hardware coverage, firmware, native imports and remaining compatibility work for all seven systems. The latest [MMC1/MMC3 follow-up](NES-MMC-COMPATIBILITY.md) adds actual banking, RAM, CIRAM and IRQ-level corrections; MMC3 IRQ timing remains approximate. The [Spectrum 48K expansion](BROWSER-SPECTRUM.md) adds local firmware, SNA/Z80 snapshots and opt-in beeper audio. These steps do not complete all emulators.

A genuine Three.js desk and computer shelf with seven browser-local development targets:

- **Atari 800:** ca65/ld65 WASM → native .XEX → GPL-2.0-or-later Atari800 7.2.1 WASM with permissive Altirra replacement OS/BASIC → 384×240 native pixels at 4:3. Segmented XEX, keyboard/console/joystick input, player/missile and interrupt paths, and opt-in real POKEY audio. Known hardware diagnostic failures and remaining product limits are documented.
- **ZX Spectrum 48K:** strict Z80 subset assembler → native 48K .SNA; plain 48K .SNA/.Z80 imports → pinned MIT Z80 CPU with reviewed fixes plus ULA/keyboard/Kempston in a browser Worker → 320×240 CRT including border and opt-in instruction-timed beeper. Optional entitled user-supplied 16 KiB firmware stays tab-local. No Sinclair ROM is bundled; BASIC/software compatibility, tape loading and cycle-accurate ULA behavior remain unverified or unsupported.
- **Atari 2600 VCS:** ca65/ld65 WASM → unbanked NTSC 4 KiB .A26 → real 6502.ts CPU/TIA/RIOT in a browser Worker → native 160×192 pixels on a 4:3 CRT. Original Signal Garden homebrew, no BIOS or game ROMs.
- **Game Boy:** RGBDS assembly → actual RGBDS WASM compiler → native .GB → binjgb WASM → live 160×144 handheld screen.
- **Commodore 64:** ca65/ld65 WASM → native SYS2061 .PRG → chips C64 WASM with Open ROMs replacement firmware; optional source-built VICE x64sc adds PAL/NTSC and bounded PRG, disk, tape and cartridge imports with entitled local firmware. D64 writes/export and supported paused .slvice snapshots are explicit opt-ins; see [current C64 limits](C64-VICE-INTEGRATION.md).
- **NES:** ca65/ld65 WASM → native NTSC NROM .NES (imports also standard MMC1B/UxROM/CNROM/MMC3B-C/AxROM) → JSNES in a browser Worker → live 256×240 CRT. Original Lantern Patrol homebrew, no game/BIOS files.
- **IBM-compatible DOS PC:** NASM 8086 assembly → official NASM 2.16.03 in a disposable v86 + FreeDOS WASM worker → native .COM → v86 + FreeDOS WASM → live CRT screen.

All seven toolchains and emulators execute on the browser's device. The Python helper only serves static files. No native executable, runtime API, account or control token is required.

## Run privately

From this directory, run `python3 serve.py --port 8779`, then open `http://127.0.0.1:8779/` on the same computer. Keep `src/` intact, including vendor assets and licences. A modern browser with WebAssembly SIMD, Workers and WebGL is needed; source storage uses the local origin.

Follow [MANUAL-TESTING.md](MANUAL-TESTING.md) for the acceptance checklist. Use **Build & run**, focus the emulator keyboard, then play. Game Boy controls: arrows, Z = A, X = B, Enter = Start, right Shift = Select. Save source projects with the desk's disks. Native imports run separately from editor builds; native exports verify the exact bytes. Save/export source before clearing browser data or changing origins.

Legacy GNU AS DOS projects are preserved unchanged and visibly marked incompatible with the NASM compiler. Loading the NASM example requires explicit replacement confirmation. Source projects are not real floppy images or emulator snapshots. Physical-device transfers are ordinary native binary downloads and have not been hardware-tested.

Atari 800 now uses a mature machine core with replacement BASIC and native XEX; ATR boot and explicit disk persistence now work; tapes/cartridges, additional drives and machine save states remain outside the product route. See [BROWSER-ATARI800.md](BROWSER-ATARI800.md). C64 keeps a focused chips PAL lane with incomplete replacement BASIC alongside the optional VICE lane. DOS and supported C64 sessions now offer bounded machine states; other targets do not gain that feature automatically. C64 SID, Atari 800 POKEY, Spectrum beeper and approximate DOS PC-speaker output are opt-in; Game Boy, NES and Atari 2600 sound output remain unverified or unavailable. Live Kiro tutoring, broad software/device coverage and browser/mobile acceptance remain open. This is not seven completed emulators.

## Evidence and limits

See [BROWSER-V86-PROTOTYPE.md](BROWSER-V86-PROTOTYPE.md) for this branch’s DOS replacement, audited dependencies and clean-checkout validation. Also see [BROWSER-ROOM.md](BROWSER-ROOM.md), [BROWSER-GAMEBOY.md](BROWSER-GAMEBOY.md), [BROWSER-DOS.md](BROWSER-DOS.md) and [BROWSER-NASM.md](BROWSER-NASM.md), [BROWSER-NES.md](BROWSER-NES.md) and [BROWSER-NES-RUNTIME.md](BROWSER-NES-RUNTIME.md), [BROWSER-C64-COMPILER.md](BROWSER-C64-COMPILER.md) and [BROWSER-C64-RUNTIME.md](BROWSER-C64-RUNTIME.md) and [BROWSER-SPECTRUM.md](BROWSER-SPECTRUM.md) for provenance, test commands and exact verification boundaries. Tests run real WASM compilers and emulators, plus deterministic scene math and application lifecycle tests. Node-hosted WASM results are not browser/WebGL/mobile verification.

No proprietary game or boot ROM is supplied. Read all vendor notices: the DOS emulator v86 is principally BSD, SeaBIOS firmware principally LGPLv3, and the FreeDOS/FreeCOM guest is GPL with additional library/per-file notices. The bundle is not permissive-only. Corresponding source and notices are preserved; public redistribution still needs a final compliance review.

Kiro-authored Game Boy sample/interface contributions and subsequent assistant changes are recorded separately under artifacts. Lantern Patrol and Firefly Field are explicitly assistant-authored; the additional Kiro request did not produce a response and was not retried. No additional Kiro request, paid purchase, public deployment or submission is implied by this checkpoint.

The native server, GNU compiler and SDL bridge are **historical engineering proofs**, not the product runtime. Their previous documentation is retained in [legacy/README.md](legacy/README.md). Use `serve.py`, not `server.py`, for the current product.

## Optional own-account Kiro Build/Learn

[Private Kiro setup](KIRO-PRIVATE.md) adds a separate sign-in/text-chat page using
your own isolated account profile. It requires the optional `serve_kiro.py`
Linux server, bubblewrap and the official Kiro CLI. **Your Kiro** on the modern display adds [reviewed source proposals and learning feedback](KIRO-REVIEWED-PROPOSALS.md). Emulators and compilers
stay browser-only. This is a tested private scaffold, not a hosted multi-user
service; real own-account login-to-chat acceptance is still unverified.

See [BROWSER-ATARI2600.md](BROWSER-ATARI2600.md) for exact Atari 2600 support, reproducible evidence and the pinned MIT core audit and remaining verification gates. The new target is local and unsubmitted; public redistribution requires a combined-licence decision and browser/manual verification.

## Combined first-creation and Kiro workflow

The optional account-free Ghost Garden guide and reviewed own-account Kiro proposals
share the physical code screen, with mutually exclusive panels and preserved source
and lesson state. All seven targets, Atari hardware and portrait workstations remain.
See [integration evidence](CREATION-KIRO-INTEGRATION.md) for source provenance,
fresh offline tests and the remaining live-account/browser acceptance gates.
