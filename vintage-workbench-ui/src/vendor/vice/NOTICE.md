# VICE and libretro notices

The `vice.mjs` / `vice.wasm` emulator is derived from VICE (the Versatile Commodore Emulator) and libretro/vice-libretro, pinned at commit `5ebe7d333ab15be57a9dde5f46c29a5bbd5f44f8`.

VICE is free software licensed under the GNU General Public License, version 2 or (at your option) any later version. It is provided without warranty, including any implied warranty of merchantability or fitness for a particular purpose. See `COPYING`. Copyright remains with the upstream authors identified in the source files. Libretro-common and bundled dependencies retain their individual copyright and license notices in the corresponding source archive.

Corresponding source is distributed alongside these binaries as the audited `source/vice-libretro-5ebe7d333ab15be57a9dde5f46c29a5bbd5f44f8-rom-free.tar.xz`; local bridge, exports and build scripts are in `native/c64-vice/`, relative to the UI project root. Source modifications disable embedded firmware, include libretro-common in the static build, remove the unverified MUS/SIDplayer drivers and EasyFlash EAPI binary, and replace the internal UI font with a blank array. MUS playback is unavailable; user cartridge EAPI bytes are preserved unchanged. The local bridge exposes browser-friendly execution, input, memory, video and audio APIs. See `native/c64-vice/README.md` for exact offline build instructions and `BUILD-PROVENANCE.json` for input/output hashes. Preserve these source files, notices and licenses when redistributing this modified emulator.

This package does not grant rights to Commodore BASIC, KERNAL, character or drive firmware. These files are not bundled. Users must provide firmware they are authorized to use locally.

The linked Emscripten runtime is from version 4.0.10, revision `b7dc6e5747465580df5984e723b9d1f10d8e804b`. Emscripten uses MIT / NCSA terms; musl and third-party portions have their retained license notices; LLVM runtime components include Apache-2.0 with LLVM exceptions where specified. Exact runtime sources and per-file hashes are in `source/emscripten-4.0.10-runtime-source.tar.gz` and its adjacent JSON manifest. See `licenses/` for standalone Emscripten, musl, compiler-rt, libc++, libc++abi, libunwind and LLVM libc notices. Component-specific source notices govern individual files.

The two previously undated local changes in `include/config.h` and
`Makefile.common` now have prominent notices added on 2026-11-07. Their original
edit dates are not established by retained records; the notice-addition date is
not a historical estimate. `source/SOURCE-NOTICE-REPAIR.json` and
`source/SDK-PROVENANCE.json` record the notice-only source differences and the
matching official-SDK rebuilds. This engineering record is not legal clearance.

## Optional inspection probe (separate outputs)

`vice-probe.mjs` / `vice-probe.wasm` are a different, opt-in build of the same pinned VICE/libretro source. They are not `vice.mjs` / `vice.wasm`, which are unchanged and are built only by `native/c64-vice/build.sh`. The probe adds a main-CPU instruction-boundary stop and step facility for debugging (see `native/c64-vice/PROBE.md`).

The probe corresponding source is the same ROM-free archive, `source/vice-libretro-5ebe7d333ab15be57a9dde5f46c29a5bbd5f44f8-rom-free.tar.xz`, plus one unified patch, `native/c64-vice/probe.patch`. The patch modifies only upstream C and Makefile files (`vice/src/6510dtvcore.c`, `vice/src/mainc64cpu.c`, `libretro/libretro-core.c`, `Makefile.x64sc`) and is applied to a freshly extracted copy after the archive and `FILES.sha256` are verified. The probe bridge, link script and exports are `native/c64-vice/probe/bridge.c`, `native/c64-vice/probe/link.sh` and `native/c64-vice/probe/exports.json`. It is built by `native/c64-vice/build-probe.sh` with `VICE_NATIVE_PROBE=1`. The patched files remain under the same GPL-2.0-or-later terms and upstream notices, and the same firmware statement applies: no firmware is bundled. The Emscripten runtime notices above apply to the probe outputs.

Probe input and output hashes are recorded in `BUILD-PROBE-PROVENANCE.json`, written beside the probe outputs and separate from `BUILD-PROVENANCE.json`. Redistribute `probe.patch` and the probe scripts with any probe binaries. See `native/c64-vice/DELIVERY.md` for the exact verification commands. A recorded hash shows which inputs produced which files. It does not show that the probe was tested.
