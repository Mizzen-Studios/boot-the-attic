# Browser-local RGBDS compiler provenance

Upstream: https://github.com/gbdev/rgbds-live

Pinned deployment: `c2043a1905e0759e82311b700170f2ca3f5e91c2`, whose deploy message identifies source `a8eb8bbbad57502613f548bc5b9769f186f93a18`. Source RGBDS submodule: `f7b8207322aa9e3714ef0d98d01989f320103026`.

WASM binaries downloaded unchanged from:
`https://raw.githubusercontent.com/gbdev/rgbds-live/c2043a1905e0759e82311b700170f2ca3f5e91c2/assets/`

Factory functions were extracted unchanged from `index-B9Hzmloe.js` with the necessary Babel property-definition helpers, and given standalone default exports. No Ace editor, JSZip, application UI, or emulator code is included. SHA-256 and sizes are in provenance.json. Browser payload: 1,085,318 bytes for three factories and three WASM files, before HTTP compression. No npm runtime dependencies or server compiler needed. This SIMD-enabled upstream build needs a modern WebAssembly/SIMD browser.

Verified `rgbasm --version` output: `rgbasm v1.0.4`.

## Licenses and distribution

- RGBDS: SPDX `MIT`; retain RGBDS-LICENSE (copyright Carsten Sørensen and RGBDS contributors).
- rgbds-live integration: SPDX `MIT`; retain RGBDS-LIVE-LICENSE (copyright daid).
- Emscripten glue: SPDX `MIT OR NCSA`; retain EMSCRIPTEN-LICENSE. Source build documents Emscripten 4.0.8.
- Babel helpers: SPDX `MIT`; retain BABEL-LICENSE.
- musl libc and RGBDS getopt portions: SPDX `MIT`, with component notices in MUSL-COPYRIGHT; retain the complete notice.
- LLVM libc++ runtime: SPDX `Apache-2.0 WITH LLVM-exception`; retain LIBCXX-LICENSE including exceptions and legacy component notices.

These permissive licenses do not require publishing SECOND LIFE source or relicensing user-created assembly/ROMs. Distribute these notice files alongside the browser assets. Any further upstream runtime component audit should preserve additional notices rather than assuming the application MIT license covers every dependency. No compiler firmware or proprietary BIOS is needed. The emulator/bootstrap is a separate component audited by its integrator.

The upstream bundle provenance does not itself certify a bit-reproducible compiler toolchain. Deployment/source commit links and unchanged WASM hashes are recorded; factories are source-extracted to avoid shipping unrelated UI. No proprietary game content is included.
