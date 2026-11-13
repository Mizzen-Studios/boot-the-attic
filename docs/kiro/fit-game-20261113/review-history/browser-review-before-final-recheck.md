# Fit game rendered review, 13 November 2026

## Status

**Not yet accepted.** The primary sizing improvement works. Two defects were repaired and rechecked, but a third compact keyboard-focus defect remains with engineering.

Native CUA Chromium reviewed two isolated local candidates, not a published preview:

- First candidate: `/workspace/shared/second-life-fit-game-candidate-20261113/vintage-workbench-ui`, served at port 8793, tab 27.
- Repaired candidate: `/workspace/shared/second-life-fit-game-repaired-20261113/vintage-workbench-ui`, port 8794, tab 28. `room-surfaces.js` SHA-256 `a8f886d27837c0e7dc8023014f178f5668a56b86b5c53e65f3d27776a5b1c7a2`; `room-immersive.css` SHA-256 `299f21b1c84ff5f2da6524644675f4759d1c9e524a1982982e7b9530a71e4bc2`.

The fixture was the existing Library's original Signal Quest / NES. I opened its separate editable copy, built it with the actual browser compiler, and viewed the real running emulator. This did not use an imported file, fake game image or editor simulation. No source edits, automatic saves, uploads or publication were performed by this reviewer.

## Observed passes

- At 1169 × 745 CSS pixels, the full native 256 × 240 canvas grew from 325.97 × 305.61 to exactly **512 × 480**. CSS `image-rendering` is `pixelated`. The authored 128 × 96 world therefore grows from roughly 163 × 122 to **256 × 192**, while preserving the full native framebuffer and its black margins.
- The repaired mode removes the overlapping Room opener. Restore screen is visible and named correctly. Its pressed state changes accurately. Every visible primary game/transport control measured 44px tall after the repair.
- Native pointer hold on Right moved the real player one tile. The player retained that position after Edit code, View running screen and Fit again. Source text equality held through layout and edit-return operations.
- Focus keyboard captures input. First native Escape releases capture and retains Fit. The next Escape restores the ordinary screen and focuses Fit game. Direct Restore and keyboard Enter to re-enter work. Pause/Resume remains functional. Close screen restores the IDE, Room visibility and Room focus. These layout operations did not stop/restart the game; Stop was used explicitly at the end of testing.
- At effective **390 × 372** CSS pixels, produced by normal window resizing and 200% browser zoom, the entire native 256 × 240 frame remains visible. Document scrollWidth and clientWidth both measured 390. The bottom control deck scrolls and its Focus keyboard control is reachable. This is not a physical-device or emulated-mobile claim.
- Independently reran `node --test tests/test_game_fit.mjs` on the repaired candidate: **26 passed, 0 failed/skipped**. These are helper/actual-module tests with deterministic DOM fixtures, not an additional browser or GPU certification.

## Defects and correction evidence

1. **Room overlapped Restore:** first candidate's Restore rect x1051.63–1159, y−0.5–43.5 intersected Room x1070.22–1155, y14–58. Engineering added scoped hidden/inert ownership and restoration. Actual repaired pixels and restore/close flows pass.
2. **Primary controls were 38px:** Focus keyboard and transport actions inherited stronger old CSS. Engineering added a Fit-only ID-scoped 44px minimum. Measured repaired desktop and compact controls pass.
3. **Remaining blocker, mostly hidden focused button:** on repaired candidate at 390 × 372, start with Restore focused and press native Tab eight times. B / X is focused at x368.49–412.49, y323.5–367.5, but its touch strip ends at x375. Only about 6.5px of the focused button is visible. Strip rect x128.49–375, width246.51, clientWidth247, scrollWidth475, scrollLeft0. Deck width390.5/clientWidth383/scrollWidth383/scrollLeft0/scrollTop40. Browser default focus scrolling does not reveal the complete button/label. Select / R Shift also partially clipped in the first candidate. Engineering has these exact measurements; full nested-scroll focus reveal needs a final frozen recheck.

## Local evidence

- `fit-game-first-desktop.jpg`: initial enlarged frame, Room/Restore collision.
- `fit-game-held-pointer-moved.jpg`: actual player moved one tile after native pointer hold.
- `fit-game-repaired-desktop.jpg`: repaired desktop, 512 × 480 frame and clear Restore.
- `fit-game-repaired-compact.jpg`: repaired narrow frame and clear Restore.
- `fit-game-focus-clipped.jpg`: focused B / X mostly clipped in the touch strip.

All filenames above are in `/workspace/shared/second-life-review/`. Screenshots remain local.

## Boundaries and handback

No 3D, physical touch device, screen-reader, all-seven-runtime, hosted or full release-gate acceptance is claimed. This browser falls back because WebGL is unavailable. The known native automation arrow-code mismatch was not treated as a product keyboard failure. Canvas byte comparison via the browser read API was unavailable; visual continuity and focused module tests support narrower claims, not byte-identical browser frames.

Window/zoom restored to 1169 × 745 at 100%. Both reviewer-created local games were explicitly stopped. Existing hosted test tabs were untouched. Final acceptance awaits the compact-focus correction and the later combined embedded-Library candidate.
