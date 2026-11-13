# Editor map playtest: independent browser review

Reviewed 2026-11-13, approximately 10:00–10:07 UTC. Native CUA browser opened `http://127.0.0.1:8781/room.html`, served by the normal native terminal from the integration checkout. No product source was edited by the reviewer.

## Passed in the real browser

- Create → Playable signal quest → Test map starts at row 3, column 2 and focuses the keyboard-controlled playtest region.
- Four Right presses collect the first signal. Up twice reports the boundary wall and does not increment the count for the blocked move.
- Restart restores position, all three signals, and zero moves. The Move right button works. End test restores the Test map button and focuses it.
- Default-map locked-exit path: Down ×8, Right ×13 reports the locked exit at row 11, column 14 with all three signals remaining and 20 successful moves.
- Continue Up, Down, Left ×10, Up, Up ×7, Right ×2, Down ×8, Right ×9: the three signals are collected, exit is reached, and the UI reports completion after 59 successful moves. All four movement buttons are then disabled.
- Close Game Foundry restores focus to Create. Reopening shows the test ended, not a stale running or won board.
- Switching to Moving sprite demo ends the test; switching back requires a fresh Test map action.
- Editing row 3, column 3 from floor to wall ends the test with a clear map-changed message. Undo restores the exact full set of authoring-grid accessible labels.
- Source-editor text remained byte-identical throughout these operations.
- The visible section clearly says “Editor simulation only” and distinguishes it from Build & run of a native game.

## Scope limits

This was a manual native-browser pass on the default Game Boy-target world. It did not run the standalone browser script, import the deterministic fixture, inspect persistent storage, test all seven targets, or verify real device/emulator gameplay. Native source tests and native-engine comparisons are separately owned by the implementation team.

The browser blocks DevTools by organization policy. No attempt was made to bypass that block. Normal UI and supported read-only DOM observations were used.

## File identity observed immediately after the run

- `src/world-playtest-view.mjs`: `74cc692f93ca6e24ba8b02bff6efbe1f83f938cf58233c847ebefdc117fb11b3`
- `src/world-playtest.mjs`: `2adb199e4558023f8cb0af081dc8f3e5161dcd4f205f371b10dab9b82079a219`
- `src/room.html`: `1fbdda51ac0060ca6cb71da8ea582fcc3ea715abd9d51c67d8ec294e6efdf318` (Library refinement was still in progress, so this is not the final publication identity.)
