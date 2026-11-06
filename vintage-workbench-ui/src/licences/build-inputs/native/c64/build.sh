#!/bin/sh
# Use official Emscripten SDK 4.0.10 clang directly (freestanding WASM).
# WASI SDK 34 is also supported for independently recorded builds.
# No firmware is embedded. Result needs no host imports or WASI shim.
set -eu
cd "$(dirname "$0")/../.."
if [ -n "${C64_CLANG:-}" ]; then
  compiler="$C64_CLANG"
  sysroot="${C64_SYSROOT:-$(dirname "$compiler")/../emscripten/cache/sysroot}"
elif [ -n "${WASI_SDK_PATH:-}" ]; then
  compiler="$WASI_SDK_PATH/bin/clang"
  sysroot="$WASI_SDK_PATH/share/wasi-sysroot"
else
  echo 'Set C64_CLANG to the official LLVM clang binary, or WASI_SDK_PATH.' >&2
  exit 1
fi
"$compiler" --target=wasm32-unknown-unknown --sysroot="$sysroot" native/c64/c64-wasm.c -O2 -fno-builtin -nostdlib \
  -Wl,--no-entry -Wl,--export-memory -Wl,--initial-memory=4194304 \
  -Wl,--max-memory=4194304 -Wl,--strip-all -o src/vendor/chips/c64.wasm

# Browser assets are data, not host executables. Normalize the generated mode.
chmod 644 src/vendor/chips/c64.wasm
