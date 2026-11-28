# Genuine ca65 / ld65 browser toolchain

These are the full cc65-project assembler and linker, built as WASI binaries.
The C compiler, 6502 SDK libraries and upstream game examples are not imported.
The product executes them in disposable browser Workers; Node is used for
engineering tests and one-time source transformations, not product compilation.

## Current verified inputs

- Unchanged compiler source: https://github.com/cc65/cc65/tree/d8a486acdef93ea1ba432a6a35b96cf1b797bda5 . Its compiler-only source archive (250 members: the ca65/ld65 and shared sources, build files and licence, not the entire upstream distribution) is retained beside this README.
- Build: `rebuild-wasi.py` uses the digest-pinned official WASI SDK 31.0, explicit flags and a sanitized environment. `REBUILD-PROVENANCE.md` gives reproduction commands, runtime/source pins, notices, output hashes and validation limits.
- Current binaries: locally rebuilt ca65/ld65 V2.19 - Git d8a486acd. Separate maps, trace logs and selected runtime-object hashes are under `build-evidence/`. Two offline scratch builds from the compiler-only archive under official WASI SDK 31 emitted ca65/ld65 byte-identical to these binaries. Earlier builds recorded in prior revisions used a larger source archive and are historical.
- Runtime source: retained pinned wasi-libc, its WASI submodule and full compiler-rt subtree are under `runtime-sources/`. The SDK source archive and exact upstream gitlinks are also preserved. The official SDK itself was not independently rebuilt, and this is not a complete LLVM/SDK source checkout.
- Runtime integrity: `../../compilers/cc65-wasi.mjs` verifies the new output SHA-256 values before adding a 64 MiB memory maximum. No compiler instructions/data are changed at runtime.
- Historical binaries: original 8bitworkshop downloads and original manifest remain in the private recovery directory outside served assets. `WASI-PROVENANCE-REVIEW.md` retains their unsolved historical provenance analysis. Do not mix their old hashes or runtime assumptions with this rebuild.

## Shim and licences

The unchanged WASI shim source is
https://github.com/sehugg/8bitworkshop/blob/fd16951ea21379d6ed37845d034ee2ce14d62bb6/src/common/wasi/wasishim.ts .
Its explicit per-file MIT notice is retained in both TypeScript and JavaScript.
`wasishim.mjs` is generated with Node 24 `stripTypeScriptTypes(source,{mode:'transform'})`.
The shim is generic WASI support, not a substitute assembler. No GPL IDE code is
copied in this component; the source's explicit per-file licence is distinct
from the larger upstream application's umbrella licence.

- cc65: permissive zlib-style licence, `CC65-LICENSE.txt`, with the upstream licence file retained in the compiler-only archive. Source-file notices are retained for the members included; files outside the compiler subset are not shipped.
- Shim: explicit MIT notice, `WASISHIM-MIT-LICENSE.txt`, copyright Steven E. Hugg.
- Compiler-rt: `LLVM-COMPILER-RT-LICENSE.txt`, from LLVM commit `4434dabb69916856b824f68a64b029c67175e532`; complete compiler-rt source notices are retained.
- Current libc: exact pinned notices in `runtime-notices/`, including the Apache/LLVM, Apache, MIT and third-party portions identified by wasi-libc's own LICENSE. Full source files retain their individual notices.
- Older top-level WASI notices from commit `ce2ee9fb7e39c20ae266d294dd2d0afd1bf1f8e2` remain historical reference copies, not the new libc's source pin.

This establishes the replacement toolchain's technical provenance, not blanket
licence compatibility or public-release clearance. Original runtime provenance,
other dependencies and the combined distribution retain their documented gates.

## Shim regeneration and tests

From the application root, using Node 24:

```js
import { readFileSync, writeFileSync } from 'node:fs';
import { stripTypeScriptTypes } from 'node:module';
const prefix = '// Generated from adjacent unmodified MIT-licensed wasishim.ts using Node 24 stripTypeScriptTypes(mode: transform).\n';
writeFileSync('src/vendor/cc65/wasishim.mjs', prefix + stripTypeScriptTypes(
  readFileSync('src/vendor/cc65/wasishim.ts', 'utf8'), { mode: 'transform' }
));
```

Run `node --test tests/test_browser_cc65.mjs` for genuine compiler output,
diagnostics, integrity/resource bounds and Worker lifecycle. The shared tools
also serve NES, C64, Atari 2600 and Atari 800; run their real compiler/emulator
regressions before promotion. `tests/test_cc65_provenance.py` checks retained
build/source/notices and private originals. Node Worker/Canvas bridges are not
browser or GPU acceptance. Browser launch remains blocked in this environment;
no attempt to bypass that restriction was made.
