# Browser-local DOS source builds

The full official NASM 2.16.03 DOS compiler runs inside a separate, disposable DOSBox WebAssembly Worker. Both assembly and program execution happen in the browser. There is no build API, native helper process or paid service in the product path.

This extends the earlier browser DOS emulator slice. The standalone `browser-dos.html` still offers its prebuilt/import controls; the combined room should call the compiler API below for source builds.

## Integration

```js
import { compileDos, DEFAULT_DOS_ASM } from './compilers/browser-nasm.js';

const result = await compileDos(editorText, { signal, timeoutMs: 15000 });
// Check the editor revision is still the one captured before compileDos.
await dosAdapter.start({ program: result.program, filename: 'PROGRAM.COM' });
```

Success returns:

- `program`: genuine native `.COM` bytes as `Uint8Array`.
- `diagnostics`: an array of original NASM diagnostic lines, including warnings.
- `sourceSha256`: SHA-256 of the exact UTF-8 source, with no normalization, prefix or rewrite.
- `binarySha256`: SHA-256 of the exact emitted bytes.
- `compilerVersion`, `syntax: 'nasm'`, and `filename: 'PROGRAM.COM'`.

Failure rejects `Error`, with `error.diagnostics` for native compiler/build errors. Cancellation rejects `AbortError`. Network/load exceptions may use their original message. Success, errors, timeout, cancellation, and disposal all terminate the owned worker. `createBrowserNasmCompiler({onStatus})` additionally exposes `compile`, `cancel`, `dispose` and `busy` for repeated use and lifecycle integration.

The default sample is exported as `DEFAULT_DOS_ASM` and preserved verbatim at `src/programs/dos/KEYPROOF.asm`. It is an interactive real-mode program that prints each key's ASCII code using DOS calls and CPU arithmetic.

### Syntax and migration

Label the editor **NASM / 8086 assembly** and file **PROGRAM.ASM**. Existing GNU assembler `.S` projects use a different syntax. Do not silently relabel or translate them. Preserve the old source and offer a new NASM example or an explicit migration path. The compiler passes source bytes through unchanged.

The sample explicitly selects `bits 16`, `cpu 8086` and `org 0x100`. NASM is a genuine full assembler, so its source can choose other CPU levels or output bytes; the app cannot claim arbitrary imported/generated programs run on original 8086 hardware merely because their extension is `.COM`.

### UI ownership

Capture source and project revision before compilation. Abort pending builds on machine/project switches and invalidate results when source changes. Never replace a newer build or download a stale binary as if it matched the editor. Keep native download tied to `sourceSha256` and `binarySha256`. A compiler failure must preserve source and show real diagnostics, not run the previous binary under the new source label.

The build Worker is separate from the run Worker. Stop or pause the running program before building on memory-constrained Android devices. Compilation runs on the user's device, but physical Android performance/thermal/keyboard behavior remains unverified.

## Bounds and environment

- Source: 1–32,768 UTF-8 bytes.
- Successful output: 1–65,280 bytes, the native DOS COM size bound.
- Default deadline: 15 seconds; caller can choose up to 60 seconds.
- NASM uses `--reproducible`, a 100-pass cap and a 100,000-source-line cap.
- CWSDPMI swap storage is disabled; guest memory is 16 MB.
- The parent inspects output/diagnostic file sizes during compilation and terminates excessive builds. This is a responsiveness measure, not a hard browser-process memory security boundary. User NASM directives may change NASM's own limits; the independent worker deadline still applies.
- Includes/incbin can only access the ephemeral emulated filesystem. No project-filesystem mounting or third-party upload occurs.
- The static host must serve the JS/WASM/compiler assets. HTTPS or localhost is required for Web Crypto hashing. Same-origin Workers and WebAssembly compilation must be allowed by host CSP.

## Verified evidence

Run from `vintage-workbench-ui`:

```sh
node tests/test_browser_nasm.cjs
node tests/test_browser_nasm_wasm.cjs
```

`artifacts/browser-nasm/actual-pipeline.json` records actual NASM/DOSBox/worker execution under a Node worker_threads shim:

1. Full NASM compiles the exact default source to a 215-byte `.COM`.
2. Editing the source banner changes source and binary hashes.
3. Both native binaries execute in the actual DOSBox WASM core, showing their respective real banners and calculating `a → 0x61`.
4. Native macros/repetition emit bytes `01 02 03`.
5. Invalid syntax reports `PROGRAM.ASM:3`; a 386 instruction under `cpu 8086` reports `PROGRAM.ASM:4`.
6. Oversized output, timeout, pre-start cancellation and cancellation after worker creation are tested.
7. Ten real workers are created and all ten terminated.

`native-equivalence.txt` records a separate Linux build of **the exact official NASM 2.16.03 source** with gcc. Its default sample output is byte-for-byte identical to the DOS compiler running inside WASM (`20a7c5646ec2f539de1ed1582f853839ea05b7ed40131d362b37ee3bda95c40a`). That native compiler is verification infrastructure only and is not shipped or invoked by the app.

The lifecycle unit suite adds 27 assertions plus rejection checks, including exact-source preservation, asset-integrity rejection, mismatched runtime rejection, load failure, late dependency completion after cancellation, owned-worker cleanup and repeated isolated builds.

### Unverified

No browser screenshot, real browser URL/CSP load, GPU presentation or physical Android run is claimed. The executor's previously established Chromium socket restriction remains. Node's worker protocol and actual WASM/NASM execution provide functional evidence, not a substitute for browser/device QA. The observed ~0.4–0.5 second first build is a test-host measurement, not an Android benchmark.

## Provenance

See `src/vendor/nasm/manifest.json`, the full NASM BSD-2-Clause notice, CWSDPMI's unchanged-binary/source-rights notice, exact upstream source archive, and runtime GPL notices. The compiler glue and tests are assistant-authored; NASM, CWSDPMI and DOSBox retain their original authorship. No Kiro request/credit, purchase, public deployment, remote push or submission was made for this extension.
