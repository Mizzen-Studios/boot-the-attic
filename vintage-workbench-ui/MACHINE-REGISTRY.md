# Machine coverage and evidence registry

A model on the shelf is not a support claim. The code registry is src/machine-catalog.js. Runtime availability, source toolchain, native format and verification must stay separate for each target. Each editable source file is bounded to 32 KiB of printable source, with a 64 KiB workspace total. Source builds, native imports and machine states have distinct bounds and purposes. Current offline checkpoints are not browser/device acceptance or full-machine compatibility claims.

## IBM-compatible DOS PC

- Runtime: browser-owned Worker running pinned v86 0.5.473 WASM (source commit 315b2b0b758703ef0e6cc7b4088d6068f83f3c20) and FreeDOS. No native server process.
- Toolchain: official NASM 2.16.03 DOS build in a separate disposable v86 + FreeDOS WASM worker. Full NASM syntax, explicitly not GNU AS.
- Source lane: NASM workspace entry/includes to .COM, at most 65,280 bytes. The separate DOS workspace accepts bounded root-level file sets, COM and real-mode MZ EXE, a FreeCOM shell and five FAT12 floppy sizes. Optional B: data floppies, 8/16/32 MiB FAT16 C: disks and a read-only ISO D: of at most 32 MiB have explicit import/export and schema-4 combined machine states. See DOS-MEDIA-RECONSTRUCTION.md, DOS-FAT16-RECONSTRUCTION.md and DOS-ISO-RECONSTRUCTION.md.
- State and input: explicit integrity/revision-protected browser-local disks, versioned CPU/RAM/device/disk snapshots, paused restore, confirmed reset and real PS/2 mouse signals. No automatic save or upload; guest mouse software still needs its own driver. PC-speaker tones are approximate; Sound Blaster/OPL remain unconnected. See DOS-MACHINE-COMPLETION.md and DOS-DISK-STORAGE.md.
- Firmware/content: source-built SeaBIOS rel-1.16.2 BIOS/VGA BIOS; minimal FreeDOS kernel 2046 and FreeCOM 0.86; source-built FreeDOS boot sector; official NASM/CWSDPMI; original sample. No commercial software required.
- Licences: v86 BSD-2-Clause with permissive third-party notices; SeaBIOS principally LGPLv3; FreeDOS/FreeCOM GPL-2.0-or-later with SUPPL LGPL and per-file notices; NASM BSD-2-Clause; CWSDPMI redistribution terms. Source packages and notices accompany binaries, but exact DJGPP/Open Watcom linked-runtime correspondence remains unresolved; the bundle is not permissive-only. See BROWSER-DOS.md and BROWSER-NASM.md.
- Evidence: actual WASM assembly and CPU output, input ASCII calculations, VGA 13h pixel and text-mode transitions, source/output hash changes, cancellation, worker cleanup and exact comparison with native NASM output. Eight focused commands pass from a clean checkout. The text callback reports VGA memory snapshots rather than DOS stdout. Browser acceptance and physical DOS hardware unverified.

## Nintendo Game Boy DMG

- Runtime: pinned binjgb WASM, actual 160×144 framebuffer and joypad input. Browser-local execution.
- Toolchain: RGBDS 1.0.4 WASM, rgbasm/rgblink/rgbfix in a disposable worker.
- Native file: .GB. Built demo is ROM-only 32 KiB; imported headers are validated and upstream core determines supported controllers. Do not infer all games/controllers work.
- Firmware/content: emulator initializes without a proprietary boot ROM. Original Ghost Garden source, Kiro response and assistant corrections separately recorded.
- Licences: binjgb MIT, RGBDS MIT, separate runtime notices. See BROWSER-GAMEBOY.md.
- Evidence: real source compilation, CPU frames, movement/palette change, edited source/ROM changes, exact native export/reimport. Browser acceptance, sound and physical cartridge hardware unverified.

## Nintendo NES, NTSC NROM builds and selected mapper imports

- Runtime: JSNES 2.1.0 in a disposable browser module worker, real 256×240 CPU/PPU frames.
- Toolchain: full ca65/ld65 WASI binaries from the pinned official 8bitworkshop build, fresh in-memory filesystem, bounded worker resources.
- Native file: .NES iNES 1.0, with board-specific bounds for NROM (0), MMC1B (1), UxROM (2), CNROM (3), MMC3B/C (4) and AxROM (7). Source compiler emits NROM-256. MMC3 IRQ timing is scanline-approximate, not cycle-qualified PPU A12 behavior. No PAL, NES 2.0, trainers, battery persistence or general mapper compatibility claim. See NES-MMC-COMPATIBILITY.md.
- Firmware/content: no BIOS or commercial game ROM. Lantern Patrol source and graphics are original assistant-authored work, not attributed to Kiro.
- Licences: JSNES Apache-2.0; cc65 permissive licence; separately MIT-licensed WASI shim and runtime notices. Pinned upstream binaries have not been rebuilt byte-for-byte. See BROWSER-NES.md and BROWSER-NES-RUNTIME.md.
- Evidence: real assembly/link, production Worker under Node, controller-driven frame changes, one-toggle-per-press palette, edited source/binary/frame hashes, exact native export/reimport. Browser acceptance, audio and physical cartridge hardware unverified.

## Commodore 64, chips homebrew and VICE compatibility workflows

- Runtime: pinned floooh/chips C64 hardware core, compiled locally to freestanding WASM with no host imports. Genuine 6510, VIC-II, CIA and SID emulation in a disposable browser Worker; 392×272 visible PAL frame including border.
- Toolchain: full shared ca65/ld65 WASI binaries. User source is unchanged; a separate internal object contributes the fixed $0801 load address and `10 SYS2061` loader, entering CODE at $080D.
- Source output retains the exact SYS2061 load/stub contract, 15–38,913 bytes below $A000. Separate native imports accept a two-byte address plus 1–65,536 payload bytes without wrapping beyond $FFFF, with explicit load/Auto/BASIC RUN/SYS controls. Launch is processed by real firmware, not forced CPU entry.
- Additional workflows: tab-local entitled BASIC/KERNAL/character firmware, confirmed reset, opt-in SID, both joystick ports and versioned .slc64 snapshots. State restoration validates a separate paused candidate before replacing the running session. Source and original native exports remain separate. State exports can contain private guest memory and are not copyright-filtered. See C64-MACHINE-WORKFLOW.md.
- Firmware/content: legally redistributable MEGA65 Open ROMs replacement BASIC, KERNAL and chargen, with corresponding release source and notices. No Commodore ROM is supplied. The genuine firmware boots to READY and processes RUN/SYS; the CPU entry is not forced. Original Firefly Field source, character graphics and hardware sprite are assistant-authored.
- Licences: chips zlib; Open ROMs LGPL-3.0-or-later and exact upstream source/notices. Read BROWSER-C64-COMPILER.md and BROWSER-C64-RUNTIME.md. Open ROMs has incomplete BASIC functionality. Local firmware selection does not certify full BASIC/software compatibility; that chips lane does not expose disks, tapes, cartridge hardware, NTSC or true 1541 drives.
- Evidence: actual source compilation, firmware boot, VIC sprite frames, all five CIA joystick-port-2 bits, keyboard matrix and timer reads; edited source/PRG/frame hashes; exact export/reimport; worker/input cleanup. Node-hosted SID continuation and raw state round trips are tested; actual browser/audio-device and physical C64 hardware remain unverified.

- **Optional mature lane:** source-built VICE x64sc PAL/NTSC with user-selected local BASIC/KERNAL/character firmware, plus a local 1541 ROM for disks. PRG, D64/G64, T64/TAP and CRT imports run through the real core. D64 imports are protected by default; explicit writable runtime copies and current-D64 export are supported. G64 and EasyFlash remain protected; other cartridge saves are temporary. Paused .slvice snapshots support firmware boot, PRG (including selected T64 entries) and D64 sessions, requiring exact core/firmware hashes. Raw tape, G64 and cartridge snapshot capture is unsupported. Selected T64 entries use Auto/Load/RUN/SYS rather than whole-archive autostart. Existing chips .slc64 states and source compilation remain independent. See C64-PERSISTENCE-RECOVERY.md and C64-T64-RECONSTRUCTION.md.
- **VICE proof/licensing:** two clean builds reproduce ROM-free JS/WASM, with sanitized GPL source and exact C/C++ runtime sources/notices. Real PAL/NTSC, SYS, keyboard, SID/CIA, original CRT cold-start and ca65-to-VIC probes pass. This is not a broad disk/tape/game qualification or browser/device acceptance. See C64-VICE-INTEGRATION.md.

## Atari 2600 VCS, NTSC source and native cartridges

- Runtime: pinned 6502.ts 9c59f7d01e316a290480dd432a41cbab4e0238a9, real 6502/TIA/RIOT in a disposable browser module Worker.
- Toolchain: existing full ca65/ld65 WASM, untouched single-file source, fixed CODE at $F000 and three vectors at $FFFA.
- Native file: exact raw .A26 for unbanked 2K/4K, F8 (8K), F6 (16K) or F4 (32K). Banked boards require explicit selection before import; size alone is ambiguous. Native reset vectors allow any cartridge mirror. Source builds retain the strict 4K/$F000 three-vector linker. No Superchip/RAM, other schemes, PAL, paddles or all-cartridge compatibility claim. See ATARI2600-CARTRIDGES.md.
- Display: 160×192 TIA crop, 4:3 television aspect, NTSC 60 Hz. Audio hardware ticks with no output device.
- Firmware/content: no BIOS or proprietary game; original assistant-authored Signal Garden homebrew. No new Kiro call.
- Licence: Selected hardware source and runtime dependencies declare MIT, with an additional permissive Adam Wozniak tone-generator notice retained intact. Exact source, original notices, Git blob hashes, SHA-256, documented CSP-safe Event adaptation and deterministic module build script are included. Other workbench components retain their own licences; the complete application still needs redistribution review.
- Evidence: actual WASM build, production module Worker under Node, TIA sprite movement, one-toggle-per-press palette, all joystick/button/reset/select I/O bits, 262-line steady-state sample, edited source/ROM/frame changes and exact native export/reimport. Full UI/geometry lifecycle tests use doubles. Browser/WebGL/mobile, sound and physical hardware unverified. See BROWSER-ATARI2600.md.

## ZX Spectrum 48K, ROM-free homebrew

- Runtime: pinned MIT Molly Howell / MinZX Z80 interpreter, original focused Spectrum RAM/ULA/keyboard/Kempston implementation in a disposable module Worker. 320×240 with border; nominal 50 Hz, not contention-accurate.
- Toolchain: original strict two-pass Z80 subset assembler, not a full upstream assembler. Supported operations are enumerated in BROWSER-SPECTRUM.md. Unknown syntax produces errors.
- Source output: exact 49,179-byte 48K .SNA with RAM entry. Native imports also accept validated plain-48K .Z80 v1/v2/v3 snapshots, with optional tab-local 16 KiB user firmware and opt-in beeper audio. Compiled code uses $6000–$FEFF and a reserved stack. Export preserves original imported snapshots, not live machine memory; source-project export is separate.
- Firmware/content: no Sinclair ROM, commercial ROM, BASIC or copied font is bundled. Entitled user firmware remains tab-local. Direct RAM snapshot entry is explicit; missing-ROM accesses fail. Original Spectrum Lights source.
- Licence: pinned unmodified CPU source and both upstream MIT notices, reproducible ES-module adaptation and hashes. Original machine/compiler/sample authored for this private checkpoint, not by Kiro.
- Evidence: real opcode bytes, CPU framebuffer, input, source/output/pixel changes, production Workers, native export/reimport, lifecycle and room integration tests. Real Chromium failed to start due to sandbox socket restriction; browser/WebGL/mobile and physical hardware are unverified. See BROWSER-SPECTRUM.md.

## Atari 800

- Runtime: source-built Atari800 7.2.1 CPU/ANTIC/GTIA/POKEY/PIA core, fixed 48 KiB Atari 800 NTSC configuration, in a disposable Worker. The older focused MIT CPU implementation remains historical test coverage, not the production runtime.
- Toolchain: full vendored ca65/ld65 WASM, source entry/includes and fixed homebrew XEX linker configuration. Separate native loading supports bounded segmented XEX with RUNAD/INITAD; it is not restricted to source compiler output.
- Media and state: replacement BASIC boot and D1 ATR boot, read-only by default or explicit writable runtime copy. Current-disk export and separate browser-local ATR records have integrity/revision protection and cancellable data-loss decisions. Source projects, imported originals and live disk writes are separate. No autosave or upload.
- Input/audio: keyboard/console versus joystick mode, opt-in real POKEY PCM. Additional disk formats/drives, tape/cartridge workflows, whole-machine states, alternate regions and other peripherals remain open.
- Firmware/licensing: permitted Altirra replacement OS/BASIC with retained source/notices, source-built GPL-2.0-or-later Atari800 with upstream ROM downloading disabled. No original Atari firmware is bundled. The full application is not MIT-only.
- Evidence: real source/native WASM, segmented loaders, boot/input/framebuffer/audio, protected ATR writes/reopen and lifecycle tests. Known Acid800 failures remain documented; broader compatibility and browser/audio/mobile/physical hardware acceptance are unverified. See BROWSER-ATARI800.md and ATARI800-DISK-WORKFLOW.md.

## Gates for another target

1. Identify exact machine/region and supported binary formats, with bounded validators.
2. Pin an authentic browser runtime. Use a full compiler/assembler from a verified source, or explicitly label and document a tested authoring subset without implying full-language support.
3. Audit firmware, content and redistribution requirements; include notices/source when required.
4. Build original redistributable source and prove edited code changes actual execution.
5. Test worker/resource cleanup, input release, cancelled builds, source persistence and native export/reimport.
6. Add real browser, WebGL and physical mobile acceptance evidence separately. Node execution never counts as that final gate.
