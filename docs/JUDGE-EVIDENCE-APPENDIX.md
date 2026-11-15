# Judge evidence appendix

Details behind the [judge guide](../JUDGE-START-HERE.md). Private review checkpoint; not publicly released or submitted.

## Identity and access

- Current base: `42110aee4b5388ce187f7e5765db58cc9fcfe83a`, tree `dde8dc629f4b58c939d0bb20e9a051fb9a254f3a`.
- The GitHub repository is private.
- The preview requires Vercel login: https://second-life-private-preview-p73xmqcbv-ols-ols4.vercel.app/room.html
- The publisher verified changed hosted source identities. Exact-build hosted 3D and mobile UX is not established.
- No public release or submission was performed. The final demonstration video is deferred, not assessed here.

## Local server

1. From the repository root run `python3 vintage-workbench-ui/serve.py --port 8779`.
2. Open http://127.0.0.1:8779/room.html on the same computer.
3. Keep the complete source, vendor and licence tree.
4. Use **Full workspace** if the screen is cramped.
5. Save or export unsaved work before switching machines or resetting.

## Short prediction recipe (default drawing and world)

On a fresh page, choose Nintendo NES, open **Start here > Draw a game**, choose **Playable signal quest**, press **Test map**, and focus the playtest board. After four Right attempts, verify the route and inspect signal row 3, column 6 (cell 37). Its measured values are:

- Source token `$02` at line 292, character 27.
- ROM offset `$0255`, CPU ROM address `$8245`.
- RAM address `$0325` reads `$00` at frame 92.

Guess Signal `$02` differs. Guess Floor `$00` matches. ROM remains `$02`. Do not apply these addresses to changed drawings or templates. Four Right attempts leave two signals and no exit, so they are not a winning route. Nothing here adds a score or stored history.

## Complete 28-attempt winning recipe (Signal spark drawing and seed world)

1. Select Nintendo NES. Open **Start here > Draw a game** and set **What should your drawing become?** to **Playable signal quest**.
2. A fresh page starts with the Signal spark seed. When revisiting, save your drawing and world first. Then use **Start from a shape > Signal spark > Load seed (undoable)** and **Restore seed world**.
3. Set **Paint index** to 3 and paint row 1, column 1 of the 8×8 drawing. Keep the seed map. **Make source for** is a separate selector and is not needed.
4. Press **Test map** and focus the playtest board, not the editable map grid. Use arrow keys or the **Move up/down/left/right** buttons. Enter: Left 1 (blocked), Right 4, Down 7, Left 2, Down 1, Right 10, Up 1, Down 1, Right 1.
5. Choose **Verify route on NES**. Expect 28 matched attempts, 0 signals remaining and exit reached, with 29 native comparisons.

The Node test passed this recipe with production ca65/ld65 and JSNES: 27 moves, 1 blocked, all 3 signals collected, exit reached. A serialized and re-parsed challenge, freshly compiled and replayed, gave identical input, source, cartridge and frame hashes. This recipe passed again in the current scoped native rerun. The current browser winning recipe was not observed. Test: [test_judge_journey_native.mjs](../vintage-workbench-ui/tests/test_judge_journey_native.mjs). Historical log: [native-journey.log](kiro-judge-docs-20261115/native-journey.log). Current rerun: [20 native checks](kiro-judge-refresh-20261115/current-native-journeys.log).

## Challenge files and downloads

- **Save challenge** downloads title, map, drawing and route only, never proof.
- **Open challenge file (JSON, up to 16 KiB)** stages a visual and text preview. Choose **Cancel** and nothing is replaced.
- **Replace map, drawing and route** discards all old verification, even for an identical import. Map and sprite undo are separate, and the previous route is replaced. Run **Verify route on NES** again.
- A challenge file is not an editable source project or a native cartridge.
- Before leaving Foundry, download the NES cartridge, exact source and verification receipt from fresh proof. The receipt is unsigned and is not importable proof. Closing Foundry or editing inputs clears verification.

## Build & run versus Play

- **Build & run** builds the current editor source. Do not use it to launch the proof.
- **Play this verified NES cartridge** puts the exact verified bytes in the live game. It starts from RESET, not the route finale. It keeps replacement protections and leaves editor source unchanged. Use **View running screen** or **Room**, then **Focus keyboard**. NES arrows move one tile per press. Z restarts.

## Repair and trace

- Open **Try a repair challenge**, choose **New repair challenge** to preview a problem, then **Use this challenge map** to replace the map. Turn exactly one wall into Floor and find a route collecting all signals and reaching the exit. Multiple legal repairs can work. Completion requires a fresh matched winning NES replay, not mere reachability, prescribed keystrokes or an imported file. See the [repair record](KIRO-WORLD-REPAIR-20261115.md) and [its review](WORLD-REPAIR-PUBLICATION-REVIEW-20261115.md).
- **Follow a map cell** links a generated source token, a real linked ROM offset and observed native RAM. See the [trace record](KIRO-WORLD-CELL-TRACE-20261115.md).
- **Predict first** opens an exercise with no value selected. Choose a value; **Commit & check** captures that guess and runs a fresh trace. Matched or differed refers to that guess.

## Kiro: critique versus execution

- CLI 3.1.0 generated the initial `cell-prediction.mjs` in a bounded, tool-free prompt.
- The V3 subagent `second-life-prediction-reviewer` was invoked once. Its pending, in_progress and completed events are in [kiro-native-subagent-events.jsonl](kiro-cell-prediction-20261115/kiro-native-subagent-events.jsonl). It reviewed supplied source with no tools. This was source-only critique, not execution.
- Integration removed the initial-state question, labelled the map as starting context, focused Cancel while pending and restored focus conditionally.
- Independent tests found a negative-zero validation issue and partial-render cleanup. Integration fixed both.
- Kiro did not run tests or integrate code. Root `.kiro` files alone do not prove tool execution. See [the prediction record](KIRO-CELL-PREDICTION-20261115.md), [provenance](../KIRO-PROVENANCE.md) and [release readiness](../RELEASE-READINESS.md).

## Test identities

- The publisher independently ran 1,047 materialized Node test entries. The Room harness reported 157 internal cases, with no failures or skips. This is a materialized subset, not the full aggregate or hosted CI.
- The 114 new prediction tests are 64 pure-boundary, 43 DOM and seven real-native cases. An independent combined run passed 263 tests. Three production hashes matched the exact commit.
- Actual local Chrome: wrong and correct guesses checked. Answer output was absent before commitment, and changing a guess cleared prior output. Keyboard commit focused Cancel, and completion returned to Commit. Pending cancellation, Return to tracing and close/reopen worked. An unsaved Game Boy editor marker was preserved. Evidence: [browser-acceptance.json](kiro-cell-prediction-20261115/browser-acceptance.json), [browser-world-cell-trace.json](kiro-cell-prediction-20261115/browser-world-cell-trace.json), [publication review](PREDICTION-PUBLICATION-REVIEW-20261115.md).

## Limits and history

- Native checks used real ca65/ld65 and production JSNES, not physical NES hardware.
- Local Chrome on Simular worked in the flat workbench fallback while the 3D room was unavailable.
- These checks do not establish all routes or machines, physical-phone or screen-reader acceptance, physical-hardware behavior or learning effectiveness.
- Seven supported lanes are not seven complete emulators ([registry](../vintage-workbench-ui/MACHINE-REGISTRY.md)).
- Older guide text cited base `b6641421` and 428 tests plus six cases. Those figures belong to that commit.
- **Start here > Remix SNEK** only selects the licensed Library entry. **Open guided remix copy** or **Open editable copy** is a separate guarded action. **Explore Game Boy source** opens the native export/reimport lesson.
- This guide was drafted by a separate actual named Kiro writer, then corrected and checked against source. See [guide-refresh provenance](KIRO-JUDGE-REFRESH-20261115.md).
