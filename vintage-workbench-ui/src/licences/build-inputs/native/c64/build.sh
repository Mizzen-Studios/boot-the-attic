#!/bin/sh
# Use the official WebAssembly/wasi-sdk release 34 (clang 23.1.0).
# No firmware is embedded. Result needs no host imports or WASI shim.
set -eu
cd "$(dirname "$0")/../.."
: "${WASI_SDK_PATH:?Set WASI_SDK_PATH to the unpacked official wasi-sdk-34.0-x86_64-linux directory}"
"$WASI_SDK_PATH/bin/clang" native/c64/c64-wasm.c -O2 -fno-builtin -nostdlib \
  -Wl,--no-entry -Wl,--export-memory -Wl,--initial-memory=4194304 \
  -Wl,--max-memory=4194304 -Wl,--strip-all -o src/vendor/chips/c64.wasm
