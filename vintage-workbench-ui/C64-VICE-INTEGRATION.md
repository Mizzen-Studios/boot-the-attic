# Optional ROM-free VICE C64 compatibility lane

This private checkpoint adds the mature VICE x64sc core without replacing the
existing chips homebrew lane. It is substantial compatibility work, not a claim
that every C64 program, peripheral or browser now works.

## Use

In C64 options, choose **VICE compatibility**, select PAL or NTSC, and apply
local BASIC (8 KiB), KERNAL (8 KiB) and character (4 KiB) ROM files that you are
entitled to use. Disk images also require a local 16 KiB 1541/1541-II ROM. No
firmware is automatically fetched or bundled in the VICE runtime/source package.
Firmware stays in the current tab and is not saved in projects or uploaded.

- Boot the selected real firmware or build the existing ca65 source workspace.
- Import PRG, D64/G64, T64/TAP v0/v1 or CRT. Files are validated, copied into a
  fresh in-memory filesystem and never overwrite their imported originals.
- PRG Auto runs $0801 programs through the selected firmware's BASIC RUN. Other
  addresses load only; explicit SYS remains available. The chips lane keeps its
  narrower Auto contract. Disk/tape/cartridge autostart is handled by VICE.
- Keyboard/joystick mode, both joystick ports, reset, pause and opt-in SID audio
  remain available. PAL/NTSC geometry and frame timing come from the native core.
- D64 imports are read-only by default. Explicitly enable a **writable runtime copy** before starting the selected D64. Finish guest SAVE/CLOSE commands, pause, then download the current D64. Original imported bytes remain unchanged. There is no browser autosave; Stop, machine changes and project replacement warn before discarding a writable copy. G64 and other media remain read-only.
- **VICE .slvice states** capture firmware-boot, PRG (including selected T64 entries) and D64 sessions, including the current D64 bytes when present. They are distinct from chips .slc64 states. Restore requires exactly matching core and firmware hashes, validates the bounded native module layout, and starts a fresh Worker paused and muted. Invalid restore candidates leave the existing session intact. Dedicated system/drive firmware regions are omitted; RAM, program data, the display and current disk content remain private user data.
- Raw tape, G64 and cartridge snapshot capture remains unsupported. Selected T64 PRG entries use the regular PRG path and support Auto/load/RUN/SYS and machine snapshots; see C64-T64-RECONSTRUCTION.md. Cartridge saves are temporary. Native Export still exports original imported or compiled bytes, not changed guest data.

## Implementation and provenance

Pinned upstream: `libretro/vice-libretro` commit
`5ebe7d333ab15be57a9dde5f46c29a5bbd5f44f8`, `EMUTYPE=x64sc`.
The VICE 6510, cycle-oriented VIC-II, CIA, SID, drive and media implementation is
upstream code, not a new approximation. A bounded original libretro host converts
video to RGBA and native SID output to 44.1 kHz mono PCM. The production Worker
owns the WASM instance, all guest files and all CPU work; the existing main-thread
watchdogs terminate stalled startup/frame work.

`USE_EMBEDDED` is undefined. Both upstream payload directories,
`include/embedded/` and `vice/data/`, are removed **before** the distributed source
build. The original upstream archive is not distributed. No ROM from those
directories is used in verification. Tests explicitly supply the project's
existing lawful Open ROMs, which are incomplete replacements, not substitutes
for original-firmware compatibility qualification.

Additional source changes include libretro-common in the static library, remove
unverified embedded MUS/SIDplayer and EasyFlash EAPI binaries, and replace the
internal libretro UI font with a blank array. MUS playback is disabled and
EasyFlash cartridges retain their own supplied EAPI. The Workbench renders the
C64 display using the user-supplied character firmware. The adapter supplies local system/content/save directories and no native networking
or persistent host filesystem. No archives, command files or playlists are
admitted as user media.

`native/c64-vice/build.sh` consumes a local, hash-verified sanitized `.tar.xz` source archive
and the existing pinned Emscripten 4.0.10 toolchain. Fixed timestamp/locale/Git
version inputs make two independent fresh builds byte-identical. Canonical WASM:
`5140c731e95bedd2a00e4f5a3dc0221028cacd0a959fd03416d1bdf3ad8817f2`.
The JS/WASM/input hashes and full rebuild evidence are in
`src/vendor/vice/BUILD-PROVENANCE.json` and `source/REPRODUCIBILITY.json`.
The XZ package preserves the exact audited USTAR stream and all 4,116 source
entries from the earlier gzip package; `source/SOURCE-REPACK.json` records
byte-equivalence and compression reproducibility. That historical compression-only repack did not change runtime binaries. The later writable-D64 bridge rebuild has its own verification record.

VICE and the linked bridge/core adapter are GPL-2.0-or-later. Corresponding
modified source, build inputs, dependency notices and the exact Emscripten linked
C/C++/JS runtime sources accompany the binary. Licences & source exposes them.
This is not a legal clearance of the combined app or a change to its prior
release gates.

## Verification

The native tests execute the real canonical WASM with lawful replacement firmware:

- PAL and NTSC boot to READY, actual geometry/frame rates and PCM bounds.
- Arbitrary-address native PRG execution through firmware SYS.
- Keyboard input and released keys, reset and bounded frame calls.
- SID register programming produces real PCM; CIA reads distinguish joystick
  ports and fire release.
- Original 8 KiB CRT cold-start runs through cartridge mapping and firmware.
- Real ca65/ld65 output runs in VICE; joystick movement changes native VIC output.
- Exact production Worker and browser adapter under Node test bridges: dynamic
  NTSC dimensions/rate, local firmware transfer, muted startup, pause/resume,
  cancellation/restart and return to chips.
- Media/firmware validation and UI gating, including refusal to run a previously
  imported tape as a chips PRG after an engine change.
- Source-package tests verify every retained file hash, omitted ROM directories,
  linked C++ notices and correspondence with the actual shipped artifacts.

Historical pre-recovery review identified silent discarded-media writes and cross-engine
media confusion. The final code explicitly protects disks/EasyFlash, discloses
other cartridge-save limits and revalidates media at startup and the adapter.
Review and test logs are retained under `artifacts/c64-vice/`. The historical pre-recovery clean-checkout
aggregate of 92 offline entrypoints passed all 755 records with optional fixtures
enabled and no skips. The final embedded-data corrections are retested separately.

Node 24.22.1 is run with `--wasm-num-compilation-tasks=0 --no-wasm-tier-up`, matching
the prior integration's declared host configuration. Historical default-Node
crashes remain unresolved; no new default-host reliability claim is made.

## Remaining gates

Real browser Worker/CSP/Canvas, audio output, mobile keyboards, downloads and
actual device behavior are unverified. The aggregate included two existing browser
acceptance entrypoints; both Chromium processes failed before page loading because
local socket creation is prohibited. No alternative route or relaxed permissions
was attempted. These failed launches are retained, not counted as passing browser tests.
Disk and tape loaders, copy-protected software, cartridge variants and complete
BASIC behavior still need a broader lawful corpus and appropriate user firmware.
Disk swapping, tape recording, cartridge EEPROM persistence, secondary peripherals and all-model qualification remain open. Writable D64 and supported VICE snapshots are rebuilt and locally tested; see C64-PERSISTENCE-RECOVERY.md for current evidence and limits. Disk flushing does not complete pending guest commands, and native cache writeback cannot report every sector-level failure.
No deployment, public release, commercial game download or live Kiro call occurred.
