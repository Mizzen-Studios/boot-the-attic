# Browser-local DOS builds with v86

Full official NASM 2.16.03 and CWSDPMI run in a disposable module Worker using pinned v86, SeaBIOS and FreeDOS. There is no build API or host-native compiler in the product path. Both `src/compilers/browser-nasm.js` and `src/emulators/browser-dos.js` use `v86-dos-session.js`; neither uses js-dos.

```js
import {compileDos, DEFAULT_DOS_ASM} from './compilers/browser-nasm.js';
const result = await compileDos(editorSource, {signal, timeoutMs: 20000});
await dos.start({program: result.program, filename: 'PROGRAM.COM'});
```

The API still returns actual native `program` bytes, original `diagnostics`, SHA-256 of exact UTF-8 `sourceSha256`, exact `binarySha256`, `compilerVersion`, `syntax: 'nasm'` and `filename: 'PROGRAM.COM'`. Failures reject an Error; compilation diagnostics are in `error.diagnostics`. Cancellation rejects AbortError. Every success, failure, deadline and cancellation terminates the owned worker. `createBrowserNasmCompiler` retains compile/cancel/dispose/busy.

Each build constructs a fresh FAT12 filesystem with exact source bytes. Native NASM output, version and errors are written by the guest to files. The worker reads FAT chains with bounds/cycle checks; success requires the completed batch marker, expected NASM version, BUILD.OK and a nonempty size-valid PROGRAM.COM. No text inference substitutes for a compiled file. Includes/incbin see only the ephemeral guest disk.

Bounds: source 1–32,768 UTF-8 bytes, `.COM` output 1–65,280 bytes, diagnostics 128 KiB, guest RAM 32 MiB. NASM uses reproducible mode, 100-pass and 100,000-line limits. CWSDPMI swap is disabled and checked. Default deadline is 20 seconds, configurable up to 60 seconds. Guest/DOS boot now takes part of the build time. These caps are not a hard browser-process security boundary.

The UI should retain NASM / 8086 labels, capture source/project revision, cancel builds on navigation and keep exports tied to source/binary hashes. Existing GNU assembler `.S` files are not silently converted. Source edits and native downloads retain the existing room controller's revision protections.

See `BROWSER-DOS.md`, `BROWSER-V86-PROTOTYPE.md` and `src/vendor/v86/README.md` for provenance, dependencies, test commands and limitations. The actual WASM tests compare real edited-source outputs, diagnostics, macros and CPU execution. Native NASM equivalence uses the exact official NASM source only as verification infrastructure. Physical Android and real browser/CSP/GPU checks remain unperformed.
