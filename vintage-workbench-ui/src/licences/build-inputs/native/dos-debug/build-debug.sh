#!/usr/bin/env bash
set -euo pipefail
root=$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)
archive=$(realpath "${1:?Give the pinned v86-source.tar.gz path}")
out=$(realpath -m "${2:?Give an output directory}")
rust=${ATTIC_RUST_DIR:?Give the Rust 1.99.1 installation directory}
llvm=${ATTIC_LLVM_BIN:?Give Emscripten 4.0.10 upstream/bin}
base=$(mktemp -d)
trap 'rm -rf "$base"' EXIT
printf '%s  %s\n' da0c3e9f19541d25cd845df5330512a2721d9f7aaca350004383c6abecde68a0 "$archive" | sha256sum --check
mkdir -p "$out" "$base/bin"
export PATH="$base/bin:$rust/bin:$llvm:$PATH"
rustc --version | grep -F '1.99.1 (58cf8f9c3 2026-10-13)'
clang --version | grep -F '8f7e57485ee73205e108d74abb5565d5c63beaca'
wasm-opt --version | grep -F 'version_123-168-g8c82b6884'
ln -s "$rust/lib/rustlib/x86_64-unknown-linux-gnu/bin/rust-lld" "$base/bin/lld"
tar -xzf "$archive" -C "$base"
cd "$base/v86-315b2b0b758703ef0e6cc7b4088d6068f83f3c20"
cp "$root/attic_debug.rs" src/rust/cpu/
python3 - <<'PY'
from pathlib import Path
p = Path('src/rust/cpu/cpu.rs')
original = p.read_text()
entry = '#[no_mangle]\npub unsafe fn main_loop() -> f64 {'
if original.count(entry) != 1:
    raise SystemExit('Unexpected v86 CPU entry point.')
p.write_text(original.replace(entry, 'include!("attic_debug.rs");\n\n' + entry +
                            '\n    if ATTIC_DEBUG_LEN != 0 { return attic_debug_loop(); }'))
PY
# Link portable C objects, not cross-version LLVM bitcode.
sed -i 's/ -flto / /g' Makefile
export CARGO_HOME="$base/cargo" CARGO_NET_OFFLINE=true LC_ALL=C
make -j"${ATTIC_BUILD_JOBS:-4}" build/v86.wasm
wasm-opt --all-features -O2 --strip-debug --strip-dwarf build/v86.wasm -o "$out/attic-dos-debug.wasm"
gzip -n -9 -c "$out/attic-dos-debug.wasm" > "$out/attic-dos-debug.wasm.gz"
(cd "$out" && sha256sum attic-dos-debug.wasm attic-dos-debug.wasm.gz)
