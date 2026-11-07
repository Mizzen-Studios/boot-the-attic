# Verification record: screen-visible joystick interaction

This directory contains offline evidence for the joystick change based on clean
mature-Atari commit `0ed983d`. It is not browser, GPU or physical-device acceptance.

- `node-files.txt` is the 66-entrypoint final offline aggregate, including the
  existing 65-entrypoint suite and the new direct-scene joystick test file.
- `node-tests.log` is the final aggregate run after the geometry/input fixes.
  `initial-node-tests.log` records the earlier 522-test pass before the additional
  rendered-fire regression and final tilt fix. `pre-layout-node-tests.log` records
  the 523-test pass before the final normal-room joystick fitting margin. These
  earlier runs are not the final acceptance run. `initial-layout-failures.log`
  retains the fixed-width camera/shelf overlap and an ATR same-name import test
  timing failure under concurrent load. Its helper now waits for new import
  metadata, rather than accepting the old matching filename. No disk
  implementation or disk-test assertion was changed. The final run uses
  concurrency one.
- `joystick-tests.log` records all five focused tests against final production
  source. These include actual mature Atari800 WASM, C64 WASM and Atari2600
  CPU/hardware readback driven through the production scene pointer path.
- `scene-tests.log`, `surface-tests.log` and `pointer-tests.log` record focused
  geometry, DOM and pointer regressions. The final aggregate reruns these too.
- `projected-sizes.json` records 54 actual geometry projections: six viewport
  sizes, three machines and three view modes. Screen and cap sizes are CSS pixels.
  Padding is conditional; native accessible alternatives remain at least 44px.
- `static-results.json` and corresponding logs record bridge, route, licence,
  Atari package, vendored dependency and source-index checks.
- `regenerated/` retains generated evidence/ATR fixtures from the aggregate before
  restoring the pre-existing tracked artifacts to their historical bytes.
- `review.md` records review findings and their resolution.

Run from the repository root:

```
WORKSPACE_TEST_NASM=1 GAMEBOY_TEST_ROM="$PWD/vintage-workbench-ui/artifacts/browser-gameboy/ghost-garden.gb" node --test --test-reporter=tap --test-concurrency=1 $(cat vintage-workbench-ui/artifacts/joystick-screen/node-files.txt)
```

Focused checks from `vintage-workbench-ui`:

```
JOYSTICK_WRITE_EVIDENCE=1 node --test tests/test_joystick_screen.cjs
node tests/test_room_scene.cjs
node tests/test_room_surfaces.cjs
node tests/test_room_pointer_controls.cjs
```

The scene harness uses actual bundled Three geometry, matrices and raycasts but
replaces WebGLRenderer and browser event primitives. Native multi-touch/pinch
behavior, real browser capture, rendered appearance, assistive technology, mobile
usability and audio still require real-browser/device checks. No deployment,
public release, live account or firmware acquisition occurred.
