# Browser-local NES toolchain

The NES target uses the genuine **ca65 assembler and ld65 linker**, compiled to WebAssembly/WASI, entirely inside a disposable browser module Worker. It generates a native `.NES` cartridge, not an instruction subset, ROM-shaped preview, server build, or native process. Compiler assets and the WASI shim are vendored and loaded from the same origin.

## Compiler interface

`src/compilers/browser-cc65.js` exports `compileNes(source, {signal, timeoutMs})`, resolving `{program, diagnostics, sourceSha256, binarySha256, compilerVersion}`. `program` is a fresh `Uint8Array`. SHA-256 values cover the exact source UTF-8 bytes and emitted cartridge bytes. Rejections have a message and a `diagnostics` array. Genuine assembler/linker diagnostics, including source line numbers and nonfatal warnings, are preserved.

The single-file editor supports normal ca65 syntax, full documented 6502 instructions and addressing modes, labels, scopes, procedures, macros, arithmetic, conditional assembly and repeat directives. `.include`, `.incbin` and `.macpack` files are not provided. There is no implicit SDK header, startup code, C library, proprietary game, boot ROM or BIOS. User code must initialize NES hardware.

### Fixed NROM-256 layout

The exact built-in ld65 configuration is exported as `NROM_CONFIG` in `src/compilers/cc65-core.mjs`.

- `HEADER`: exactly 16 bytes. Start with `.byte $4E,$45,$53,$1A,2,1,1,0,0,0,0,0,0,0,0,0` for vertical mirroring. Change header byte 6 from 1 to 0 for horizontal mirroring. Other header flags, mapper types, trainers, battery saves, NES 2.0 and additional RAM are outside this development target.
- `ZEROPAGE`: optional zero-page storage at `$0000–$00FF`.
- `BSS`: optional uninitialized RAM at `$0200–$07FF`. Page `$0100` is reserved for the CPU stack. The supplied sample reserves OAM first, at `$0200`, for sprite DMA.
- `CODE`, optional `RODATA`, optional `DATA`: PRG ROM at `$8000–$FFF9`, padded with `$FF`. `DATA` is ROM data, not an automatically copied initialized-RAM segment.
- `VECTORS`: exactly 6 bytes at `$FFFA`, `.word nmi, reset, irq`. All three must point into PRG ROM below the vector table.
- `CHARS`: exactly 8192 bytes of original character/pattern data. Use `.res` to fill unused space.

The output is always 40,976 bytes: 16-byte iNES header, 32 KiB PRG and 8 KiB CHR. Linker overflow and missing or incorrectly sized required segments fail the build. This intentionally narrow target is not a claim to support all NES cartridge hardware or arbitrary multifile cc65 projects.

### Execution and resource limits

- Compiler API: 64 KiB source limit measured in UTF-8 bytes; NUL characters are rejected. The shared room/project schema currently has a stricter 32 KiB source-document limit.
- One fresh browser Worker per build. Cancellation, timeout, success, syntax failure and load failure all terminate it. Default timeout is 15 seconds, bounded to 100 ms–30 seconds.
- SHA-256 checks validate both pinned upstream compiler binaries before execution.
- Each compiler's private linear memory is capped at 64 MiB. Only the maximum of the WASM memory declaration is added at load time; compiler instructions and data are not changed. Original binaries on disk remain unchanged. The cap is tested with a real WebAssembly memory growth failure.
- In-memory working files are limited to 2 MiB each; diagnostic capture is bounded to 16 KiB per stage. The fresh WASI filesystem has no host filesystem mount, network API, credentials, or previously compiled user files.
- Modern browser WebAssembly, module Workers and Web Crypto are required. Serve the page through HTTP(S), not `file://`.

## Compiler verification

Run `node tests/test_browser_cc65.mjs` from `vintage-workbench-ui`.

Twelve tests pass: real WASM assembly/linking of the original Lantern Patrol source; full ca65 syntax/addressing; deterministic repeated builds and edited bytes; actual syntax, unresolved-symbol, branch-range and linker-overflow errors; invalid headers and segment/vector rejection; source limits; enforced WASM memory cap; modified-asset rejection; working-file and diagnostic limits; mocked browser Worker lifecycle; and the actual production worker under a clearly test-only Node worker bridge, including real cancellation and timeout.

`artifacts/browser-nes/compiler-result.json` records the emitted cartridge metadata. The tested original source SHA-256 is `fb1fbbd0720b21aa558771c4a4c36446ece031660be410fe1cde775a30d4c104`; the native `.NES` SHA-256 is `9e931ddeb4913cd0b054441338399bcf902afded217804c9d89b851a81a215b1`. `compiler-tests.txt` is a captured Node test run. The Node bridge is testing infrastructure only and is not imported by product code.

**This is not a browser verification claim.** Actual browser Worker loading, WebAssembly feature/CSP support, Canvas rendering, physical-device input and 3D integration still require manual acceptance. Chromium process startup and the supported remote-browser transfer route were blocked in this environment; no alternative authentication path or restriction bypass was used.

## Provenance and licensing

- Genuine ca65/ld65 binaries from official [8bitworkshop commit fd16951ea21379d6ed37845d034ee2ce14d62bb6](https://github.com/sehugg/8bitworkshop/tree/fd16951ea21379d6ed37845d034ee2ce14d62bb6/src/worker/wasm). Both identify themselves as V2.19, Git d8a486acd.
- cc65 source pinned to [d8a486acdef93ea1ba432a6a35b96cf1b797bda5](https://github.com/cc65/cc65/tree/d8a486acdef93ea1ba432a6a35b96cf1b797bda5), corresponding to the upstream V2.19-3867 upgrade. Unchanged source archive and zlib-style licence are bundled in `src/vendor/cc65`.
- 8bitworkshop's `wasishim.ts` carries an explicit **MIT** per-file licence. Its unchanged TypeScript source, transformed ES module and notice are bundled. No 8bitworkshop GPL application code or example game was copied. The upstream repository's umbrella GPL licence is not substituted for these explicit component licences.
- WASI libc and compiler-runtime licence notices are included. Upstream's build recipe pins cc65 but accepts an external WASI SDK path instead of a pinned SDK version. The binaries record Clang 22.1.0-wasi-sdk / LLVM `4434dabb69916856b824f68a64b029c67175e532`. **These binaries were not rebuilt byte-for-byte here; the exact libc revision and original SDK bundle are not established.** The conservative WASI notices are pinned separately and do not claim to establish that missing build identity. Full provenance, hashes and regeneration instructions are in `src/vendor/cc65/README.md` and `manifest.json`.
- This assembler/linker integration does not copy toolchain code into the user's assembled game and does not itself impose a GPL licence on user assembly. Other separately integrated emulator/compiler stacks retain their own obligations. These engineering notes are not a formal legal opinion on distribution of the combined application.

Lantern Patrol is clearly labelled assistant-authored original homebrew. A new Kiro sample request was blocked before receiving a response; no Kiro authorship or successful usage is claimed for this NES sample. No paid service, public deployment or submission was performed.
