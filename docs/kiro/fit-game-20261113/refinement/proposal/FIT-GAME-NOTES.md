# Fit Game — Implementation Notes

## What was changed
- `game-fit-layout.mjs`: pure helper, `fitGameFrame` (integer-scale + precise aspect), `elementContentBox`.
- `room-surfaces.js`: added Fit mode closure state, `enterFit`/`exitFit`, `fitBtn`, `syncFitButton`; `fitFramebuffer` delegates to `fitGameFrame` when active; `refresh` checks machine identity against entry value; `back`/`focus`/`setFullWindow` exit Fit before transitions; Escape handler: first uncaptured Escape exits Fit, then fullWindow, then back.
- `fit-game.css`: append-only rules under `body.fit-game-active`; 44px chrome strip, flex frame window, bounded control deck, compact viewport media query.
- No changes to room.js, HTML, ROM, build, storage, 3D, or existing editor full-window code.

## Needed browser checks
- Confirm `dvh`/`dvw` support at target browser versions (Safari 15.4+, Chrome 108+).
- Verify 390×378 at 200% CSS zoom: controls deck scroll, Restore/Edit/Pause/Stop reachable.
- Verify Atari 2600 and Atari 800 declared 4:3 aspect displays correctly (not integer-scaled to native).
- Confirm repeated enter/exit, Fit→Edit, Close, target change do not leave stale `fit-game-active` class.
- Confirm editor full-window (`setFullWindow`) still works after Fit was entered and exited.

## Run tests
```
node --experimental-vm-modules vintage-workbench-ui/tests/test_game_fit.mjs
```
