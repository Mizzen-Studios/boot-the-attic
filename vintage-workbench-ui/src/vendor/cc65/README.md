# Genuine ca65 / ld65 browser toolchain

These are full cc65-project assembler/linker binaries. The C compiler, SDK libraries and game examples are not imported. The product executes only WebAssembly within a browser Worker. Node is used only for development tests and one-time source transformation.

## Exact sources

- Binary distribution: https://github.com/sehugg/8bitworkshop/tree/fd16951ea21379d6ed37845d034ee2ce14d62bb6/src/worker/wasm (`ca65.wasm`, `ld65.wasm`). These files are unchanged. Their latest upstream change is https://github.com/sehugg/8bitworkshop/commit/5c813c25262cd77ee2eb7b22371e975e514607e4 . Runtime SHA-256 checks in `../../compilers/cc65-core.mjs` reject altered files.
- Compiler source: https://github.com/cc65/cc65/tree/d8a486acdef93ea1ba432a6a35b96cf1b797bda5 . Official unchanged source archive: https://codeload.github.com/cc65/cc65/tar.gz/d8a486acdef93ea1ba432a6a35b96cf1b797bda5 . This archive is included beside this README. Binaries report `ca65 V2.19 - Git d8a486acd` / `ld65 V2.19 - Git d8a486acd`.
- Build recipe: https://github.com/sehugg/8bitworkshop-compilers/blob/b5c38a4ca090434e1ee2304e8b2b0dee0ffa9c2f/Makefile . Its cc65 submodule is pinned to the same full source revision. It builds with WASI clang, `-O2 -D_WASI_EMULATED_GETPID`, `-Wl,-z,stack-size=8388608`, `-lwasi-emulated-getpid`, and the pinned Git build ID. The accompanying Apple II graphics-library patch does not affect ca65/ld65 code and no Apple II library is used here.
- WASI shim: https://github.com/sehugg/8bitworkshop/blob/fd16951ea21379d6ed37845d034ee2ce14d62bb6/src/common/wasi/wasishim.ts . Its explicit per-file MIT notice is preserved in both source and JavaScript. `wasishim.mjs` is generated from the adjacent unchanged TypeScript with Node 24 `stripTypeScriptTypes(source,{mode:'transform'})`; its first line documents that transformation. The shim remains a generic WASI runtime, not a substitute assembler.

## Licences

- cc65: permissive zlib-style licence, `CC65-LICENSE.txt`. The complete compiler source archive includes its original notices. Original authorship belongs to the cc65 contributors.
- WASI shim: MIT, copyright Steven E. Hugg, `WASISHIM-MIT-LICENSE.txt`. This explicit per-file licence differs from the larger 8bitworkshop application's GPL umbrella. No GPL IDE/application code is copied in this component.
- Compiler runtime: Apache-2.0 with LLVM exceptions, `LLVM-COMPILER-RT-LICENSE.txt`, downloaded from the exact LLVM revision recorded by the binary's producers section: https://github.com/llvm/llvm-project/blob/4434dabb69916856b824f68a64b029c67175e532/compiler-rt/LICENSE.TXT .
- WASI libc: conservative notices copied from official source commit `ce2ee9fb7e39c20ae266d294dd2d0afd1bf1f8e2`, https://github.com/WebAssembly/wasi-libc/tree/ce2ee9fb7e39c20ae266d294dd2d0afd1bf1f8e2 . `WASI-LIBC-LICENSE.txt` describes Apache-2.0/LLVM-exception, Apache-2.0 and MIT options plus third-party portions. `WASI-APACHE-LLVM-LICENSE.txt`, `WASI-APACHE-LICENSE.txt`, `WASI-MIT-LICENSE.txt`, `MUSL-COPYRIGHT.txt` and `CLOUDLIBC-LICENSE.txt` retain those notices. This separately pinned licence source is **not** asserted to be the exact libc version linked into the downloaded binaries.

## Limits of reproduction and provenance

The original compiler instructions/data and bundled WASM files are unchanged. At runtime `boundWasmMemory` adds a 1024-page (64 MiB) maximum to the otherwise unbounded private memory declaration. This resource-limit change happens after the pinned original-file integrity check. The shim's working-file allocations and diagnostic streams are bounded by the integration code. Those changes are ours, not attributed to upstream.

The upstream build recipe takes `WASI_SDK` from the caller and does not pin its revision. The WASM producers section identifies `clang 22.1.0-wasi-sdk` and LLVM commit `4434dabb69916856b824f68a64b029c67175e532`, but not the full SDK bundle or libc revision. No byte-for-byte rebuild was performed. The cc65 source pin, exact downloaded binary hashes, explicit shim licence, source archive and build recipe are verified; a complete reproducible SDK build is **not** claimed. Check the SDK's exact runtime notices before any public distribution if stricter provenance is required. There is no source-offer requirement from the imported cc65 and MIT shim licences.

## Regenerate the JavaScript shim

From this application's root, using Node 24:

```js
import { readFileSync, writeFileSync } from 'node:fs';
import { stripTypeScriptTypes } from 'node:module';
const prefix = '// Generated from adjacent unmodified MIT-licensed wasishim.ts using Node 24 stripTypeScriptTypes(mode: transform).\n';
writeFileSync('src/vendor/cc65/wasishim.mjs', prefix + stripTypeScriptTypes(
  readFileSync('src/vendor/cc65/wasishim.ts', 'utf8'), { mode: 'transform' }
));
```

Run `node tests/test_browser_cc65.mjs` to verify genuine compiler output, source errors, resource bounds and worker lifecycle. The test-only Node worker bridge must not be shipped as a product runtime dependency. Actual browser acceptance remains separate.

## Follow-up provenance check

[WASI-PROVENANCE-REVIEW.md](WASI-PROVENANCE-REVIEW.md) shows that official SDKs with the same LLVM producer pin contain different libc revisions. Do not infer the exact libc from that pin. Obtain build evidence or rebuild with a pinned SDK and its full runtime notices before clearing this release gate.
