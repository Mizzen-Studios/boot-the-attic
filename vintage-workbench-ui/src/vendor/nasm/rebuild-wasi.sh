#!/usr/bin/env bash
# Offline rebuild of NASM 2.16.03 for WASI (wasm32-wasi) with the official
# WASI SDK 31 Linux x86_64 archive. See WASI-BUILD-PROVENANCE.md.
#
# Usage:
#   rebuild-wasi.sh WASI_SDK_ARCHIVE OUTPUT_WASM [NASM_SOURCE_ARCHIVE]
#
# WASI_SDK_ARCHIVE    local wasi-sdk-31.0-x86_64-linux archive (never downloaded)
# OUTPUT_WASM         new file to create; an existing path is rejected
# NASM_SOURCE_ARCHIVE defaults to nasm-2.16.03-source.tar.xz next to this script
#
# Optional: NASM_WASI_JOBS=N (1..8) bounds make parallelism (default min(nproc, 8)).
# Optional: NASM_WASI_HOST_LIBRARY_PATH=DIR[:DIR] local directories holding the
# host libncurses6/libtinfo6 the SDK clang needs. Used as LD_LIBRARY_PATH only
# when set; nothing is inherited implicitly.
#
# No network access is used. Build output and the linker map/trace stay in a
# temporary directory that is removed on exit; only the verified wasm is copied.

set -euo pipefail
umask 077

readonly NASM_SHA256=1412a1c760bbd05db026b6c0d1657affd6631cd0a63cddb6f73cc6d4aa616148
readonly SDK_SHA256=e1cdf3f851ba090353c255627b1da997db57e0efc27631c5da55089c8bfb6a5d
readonly SDK_DIRNAME=wasi-sdk-31.0-x86_64-linux
readonly EXPECTED_SIZE=1456366
readonly EXPECTED_SHA256=606b339d5230143017350f7f79d095020c228d235b5c1cf5b1b616a8119b25f1
readonly NASM_DIRNAME=nasm-2.16.03

die() { printf 'error: %s\n' "$*" >&2; exit 1; }
info() { printf '%s\n' "$*"; }

[ "$#" -ge 2 ] && [ "$#" -le 3 ] ||
  die "usage: ${0##*/} WASI_SDK_ARCHIVE OUTPUT_WASM [NASM_SOURCE_ARCHIVE]"

[ "$(uname -s)" = Linux ] && [ "$(uname -m)" = x86_64 ] ||
  die "requires a Linux x86_64 host (the SDK binaries are Linux x86_64)"

for tool in sha256sum tar xz gzip make mktemp sed cut wc cat rm mkdir env uname grep; do
  command -v "$tool" >/dev/null 2>&1 || die "missing host tool: $tool"
done

script_dir=$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd -P)
sdk_archive=$1
out_arg=$2
src_archive=${3:-$script_dir/nasm-2.16.03-source.tar.xz}

[ -f "$sdk_archive" ] || die "WASI SDK archive not found (supply a local copy; nothing is downloaded)"
[ -f "$src_archive" ] || die "NASM source archive not found"
[ -n "$out_arg" ] || die "empty output path"
[ ! -e "$out_arg" ] && [ ! -L "$out_arg" ] || die "output already exists; refusing to overwrite"
out_parent=$(dirname -- "$out_arg")
[ -d "$out_parent" ] && [ -w "$out_parent" ] || die "output directory is missing or not writable"
out_path=$(cd -- "$out_parent" && pwd -P)/$(basename -- "$out_arg")
sdk_archive=$(cd -- "$(dirname -- "$sdk_archive")" && pwd -P)/$(basename -- "$sdk_archive")
src_archive=$(cd -- "$(dirname -- "$src_archive")" && pwd -P)/$(basename -- "$src_archive")

sha_of() { sha256sum -- "$1" | cut -d' ' -f1; }

verify_sha() { # file expected label
  local actual
  actual=$(sha_of "$1")
  [ "$actual" = "$2" ] || die "$3 SHA256 mismatch (expected $2, got $actual)"
  info "verified $3 SHA256 $actual"
}

# Verify both inputs before anything is extracted.
verify_sha "$src_archive" "$NASM_SHA256" "NASM source archive"
verify_sha "$sdk_archive" "$SDK_SHA256" "WASI SDK archive"

jobs=${NASM_WASI_JOBS:-}
if [ -z "$jobs" ]; then
  jobs=$(getconf _NPROCESSORS_ONLN 2>/dev/null || echo 1)
  case $jobs in ''|*[!0-9]*) jobs=1 ;; esac
  [ "$jobs" -le 8 ] || jobs=8
fi
case $jobs in ''|*[!0-9]*) die "NASM_WASI_JOBS must be an integer 1..8" ;; esac
{ [ "$jobs" -ge 1 ] && [ "$jobs" -le 8 ]; } || die "NASM_WASI_JOBS must be an integer 1..8"

# Brand-new private work directory.
work=$(mktemp -d "${TMPDIR:-/tmp}/nasm-wasi.XXXXXXXX")
case $work in *[[:space:]]*) rmdir -- "$work"; die "temporary directory path must not contain whitespace" ;; esac
cleanup() { [ -n "${work:-}" ] && [ -d "$work" ] && rm -rf -- "$work"; }
trap cleanup EXIT
trap 'exit 130' INT TERM

# Show log tails without exposing the temporary build path.
scrub() {
  if [ -n "${NASM_WASI_HOST_LIBRARY_PATH:-}" ]; then
    sed -e "s|$work|<work>|g" -e "s|$NASM_WASI_HOST_LIBRARY_PATH|<host-lib>|g"
  else
    sed -e "s|$work|<work>|g"
  fi
}
fail_with_log() { # label logfile [extra_logfile extra_label]
  printf 'error: %s failed; last log lines (paths redacted):\n' "$1" >&2
  tail -n 30 -- "$2" | scrub >&2 || true
  if [ -n "${3:-}" ]; then
    if [ -f "$3" ]; then
      printf '%s (last 40 lines, paths redacted):\n' "${4:-extra log}" >&2
      tail -n 40 -- "$3" | scrub >&2 || true
    else
      printf '%s not found\n' "${4:-extra log}" >&2
    fi
  fi
  exit 1
}

safe_extract() { # archive destdir label
  local bad
  bad=$(tar -tf "$1" | grep -E '^/|(^|/)\.\.(/|$)' || true)
  [ -z "$bad" ] || die "$3 archive contains absolute or parent-relative member names"
  mkdir -- "$2"                       # fails if it already exists
  tar -xkf "$1" -C "$2" || die "$3 extraction failed (existing files are never overwritten)"
}

info "extracting archives"
safe_extract "$sdk_archive" "$work/sdk" "WASI SDK"
safe_extract "$src_archive" "$work/src" "NASM source"

sdk=$work/sdk/$SDK_DIRNAME
srcdir=$work/src/$NASM_DIRNAME
for t in clang llvm-ar llvm-ranlib llvm-strip; do
  [ -x "$sdk/bin/$t" ] || die "SDK archive does not provide bin/$t under $SDK_DIRNAME"
done
[ -d "$sdk/share/wasi-sysroot" ] || die "SDK archive does not provide share/wasi-sysroot"
[ -x "$srcdir/configure" ] || die "NASM archive does not provide $NASM_DIRNAME/configure"

ldflags="-Wl,-z,stack-size=8388608 -Wl,--Map,nasm.map -Wl,--trace"
build_env=(
  env -i
  "PATH=$sdk/bin:/usr/bin:/bin"
  "HOME=$work"
  LC_ALL=C TZ=UTC SOURCE_DATE_EPOCH=1700000000
  "CC=$sdk/bin/clang"
  "AR=$sdk/bin/llvm-ar"
  "RANLIB=$sdk/bin/llvm-ranlib"
  "CFLAGS=-O2"
  "LDFLAGS=$ldflags"
)
# The SDK clang needs host libncurses6/libtinfo6. env -i drops the caller's
# library path, so it is passed through only when explicitly provided.
if [ -n "${NASM_WASI_HOST_LIBRARY_PATH:-}" ]; then
  case $NASM_WASI_HOST_LIBRARY_PATH in
    *[[:space:]]*) die "NASM_WASI_HOST_LIBRARY_PATH must not contain whitespace" ;;
  esac
  build_env+=("LD_LIBRARY_PATH=$NASM_WASI_HOST_LIBRARY_PATH")
fi

cd -- "$srcdir"

info "configuring"
"${build_env[@]}" ./configure --build=x86_64-pc-linux-gnu --host=wasm32-wasi \
  >"$work/configure.log" 2>&1 || fail_with_log configure "$work/configure.log" "$srcdir/config.log" "config.log"

info "building nasm with $jobs job(s)"
"${build_env[@]}" make -j "$jobs" nasm \
  >"$work/make.log" 2>&1 || fail_with_log make "$work/make.log"
[ -f nasm ] || die "make did not produce nasm"

info "stripping debug info"
"${build_env[@]}" "$sdk/bin/llvm-strip" --strip-debug -o candidate.wasm nasm ||
  die "llvm-strip failed"

size=$(wc -c <candidate.wasm | tr -d ' ')
actual=$(sha_of candidate.wasm)
info "candidate size $size bytes, SHA256 $actual"
[ "$size" = "$EXPECTED_SIZE" ] ||
  die "size mismatch (expected $EXPECTED_SIZE); output not delivered"
[ "$actual" = "$EXPECTED_SHA256" ] ||
  die "SHA256 mismatch (expected $EXPECTED_SHA256); output not delivered"

# noclobber makes the redirection fail rather than overwrite a racing file.
( set -C; cat -- candidate.wasm >"$out_path" ) || die "could not create output (it may already exist)"
verify_sha "$out_path" "$EXPECTED_SHA256" "delivered wasm"
info "delivered $(basename -- "$out_path")"
