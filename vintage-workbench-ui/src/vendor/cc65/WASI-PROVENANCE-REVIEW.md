# Historical WASI runtime provenance review

Reviewed 2026-11-06. This report describes the original 8bitworkshop binaries retained in the private recovery folder, not the current pinned replacement. Their original SDK/libc remains unverified. See REBUILD-PROVENANCE.md for the current tools and exact SDK/runtime pins.

## Direct binary evidence

Parsing the WebAssembly custom `producers` section of both `ca65.wasm` and `ld65.wasm` yields:

- Language: `C11`
- Processed by: `clang`
- Version: `22.1.0-wasi-sdk (https://github.com/llvm/llvm-project 4434dabb69916856b824f68a64b029c67175e532)`

Historical SHA-256 values match the preserved original component manifest:

- `ca65.wasm`: `33afbdc54736d18b43db040220f5fc363809b838f2c80f0db5fe1f02869e4999`
- `ld65.wasm`: `31d63a29247adb6b1e1cf5b740645fddfd7ffb7e8ced7aeb61dcc09eaf891c7f`

This identifies the recorded compiler revision, not the linked libc revision or exact SDK bundle. It also does not independently prove every runtime object came from that LLVM tree.

## Verified upstream evidence

The pinned upstream build recipe uses `WASI_SDK ?= $(HOME)/wasi-sdk`, with clang and the sysroot taken from that directory. It does not pin an SDK revision:

https://github.com/sehugg/8bitworkshop-compilers/blob/b5c38a4ca090434e1ee2304e8b2b0dee0ffa9c2f/Makefile

Official WASI SDK source-tree entries, checked through GitHub's contents API, demonstrate that the compiler revision is not a unique libc identifier:

- SDK 31, SDK commit `2e6b578a6986005e29e01c10b94843fdb2a76f0a`: LLVM `4434dabb69916856b824f68a64b029c67175e532`; wasi-libc `2fc32bc81b9f07f8d9525edea59bfbaf760c06d6`.
  https://github.com/WebAssembly/wasi-sdk/tree/2e6b578a6986005e29e01c10b94843fdb2a76f0a/src
- SDK 32, SDK commit `249054e5427023344c1906afde0e9073714d1930`: the same LLVM and libc revisions as SDK 31.
  https://github.com/WebAssembly/wasi-sdk/tree/249054e5427023344c1906afde0e9073714d1930/src
- SDK 33, SDK commit `c10c0507deb3e5aad506f1f9f32084e49a21834b`: the same LLVM revision, but wasi-libc `161b3195fc2558d2b1ba3eb9ffae3b2b47407623`.
  https://github.com/WebAssembly/wasi-sdk/tree/c10c0507deb3e5aad506f1f9f32084e49a21834b/src

Relevant source trees:

- https://github.com/llvm/llvm-project/tree/4434dabb69916856b824f68a64b029c67175e532
- https://github.com/WebAssembly/wasi-libc/tree/2fc32bc81b9f07f8d9525edea59bfbaf760c06d6
- https://github.com/WebAssembly/wasi-libc/tree/161b3195fc2558d2b1ba3eb9ffae3b2b47407623

These SDK releases are examples of the ambiguity, not an exhaustive list of possible build environments. No inspected installed toolchain supplied evidence resolving the original build environment.

## Notice-source distinction and remaining release gate

The existing WASI libc notices were sourced separately from:

https://github.com/WebAssembly/wasi-libc/tree/ce2ee9fb7e39c20ae266d294dd2d0afd1bf1f8e2

That notice-source pin must not be presented as the actual libc linked into these binaries. Nor should either candidate libc above be substituted as a verified linked-runtime pin solely because its SDK uses the matching LLVM revision.

For a release requiring verified runtime provenance, obtain build evidence tying these exact binary hashes to the actual SDK/sysroot and verify the applicable notices. If that evidence is unavailable, rebuild the verified cc65 source using an explicitly pinned SDK/libc, retain provenance and applicable notices for the replacement binaries, and rerun compiler and browser acceptance tests. Byte-identical reconstruction of the old binaries is not required for the replacement route. This review alone does not close that release gate.

## Superseding current build

The current tools were rebuilt from unchanged cc65 source with hash-pinned WASI SDK 31. The current libc pin is evidenced by that SDK and the actual build/link records, not inferred from the historical producer string. REBUILD-PROVENANCE.md records this replacement and acceptance limits. The older runtime identity remains unknown.
