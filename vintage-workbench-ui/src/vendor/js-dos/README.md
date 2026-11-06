# Pinned browser DOS runtime

- Package: `emulators@8.3.6`, the official js-dos emulator backend.
- Runtime build string: `8.3.6 (e53399960a9c5c4b9d26d6b757dccbf1)`.
- Source repository: https://github.com/js-dos/emulators
- npm metadata: https://registry.npmjs.org/emulators/8.3.6
- Package SHA-512 integrity and individual SHA-256 hashes: [manifest.json](manifest.json).
- License declared by the package: **GPL-2.0**. [Full upstream GPL license](LICENSE.txt) and [DOSBox COPYING](DOSBox-COPYING.txt) are included.
- This is a pinned version selected for its established Worker/CommandInterface API. It is not described as the newest version.

## What runs

Unmodified `emulators.js`, `wdosbox.js` and `wdosbox.wasm` come from the npm tarball. The source map is included unchanged. Only DOSBox is used; DOSBox-X, the js-dos player UI, cloud saves and external CDN loading are not shipped or enabled. No BIOS image, copyrighted DOS disk, proprietary ROM or commercial game is needed for the built-in DOSBox environment and original Second Life `.COM` program.

The adapter uses js-dos's documented `backend(initFs, transport)` API with its **own same-origin Worker transport**, rather than `dosboxWorker()`. This gives the app ownership of `Worker.terminate()` even when startup is cancelled, timed out, or paused. It also avoids the default loader's main-thread eval/blob script route. The untouched upstream worker loads the untouched sibling WASM file. Runtime sound is disabled for this keyboard diagnostic.

## Source and attribution

The served source archives beside the binaries are exact upstream downloads:

- [emulators source](source/emulators-source.tar.gz), commit `ae2a6fc7d7a58d9008e4cae77273e1cf9c62aec2`.
- [DOSBox source](source/dosbox-source.tar.gz), submodule commit `98d1639f66ec91652f5661cf2f4df689721a73e0`.

The first archive contains the TypeScript protocol, WASM interface, build scripts, embedded libzip and SDL_net source with their copyright/license notices. The second contains the DOSBox native source and its license. Extract the second into `native/dosbox` within the first to inspect the code used here. A complete upstream build checkout also has optional DOSBox-X/Sokol targets and their pinned submodules; the exact `.gitmodules` and git tree are available at the pinned upstream commit. Rebuilding the upstream WASM from source has **not** been verified in this worktree. Do not claim byte-for-byte source-build reproduction.

js-dos/emulators is by Alexander Guryanov and contributors. DOSBox is by the DOSBox Team and contributors. libzip is by Dieter Baron, Thomas Klausner and contributors; its BSD-style notices remain in the source. SDL_net is by Sam Lantinga and contributors; its zlib-style notices remain in the source. These upstream components are not Kiro-authored or Second Life-authored.

The GPL runtime is not permissively licensed. Keep its notices/source availability and review the combined application's distribution obligations before any public release. No public release is authorized or performed by this slice.

## Alternative researched

The official `v86` npm package declares BSD-2-Clause (registry version observed: `0.5.473`) and provides browser x86 hardware emulation. It was not selected or vendored because a DOS vertical slice would also need appropriately licensed BIOS and OS images. The DOSBox built-in DOS environment is smaller and sufficient for `.COM` execution.

## API sources

- https://js-dos.com/emulators.html
- https://github.com/js-dos/emulators/tree/ae2a6fc7d7a58d9008e4cae77273e1cf9c62aec2
- Exact bundled package type definitions in the npm tarball define `backend`, `onFrame`, `sendKeyEvent`, and `screenshot`.
- Exact upstream `src/keys.ts` supplies the numeric key constants. They are not DOM `keyCode` values.
