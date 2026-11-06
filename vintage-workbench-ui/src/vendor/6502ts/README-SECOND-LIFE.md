# 6502.ts hardware subset for SECOND LIFE

This is a narrow, locally bundled Atari 2600 hardware integration, not the upstream Stellerator frontend. The selected hardware source declares MIT and includes an additional permissive Adam Wozniak tone-generator notice. This is not a legal clearance of the complete workbench or its Git history.

## Exact sources

- 6502.ts 1.1.4: https://github.com/6502ts/6502.ts/tree/9c59f7d01e316a290480dd432a41cbab4e0238a9
- microevent.ts 0.2.1: https://github.com/DirtyHairy/microevent/tree/ea751989a930961e185c4118bb2076d2fa38da64
- seedrandom 3.0.5: https://github.com/davidbau/seedrandom/tree/4460ad325a0a15273a211e509f03ae0beb99511a

`provenance.json` records the original Git blob SHA and SHA-256 for all 99 copied source, licence, documentation and metadata files. Those files are byte-for-byte unchanged. The build refuses altered source bytes. Original full MIT notices are retained, including the separate Johannes Baagøe Alea notice. ToneGenerator.ts additionally preserves a 2003 Adam Wozniak permission notice requiring its copyright header to remain intact. That complete supplemental comment is copied unchanged into the generated hardware.mjs banner and enforced by a regression test, even though sound playback is disabled. Upstream README credits and caveats are preserved rather than replaced with an unsupported blanket claim of authorship.

## Selected dependency boundary

`entry.ts` exports the upstream Board, Config, Cartridge4k and ArrayBufferSurface classes. The real upstream cycle-stepped CPU, TIA, RIOT and 4 KiB cartridge perform execution. The import graph has two external imports:

1. `microevent.ts`: upstream generates multi-listener dispatchers with `new Function`, which conflicts with strict CSP. `event-csp.mjs` is an explicit, locally modified implementation derived from that MIT source. It retains duplicate detection, context arguments, one-listener direct dispatch and snapshot dispatch semantics. It does not use runtime code generation. The untouched dependency source remains beside it for comparison and attribution.
2. `seedrandom`: `seedrandom-entry.mjs` exposes only the unmodified Alea implementation used by the hardware. Other RNG algorithms, entropy collection and the seedrandom package entry point are not linked. The adapter supplies a fixed seed for reproducible startup RAM.

No upstream hardware files were edited. The replacement Event and the narrow export modules are local integration code, not claimed as unmodified upstream source.

## Explicitly excluded

- The entire `aux` directory, including GPL 6502 test suites, EhBASIC, third-party sample games, test ROMs and assembler headers.
- All frontend, icon, font, image, Elm, CSS, web-driver, CLI and test-runner assets.
- Cartridge detection/factory and all cartridge implementations other than the plain 4 KiB implementation and its abstract/type support. No Supercharger BIOS, DPC/CDF ARM, thumbulator or commercial game ROMs.
- The package's full dependency installation. No `dasm`, `md5`, `async-mutex`, `screenfull`, `setimmediate2`, `thumbulator.ts`, `tslib` or `worker-rpc` code is in this runtime bundle.

`build-inputs.json` is esbuild's actual input/output graph, not just a proposed allowlist. Tests reject excluded paths, external runtime imports, network APIs and dynamic evaluation. Source archives retain package metadata and the upstream lockfile as audit evidence; declarations in those files are not runtime imports.

## Build and notices

The checked-in `hardware.mjs` works without a build or package installation. Rebuild from `vintage-workbench-ui`:

```
cd native/atari2600
npm ci
npm run typecheck
node build-core.mjs
```

The build-only tools are MIT esbuild 0.28.2 and Apache-2.0 TypeScript 5.9.3. `package-lock.json` pins their registry integrity and esbuild platform packages. For an already installed identical esbuild, set `ESBUILD_MODULE` to its absolute module directory and run `node native/atari2600/build-core.mjs` from the UI directory. This was the offline build route used here. No upstream package lifecycle scripts or upstream dependency tree were installed or executed.

The output is an unminified, self-contained ES module with full runtime dependency notices in its header. No CDN or runtime package lookup is required. A separate TypeScript 5.9.3 no-emit check passed for this selected upstream source graph, using the original microevent declarations and a narrow Alea declaration. The upstream full test suite was not run. Our integration and hardware tests are documented in `BROWSER-ATARI2600.md`.

## Boundaries

The original Javatari checkpoint remains in the original checkout and in local Git ancestry; it was removed from this prototype's current served tree. Historical Javatari test artifacts remain labelled historical. Replacing the Atari core does not resolve other components' licence obligations, relicense past commits, or prove general Atari game compatibility.

## CPU-only Atari 800 lane

`cpu-entry.ts`, `cpu.mjs` and `cpu-build-inputs.json` add a separate CPU-only build from the same unchanged pinned MIT source. Rebuild with `native/atari800/build-core.mjs`; it verifies the existing source provenance and requires esbuild 0.28.2. This output has no TIA, RIOT, RNG or Event dependency. The workbench’s original focused ANTIC/GTIA/PIA implementation is separate from this upstream CPU. See BROWSER-ATARI800.md for strict hardware, licence and verification limits.
