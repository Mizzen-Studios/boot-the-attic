# Fit Game Layout — Design Notes

## What this does

Adds a **Fit game ⤢** toggle button to the machine panel's existing surface-chrome bar. Only visible and enabled in flat-room mode (no working 3D scene) when the machine surface is focused. Clicking it expands the screen panel to fill the usable viewport: framebuffer above, existing transport controls below. A **Restore screen ⤡** button (the same button, toggled) or Escape reverts the layout.

## Why this approach

The spec says: flat-fallback only, same live framebuffer, same controls, no browser fullscreen request, no second canvas, no layout change to room.js. The cleanest way to achieve this is to override the existing `body.flat-room .surface-focused` CSS positioning rule with a tighter `body.flat-room.fit-game` rule, and use the existing `fitFramebuffer()` ResizeObserver loop to resize the canvas. No matrix transforms, no scene changes, no aspect stretching.

## What changes

### New file: `game-fit-layout.mjs`
Pure numerical helpers with no DOM references:
- `integerScale(nW, nH, aW, aH)` — largest integer N where N×native fits in available box
- `fitFramebufferInBox(nW, nH, aspect, aW, aH)` — prefers integer scaling for square-pixel systems; falls back to continuous aspect-preserving scale for non-square (NTSC NES 4:3 etc.)
- `fitGamePanelSizes(vpW, vpH)` — estimates frame and control heights for a given viewport
- `createFitGameState()` — simple off/fit state machine tracking machine-at-entry for change detection

### Edited: `room-surfaces.js`
- Adds `fitActive`, `fitBackgroundInert`, `fitEscapeCount` state variables
- Adds `fitToggleBtn` button element, appended into the machine panel's `.surface-chrome`
- Adds `fitAvailable()`, `applyFitLayout()`, `syncFitToggleVisibility()`, `enterFit()`, `exitFit()` functions
- Patches `back()` to call `exitFit()` before releasing keyboard
- Patches `focus(which)` to call `exitFit()` when switching away from machine
- Patches `disableScene()` to call `exitFit()`
- Patches `syncControls()` to call `syncFitToggleVisibility()`
- Replaces the Escape keydown handler to implement the two-Escape sequence inside Fit
- Exposes `enterFit`, `exitFit`, `fitActive` on the returned object
- Adds a MutationObserver on `body[data-active-machine]` to exit Fit if machine changes

### New file: `fit-game.css` (append to room-immersive.css)
- Hides toggle outside flat-room/machine-focused context
- `body.flat-room.fit-game .screen-panel.surface-focused` — full-width, full-height layout
- `body.flat-room.fit-game .frame-window` — flex:1, centres canvas
- `body.flat-room.fit-game #machineControls` — static, full-width strip below frame
- Narrow viewport (≤760px / ≤520px) overrides with smaller top offset
- 44px minimum touch targets on control buttons in Fit
- Focus ring enhancement on `#flatScreen` in Fit

## Changed behaviour

| Situation | Before | After |
|---|---|---|
| Machine focused, flat-room | Panel at 5%/150px, 302px tall | Same — Fit button appears |
| Fit active | N/A | Panel fills viewport, controls below |
| Escape (keyboard not captured, Fit active) | back() | 1st: exit Fit, stay on machine; 2nd: back() |
| Escape (keyboard captured) | room.js releases keyboard | Unchanged (defaultPrevented before surface handler) |
| focus('laptop') while Fit active | N/A | exitFit() then switch surface |
| back() while Fit active | Leaves Fit state orphaned | exitFit() then back() |
| Machine selector changes in Fit | N/A | MutationObserver exits Fit |
| disableScene() while Fit | N/A | exitFit() first |
| Elements made inert during Fit | N/A | viewport, machineSelector, webglFallback, workbenchScreen |
| Inert restored after Fit | N/A | Exact pre-Fit inert values restored |

## Keyboard reachability in Fit

- **Fit game / Restore screen button**: in machine panel surface-chrome, reachable with Tab before the framebuffer
- **Focus keyboard / Release keyboard**: existing button in control deck, 44px target
- **Pause / Stop / Edit code / Save**: existing buttons in control deck screen-actions
- **Escape sequence**: 1st exits Fit, 2nd exits machine view (documented in button aria-label and `Esc · restore` hint)
- **Close screen (×)**: still visible in surface-chrome, calls back()

## Integer scaling behaviour

At the reference viewport of 1169×745 with top-chrome=154px and nominal control height=146px, the available frame area is approximately 1169×445. For a 256×240 canvas (Game Boy, square pixels):

- 1× = 256×240 fits (height 240 ≤ 445)
- 2× = 512×480 does **not** fit (height 480 > 445)

So the display is **1× integer scaled at 256×240 CSS pixels** at this viewport, which is larger than the current 302px-tall frame window. To reach 2× (512×480) the available frame height must be at least 480px, requiring a viewport height of roughly 480+154+146 = 780px or reducing the control strip.

For non-square-pixel systems (NTSC NES displayed at 4:3, Atari at 4:3) the aspect mismatch exceeds 0.5% so `fitFramebufferInBox` correctly skips integer scaling and uses continuous aspect-preserving scale, with no false claim of integer accuracy.

## What is NOT tested here / browser acceptance pending

- Actual ResizeObserver firing and canvas pixel dimensions in a real browser
- Visual appearance, colour contrast, and touch target size on physical devices
- VoiceOver/NVDA/JAWS reading of `aria-pressed` and `aria-label` transitions
- Safari `dvh` unit support (100dvh fallback may require `100vh` in older WebKit)
- Animation/transition behaviour (none added; existing `prefers-reduced-motion` rule covers any future additions)
- The MutationObserver machine-change exit on a live room.js runtime

## Verification commands

```
# Pure numerical helper tests (no browser needed):
node --test vintage-workbench-ui/tests/test_game_fit.mjs

# If Node version < 18 (node:test unavailable):
node --experimental-vm-modules vintage-workbench-ui/tests/test_game_fit.mjs

# CSS lint (if stylelint is configured in the project):
npx stylelint fit-game.css

# Check no duplicate IDs introduced:
grep -r 'id="fitGameToggle"' vintage-workbench-ui/src/

# Verify the FIND strings match exactly once in the source:
grep -c 'fitActive=false,fitBackgroundInert' vintage-workbench-ui/src/room-surfaces.js
# expected: 1 after edit applied
```

## Browser smoke-test checklist (manual, not automated here)

1. Load page in flat-room mode (disable WebGL or use a build without scene)
2. Click "Nintendo NES" or any machine in the selector to confirm emulator visible
3. Click the machine panel — confirm "Fit game ⤢" button appears in the chrome bar
4. Click "Fit game ⤢" — panel should expand to full width, framebuffer centred, controls below
5. Confirm framebuffer pixel content is unchanged (same canvas element)
6. Confirm "Restore screen ⤡" button is present and focused
7. Press Tab — focus should cycle through: Restore screen → × (close) → Focus keyboard → transport buttons → framebuffer → back to Restore
8. Click "Restore screen ⤡" — layout reverts exactly
9. Enter Fit, then press Escape — should exit Fit but stay on machine
10. Press Escape again — should return to room view
11. Enter Fit, click "Edit code ↗" — should exit Fit and switch to editor
12. Enter Fit on Game Boy, click "Nintendo NES" in machine selector — should exit Fit
13. At 390px viewport width / 200% zoom — confirm no horizontal scroll, controls reachable
