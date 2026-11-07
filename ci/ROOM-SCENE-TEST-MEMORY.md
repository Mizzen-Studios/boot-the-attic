# Room-scene test projection lifetime

The renderer/DOM test harness previously appended every `onLayout` result to an
array. The long room test advances more than 50,000 animation frames, including
all spring-settle steps. Each result includes new screen projections and native
control arrays. Keeping obsolete results alive made the fixture's memory grow
with animation duration. Production `room.js` instead passes each result straight
to `roomSurfaces.layout`.

The harness now retains the current result and separately counts publications.
Both consumers, `test_room_scene.cjs` and `test_joystick_screen.cjs`, inspect only
the current layout. The startup assertion now checks the publication count as
well as the current result. Added regressions verify replacement on a second
frame and bounded retention after the existing long animation sequence. All
original viewport/machine cases, animation steps, geometry and assertions remain.
No production code, renderer disposal behavior, Three geometry, features, or
runtime flags changed.

## Focused validation, 2026-11-07

Base: `7255ce5e9132d3cfb0e7878afceca1d624464230`, with this fixture/test patch.
The retained full-gate baseline terminated the room suite with SIGKILL without
an assertion failure. That baseline was not rerun unbounded.

Tests ran serially with the repository's established profile:

```sh
node --wasm-num-compilation-tasks=0 --no-wasm-tier-up \
  --test --test-reporter=tap --test-concurrency=1 \
  vintage-workbench-ui/tests/test_room_scene.cjs
node --wasm-num-compilation-tasks=0 --no-wasm-tier-up \
  --test --test-reporter=tap --test-concurrency=1 \
  vintage-workbench-ui/tests/test_joystick_screen.cjs
```

- Room: pass, 32,624 assertions, 551 real meshes and 37 textures; 42.22 seconds.
  Sampled process-group peak RSS: 501,108 KiB. Child `ru_maxrss`: 475,288 KiB.
- Joystick: 5/5 pass, no skips; 41.63 seconds.
  Sampled process-group peak RSS: 531,532 KiB. Child `ru_maxrss`: 594,508 KiB.

A Python monitor sampled the process group's RSS every 100 ms and enforced a
900 MiB sampled-RSS stop and 180-second timeout. Neither limit fired. Sampling
can miss instantaneous peaks, so sampled totals and kernel child high-water
marks are reported separately. The measurements are observations, not a universal
memory bound. Raw TAP logs, resource JSON and the monitor remain in the sibling
`second-life-room-memory-results` directory. Both modified JavaScript files also
passed `node --check`.

This is focused validation, not an exact-commit full product-gate pass. Real
Three geometry, materials, matrices and raycasting are exercised, but renderer,
DOM and browser events are doubles. No browser/GPU/device acceptance is claimed.
