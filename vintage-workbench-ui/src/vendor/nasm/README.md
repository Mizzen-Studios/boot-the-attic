# NASM WASI assembler

Pinned NASM **2.16.03**, served only as a WebAssembly (WASI) build: `nasm-wasi.wasm`, 1456366 bytes, SHA-256 `606b339d5230143017350f7f79d095020c228d235b5c1cf5b1b616a8119b25f1`. It runs locally in the browser.

The official release source is `nasm-2.16.03-source.tar.xz`, downloaded unchanged from:
https://www.nasm.us/pub/nasm/releasebuilds/2.16.03/nasm-2.16.03.tar.xz

Source SHA-256: `1412a1c760bbd05db026b6c0d1657affd6631cd0a63cddb6f73cc6d4aa616148`. Release source commit: `b9b8718a0878523d5c45f0ab583261a3ab835ae6` (the release's official `git.id`). [manifest.json](manifest.json) records these pins. No authenticity claim beyond the official HTTPS download and the recorded pins is made.

## Build and provenance

[rebuild-wasi.sh](rebuild-wasi.sh) is the offline rebuild recipe. [WASI-BUILD-PROVENANCE.md](WASI-BUILD-PROVENANCE.md) records the pinned inputs, the 2026-11-29 rebuild result and its limits. The linked WASI libc, WASI and compiler-rt sources and notices are under `../cc65`.

## Licence

NASM is **BSD-2-Clause**, with the full upstream notice in [LICENSE.txt](LICENSE.txt). The upstream readme and documentation (`nasmdoc.txt`) are included. Original authorship belongs to the NASM Authors, not Second Life, the assistant or Kiro.

## Legacy DOS files

The earlier DOS `NASM.EXE`, `CWSDPMI.EXE`, the DJGPP library source zip and their notices are no longer served. They were moved to `tests/fixtures/private-legacy-nasm` and are kept there for legacy tests only.

No overall rights or release clearance is claimed. The project remains private and release-gated.
