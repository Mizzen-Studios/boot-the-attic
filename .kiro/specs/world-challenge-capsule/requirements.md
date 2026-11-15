# World Foundry challenge capsule

This requirement record was assembled during reviewed implementation on 15 November 2026. Kiro generated the original two capsule modules in a bounded development session; this file is an engineering record, not evidence that a Kiro spec workflow ran.

## Learner outcome
A learner can keep an original map, player drawing and exact recorded route, reopen it later, and independently verify the restored route against the real NES program without replacing their editor source or live game.

## Acceptance requirements
1. Export a title, 192-tile playable map, visible 64-pixel indexed drawing and 1–256 recorded direction attempts, including blocked moves.
2. Import bounded UTF-8 JSON with an exact versioned schema. Reject unknown/proof/code fields, invalid maps/pixels/routes, controls, oversized files and post-victory directions.
3. Opening a file stages a review without mutation. Explicit replacement names the map, drawing and route. Cancel changes nothing.
4. Preserve source, live runtime and separate map/drawing undo histories. Do not imply route undo exists. Check that all restored state matches the validated capsule before reporting success.
5. Discard pending/staged files after relevant edits, route changes, close, mode change or busy state. Late successes and failures cannot revive stale intent.
6. Import never authenticates a native result. Replacement invalidates any old proof, including identical-state replacement. Native compilation/replay requires a fresh explicit Verify action.
7. Label simulation, native replay, unsigned records and physical-hardware limitations honestly. Do not upload data or persist automatically.
8. Verify browser file export/reopen/reload and production Worker replay, plus adversarial data/controller tests and real native locked-exit/collection/victory routes.
