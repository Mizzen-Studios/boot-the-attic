# Browser-local C64 compiler

The C64 target uses the genuine **ca65 assembler and ld65 linker** compiled to WebAssembly/WASI, sharing the existing pinned NES compiler assets. `compileC64` runs entirely in a disposable browser module Worker. It emits a native Commodore `.PRG`, not a hand-built instruction subset or a remote/server build. Compiler bytes and their licences remain unchanged.

## API and unchanged source

`src/compilers/browser-c64-compiler.js` exports:

```js
const { program, diagnostics, sourceSha256, binarySha256, compilerVersion } =
  await compileC64(source, { signal, timeoutMs: 15000 });
```

`program` is a fresh `Uint8Array`. Diagnostics are an array of strings. Failures reject with an `Error` containing a `diagnostics` array; cancellation uses `AbortError`. Source SHA-256 covers the exact input UTF-8 bytes, including comments and whitespace. Binary SHA-256 covers the entire PRG, including its load address and BASIC stub.

The source text is passed **unchanged** to ca65 as `main.asm`; line numbers are not shifted by hidden inserted text. Full ordinary ca65 labels, scopes, macros, expressions, conditionals, repeats and documented 6502 addressing modes are available. The compiler is invoked with `--cpu 6502`, the documented instruction set shared by the C64's 6510. `.include`, `.incbin` and `.macpack` files are not provided by this deliberately single-file target.

Separately, a small documented `startup.asm` is assembled into `startup.o`. ld65 links `startup.o` and `main.o` with the fixed configuration exported as `C64_CONFIG` in `src/compilers/c64-compiler-core.mjs`. This is standard link/startup data, not a rewrite of the user's source. No game, BASIC/KERNAL ROM, emulator or runtime library is included by the compiler.

## Fixed PRG/startup contract

- First two file bytes: `$01,$08`, the little-endian load address `$0801`.
- Next 12 bytes: one original tokenized BASIC line, `10 SYS2061`, followed by BASIC's end marker. The line's next-line pointer is `$080B`, its line number is 10, and `$9E` is the SYS token.
- First byte of the user's `CODE` segment: address `$080D` (decimal 2061), file offset 14. Put the actual entry instruction first; no exported entry label is required.
- Exact 14-byte prefix: `01 08 0B 08 0A 00 9E 32 30 36 31 00 00 00`.
- Startup source SHA-256: `9311a6250142cdbdd6b1606727baf114809f79e3a3f9a16ade6d056e87d892e2`.
- Prefix SHA-256: `cbeb9bdacaf92f4a82113c41e51e44ecf11d5469cfceb5568a4172dca6467551`.

Both startup source and prefix are exported and independently pinned by tests. The internal `__SL_LOADADDR` and `__SL_BASIC` segments are reserved for this startup object. Adding user bytes to them fails the link.

### Memory/segment layout

- `ZEROPAGE`: optional storage at `$0002–$00FF`. `$0000/$0001` remain the 6510's data-direction/processor-port registers. This allocation is for a self-contained program that has taken ownership of the machine; those locations are **not** all free to overwrite while using BASIC/KERNAL or their interrupt handlers.
- `CODE`: required, nonempty machine code beginning at `$080D`.
- `RODATA`: optional constants, immediately after CODE.
- `DATA`: optional initialized RAM, immediately after RODATA. These bytes are loaded directly; no runtime copy is needed.
- `BSS`: optional uninitialized RAM, immediately after DATA. It occupies address space but is **not serialized or automatically cleared**. Initialize it yourself. ld65's `__BSS_RUN__` and `__BSS_SIZE__` symbols are available with `.import` when the segment exists.
- CODE, RODATA, DATA and BSS must all fit below `$A000`. The maximum serialized PRG is 38,913 bytes (two address bytes plus `$0801–$9FFF`). Oversized segments and undefined segments produce genuine linker errors.

The startup stub does not initialize the CPU port, stack, decimal mode, interrupt sources, VIC, SID, CIAs, character data or application variables. User code must establish the state it needs. Screen `$0400`, color RAM `$D800`, custom graphics, sprites and hardware registers are accessed explicitly; the linker does not manage their ownership.

The original Firefly Field source is intentionally smaller than this general limit and has an ld65 assertion that its entire loaded program ends at or before `$2000`, where it builds its own character data. It explicitly initializes its zero-page variables, hardware and original graphics. The sample and generated stub are assistant-authored, not Kiro-authored. Do not remove that sample's RAM-overlap assertion when extending it.

The runtime accepts the same fixed `$0801`/`SYS2061` homebrew PRG convention. This is not a general BASIC editor, disk/tape/cartridge loader, arbitrary PRG autostarter or claim that every C64 program works. See the runtime documentation for replacement-firmware compatibility and execution details.

## Isolation and limits

- 64 KiB source limit, measured in UTF-8 bytes. The shared room/project document limit remains 32 KiB. Empty source and NUL characters fail.
- One fresh browser Worker per build. Success, compiler failure, cancellation, timeout, load failure and transport failure terminate it. A late response cannot revive a settled build.
- Default timeout: 15 seconds, bounded to 100 ms–30 seconds. Abort/timeout terminate the Worker rather than setting a flag that synchronous WASM can ignore.
- SHA-256 verification of the pinned ca65 and ld65 binaries before every stage executes.
- A new WASI instance/filesystem for each assembler/linker stage. No host filesystem, network import, credentials, native compiler or persistent user files are mounted into WASI.
- Each compiler instance's private WASM memory has an engine-enforced maximum of 64 MiB. At load time the existing memory declaration is given a maximum; instructions and data are unchanged. The vendored files are not patched.
- 2 MiB logical working-file size limit and 16 KiB captured diagnostics per stage. The host filesystem shim may reserve spare backing-buffer capacity; this is a logical file-size cap, not a claim that every JavaScript allocation is limited to 2 MiB.
- Modern WebAssembly, module Workers and Web Crypto are required. Serve assets from the same origin over HTTP(S); use localhost or HTTPS for browser secure-context features.

The reusable code is in `src/compilers/cc65-wasi.mjs`. C64 compiler output and runtime input share `src/emulators/c64-format.mjs` validation and prefix/size constants, with additional compiler-only segment-map checks. The NES compiler re-exports its existing constants and helpers; its layout and results are unchanged. C64 has its own core, browser wrapper and worker.

## Verification

From `vintage-workbench-ui`:

```sh
node --test tests/test_browser_c64_compiler.mjs tests/test_browser_cc65.mjs
```

At this checkpoint, 16 C64 compiler tests and all 12 existing NES compiler tests pass. They run the actual pinned WASM assemblers/linker, including full addressing/macro syntax, deterministic edits, original line-number diagnostics, linker/range failures, maximum PRG size, ZP/BSS/startup overflows, source byte limits, asset tampering, resource limits, malformed output rejection, warning truncation, worker cleanup and real worker-thread cancellation/timeout. The Firefly Field test also proves that growing the sample into character RAM triggers its genuine ld65 assertion.

The production C64 Worker is executed under an explicitly **test-only Node worker bridge**, not substituted with a fake assembler. Mocked lifecycle checks are labelled separately. The bridge is not imported by product code. `artifacts/browser-c64/compiler-tests.txt` captures the joint compiler run, and `compiler-result.json` records the current generated sample. `firefly-field.prg` is the native output.

The NES Lantern Patrol regression still produces SHA-256 `9e931ddeb4913cd0b054441338399bcf902afded217804c9d89b851a81a215b1` from source SHA-256 `fb1fbbd0720b21aa558771c4a4c36446ece031660be410fe1cde775a30d4c104`.

**These are Node-hosted compiler/worker tests, not browser acceptance.** Real browser Worker loading, CSP, rendering, physical input and room integration remain unverified here: executor Chromium was blocked by socket permissions, and the available cloud browser could not access the isolated/authenticated checkout. No denied action, authentication restriction or browser security boundary was bypassed. No public deployment, submission, paid spending or additional Kiro call was performed.

## Compiler provenance and licences

C64 reuses the already-vendored genuine ca65/ld65 binaries from official [8bitworkshop commit fd16951ea21379d6ed37845d034ee2ce14d62bb6](https://github.com/sehugg/8bitworkshop/tree/fd16951ea21379d6ed37845d034ee2ce14d62bb6/src/worker/wasm). They identify as V2.19, cc65 commit `d8a486acd`. The unchanged cc65 source archive and zlib-style licence, explicit MIT WASI-shim source/licence, WASI libc notices, compiler-runtime notices, hashes and regeneration instructions are in `src/vendor/cc65/`.

These binaries were not rebuilt byte-for-byte here. Their exact original SDK bundle and libc revision remain unestablished; the existing provenance limitation is not hidden or replaced with a new claim. See [BROWSER-NES.md](BROWSER-NES.md) and `src/vendor/cc65/README.md` / `manifest.json` for the full record. There is no new proprietary-ROM dependency in compilation. The independently integrated C64 emulator and replacement firmware retain their own licence and source-distribution obligations.
