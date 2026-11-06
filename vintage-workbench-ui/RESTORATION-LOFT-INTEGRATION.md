# Restoration Loft interactive workbench

This clean integration combines the Restoration Loft geometry at `b95454e` with the immersive native-screen UI at `d14656b`, from common baseline `3f2ea99`. The integration branch is `integration/restoration-loft-immersive`; neither source worktree was modified. The separately developed Spectrum target is not included or overwritten.

## Included

- The artist's complete procedural Restoration Loft, preserved approved reference PNGs and future environment plan.
- Native editable source, build, save, import/export, runtime controls and project dialogs on the real physical display planes. No screenshot of a working editor is substituted.
- Actual scene-camera focus, reduced motion, physical key/button travel and key release, first-click protection, keyboard-accessible screen/project shortcuts, mobile focused layouts, readable desktop view and WebGL fallback.
- Actual physical screen aspects supplied by the scene, including the editor's `2.50 / 1.52` and DOS CRT's `640 / 400`. Native framebuffer fitting is independent: a DOS `720 / 400` frame is letterboxed rather than stretched. Live VGA mode changes immediately refit the DOM screen; its background scene texture follows the same square-pixel policy. Atari retains its intentional 4:3 display.
- The five existing browser-local compiler/runtime targets and Atari 800's explicitly planned preview. Scene focus does not replace source or restart a runtime.

The artist's `room-scene.js` and scene tests resolve the two merge conflicts, with narrow DOS aspect regressions added during integration. The native-screen UI and pointer/accessibility fixes remain intact. Atari UI copy now correctly names the pinned 6502.ts core.

## Run privately

From this folder, run `python3 serve.py --port 8779` and open `http://127.0.0.1:8779/` on the same computer. The helper serves static assets only. Keep the complete `src/` tree and notices intact.

## Verification

Current commands, captured results and limits are in `artifacts/loft-integration/`. Scene math uses the bundled Three.js implementation with a renderer double; UI tests use deterministic DOM doubles. Runtime tests execute the actual WASM/CPU/compiler paths under Node. These are not browser rendering or real-device results.

Verify a fresh checkout's complete SHA-256 inventory before tests that regenerate evidence:

```sh
python3 tests/test_checkpoint_manifest.py
```

The offline regression run includes every `tests/*.cjs` and `tests/*.mjs` except `test_private_kiro_browser.cjs`, with `GAMEBOY_TEST_ROM=artifacts/browser-gameboy/ghost-garden.gb` and Node test concurrency 1. The excluded test requires a real browser and is not reported as passed. HTTP routes/CSP headers, local DOS dependency hashes, deterministic v86 scheduler patching, changed-JavaScript syntax and diff whitespace are also checked.

Real-browser/WebGL appearance, actual keyboard and screen-reader interaction, 200% browser zoom, physical mobile behavior and GPU performance remain open. Browser startup was previously blocked before page load by `process_singleton_posix.cc: socket() failed: Operation not permitted`; this integration does not retry or bypass that restriction. The included Blender image is labelled offline geometry reference, not a browser screenshot. Follow `IMMERSIVE-SCREENS.md` and `MANUAL-TESTING.md` on an available browser before claiming visual or device acceptance.

## Remaining scope

Midnight Signal Lab and Cabinet of Second Lives remain approved references, not implemented environments or working settings choices. Spectrum integration, authenticated Kiro chat, additional emulators, public redistribution/compliance approval, deployment and submission are separate work. This checkpoint authorizes none of those actions and makes no public-release claim.

## Mobile rendering follow-up

The protected Game Boy-only progress preview showed a generic 3D initialization error on Android. `MOBILE-RENDERING.md` records the evidence, bounded renderer compatibility retry, persistent diagnostics, accessible fallback and shelf-only normal selection changes. The specific Android exception and real-device acceptance remain unverified.
