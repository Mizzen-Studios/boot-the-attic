# Start Here independent review

Reviewed the five production files listed in `reviewed-source-sha256.txt`, the shared room fixture and the new `tests/test_start_here_room.cjs` against the partial engineering worktree. No production defect was found. The reviewer changed only the new test file, not production code or the shared fixture.

## Final checks

- Start Here: **42/42 passed**, with no skipped or TODO cases.
- Surrounding controller/contract suites: **198/198 passed**, including those 42 Start Here cases. See `start-here-regression-final.log`.
- Existing room baseline: **157 deterministic integration cases passed**. See `start-here-room-baseline-final.log`.
- Reviewed source and test hashes were rechecked after these final runs. See `reviewed-source-hash-verification.log`.

Coverage includes opt-in startup and concise native controls; source, selection, machine, build evidence and live-runtime preservation; no automatic storage, build, proof or download; busy guards at render and action time; repeated/stale clicks; keyboard release, Escape and return focus; compact navigation and disabled-control focus; reciprocal support panels; preserving an edited map/sprite; delayed Library fetch/copy cancellation; dirty-source copy protection; and retaining the existing native lesson without collecting its evidence before explicit opt-in.

The native-details keyboard regression checks that an opened `DETAILS` element is not mistaken for a modal `DIALOG`. An in-memory mutation restoring the old fixture selector reproduced that exact mistake; production and fixture files were not altered for the probe.

## Blocked native-playback tests

All seven blocked cases are in **`tests/test_world_native_playback_room.cjs`**. Each failed before its assertions because this partial fixture lacks `src/ghost-byte-proof.mjs`, imported by `src/world-native-proof.mjs` (`ERR_MODULE_NOT_FOUND`). The original blocked attempt is retained in `start-here-native-playback-blocked-attempt.log`.

1. Line 22: exact verified bytes start existing NES transport, preserve unsaved source/art/storage, expose live identity.
2. Line 30: wrong target never switches, while normal Choose NES preserves unsaved Save/Discard/Cancel flow.
3. Line 35: replacement is explicit and denial leaves old imported bytes and live runtime untouched.
4. Line 39: proof invalidation, source edit, navigation, new runtime and signal abort during validation prevent all effects.
5. Line 45: single-flight lock rejects repeated play; malformed proof cannot stop or overwrite existing run.
6. Line 52: failed runtime start restores selected native and export identity without claiming success.
7. Line 57: abort during asynchronous native startup prevents successful late launch and restores selection.

Run `node --test tests/test_world_native_playback_room.cjs` in the complete reconstructed tree with its native dependencies. These import failures are not evidence of a production regression, and the seven tests are not claimed passed here.

## Scope limits

These checks execute actual application controllers with deterministic DOM, storage and runtime doubles, plus static contracts. They do not certify rendered-browser layout, browser-native keyboard behavior, accessibility devices, emulator/native replay, physical hardware or deployment. Full repository checks require the complete tree.

## Commands

```sh
node --test tests/test_start_here_room.cjs
node --test tests/test_start_here_room.cjs tests/test_library_embedded_room.cjs tests/test_room_dialog_contract_regressions.cjs tests/test_world_challenge_room.cjs tests/test_game_library_panel.mjs tests/test_game_library.mjs tests/test_game_library_bridge.mjs
node tests/test_room_ui.cjs
sha256sum -c reviewed-source-sha256.txt
```

Run the hash check from the engineering worktree root, using the review file's full path.
