# Machine coverage and evidence registry

A model on the shelf is not a support claim. The code registry is src/machine-catalog.js. Runtime availability, source toolchain, native format and verification must stay separate for each target. Shared room source documents are limited to 32 KiB of UTF-8 text, even if a standalone compiler API allows more.

## IBM-compatible DOS PC

- Runtime: browser-owned Worker running pinned v86 0.5.473 WASM (source commit 315b2b0b758703ef0e6cc7b4088d6068f83f3c20) and FreeDOS. No native server process.
- Toolchain: official NASM 2.16.03 DOS build in a separate disposable v86 + FreeDOS WASM worker. Full NASM syntax, explicitly not GNU AS.
- Native file: .COM, at most 65,280 bytes. Source: one NASM text file, at most 32 KiB.
- Firmware/content: source-built SeaBIOS rel-1.16.2 BIOS/VGA BIOS; minimal FreeDOS kernel 2046 and FreeCOM 0.86; source-built FreeDOS boot sector; official NASM/CWSDPMI; original sample. No commercial software required.
- Licences: v86 BSD-2-Clause with permissive third-party notices; SeaBIOS principally LGPLv3; FreeDOS/FreeCOM GPL-2.0-or-later with SUPPL LGPL and per-file notices; NASM BSD-2-Clause; CWSDPMI redistribution terms. Exact source packages accompany binaries; the bundle is not permissive-only. See BROWSER-DOS.md and BROWSER-NASM.md.
- Evidence: actual WASM assembly and CPU output, input ASCII calculations, VGA 13h pixel and text-mode transitions, source/output hash changes, cancellation, worker cleanup and exact comparison with native NASM output. Eight focused commands pass from a clean checkout. The text callback reports VGA memory snapshots rather than DOS stdout. Browser acceptance and physical DOS hardware unverified.

## Nintendo Game Boy DMG

- Runtime: pinned binjgb WASM, actual 160×144 framebuffer and joypad input. Browser-local execution.
- Toolchain: RGBDS 1.0.4 WASM, rgbasm/rgblink/rgbfix in a disposable worker.
- Native file: .GB. Built demo is ROM-only 32 KiB; imported headers are validated and upstream core determines supported controllers. Do not infer all games/controllers work.
- Firmware/content: emulator initializes without a proprietary boot ROM. Original Ghost Garden source, Kiro response and assistant corrections separately recorded.
- Licences: binjgb MIT, RGBDS MIT, separate runtime notices. See BROWSER-GAMEBOY.md.
- Evidence: real source compilation, CPU frames, movement/palette change, edited source/ROM changes, exact native export/reimport. Browser acceptance, sound and physical cartridge hardware unverified.

## Nintendo NES, NTSC NROM

- Runtime: JSNES 2.1.0 in a disposable browser module worker, real 256×240 CPU/PPU frames.
- Toolchain: full ca65/ld65 WASI binaries from the pinned official 8bitworkshop build, fresh in-memory filesystem, bounded worker resources.
- Native file: .NES iNES 1.0 mapper 0 only. Compiler emits NROM-256 (32 KiB PRG + 8 KiB CHR). Imports also accept valid NROM-128/CHR-RAM within documented limits. No PAL, NES 2.0, trainers, battery persistence or other mapper claim.
- Firmware/content: no BIOS or commercial game ROM. Lantern Patrol source and graphics are original assistant-authored work, not attributed to Kiro.
- Licences: JSNES Apache-2.0; cc65 permissive licence; separately MIT-licensed WASI shim and runtime notices. Pinned upstream binaries have not been rebuilt byte-for-byte. See BROWSER-NES.md and BROWSER-NES-RUNTIME.md.
- Evidence: real assembly/link, production Worker under Node, controller-driven frame changes, one-toggle-per-press palette, edited source/binary/frame hashes, exact native export/reimport. Browser acceptance, audio and physical cartridge hardware unverified.

## Commodore 64, PAL machine-code PRG lane

- Runtime: pinned floooh/chips C64 hardware core, compiled locally to freestanding WASM with no host imports. Genuine 6510, VIC-II, CIA and SID emulation in a disposable browser Worker; 392×272 visible PAL frame including border.
- Toolchain: full shared ca65/ld65 WASI binaries. User source is unchanged; a separate internal object contributes the fixed $0801 load address and `10 SYS2061` loader, entering CODE at $080D.
- Native file: .PRG with that exact load/stub contract, 15–38,913 bytes, ending below $A000. This is not arbitrary PRG, disk or cartridge compatibility.
- Firmware/content: legally redistributable MEGA65 Open ROMs replacement BASIC, KERNAL and chargen, with corresponding release source and notices. No Commodore ROM is supplied. The genuine firmware boots to READY and processes RUN/SYS; the CPU entry is not forced. Original Firefly Field source, character graphics and hardware sprite are assistant-authored.
- Licences: chips zlib; Open ROMs LGPL-3.0-or-later and exact upstream source/notices. Read BROWSER-C64-COMPILER.md and BROWSER-C64-RUNTIME.md. Open ROMs has incomplete BASIC functionality, so this is a focused machine-code lane, not a full BASIC/ROM compatibility claim.
- Evidence: actual source compilation, firmware boot, VIC sprite frames, all five CIA joystick-port-2 bits, keyboard matrix and timer reads; edited source/PRG/frame hashes; exact export/reimport; worker/input cleanup. Browser acceptance, sound and physical C64 hardware remain unverified.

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
- Native file: exact 49,179-byte 48K .SNA snapshot with RAM entry, not tapes or a custom binary container. Compiled code uses $6000–$FEFF and a reserved stack. Source-project export remains separate from snapshot export.
- Firmware/content: no Sinclair ROM, commercial ROM, BASIC or copied font. Direct RAM snapshot entry is explicit; missing-ROM accesses fail. Original Spectrum Lights source.
- Licence: pinned unmodified CPU source and both upstream MIT notices, reproducible ES-module adaptation and hashes. Original machine/compiler/sample authored for this private checkpoint, not by Kiro.
- Evidence: real opcode bytes, CPU framebuffer, input, source/output/pixel changes, production Workers, native export/reimport, lifecycle and room integration tests. Real Chromium failed to start due to sandbox socket restriction; browser/WebGL/mobile and physical hardware are unverified. See BROWSER-SPECTRUM.md.

## Atari 800

- Runtime: pinned MIT 6502.ts CPU-only build plus original focused ANTIC 2-F text/bitmap, GTIA colour/trigger/console and PIA joystick implementation in a disposable browser Worker. NTSC 384×240 border-inclusive pixels displayed at 4:3.
- Toolchain: full vendored ca65/ld65 WASM, single-file source, CODE at $2000, RAM below $C000. Native XEX with one payload and explicit RUNAD; no INITAD/overlap/ROM/I/O payloads.
- Firmware/content: no Atari OS, BASIC, commercial ROMs or firmware. Original assistant-authored Beacon Pond and ANTIC Field Guide samples. Existing exact MIT CPU sources/notices retained; no new third-party code downloaded.
- Limits: ANTIC 2-F, narrow/normal width, no suspended display-list DMA, active-mode DMACTL width changes, wide playfields, sprites, scrolling, interrupts, POKEY, sound, OS/BASIC calls or general games. DMA/WSYNC timing and NTSC colour are approximations. Unsupported features fail clearly.
- Evidence: actual WASM compilation, CPU arithmetic/stack/RAM, all fourteen ANTIC modes, RAM fonts, character controls, narrow/normal width, display-list/cached-row/address-wrap semantics, joystick/fire/Start/release, source edits, export/reimport, offline core, production workers and UI/scene lifecycle. Browser/WebGL/mobile/physical hardware remain unverified. See BROWSER-ATARI800.md.

## Gates for another target

1. Identify exact machine/region and supported binary formats, with bounded validators.
2. Pin an authentic browser runtime. Use a full compiler/assembler from a verified source, or explicitly label and document a tested authoring subset without implying full-language support.
3. Audit firmware, content and redistribution requirements; include notices/source when required.
4. Build original redistributable source and prove edited code changes actual execution.
5. Test worker/resource cleanup, input release, cancelled builds, source persistence and native export/reimport.
6. Add real browser, WebGL and physical mobile acceptance evidence separately. Node execution never counts as that final gate.
