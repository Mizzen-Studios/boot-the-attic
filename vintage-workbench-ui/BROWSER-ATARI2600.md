# Atari 2600: genuine browser-native development lane

A separate Atari 2600 VCS machine is integrated into the 3D workbench. The Atari 800 shelf entry remains an honest display-only preview. This addition is based on the recovered four-target checkpoint, not a claim that the lost seven-target workspace was recovered.

## Runtime and formats

- Real pinned Javatari.js 6502/TIA/RIOT hardware executes in a disposable browser module Worker. No host emulator, account, native compiler or network API is needed.
- Existing full ca65/ld65 WASM tools compile unmodified single-file 6502 source. CODE starts at $F000, VECTORS occupies $FFFA–$FFFF, and data must fit 4 KiB total. The shared project schema limits source to 32 KiB; standalone compiler limit is 64 KiB.
- Imports/exports use .A26, exactly 4,096 bytes, unbanked, with all three vectors into $F000–$FFF9. This is deliberately narrower than upstream Javatari support. No bankswitching, PAL, 2 KiB ROMs, paddles or arbitrary cartridge compatibility claim.
- NTSC 60 Hz, 160×192 crop of genuine TIA pixel output, displayed at 4:3 television aspect. The bounded scanline monitor clips lines 40–231 and always yields after at most 300 lines. Not every historical game's vertical layout will fit this crop.
- TIA audio hardware continues ticking, but no sound output device is opened. Audio output and save states are not implemented.
- Signal Garden is original assistant-authored homebrew. Arrows move the lantern, Space changes color once per press, Enter resets, right Shift drives Select. The included example does not act on Select. Native export preserves exact program bytes.
- Pause, Stop, switching machines, hidden tabs and keyboard release clean up held controls. Compiler cancellation and timeout terminate their disposable workers. A 2-second emulator frame watchdog prevents a blocked worker trapping the UI.

## Source and licensing

Official source: https://github.com/ppeccin/javatari.js/tree/f954960ddfbd8b8645de447bc7dc7a1eda066877

The hardware subset is AGPL-3.0, copyright Paulo Augusto Peccin. Unchanged preferred source, original licence, original file Git hashes and local SHA-256 hashes are included under src/vendor/javatari. No proprietary BIOS or commercial game is bundled. Reproduce the unminified module with `python3 native/atari2600/build-core.py`.

Before public distribution, the owner must resolve the wider application's licensing and corresponding-source obligations. This checkpoint is local only, not deployed, pushed or submitted. It makes no claim of completed combined-licence clearance.

## Reproducible tests

From vintage-workbench-ui:

```
ATARI2600_WRITE_EVIDENCE=1 node --test tests/test_browser_atari2600.mjs tests/test_browser_atari2600_compiler.mjs tests/test_atari2600_e2e.mjs tests/test_atari2600_hardware.mjs
node --test tests/test_machine_catalog.cjs tests/test_project_state.cjs tests/test_room_controller.cjs tests/test_room_scene.cjs tests/test_room_ui.cjs
python3 -m unittest discover -s tests -p test_room_routes.py
```

Evidence under artifacts/browser-atari2600 includes exact native ROM, source/ROM/frame hashes, lossless initial/moved/palette/edited frame PNGs and test output. The production browser Worker code runs unchanged through a Node Worker bridge. The real compiler and real CPU/TIA execute; Canvas and DOM are test doubles. Three.js geometry, matrices and raycasting are real, but its renderer is a double.

**Browser loading, CSP, WebGL visual rendering, actual Canvas, touch ergonomics, mobile Safari/Chrome and physical Atari hardware remain unverified.** Node evidence cannot replace those manual gates.

## Manual acceptance still needed

Run `python3 serve.py --port 8779`, open the local workbench, select Atari 2600 and build Signal Garden. Verify the new console/joystick, 4:3 CRT and flat fallback; move in all directions, toggle fire, reset, pause/resume, stop and switch machines. Edit START_X, rebuild and observe real changed output. Export/reimport .A26 and source projects. Test invalid/truncated native files, dirty-switch cancellation, hidden-tab key release, repeated builds, mobile controls, narrow viewport framing and browser consoles. Do not label these checks passed before observing them in a real browser.
