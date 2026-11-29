# ROM-free VICE x64sc WebAssembly build

> The 2026-11-07 notice-updated archive was rebuilt twice with the official
> pinned SDK. Both outputs match the previously shipped JS/WASM bytes. These
> engineering checks are not legal or public-release clearance.

Upstream: https://github.com/libretro/vice-libretro/tree/5ebe7d333ab15be57a9dde5f46c29a5bbd5f44f8

The distributed corresponding source is `../../src/vendor/vice/source/vice-libretro-5ebe7d333ab15be57a9dde5f46c29a5bbd5f44f8-rom-free.tar.xz`. The complete modified upstream source, this directory's bridge and build scripts, and the application's source accompany the binary in the repository. Keep them together when redistributing. VICE is GPL-2.0-or-later; see the upstream COPYING and per-file notices. No Commodore system or drive firmware is supplied.

## Offline rebuild

Prerequisites: official Emscripten SDK **4.0.10**, with its toolchain/cache installed, GNU Make, Bash, Python 3 with lzma support, tar, xz and sha256sum. Activate that SDK's `emsdk_env.sh`, then from the UI directory:

```
VICE_BUILD=/absolute/path/to/a/new/build-directory bash native/c64-vice/build.sh
```

The script fixes `SOURCE_DATE_EPOCH=0`, `TZ=UTC`, `LC_ALL=C` and the Makefile `GIT_VERSION` to `" unknown"`, so build timestamps and surrounding Git repositories cannot change the binary. It verifies the archive and every extracted file, rejects a preexisting source directory, checks that firmware directories are absent and embedded ROMs are disabled, compiles x64sc with libretro-common, links the checked-in bridge, and records input/output SHA-256 hashes in `src/vendor/vice/BUILD-PROVENANCE.json`. When `VICE_OUT` is set to a separate directory (for a comparison build), the new provenance goes into that override instead of the vendor folder; set `JOBS` to change parallelism. It does not fetch source or firmware. Emscripten must already have its normal system-library cache available for fully offline use.

## Reconstructing from the static licence page (no repository clone)

The rebuild recipe assumes the original repository layout. The served URL directories do not have that layout, so copying them as-is will not work. Map them into a new, empty UI root:

| Served path | Place at (relative to the new UI root) |
| --- | --- |
| `/licences/build-inputs/native/c64-vice/*` | `native/c64-vice/*` |
| `/vendor/vice/source/*` | `src/vendor/vice/source/*` |

Keep the adjacent `/vendor/vice/COPYING`, `/vendor/vice/NOTICE.md` and `/vendor/vice/licenses/*` (the `src/vendor/vice/licenses/` directory) with any binary or source you redistribute, together with the no-firmware notice that applies. Place them at `src/vendor/vice/COPYING`, `src/vendor/vice/NOTICE.md` and `src/vendor/vice/licenses/*`. Save a copy of the served `/vendor/vice/BUILD-PROVENANCE.json` outside the build tree before you build. Without `VICE_OUT`, `build.sh` writes its own `src/vendor/vice/BUILD-PROVENANCE.json`. With `VICE_OUT` set, as in the steps below, it writes the new provenance into that override directory instead of the vendor folder. Keep the saved copy either way, since it holds the recorded hashes to compare against.

Steps:

1. Confirm the official, pinned Emscripten 4.0.10 SDK is already installed and activated (`emsdk_env.sh`). The recipe does not download it. Also confirm the other prerequisites listed above.
2. Check the inputs against their SHA manifests, which are separate files with different scopes: `source/SHA256SUMS` pins the distributed source archive, `source/FILES.sha256` records every sanitized file inside it, and `RUNTIME-SHA256SUMS` is the runtime SHA manifest for the Emscripten runtime-source archive. `build.sh` re-checks the source archive and every extracted file, and stops on a mismatch.
3. Choose two new, empty directories outside the UI root for `VICE_BUILD` (the build tree) and `VICE_OUT` (the output), and run `build.sh` as shown above with both set. They must differ from each other and from any earlier build.
4. Compare the SHA-256 hashes of the two built binaries (the JS and the WASM) with the output hashes in the preserved `BUILD-PROVENANCE.json`. A difference means the result does not reproduce the recorded build. Do not describe it as reproduced.

If a file the script expects is missing from the served tree, stop and report it. Do not substitute files from elsewhere.

Status: this recipient-side process passed on 2026-11-29. The parent downloaded the 34 inputs through the local served boundary and verified each hash. It mapped the paths into a clean directory and rebuilt offline with the pinned Emscripten 4.0.10. The outputs matched these exact hashes:

- `vice.mjs`: `bcd2680fc690dc9d1b5d051c30408185626d69bb41dabaff303e64d207d82435`
- `vice.wasm`: `5140c731e95bedd2a00e4f5a3dc0221028cacd0a959fd03416d1bdf3ad8817f2`

This is an engineering result from one local check. It makes no claim about public or hosted availability and is not general rights clearance. The reproducibility records above describe the repository layout, not this process.

## Source preparation and changes

`package-source.py /path/to/upstream.tar.gz` verifies the pinned original download hash, then produces a deterministic sorted USTAR archive with fixed ownership/timestamps and deterministic XZ/LZMA2 (preset 9, CRC64). The upstream archive is an **input only: do not distribute or upload it**, because it includes firmware.

Before any extraction or compilation, the packager drops all files under `include/embedded/` and `vice/data/`. Other regular upstream files and their notices are retained except for the explicit removals below. The following source changes are applied (sanitization reviewed 2026-11-07):

1. `include/config.h`: leave `USE_EMBEDDED` undefined (defining it to zero is insufficient because the source uses `#ifdef`).
2. `Makefile.common`: gate libretro-common exclusion on `SL_EXTERNAL_LIBRETRO_COMMON` instead of `STATIC_LINKING`, including common support in this static WebAssembly build.

3. `vice/src/c64/musdrv.h` is excluded; the MUS-specific tail in `psid.c` is replaced with an explicit unsupported-result stub. No substitute driver bytes are installed.
4. `libretro/libretro-font.i` is replaced by a zero-initialized array. Internal libretro text overlays/virtual keyboard have no bundled glyphs; the Workbench supplies its own UI and machine video uses user-provided chargen.
5. `vice/src/c64/cart/easyflash.c`: the bundled EAPI executable and automatic replacement copy are removed. The cartridge's user-supplied EAPI is retained unchanged; EasyFlash remains read-only in this Workbench.

`source/FILES.sha256` records every sanitized source file. `source/SHA256SUMS` pins the distributed archive; `source/PROVENANCE.json` records the upstream revision, input hash, exclusions and modifications. Regenerating that archive requires the exact upstream input but ordinary rebuilds use only the sanitized bundled archive.

## Embedded-data review

The excluded directories contain upstream firmware blobs and generated firmware arrays. A second review also removed the Compute! MUS/SIDplayer binaries, the Commodore-style internal font, and the EasyFlash EAPI binary because their exact redistribution/source provenance was not sufficiently established. These are physically removed before compilation, not just hidden behind a feature flag. No MUS playback is offered.

Remaining large arrays were classified: `c64/cart/daa.c` contains GPL CPU arithmetic tables; `sid/wave8580.h` contains GPL SID samples; `vicii-colorram.h` contains attributed/GPL power-on RAM data; printer arrays are character-code mappings, not the externally loaded printer ROM. `psiddrv.h` has its GPL assembly source in `psiddrv.a65`. SDL UI fonts load external data; its small built-in arrays are attributed/GPL interface shapes. Documentation Lato fonts retain their OFL license. Libretro-common test fixtures retain their own license notices. Cartridge-source review found no other embedded executable array beyond the removed EAPI; most cartridge implementations load user-provided image bytes.

`audit-excluded-arrays.py` performs a local audit against the original archive, the sanitized archive and a candidate WASM. It checks distinctive 64-byte windows from both MUS drivers, the internal font and EAPI against both the binary and normalized hexadecimal source payloads, without saving any original payload bytes in its report. `source/EXCLUDED-ARRAY-AUDIT.json` records the final results. The original archive must remain local and must not be uploaded. These scans are supporting evidence, not a general legal guarantee. User-supplied firmware must never be added to build inputs, tests or repository.

## Emscripten linked-runtime source

`src/vendor/vice/source/emscripten-4.0.10-runtime-source.tar.gz` accompanies the emulator with the exact SDK revision's JS runtime, libc/musl, compiler-rt, LLVM libc, libc++, libc++abi, libunwind, pthread, headers and allocator sources. The adjacent `.tar.json` records every file hash, the compiler revision, upstream URL and archive hash; `RUNTIME-SHA256SUMS` is a convenient archive checksum. This source subset is broader than the actually linked objects; it is not a complete compiler SDK. The complete SDK is separately available from the official Emscripten project. Generate this package with `package-runtime-source.py /path/to/emscripten destination.tar.gz`. All per-file license comments are retained. Standalone license copies for Emscripten, musl, compiler-rt, libc++, libc++abi, libunwind and LLVM libc are in `src/vendor/vice/licenses/`, including the LLVM exception text where applicable.

## Historical compression-only distribution repack

The VICE source uses `.tar.xz` to keep the upload below 12 MiB. The historical `source/SOURCE-REPACK.json` records the preceding audited gzip hash, the new XZ hash, identical decompressed USTAR hash, unchanged file manifest and 4,116 preserved entries. Two XZ generations are byte-identical. Only compression changed; Emscripten runtime-source gzip is unchanged. `PROVENANCE.json` also pins `uncompressedArchiveSha256`.

## Writable D64 bridge

The rebuilt bridge exports `sl_disk_attach(unit, path)`, `sl_disk_writable(unit, enabled)`, `sl_disk_flush(unit)` and `sl_disk_detach(unit)`. They return 1 on success, 0 on rejection; units must be 8–11. Attach accepts only `/content/WORKBENCH.d64`, mounts protected, and checks the actual VICE image type. Writable opt-in rejects all non-D64 images. Global protection covers both drives of all four units. Existing media remains read-only unless the application explicitly enables writes.

Stop scheduling frames across flush, native serialization and MEMFS capture. Flush commits current GCR/BAM caches and libretro RFILE buffers without ejecting the disk. It does not complete guest DOS commands or close guest file channels, so users should finish SAVE and close files before exporting. The upstream GCR/BAM APIs return void; stream errors are checked but this is not a sector-level transactional guarantee. Source input bytes should be copied before mounting, and exported disks delivered separately.

`VICE_BUILD=/path/to/completed/build bash native/c64-vice/test-writable.sh` creates a disposable test-only link exposing two additional upstream functions, then verifies actual native sector writes, read-only rejection, flush, remount, unit bounds and rejection of a D81 disguised as D64. It uses bundled lawful replacement C64 firmware and virtual-drive mode; it does not test proprietary drive DOS or physical-drive firmware. The extra exports never enter the production build.

Snapshot inspection: libretro passes `save_roms=0`; C64ROM and DRIVEROM0–3 are not emitted. Cartridge snapshots may contain their input ROM banks, so they must not be offered as firmware-free state exports. In this libretro build GCRIMAGE0 contains a `___`-prefixed disk basename rather than disk bytes; restored snapshots still need the matching disk mounted. A strict bounded module allowlist and canonical disk filename are required before accepting external snapshot bytes. Snapshots contain machine RAM and user program/media data, and should be treated as private user files rather than redistribution artifacts.

## Changed-file notice repair and rebuild (2026-11-07)

Prominent notices were prepended to `include/config.h` and `Makefile.common` on
2026-11-07. They describe the already-present modifications and explicitly say
that the retained records do not establish the original edit dates. The date is
of this notice addition, not a backdated claim about earlier work. Existing dated
notices in the other three modified files are unchanged. No original copyright
or licence text was replaced. Archive timestamps remain zero for reproducibility
and are not historical modification dates.

After the authorized installation of the official Emscripten 4.0.10 SDK, two
fresh extractions and complete native builds from the notice-updated archive
produced byte-identical static archives, JS and WASM. JS/WASM also match the
previously shipped bytes. The SDK's 4,416-file runtime-source package and manifest
match the bundled runtime source exactly. `source/SDK-PROVENANCE.json` records the
official source, release/revision and installed tool hashes.

`source/SOURCE-NOTICE-REPAIR.json` records the two notice-only source differences,
the preserved 4,114 other files and matched builds. `BUILD-PROVENANCE.json`,
`source/REPRODUCIBILITY.json` and `source/EXCLUDED-ARRAY-AUDIT.json` now bind the
current source archive and exact WASM. `source/SOURCE-REPACK.json` is explicitly
historical: it describes the compression-only repack before these source notices.
The served licence/build-input index and checkpoint manifest are regenerated with
the final evidence. See `artifacts/vice-source-notices/README.md` for test scope.

These engineering changes and checks are not legal clearance. Whether the
retained date evidence satisfies the intended distribution's obligations remains
a release-review question; all other release gates remain open.
