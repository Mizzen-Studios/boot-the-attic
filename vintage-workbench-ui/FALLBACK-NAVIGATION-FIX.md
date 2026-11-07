# WebGL fallback navigation correction

For the later combined source and fresh 825-test aggregate, see [T64-FALLBACK-INTEGRATION.md](T64-FALLBACK-INTEGRATION.md). The branch-specific evidence below retains its original scope.

This isolated fix is based on `ff28562` (the DOS ISO reconstruction checkpoint).
It does not include the later, independently developed C64 T64 changes.

## Fixed behavior

Successful machine or project changes used to call the room overview reset even
when WebGL was unavailable. That reset cleared the focused editor. Fallback CSS
then hid both surfaces, leaving an empty room until the user reopened the code
screen through the Room menu.

- The overview reset now returns to the room only when a real scene exists.
  Fallback machine/project changes preserve the current editor or vintage screen,
  including an expanded editor.
- Back, Escape, Close and the machine-selector shortcut retain a usable editor
  when there is no 3D room. The hidden vintage screen and its controls stay inert.
  Keyboard focus returns to the visible Room trigger, and the selector remains
  available. Repeated exits do not hide the final usable surface.
- Working 3D room/camera behavior is unchanged. The same guards cover initial
  WebGL failure and later context loss. Source, caret, scroll, disk protection,
  compilation, runtime and persistence code are unchanged.

## Verification

Evidence is in `artifacts/fallback-navigation/`.

- Regression tests were run against the original `ff28562` versions of both
  source files and failed on the intended missing-surface behavior, then passed
  against the fix.
- The surface module now passes **511 deterministic assertions**, including 70
  new fallback navigation assertions. Real room/controller integration adds five
  cases for initial/later failure, repeated machine and project changes, dirty
  Cancel/failed Save/Save/Discard, and unchanged working-3D resets.
- A broader focused offline run passed **171/171 records across 22 entrypoints** for room state/scene/math,
  input, accessibility, workbench, workspace, learning, creation and C64 state.
  See `summary.json` for the exact command and completed result. This is not a
  new full emulator/WASM aggregate run.
- Independent review found no blocking regressions, confirmed both scene
  references are cleared on failure, and reviewed the added regression coverage.
- Modified source/test files pass syntax checks and the final tracked checkpoint
  manifest is regenerated and verified.

## Browser acceptance is blocked, not passed

`tests/test_room_fallback_browser.cjs` is a reproducible local Chromium regression
script for desktop (1440×1000) and compact (390×844) viewports. It intentionally
makes WebGL unavailable and exercises the actual page, selectors, dialogs,
fullscreen control, Close and Escape. It has **not completed** here: Chromium
aborts before creating a page with `socket() failed: Operation not permitted`,
including after an approved sandbox escalation. `browser.log` retains the error.
No browser screenshot, mobile/device, GPU rendering or new emulator acceptance
is claimed. Run this script on a permitted host and inspect the visible UI before
claiming browser acceptance. No deployment or remote write is included in this fix.

## Reproduce

From `vintage-workbench-ui`:

```sh
node --wasm-num-compilation-tasks=0 --no-wasm-tier-up --test tests/test_room_fallback_navigation.cjs tests/test_room_surfaces.cjs
node tests/test_room_fallback_browser.cjs
```

The browser script requires installed Playwright and Chromium (default
`/usr/bin/chromium`, override with `CHROMIUM_PATH`). It starts the project static
server on an ephemeral loopback port and uses a fresh browser context per viewport.
