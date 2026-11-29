# NASM WASI build provenance

This document covers the NASM assembler WebAssembly (WASI) build only. It does
not cover DOS, FreeDOS or v86 media, and it is not release clearance.

## Status

- Two existing stripped offline builds match the pinned output below.
- `rebuild-wasi.sh` is the portable rebuild recipe. It was independently
  exercised on 2026-11-29 (see "Recorded rebuild result").
- This WASI build is the actual browser compilation candidate. The inherited
  NASM DOS executable, CWSDPMI and DJGPP files, and their notices, were moved out
  of the served tree. The old controls are preserved in
  `tests/fixtures/private-legacy-nasm` for legacy tests only.

## Recorded rebuild result

On 2026-11-29 the recipe was run under offline bubblewrap with the pinned WASI
SDK 31 archive and a supplied host library directory
(`NASM_WASI_HOST_LIBRARY_PATH`). It exactly reproduced the 1456366-byte WASM with
SHA256 `606b339d5230143017350f7f79d095020c228d235b5c1cf5b1b616a8119b25f1`,
matching the pinned output below.

Scope of this result:

- It covers this one NASM WASI output, built from the pinned NASM source and
  SDK archive, on the Linux x86_64 environment used for that run.
- It does not rebuild the SDK itself.
- It is not a browser, device, FreeDOS or v86 result, and it is not release
  clearance or rights clearance. The project stays private and release-gated.

## Pinned inputs and output

| Item | Value |
| --- | --- |
| NASM source | `nasm-2.16.03-source.tar.xz` (same directory as the script) |
| NASM source SHA256 | `1412a1c760bbd05db026b6c0d1657affd6631cd0a63cddb6f73cc6d4aa616148` |
| WASI SDK archive | official WASI SDK 31 Linux x86_64 (extracts to `wasi-sdk-31.0-x86_64-linux`) |
| SDK archive SHA256 | `e1cdf3f851ba090353c255627b1da997db57e0efc27631c5da55089c8bfb6a5d` |
| Output size | 1456366 bytes |
| Output SHA256 | `606b339d5230143017350f7f79d095020c228d235b5c1cf5b1b616a8119b25f1` |

## Prerequisites

Nothing is downloaded. Obtain the official WASI SDK 31 Linux x86_64 archive
beforehand and keep it local. The script rejects any archive whose SHA256 differs.

Host: Linux x86_64 with `bash`, GNU `tar` (with `xz`/`gzip` support), `xz`,
`gzip`, `make`, `sha256sum`, `sed`, `grep`, `mktemp`, `getconf` and coreutils, plus
a POSIX shell for `configure`. The compiler, `llvm-ar`, `llvm-ranlib` and
`llvm-strip` come from the SDK. The script uses no network, so it can run in an
offline Linux sandbox. It needs a writable temporary directory
(`TMPDIR`, default `/tmp`) and a writable directory for the output.

The SDK `clang` also needs the host shared libraries `libncurses6` and
`libtinfo6`. The script runs under `env -i`, so a library path from the caller's
environment is not inherited. If the build machine lacks those libraries (the
first offline run failed at `configure` for this reason), supply them locally
and set `NASM_WASI_HOST_LIBRARY_PATH` to their directory (colon-separated list
allowed, no whitespace). It becomes `LD_LIBRARY_PATH` for the build commands
only when set. It is intended for offline host dependencies on the exact pinned
Linux build environment, and nothing is downloaded.

## Usage

```sh
./rebuild-wasi.sh /path/to/wasi-sdk-31-archive /path/to/new-output/nasm.wasm
# optional third argument: a different local path to nasm-2.16.03-source.tar.xz
# optional: NASM_WASI_JOBS=1..8 (default: CPU count, at most 8)
# optional: NASM_WASI_HOST_LIBRARY_PATH=/dir/with/libncurses6-and-libtinfo6
```

## What the script does

1. Verifies both archive SHA256 values before extracting anything.
2. Creates a brand-new private temporary directory and extracts each archive
   into its own new subdirectory. Archives with absolute or `..` member names are
   rejected, and extraction uses keep-existing mode so nothing is overwritten.
3. Uses SDK `bin/clang` (`CC` is only that full path, with no explicit target or
   sysroot flags, so the SDK default sysroot applies), `llvm-ar` and
   `llvm-ranlib`, under `env -i` with `LC_ALL=C TZ=UTC SOURCE_DATE_EPOCH=1700000000`,
   `LD_LIBRARY_PATH` only if `NASM_WASI_HOST_LIBRARY_PATH` is set,
   `CFLAGS=-O2` and
   `LDFLAGS="-Wl,-z,stack-size=8388608 -Wl,--Map,nasm.map -Wl,--trace"`.
4. Runs `./configure --build=x86_64-pc-linux-gnu --host=wasm32-wasi`, then
   `make -j N nasm` with N bounded to 1..8.
5. Runs `llvm-strip --strip-debug -o candidate.wasm nasm`.
6. Requires exactly 1456366 bytes and the pinned SHA256 before copying to the
   output path. The output path must not exist, and it is created without
   overwriting.
7. Removes the temporary directory on exit.

Logging prints only step names, job count, size and hashes. Configure and make
logs, `nasm.map` and the `--trace` output stay in the temporary directory and
are deleted. On failure the last log lines are shown with the temporary path
replaced by `<work>` (and the host library path by `<host-lib>`). When
`configure` fails, the tail of its output and the tail of `config.log` are both
shown, redacted the same way.

## Linked-content evidence

Two different checks are recorded. Their numbers are not interchangeable.

**First linker map** (what the linker pulled in):

- 71 `libnasm` object members
- 138 libc archive members
- startup `crt1`
- one retained-symbol compiler-rt member, `multi3`

**DWARF source-path check** (229 exact source paths from the debug info):

- 72 NASM source paths
- 152 wasi-libc source paths, including startup
- 5 compiler-rt sources: `ashlti3.c`, `muloti4.c`, `multi3.c`, `udivmodti4.c`,
  `udivti3.c`

## Corresponding source and notices

The repository already hosts the pinned source packs and notices for the
wasi-libc (`2fc32bc`), WASI (`59cbe14`) and compiler-rt (`4434dabb`) components
under `vendor/cc65`. See [`../cc65/REBUILD-PROVENANCE.md`](../cc65/REBUILD-PROVENANCE.md)
for how those packs correspond to the libc and compiler-rt sources above.

NASM is under the 2-clause BSD licence: see the local `LICENSE.txt` and the
local NASM documentation in this directory. No overall rights clearance is
claimed.

## Limits

- The recorded rebuild is one independent run in one environment. Byte-identical
  output depends on the exact SDK archive, the host libraries supplied and the
  settings above.
- This file was written without access to the cc65 provenance file, so the
  correspondence wording above comes from the task description. Check it
  against that file.
