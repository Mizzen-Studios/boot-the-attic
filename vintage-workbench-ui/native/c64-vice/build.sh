#!/usr/bin/env bash
# Offline build from bundled, hash-verified, ROM-free corresponding source.
set -euo pipefail
ROOT=$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)
SOURCE_BUNDLE="$ROOT/../../src/vendor/vice/source"
: "${VICE_BUILD:=$(mktemp -d "${TMPDIR:-/tmp}/c64-vice-build.XXXXXXXX")}"
mkdir -p "$VICE_BUILD"
VICE_BUILD=$(cd "$VICE_BUILD" && pwd)
export SOURCE_DATE_EPOCH=0
export TZ=UTC
export LC_ALL=C
export VICE_BUILD
export VICE_SOURCE="$VICE_BUILD/vice-source"
if [[ -e "$VICE_SOURCE" ]]; then echo "Refusing non-fresh source directory: $VICE_SOURCE" >&2; exit 1; fi
emcc --version | head -1 | grep -F '4.0.10' >/dev/null || { echo 'Requires Emscripten 4.0.10 on PATH' >&2; exit 1; }
(cd "$SOURCE_BUNDLE" && sha256sum -c SHA256SUMS && sha256sum -c RUNTIME-SHA256SUMS)
ARCHIVE=$(awk '{print $2}' "$SOURCE_BUNDLE/SHA256SUMS")
tar -xJf "$SOURCE_BUNDLE/$ARCHIVE" -C "$VICE_BUILD"
(cd "$VICE_SOURCE" && sha256sum -c "$SOURCE_BUNDLE/FILES.sha256" > "$VICE_BUILD/source-verification.log")
[[ ! -e "$VICE_SOURCE/include/embedded" && ! -e "$VICE_SOURCE/vice/data" && ! -e "$VICE_SOURCE/vice/src/c64/musdrv.h" ]]
! grep -q eapiam29f040 "$VICE_SOURCE/vice/src/c64/cart/easyflash.c"
grep -Fq "font_array[128*8] = {0}" "$VICE_SOURCE/libretro/libretro-font.i"
! grep -Eq '^\s*#\s*define\s+USE_EMBEDDED\b' "$VICE_SOURCE/include/config.h"
emmake make -C "$VICE_SOURCE" -j"${JOBS:-6}" platform=emscripten EMUTYPE=x64sc CC=emcc CXX=em++ AR=emar NO_7ZIP=1 'GIT_VERSION=" unknown"'
bash "$ROOT/link.sh"
python3 "$ROOT/write-provenance.py" "${VICE_OUT:-$ROOT/../../src/vendor/vice}"
