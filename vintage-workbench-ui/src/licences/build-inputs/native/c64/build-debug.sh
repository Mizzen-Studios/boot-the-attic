#!/bin/sh
# Requires official WASI SDK 34, unpacked locally. Never overwrites legacy Wasm.
set -eu
cd "$(dirname "$0")/../.."
: "${WASI_SDK_PATH:?set WASI_SDK_PATH to the unpacked official WASI SDK 34}"
"$WASI_SDK_PATH/bin/clang" --target=wasm32-wasip1 --sysroot="$WASI_SDK_PATH/share/wasi-sysroot" \
 native/c64/c64-debug-wasm.c -O2 -fno-builtin -nostdlib \
 -Wl,--no-entry -Wl,--export-memory -Wl,--initial-memory=4194304 -Wl,--max-memory=4194304 \
 -Wl,--strip-all -o src/vendor/chips/c64-debug.wasm
chmod 644 src/vendor/chips/c64-debug.wasm
