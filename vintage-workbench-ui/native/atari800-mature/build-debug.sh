#!/usr/bin/env bash
# SPDX-License-Identifier: GPL-2.0-or-later
set -euo pipefail
ROOT=$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)
BUILD_ROOT=${A8_BUILD_ROOT:-"$ROOT/.debug-build-cache"}
OUT=${A8_OUT:-"$ROOT/build"}
MODE=wasm-debug
VERSION=7.2.1
# Original upstream release archive. The fallback download is pinned to this digest.
ORIGINAL_SOURCE_SHA256=b05b7b0932a19754eef42839aa0f04aa8a5ec1e55f51054ef3f802d83c7362f7
# Bundled source subset: the original minus util/colors.xex and util/colormix.xex.
REDUCED_SOURCE_SHA256=318ae6ace4c4747ed8a2c82dd821b51bf4aa67647acfb0b5cb8f9b01d7cc3210
SOURCE_URL=https://github.com/atari800/atari800/releases/download/ATARI800_7_2_1/atari800-7.2.1-src.tgz
mkdir -p "$BUILD_ROOT" "$OUT"
export TMPDIR="$BUILD_ROOT/tmp"
mkdir -p "$TMPDIR"
export LC_ALL=C
if [[ -v A8_SOURCE_ARCHIVE ]]; then
  ARCHIVE=$A8_SOURCE_ARCHIVE
  SOURCE_SELECTION=explicit-local-path
  if [[ -z "$ARCHIVE" || ! -f "$ARCHIVE" ]]; then
    echo "A8_SOURCE_ARCHIVE is not an existing file: $ARCHIVE" >&2; exit 1
  fi
else
  ARCHIVE="$BUILD_ROOT/atari800-$VERSION-src.tgz"
  SOURCE_SELECTION=pinned-upstream-download
  if [[ ! -f "$ARCHIVE" ]]; then
    curl --fail --location --proto '=https' --tlsv1.2 "$SOURCE_URL" -o "$ARCHIVE.part"
    mv "$ARCHIVE.part" "$ARCHIVE"
  fi
fi
SOURCE_SHA256=$(sha256sum -- "$ARCHIVE" | cut -d' ' -f1)
if [[ "$SOURCE_SELECTION" == pinned-upstream-download && "$SOURCE_SHA256" != "$ORIGINAL_SOURCE_SHA256" ]]; then
  echo "Downloaded/cached archive digest $SOURCE_SHA256 does not match the original pin." >&2; exit 1
fi
if [[ -v A8_SOURCE_SHA256 && "${A8_SOURCE_SHA256}" != "$SOURCE_SHA256" ]]; then
  echo "A8_SOURCE_SHA256 does not equal the selected archive digest $SOURCE_SHA256." >&2; exit 1
fi
case "$SOURCE_SHA256" in
  "$ORIGINAL_SOURCE_SHA256"|"$REDUCED_SOURCE_SHA256") ;;
  *) echo "Unsupported source archive digest: $SOURCE_SHA256" >&2; exit 1 ;;
esac
SRC="$BUILD_ROOT/pinned-source-$SOURCE_SHA256"
if [[ ! -f "$SRC/.verified-$SOURCE_SHA256" ]]; then
  mkdir -p "$SRC"
  python3 - "$ARCHIVE" "$SRC" <<'PY'
import pathlib, sys, tarfile
archive, dest = sys.argv[1:]
with tarfile.open(archive, 'r:gz') as source:
    members = source.getmembers()
    for member in members:
        path = pathlib.PurePosixPath(member.name)
        if path.is_absolute() or '..' in path.parts or path.parts[0] != 'atari800-7.2.1' or member.issym() or member.islnk():
            raise SystemExit('Refusing an unsafe source archive entry: ' + member.name)
        member.name = '/'.join(path.parts[1:])
    source.extractall(dest, members=[m for m in members if m.name], filter='data')
PY
  touch "$SRC/.verified-$SOURCE_SHA256"
fi
CONFIG=(--target=libatari800 --enable-altirra_bios --enable-newcycleexact
 --disable-download --disable-netsio --disable-riodevice --disable-rnetwork
 --disable-rserial --disable-pbi_mio --disable-pbi_bb --disable-pbi_xld
 --disable-voicebox --disable-ide --disable-audiorecording --disable-videorecording
 --disable-screenshots --disable-pngcodec --disable-zmbvcodec --disable-pokeyrec
 --without-readline --without-mp3 --disable-maintainer-mode)
# The 7.2.1 libatari800 API redefines ULONG to the equivalent uint32_t type.
# Its release configure unconditionally enables -Werror. Preserve the exact
# source and disable warnings-as-errors rather than silently patching upstream.
DEBUG_SRC="$BUILD_ROOT/debug-source-$SOURCE_SHA256"
if [[ ! -f "$DEBUG_SRC/.debug-patch-applied" ]]; then
  mkdir -p "$DEBUG_SRC"
  cp -a "$SRC/." "$DEBUG_SRC/"
  python3 "$ROOT/patch-cpu.py" "$DEBUG_SRC/src/cpu.c"
  touch "$DEBUG_SRC/.debug-patch-applied"
fi
SRC=$DEBUG_SRC
CFLAGS='-O2 -Wno-error -DATTIC_DEBUG_HOOKS'
BUILD="$BUILD_ROOT/$MODE-$SOURCE_SHA256"
mkdir -p "$BUILD"
if [[ "$MODE" == wasm-debug ]]; then
  if [[ -n "${EMSDK:-}" ]]; then
    export EMSDK_QUIET=1
    source "$EMSDK/emsdk_env.sh"
  fi
  if ! command -v emcc >/dev/null || ! emcc --version | head -1 | grep -q ' 4\.0\.10 '; then
    echo 'Emscripten 4.0.10 is required. See README.md and install-toolchain.sh.' >&2
    exit 1
  fi
  (cd "$BUILD" && emconfigure "$SRC/configure" --host=wasm32-unknown-emscripten "${CONFIG[@]}" >configure.log 2>&1)
  emmake make -C "$BUILD/src" -j"${A8_JOBS:-4}" libatari800.a CFLAGS="$CFLAGS" >"$BUILD/build.log" 2>&1
  # Fail closed if upstream ever enables ROM download, host networking or a
  # different firmware configuration despite the explicit flags above.
  grep -q '^#define EMUOS_ALTIRRA 1$' "$BUILD/src/config.h"
  if grep -Eq '^#define (HAVE_DOWNLOAD|NETSIO|R_IO_DEVICE|NTSC_FILTER) ' "$BUILD/src/config.h"; then
    echo 'Unexpected network/NTSC filter feature enabled.' >&2; exit 1
  fi
  exports=$(python3 -c 'import json,sys; print(json.dumps([n for n in json.load(open(sys.argv[1])) if n not in {"_a8_state_available","_a8_save_state","_a8_restore_state","_a8_clear_state"}]+["_a8_debug_points","_a8_debug_configure","_a8_debug_count","_a8_debug_request","_a8_debug_watch_config","_a8_debug_watch_state","_a8_debug_step_status","_a8_debug_cold_status","_a8_debug_cold_enable","_a8_debug_cold_arm","_a8_debug_antic_snapshot"]))' "$ROOT/exports.json")
  emcc -O2 -DATTIC_DEBUG_HOOKS -I"$BUILD/src" -I"$SRC/src" "$ROOT/bridge.c" "$ROOT/debug-bridge.c" "$BUILD/src/libatari800.a" -lm \
    --no-entry -sMODULARIZE=1 -sEXPORT_ES6=1 -sEXPORT_NAME=createAtari800DebugModule \
    -sENVIRONMENT=web,worker,node -sFILESYSTEM=1 -sALLOW_MEMORY_GROWTH=1 -sASYNCIFY=1 -sASYNCIFY_STACK_SIZE=65536 \
    -sINITIAL_MEMORY=33554432 -sMAXIMUM_MEMORY=134217728 -sSTACK_SIZE=1048576 \
    "-sEXPORTED_FUNCTIONS=$exports" \
    '-sEXPORTED_RUNTIME_METHODS=["HEAPU8","HEAP16","ccall"]' -o "$OUT/atari800-debug.mjs" 2>"$BUILD/link.log"
  (cd "$OUT" && sha256sum atari800-debug.mjs atari800-debug.wasm)
fi
