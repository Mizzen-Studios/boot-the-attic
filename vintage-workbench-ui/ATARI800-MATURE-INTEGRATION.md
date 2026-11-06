# Atari 800 mature-core integration

Private engineering milestone, 6 November 2026. Based on `30f7c8f` on isolated
branch `feat/atari800-mature-core`. No deployment, public release, paid service,
proprietary firmware acquisition or new Kiro request occurred.

## Delivered

The production worker now runs unmodified Atari800 7.2.1, source-built with pinned
Emscripten 4.0.10, rather than the historical limited JavaScript hardware glue.
The 48 KiB NTSC Atari 800 boots its permitted Altirra replacement OS and BASIC.
Segmented XEX imports use upstream BINLOAD, including INITAD, overlapping segments,
repeated separators and default entry without RUNAD. The exact 2 MiB boundary is
exercised. The source compiler still uses its existing one-payload ca65 contract.

The existing room adds replacement BASIC boot, keyboard/joystick mode, console
keys and opt-in mono POKEY audio. BASIC boot preserves editor/project contents and
original native export. Focus, hidden-tab pause, key release, stale-start/audio
cancellation, worker watchdogs and all seven targets remain covered. Reviewed
Kiro proposal guidance now distinguishes machine capabilities from compiler limits;
its fixture executes the production WASM wrapper, not a new live model response.

## Reproducible source and rights

Atari800 tag `ATARI800_7_2_1`, commit
`63a381884175e3cbfc745ff00dfb3d70d928eb50`, GPL-2.0-or-later. Whole exact release
source and replacement firmware assembly/font inputs are retained. The native
bridge/build/test scripts are explicitly GPL-2.0-or-later. Altirra firmware has
its own all-permissive notice; it is not original Atari firmware or public domain.
The original ROM downloader and host network code are compiled out and guarded.

Two independent clean builds and an audited link reproduce:

- Module, 70,247 bytes: `7dd2a7bd51a83706db4d1e46261203885c0d244c284a8c47c861c286b3d6549f`
- WASM, 305,106 bytes: `8c409904dfb84b0631eec9682d02a43a34796c7bee0ab04414b4abc3e096f249`

The selected linker archives/objects are recorded. A deterministic exact source
subset preserves 3,163 Emscripten runtime/library/header files and all associated
per-file notices, including musl math notices and actual pthread stubs. The static
licence page supplies core and runtime archives, notices, provenance and served
copies of the native build inputs. It does not clear combined-work public release
or independently prove byte-identical assembly of the replacement firmware.

## Actual verification

- Twelve direct C/WASM integration checks exercise boot, keys, native input reads,
  loader INIT/RUN, real POKEY PCM, frame/palette conversion, reset and lifecycle.
- Three native-versus-WASM fixtures match framebuffer, all 64 KiB backing RAM,
  CPU PC, frame/sample counts. Tone audio differs by at most one signed16 LSB due
  to upstream random dither. Tests control the host power-on clock only to align
  upstream RANDOM seeding; production is unchanged.
- Thirteen production-wrapper machine tests and six media tests cover actual
  BASIC commands, a program and BREAK, ordered INITAD/RUNAD, maximum media size,
  bounded nonreturning INITAD, joystick/console release, exact matrix codes,
  Caps upper/lower/graphics lock, PM collisions and DLI NMI, PCM and lifecycle.
- Adapter/audio tests exercise bounded PCM, default mute, focus/pause/mode/Stop
  races and stale frame rejection. The room has 115 deterministic integration
  cases, preserving source/project/native export and all seven targets.
- `artifacts/atari800-mature/` includes logs, hashes and CRC-checked PNGs from
  actual Node-hosted framebuffer bytes, explicitly not browser screenshots.
- Package checks validate the exact core archive, every runtime archive member,
  configuration guards, runtime/build hashes and source notices. Licence links
  are fetched over loopback and checked byte-for-byte.

The full regression passes **455/455 Node tests across 62 entrypoints**, with
zero skips and real NASM/Game Boy fixtures. Five Atari package checks, nine
licence checks and 370 same-origin links, three product routes, 56 DOS dependency
hashes and deterministic CSP checks also pass. Results and clean-checkout evidence
are recorded in
`artifacts/atari800-mature/verification/`. Earlier ANTIC and Beacon evidence stays
unchanged in its historical directories. New production worker images are under
this milestone instead of overwriting those earlier results.

## Known failures and remaining product work

Acid800 completes in 1,225 emulated frames: **24 passed, 32 failed, 2 skipped**.
The checked upstream reference is 25/31/2 on different XL/PAL hardware, not an
identical baseline. Closing totals are authoritative; the individual scrolling
screen scrape may contain transient/line-wrapped verdicts. Complete raw snapshots
are retained. This is neither an all-pass hardware result nor a commercial-game
compatibility certification.

Product imports remain XEX only. The read-only ATR bridge entry point is used by
diagnostics, not exposed as a disk workflow. Disk/tape/cartridge media, writable
media/export, persistent machine saves, other Atari models/regions, original-ROM
selection, extra controllers and broad lawful software qualification remain open.
Real browser Worker/CSP/WebGL/audio-device, mobile, long-running and physical Atari
acceptance were not performed or bypassed. Read BROWSER-ATARI800.md for usage and
precise current limits. This advances the complete-emulator goal substantially;
it does not claim the whole seven-system product is complete.

## Detached-checkout confirmation

A fresh detached checkout of `e9c77a17ecf070685f3610fe2eaa318abfacfe59`
passed the complete **455/455** Node regression across 62 entrypoints with zero
skips, nine licence checks/370 HTTP links, five Atari package checks and three
product routes. All 2,605 tracked manifest entries matched before and after.
Tests regenerate timing/random-observation reports; those fresh reports were
retained separately before restoring committed evidence and confirming a clean
worktree. The final follow-up only adds this confirmation and its evidence.
