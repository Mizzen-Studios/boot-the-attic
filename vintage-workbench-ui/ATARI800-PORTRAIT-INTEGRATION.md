# Atari 800 and portrait workstation integration

This merge combines executable Atari 800 branch `653910b` and artist branch `ca804c79`, both based on `9eb1462`. It retains the complete ancestry of both changes. The merge is isolated on `feat/integrated-atari800-portrait`; exact package identity is Git HEAD.

## Preserved and verified

- All seven native source/build/run/import/export lanes are present. Atari 800 retains real ca65/ld65 WASM compilation, native XEX validation and pinned 6502 CPU execution with the focused ROM-free ANTIC E/F/GTIA/PIA implementation. The original Beacon Pond changes pixels through real machine-code execution and input, and exact native bytes survive export/reimport.
- The modern editor monitor and keyboard sit on the lower main desk in portrait. The vintage computer and its controls sit on the raised desk. Desktop retains the wider loft composition. Both native HTML screen projections remain attached to the true physical glass.
- Atari 800 has its own tan desk keyboard computer and archive-shelf silhouette. Its 384×240 framebuffer is displayed at 4:3 on the dedicated native plane. The generic keyboard stays hidden and the IBM system unit is DOS-only. The only source conflict was resolved to keep both that hardware rule and native-screen visibility.
- The combined scene has 23 interactive objects, incorporating both the new Atari keyboard computer and native display. Additional merge tests verify strict Atari 800 dimensions, unmodified other textures, nearest-neighbor updates, 4:3 geometry, and repeated transitions to/from all six other targets.

## Automated evidence

`artifacts/atari800-portrait-integration/` contains the complete final logs, file list, rebuild hash and structured verification. All 190 tests in 39 Node files pass with zero failures and zero skips. The included Game Boy ROM fixture is explicitly supplied so its real WASM case runs. The aggregate includes real compilers, emulators and production Workers hosted by Node, plus 73 room UI cases.

The scene suite passes 4,674 assertions using genuine bundled Three.js geometry, matrices and raycasts with renderer/DOM doubles. Seven overview viewport sizes are crossed with all seven targets: 320×565, 390×700, 390×844, 430×932, 540×675, 844×390 and 1024×768. This checks physical screen coverage, CSS projection alignment, visible geometry budgets, portrait glass occlusion, shelf hit targets and animated controls after the station swap. Six focus viewport sizes, plus repeated intermediate camera/focus/back/rotation mapping, remain covered. Visible geometry stays below 310 meshes and 125,000 triangles for each overview combination; these are static budgets, not GPU performance measurements.

Loopback product routes/module graph, DOS static links and 50 vendored dependency hashes, and the deterministic v86 CSP patch pass. Rebuilding the CPU-only bundle from source with pinned esbuild 0.28.2 reproduces both committed artifacts exactly. Independent read-only merge review found no remaining code regression. SHA-256 coverage is maintained for every tracked file except `MANIFEST.json` itself.

The initial aggregate command supplied the Game Boy fixture relative to the wrong directory and had one file-not-found error; the corrected absolute fixture path runs all 190 cases without skips. The initial static route command similarly needed `PYTHONPATH=.` from the UI directory; final commands and logs reflect the corrected environment. No product change was needed for either invocation. Tests that regenerate older DOS timing artifacts were restored afterward; this integration keeps its own fresh aggregate log.

## Clean-checkout confirmation

A fresh detached worktree of merge commit `6f698bebd1ab12f87984eb1249a6826fe5868b98` verified all 2,094 tracked file hashes before running the same complete regression. It again passed 190/190 Node tests, with zero failures and skips, plus all static routes/dependency checks and exact CPU source rebuild. `clean-*.txt` records that independent fresh-checkout run. Subsequent changes only add this evidence and update the manifest.

## Reproduction

From the repository root:

```
python3 vintage-workbench-ui/tests/test_checkpoint_manifest.py
GAMEBOY_TEST_ROM="$PWD/vintage-workbench-ui/artifacts/browser-gameboy/ghost-garden.gb" node --test --test-concurrency=2 $(cat vintage-workbench-ui/artifacts/atari800-portrait-integration/node-files.txt)
cd vintage-workbench-ui
PYTHONPATH=. python3 tests/test_room_routes.py
python3 tests/test_browser_dos_static.py
python3 tests/test_v86_csp_patch.py
ESBUILD_MODULE=/absolute/path/to/existing/esbuild node native/atari800/build-core.mjs
```

The manifest check must run before tests that regenerate tracked evidence. No new package was downloaded or installed for this integration.

## Limits

No real browser, GPU or phone was tested or retried. All DOM/renderer and Node-hosted Worker evidence is explicitly nonbrowser evidence. Imported artist PNGs are earlier Blender geometry studies in the C64 view, not screenshots of the merged application or Atari runtime. Native editor overlays are absent from those studies.

Real browser/CSP loading, WebGL appearance, phone input, safe-area behavior, keyboard/screen-reader acceptance, external Atari emulator and physical-hardware compatibility remain unverified. Atari 800 is not a general emulator: no OS/BASIC, POKEY, text modes, sprites, interrupts, disks or cartridges; DMA timing and NTSC colour are approximations. See `BROWSER-ATARI800.md` and `MANUAL-TESTING.md` for the exact boundaries. Combined-licence/public-release review remains a separate gate. No deployment, purchase, paid service request or submission occurred.
