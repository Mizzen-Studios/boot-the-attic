#!/usr/bin/env bash
set -euo pipefail
ROOT=$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)
: "${VICE_SOURCE:?Set VICE_SOURCE to the prepared pinned source tree.}"
: "${VICE_BUILD:?Set VICE_BUILD to a writable build directory.}"
OUT=${VICE_OUT:-"$ROOT/../../src/vendor/vice"}
mkdir -p "$OUT" "$VICE_BUILD"
emcc -O2 -I"$VICE_SOURCE/libretro-common/include" -I"$VICE_SOURCE/vice/src" -I"$VICE_SOURCE/include" -c "$ROOT/bridge.c" -o "$VICE_BUILD/bridge.o"
cp "$VICE_SOURCE/vice_x64sc_libretro_emscripten.bc" "$VICE_BUILD/libvice.a"
em++ -O2 "$VICE_BUILD/bridge.o" "$VICE_BUILD/libvice.a" --no-entry \
 -sMODULARIZE=1 -sEXPORT_ES6=1 -sEXPORT_NAME=createViceModule -sENVIRONMENT=web,worker,node \
 -sFILESYSTEM=1 -sALLOW_MEMORY_GROWTH=1 -sINITIAL_MEMORY=67108864 -sMAXIMUM_MEMORY=268435456 -sSTACK_SIZE=2097152 \
 "-sEXPORTED_FUNCTIONS=$(cat "$ROOT/exports.json")" \
 '-sEXPORTED_RUNTIME_METHODS=["HEAPU8","HEAP16","FS","UTF8ToString","stringToUTF8","lengthBytesUTF8"]' \
 -o "$OUT/vice.mjs"
