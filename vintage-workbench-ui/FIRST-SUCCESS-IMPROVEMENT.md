# Visible first build and running screen

This private, focused correction starts from the `413c434` integration checkpoint.
It keeps the same projected workbench, flat fallback, actual compiler/emulator,
and Learning/Guide checks.

## What changed

- A native **Build & run** button is visible in the workbench header, without
  opening the Run sidebar. It builds the existing workspace entry through the
  existing guarded action. Busy, legacy and unavailable states stay disabled.
- A successful runtime start changes that button to **View running screen**.
  Paused sessions say **View paused screen**. A deliberate click opens the
  existing vintage-screen surface. Starting a runtime never moves editor focus,
  changes the caret, closes Learning, captures the keyboard, or marks a lesson
  complete. Stop/failure/cancellation return to the appropriate build state.
- The compact header retains Commands, Split and Full window controls, with
  named native buttons and 44px primary touch targets. It replaces the small
  redundant brand label with the next action. The header stays inside the monitor
  when a compact lesson scrolls; scroll padding leaves room for focused controls.
  Physical screen geometry is unchanged.
- **Edit the entry source** in the first Ghost Garden Learning challenge selects
  only START_X's number. Typing `96` replaces `80`, preserving the DEF/EQU line.
  It reuses the Guide's validated token selector and finds the included source
  file when appropriate. Other lessons and their proof rules are unchanged.

## Validation and remaining gates

Evidence is under `artifacts/first-success/`.

- Frozen implementation `b8e74a9` passed **833/833 Node tests across 104
  entrypoints**, plus all **61 configured checks**. Exact commands, WASM flags,
  environment settings and regenerated artifacts are in `full/`.
- Final source `b024705` adds only the compact sticky-header CSS, browser-script
  corrections and related tests/docs. All **176/176 affected frontend tests
  across 22 entrypoints**, plus all **61 configured checks**, passed again on
  that exact source. The complete emulator aggregate was not rerun after the
  CSS-only product change. See `final/` for exact scope and logs.
- New selection/action regressions fail against `413c434` on the expected whole
  definition selection and missing header control. Passing final tests retain
  511 deterministic surface assertions. Manifest checks pass before and after
  validation; final packaging regenerates and verifies the manifest again.

The focused deterministic tests cover
3D-present, initial fallback and later context-loss routing; repeated Build;
pending builds and preserved edits/caret/scroll; Learning preservation; paused,
stopped, failed, cancelled and unavailable states; no invented lesson proof;
and numeric selection in the entry or an included dependency.

Independent source/test review found no blocking correctness issues and suggested
an explicit accessible Commands label, which is applied. These are DOM/runtime
integration doubles, not browser screenshots or assistive-technology testing.

`tests/test_first_success_browser.cjs` exercises the actual page, real RGBDS/binjgb
and first Learning edit/rebuild at 1440×1000, 390×844 and 320×740. It checks native
keyboard activation, viewport placement, explicit screen/focus/release, full-window
exit and preserved lesson proof boundaries. Its local run is **blocked before page
creation** by Chromium's `socket() failed: Operation not permitted`; the failed
attempt is retained. There is no rendered-browser, GPU, physical-device or live
Kiro acceptance claim. A coordinated preview check remains required.

Run on a permitted host, from `vintage-workbench-ui`:

```sh
node tests/test_first_success_browser.cjs
# Also require and check a real WebGL scene:
WEBGL=1 node tests/test_first_success_browser.cjs
# Optionally target a coordinated preview rather than starting the local server:
BASE_URL=https://verified-preview.example/ node tests/test_first_success_browser.cjs
```

This task does not publish, deploy, submit to a competition, change repository
visibility or clear the pre-existing compliance/provenance gates.
