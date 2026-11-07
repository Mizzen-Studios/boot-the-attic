# Byte-lens source reveal follow-up

Base: `0b87f3e1ca1468e04df59b74fbb4bf379ab7135a`.
This is a focused assistant-authored follow-up, not a new Kiro contribution.

A live preview report identified that **Find the consuming instruction** selected
`ld a, START_X` at line 118 but left the textarea displaying lines near 24.
The jump now keeps the exact native selection and focus, then centers the target
row using the editor's computed line height, top padding, and current client
height. It resets horizontal scroll so the start of the instruction is visible.
The current editor uses unwrapped lines (`white-space: pre`). Native scrolling
continues to synchronize the gutter and syntax overlay. No smooth scrolling,
timer, animation, focus trap, source edit, build, or hidden replay was added.

The offset calculation also handles the first line, blank lines, and final lines
without an extra leading character. Invalid or stale locations cannot overwrite
the selection. A zero-height editor preserves scroll rather than computing an
unusable offset. Current scene, compact, and readable-fallback CSS all provide
explicit line heights; a missing computed style uses the existing 25.6px fallback.

## Verification

The focused run passed **112/112 Node tests**. Its log covers lens/proof, first-creation state/UI, first-success,
modern editor, workspace, learning, fallback-navigation, and Room integration.
It includes genuine RGBDS/binjgb proof execution and deterministic DOM tests.
See `artifacts/trace-source-reveal/focused-tests.log` for exact totals and
`artifacts/trace-source-reveal/independent-review.txt` for the separate review.
All **7/7 release-documentation checks** and changed-file JavaScript syntax checks also pass. The new visibility regression fails against the original base module, as recorded in `artifacts/trace-source-reveal/red-baseline.log`.
This is not a rerun of the complete historical 850-test aggregate.

A fresh no-hardlinks checkout initially passed 111/112: the unchanged Room C64
native-import test observed its asynchronous validator before completion
(`test_room_ui.cjs:225`, no byte-lens jump involved). The identical repeat passed
112/112, then three standalone Room repeats each passed all 148 internal cases.
Both outcomes are retained under `artifacts/trace-source-reveal/`; no source,
assertion, timer, or timeout was changed to get the repeat pass. Fresh manifests
before/after, all seven documentation checks, and syntax checks passed.

New regressions cover repeated jumps from above/below, 180/360/720px textarea
heights, 22.4/25.6/31.2px line heights, padding, horizontal scroll, first/blank/last
line offsets, absent metrics, exact native selection/focus, unchanged source and
build, stale results, and invalid line bounds.

## Browser acceptance still required

Local Chromium failed before page load because this executor denied its socket
creation. The exact diagnostic is recorded in
`artifacts/trace-source-reveal/browser-launch-limit.txt`. No rendered browser,
native Enter/Space, reduced-motion media-query, screen-reader, or device pass is
claimed for this follow-up.

`tests/test_ghost_byte_browser.cjs` is a syntax-checked, not yet executed browser
regression. On an authorized Chromium host:

```sh
node tests/test_ghost_byte_browser.cjs
WEBGL=1 node tests/test_ghost_byte_browser.cjs
```

An existing preview can be selected with `BASE_URL`, and `OUTPUT_DIR` selects a
local evidence directory. The script exercises real original/edited guide builds,
the fresh byte proof, keyboard Enter/Space and pointer navigation, focus and
selection, visible line 118, gutter synchronization, Tab escape, repeated
reopening, desktop/390px/320px viewports, and both reduced-motion settings. The
default forces the readable fallback; `WEBGL=1` requires a working 3D scene.
The current Council offline runner explicitly excludes this new browser script
and reports that exclusion rather than treating browser acceptance as passed.
No deployment, push, live Kiro request, or external publication was performed.
