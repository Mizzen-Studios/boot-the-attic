# Restoration Loft with Spectrum and native screens

The current portrait/screen checkpoint is documented in `PORTRAIT-SCREEN-INTEGRATION.md`. It combines the later physical-screen correction and two-tier portrait fidelity work while preserving this integration. The remainder below records the earlier mobile/Spectrum integration.

The current isolated branch `integration/restoration-loft-spectrum-mobile` integrates mobile compatibility checkpoint `99de811` into Spectrum/loft checkpoint `a6ab36b`. Both source worktrees are unchanged. The preceding Spectrum integration combined loft/native-screen checkpoint `6c38f2e` and final Spectrum checkpoint `2f26f22`. The loft input already combines geometry `b95454e` and native-screen UI `d14656b` from baseline `3f2ea99`.

## Included

- The complete procedural Restoration Loft, approved reference PNGs and future environment plan.
- Native editable source, build, save and import/export on the code screen; full emulator pixels on the physical vintage glass, with a compact native transport/touch deck beside it. Project dialogs remain separate intentional actions. Working controls are real DOM, not screenshots.
- Follow-up `IN-SCENE-SCREENS.md` removes the automatic narrow/short-screen CSS popup. Optional readable mode remains explicitly selectable, and renderer failure still provides native fallback.
- The physical shelf is the visible machine selector in a working 3D room. The bottom device row is hidden unless a keyboard/screen-reader user focuses the native selector via its skip link. If the scene is unavailable, native device buttons remain visible.
- Genuine scene-camera focus, reduced motion, physical key/button travel and release, first-click protection, keyboard-accessible screen/project shortcuts, in-scene mobile focus, explicit readable view at all sizes and WebGL fallback.
- Six browser-local compiler/runtime lanes: DOS PC, Game Boy, NES, focused C64 machine code, Atari 2600 NTSC 4 KiB homebrew and ROM-free ZX Spectrum 48K homebrew. Atari 800 is explicitly a planned preview.
- Spectrum's strict documented Z80 subset assembler, actual pinned MIT CPU/ULA execution, keyboard matrix and Kempston input, source persistence and native 48K .SNA import/export. No Sinclair ROM, BASIC, tape, audio, cycle-accurate contention or commercial-game compatibility is claimed. Export is the compiled/imported snapshot, not current emulator memory. See `BROWSER-SPECTRUM.md`.
- Independent physical and framebuffer aspect fitting. Editor geometry is `2.50 / 1.52`; DOS physical CRT is `640 / 400`, with `720 / 400` VGA frames centered without stretching. Spectrum and Atari use 4:3 displays; other machines retain their native display ratios.

## Integration-specific fixes

Spectrum now participates in active-screen camera focus and projection rather than using a hidden DOS plane. Its 4:3 screen sits in front of the loft bezel at the same depth as the other displays, and live pixels bypass scene tone mapping. Its keyboard sits on the loft desktop beside the project tray, with forty animated rubber keys, arrow feedback aliases and a clickable keyboard housing. The seven shelf machines are evenly spaced within the existing shelf. Invisible projected hit padding helps small shelf models remain selectable on narrow screens; nearest-center resolution handles overlapping padding without adding visible buttons. All these checks use actual Three geometry/matrices and deterministic doubles, not a browser render.

Both branches' UI and geometry regressions are retained. Spectrum adds explicit screen-aspect/fitting and static Worker/module route coverage. Its future Chromium acceptance script now follows the immersive screen-focus contract; that script has not been executed here. The visible Atari licence link is corrected to the current pinned 6502.ts source rather than removed Javatari assets.

## Run privately

From this folder, run `python3 serve.py --port 8779` and open `http://127.0.0.1:8779/` on the same computer. The helper serves static assets only. Keep the complete `src/` tree and notices intact.

## Verification

Current mobile/Spectrum integration commands, results and limits are in `artifacts/loft-spectrum-mobile-integration/`. Earlier Spectrum integration evidence is retained in `artifacts/loft-spectrum-integration/`. Scene math uses the bundled Three.js implementation with a renderer double; UI tests use deterministic DOM doubles. Runtime tests execute actual WASM/CPU/compiler/production Worker paths under Node. These are not browser rendering or real-device results.

Verify a fresh checkout's complete SHA-256 inventory before tests that regenerate evidence:

```sh
python3 tests/test_checkpoint_manifest.py
```

The offline regression run includes every `tests/*.cjs` and `tests/*.mjs` except `test_private_kiro_browser.cjs` and `test_spectrum_browser.cjs`, using `GAMEBOY_TEST_ROM=artifacts/browser-gameboy/ghost-garden.gb` and Node test concurrency 1. Both excluded tests require a real browser and are not reported as passed. Static HTTP routes/CSP, local DOS dependency hashes, deterministic v86 scheduler patching, changed-JavaScript syntax and diff whitespace are checked separately. The earlier `a6ab36b` aggregate passed 165/165 tests, with 1232 scene assertions, 91 native-surface assertions and 66 UI cases. Its first aggregate had one unexplained NASM test-process failure; an isolated rerun and the complete final run passed without NASM/runtime source changes. All logs are retained. Earlier evidence folders retain their original pre-integration scope.

Real-browser/WebGL appearance, actual keyboard and screen-reader interaction, 200% browser zoom, physical mobile behavior and GPU performance remain open. Browser startup was previously blocked before page load by `process_singleton_posix.cc: socket() failed: Operation not permitted`; this integration does not retry or bypass that restriction. Existing Blender images are offline geometry references, not browser screenshots. Follow `IMMERSIVE-SCREENS.md` and `MANUAL-TESTING.md` on an available browser before claiming visual or device acceptance.

Current combined result: **166/166 offline tests pass across 35 files**, with 1244 scene assertions, 95 screen-surface assertions, 70 UI cases and 20 static accessibility contracts. Renderer retry/cleanup, static routes, 50 local dependency hashes, deterministic v86 patching and all eight changed JavaScript syntax checks passed. An independent read-only source and focused-test review found no blocker. These results still do not establish a working Android/WebGL render.

## Remaining scope

Midnight Signal Lab and Cabinet of Second Lives remain approved references, not implemented environments or working settings choices. Authenticated Kiro chat, additional emulators, public redistribution/compliance approval, deployment and submission are separate work. This checkpoint authorizes none of those actions and makes no public-release claim.

## Mobile rendering follow-up

The protected Game Boy-only progress preview showed a generic 3D initialization error on Android. `MOBILE-RENDERING.md` records the evidence, bounded renderer compatibility retry, persistent diagnostics, accessible fallback and shelf-only normal selection changes. The specific Android exception and real-device acceptance remain unverified. The combined branch retains all seven shelf models, projected touch padding, Spectrum screen/keyboard behavior and the skip link. It uses one `scene-ready` state for normal selector concealment, explicitly restores the selector on scene failure, and releases emulator input before activating flat controls. Tests also cover Spectrum runtime continuity, build completion and persistent diagnostics after GPU failure, plus resize-event fallback without ResizeObserver.
