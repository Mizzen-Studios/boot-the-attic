# Browser-local Game Boy development slice

This independent page compiles Game Boy assembly, runs the emitted native cartridge and exports the same bytes entirely in the browser. It does not use the older server-side DOS runtime or a build API. It is not yet wired into the original room's machine schema.

## Run privately

From `vintage-workbench-ui`:

```
python3 -m http.server 8779 --bind 127.0.0.1 --directory src
```

Open `http://127.0.0.1:8779/browser-gameboy.html` on that computer. Any ordinary static web server can serve these assets, with JavaScript and WebAssembly MIME types. Do not open the page through `file://`, since module workers require an origin. No runtime token, Kiro account, server compiler, cloud inference, ROM download service or paid service is required to use this sample.

Modern WebAssembly/SIMD, module Workers, Canvas2D and crypto.subtle support are required. The pinned RGBDS compiler is a SIMD build. Compiler assets and emulator are same-origin vendored files; there is no external runtime request. WebAssembly/CSP loading in an actual browser remains a verification gate.

## What it actually implements

- Original `ghost-garden.asm` homebrew source, begun with a genuine Kiro text-only development request, then corrected and tested with disclosed assistant changes.
- Genuine RGBDS v1.0.4 `rgbasm → rgblink → rgbfix`, executed in a disposable browser Web Worker. Builds support cancellation and a 15-second timeout (bounded at 30 seconds).
- Compiler stages enforce a 512 MiB WASM ceiling, 2 MiB working-file ceiling and 64 KiB stdout/stderr limit before allocation/buffering. The pinned linker normally needs about 300 MiB. See [resource boundary review](RGBDS-RESOURCE-LIMITS.md) for the exact runtime-only memory declaration adjustment and verification limits.
- Single-file source up to 32 KiB, without INCLUDE/INCBIN; generated cartridges limited to 32 KiB ROM-only DMG with no external SRAM. This is not a claim of a general multi-file project IDE.
- Authentic binjgb WASM CPU/peripherals and actual 160×144 RGBA framebuffer. Direction keys move a hardware sprite; A changes the background palette through emulated I/O registers.
- Pause, stop, focus, key releases, browser visibility handling, touch/keyboard controls and explicit startup/cancellation state. Audio is muted; battery saves and emulator snapshots are not enabled.
- Source import/export, hash-checked native `.GB` export and local ROM reimport. The source editor remains separate from an imported ROM. Old source revisions cannot silently export a stale build.
- ROM imports accept valid size/header cartridges up to 8 MiB, subject to core capabilities. Only the shipped DMG homebrew is verified; Game Boy Color and arbitrary cartridge compatibility are not claimed.

Controls: arrows = D-pad, Z = A, X = B, Enter = Start, Right Shift = Select. Escape releases keyboard focus. Holding touch controls delivers actual held input. Hidden pages pause; a page hidden during startup is paused once startup completes.

## Integration interfaces

`src/compilers/browser-rgbds.js` exports `compileGameBoy(source, {signal, timeoutMs})` resolving `{program, diagnostics, sourceSha256, binarySha256, compilerVersion}`. `program` is a Uint8Array of the real native cartridge.

`src/emulators/browser-gameboy.js` exports `createBrowserGameBoyAdapter({onFrame, onStatus, onOutput})`. The adapter exposes `start({program,filename})`, `pause(boolean)`, `key(KeyboardEvent.code,boolean)`, `stop()`, `dispose()` and a status getter. `onFrame` provides an owned reusable Canvas2D surface synchronously suitable for copying onto a Three.js screen texture. Status states match the browser DOS adapter. Joypad callback history is bounded and all emulator/ROM/input allocations are disposed.

## Verification performed

```
node tests/test_browser_rgbds.mjs
GAMEBOY_TEST_ROM=artifacts/browser-gameboy/ghost-garden.gb node tests/test_browser_gameboy.cjs
node tests/test_browser_gameboy_ui.cjs
node tests/test_gameboy_e2e.mjs
```

- Four compiler tests, including genuine WASM compilation and syntax errors; browser Worker lifecycle is a test double.
- Six adapter tests, including the actual pinned WASM core under Node, input validation and lifecycle handling.
- Twenty-five UI DOM-double tests for stale build/import/export races, source edits, focus/pointer releases, background/startup behavior, errors and cancellation.
- One real WASM end-to-end test compiles original source, executes it, proves direction input changes 104 sprite-region pixels and A changes over 20,000 background pixels, exports/imports exact ROM bytes into a fresh core with identical initial frame, then changes START_X from 80 to 96 and proves different source, cartridge and frame hashes.
- Actual framebuffer PNGs under `artifacts/browser-gameboy` are captured from the native WASM test harness, **not browser screenshots**.

**No actual browser render or physical device test is claimed.** Installed Chromium fails its process socket before page loading; supported cloud Chromium cannot reach this executor's loopback static server. The environment catalog contains no connected test computer. Real browser Worker loading, Canvas rendering, page layout, mobile input/performance and 3D-room integration still require verification. No restriction was bypassed.

## Provenance and licensing

- binjgb: official commit `16621111ed0ee73bcc45c912a823bcebedcffc0f`, MIT. Unchanged JS/WASM plus notices in `src/vendor/binjgb`.
- RGBDS: v1.0.4 source commit `f7b8207322aa9e3714ef0d98d01989f320103026`, MIT. Official rgbds-live deployment `c2043a1905e0759e82311b700170f2ca3f5e91c2` points to source `a8eb8bbbad57502613f548bc5b9769f186f93a18`. Three compiler factories extracted with required helpers; unchanged WASM. Exact provenance and runtime notices are included in `src/vendor/rgbds`.
- No proprietary system boot ROM or commercial game is bundled. binjgb initializes post-boot CPU/peripheral state directly at PC 0x0100. The cartridge header generated by rgbfix is a standard header, not a firmware ROM.
- This standalone permissively licensed GB stack does not require relicensing user assembly. The separately integrated DOS stack has its own GPL obligations; do not assume one component's licence covers the entire application.

The Kiro request used verified KIRO FREE status, overages disabled and no purchased credits. Recorded free balance was 3983.48 → 3983.47; the observed 0.01 delta may lag actual usage. Original response/receipts are in `artifacts/kiro-gameboy-authorship`. Corrections (modern DEF syntax, extra response prose, VBlank timing) are recorded separately. Runtime adapters, UI, toolchain integration and tests are assistant-authored; no exclusively-Kiro authorship claim is made.

No paid spending, public deployment, remote push or submission occurred.
