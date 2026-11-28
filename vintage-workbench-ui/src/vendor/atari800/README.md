# Atari800 7.2.1 browser core

This is the real Atari800 C machine core, built as a headless WebAssembly library
with an original GPL-2.0-or-later adapter. No proprietary Atari firmware or game
ROM is included. The build uses bundled, permissively licensed Altirra replacement
firmware. Replacement firmware is not identical to Atari's original ROMs.

## Exact upstream and source

- Official release/tag: Atari800 7.2.1 / ATARI800_7_2_1.
- Commit: `63a381884175e3cbfc745ff00dfb3d70d928eb50`.
- Source: https://github.com/atari800/atari800/releases/download/ATARI800_7_2_1/atari800-7.2.1-src.tgz
- Original archive SHA-256: `b05b7b0932a19754eef42839aa0f04aa8a5ec1e55f51054ef3f802d83c7362f7`.
- The adjacent bundled archive (SHA-256
  `318ae6ace4c4747ed8a2c82dd821b51bf4aa67647acfb0b5cb8f9b01d7cc3210`) is a source
  subset of that release, not the byte-identical original. It omits exactly two
  prebuilt utility executables, `util/colors.xex` and `util/colormix.xex`. Their
  ASX sources and all other 564 entries match the original. It includes all core
  sources, build configurations, `emuos/` replacement-firmware assembly/font
  inputs, generated replacement ROM arrays in `src/roms/`, and upstream notices.
  The original and the subset each rebuilt byte-identical shipped WASM/mjs offline.
- No upstream C source changes. Configuration and the separate bridge are in
  `native/atari800-mature/` and served byte-identically through the licence index.
- Emscripten 4.0.10 is pinned in the install/build scripts; native library and
  WASM builds execute the same bridge and upstream machine code paths.

## Licensing

Core: GPL-2.0-or-later. Library/WASM separation is not a permissive-license
exception. Preserve complete corresponding source, adapter and build scripts
when distributing the binaries. Original project MIT scope does not relicense
this component. Review combined-work obligations before public distribution.

Bundled Altirra firmware: the copyright/permission notice in
`licenses/ALTIRRA-LICENSE.txt` permits use, copying, modification and distribution
with the notice retained. It is not an original Atari OS/BASIC image and is not
public domain. Assembly/source and generated C arrays remain together in the
archive. Their independent byte-identical firmware rebuild has not been run.
Atari800 7.2.1 bundles Altirra OS 3.49 and BASIC 1.59; some generated C comments
retain older version labels, so exact archive hashes are authoritative here.

The full archive also retains per-file LGPL-2, LGPL-2.1, MIT, GPL-3 and Apache-2.0
notices, including unused platform ports. Extra full texts are supplied in
`licenses/`. Those unused ports are not linked into this browser module.
The MIT Acid800 diagnostic belongs to its author; its README/license is retained.
Toolchain/runtime notices are separately supplied, not relicensed by GPL/MIT.
Emscripten revision `b7dc6e5747465580df5984e723b9d1f10d8e804b` (4.0.10)
pins musl, compiler-rt, LLVM libc and allocator sources:
https://github.com/emscripten-core/emscripten/tree/b7dc6e5747465580df5984e723b9d1f10d8e804b
The corresponding exact licence/credits files and dlmalloc source notice are
retained under `licenses/`. The emsdk resolved SDK build/release id is
`8103ffedfb0c42d231c6af6859a5a1a832260b43`.

## Disabled by construction

`--disable-download`, `--disable-netsio` and other host-network/serial switches
are explicit. `HAVE_DOWNLOAD` must be undefined, not defined to zero. The bridge
and build fail if downloading/network macros are enabled. This matters because
upstream may otherwise try to obtain original firmware even when its built-in
Altirra firmware is selected. Do not follow historical upstream installation
instructions to fetch original ROM archives.

The browser UI exposes NTSC 48 KiB Atari 800, replacement BASIC, segmented XEX,
keyboard/joystick/console input and muted-by-default POKEY audio. XEX imports
are bounded to 2 MiB and 8,192 segments, with a 600-emulated-frame initialization
limit in the browser wrapper. ATR drive1 boot is now a product route with read-only default, explicit writable
copies, exact current-disk export and separate opt-in browser-local saved copies.
Other machine models, additional disk formats/drives, tapes/cartridges, machine
snapshots and broad
software compatibility are not qualified. See BROWSER-ATARI800.md and the
machine-readable diagnostic evidence before making compatibility claims.

## Runtime source notices

`emscripten-runtime-source.tar.gz` preserves the installed pinned JS runtime,
libc (including musl's individual Sun/BSD/Arm math notices), compiler-rt, LLVM
libc, pthread stubs, public headers, system-library build script and dlmalloc
source with exact per-file hashes in the companion JSON. It
is a source subset, not the entire SDK and not a claim that every included object
is linked. The reproducible packaging script is supplied under native inputs.
The build's selected library archive list further identifies linked runtimes.
