# Judge evidence appendix

Details behind the [judge guide](../JUDGE-START-HERE.md). Private review checkpoint; not publicly released or submitted.

## Identity and access

Current live private baseline:

- Deployed browser source: `ea88adaafba52a50bec9a2b8f51fcbf8aae2e54c`, tree `88a5a9e4d7b139ed4236dff05068cf6d68cd0a30`.
- The GitHub repository is private.
- The stable preview requires Vercel login (authentication covers all deployments). Neither public nor judge access is claimed. The preview requires Vercel login: https://boot-the-attic-github-preview-ols-ols4.vercel.app/room.html
- Deployment `dpl_F8tZfZBpCqmDuod7NHh5LEkWL2wF` was reported ready. `preview-build.json` was not checked for `ea88ada`, so this appendix does not confirm deployed-file identity or hosted-file hashes.
- 394 suites ran clean for this baseline.
- Local Chrome ran the DOS and Game Boy replay pair at desktop 1440 and 390 portrait widths. Each emulator gave 1 signal on the recorded Right move and 2 on the changed Up move. Position was not measured for this pair. These are emulator readings, not physical hardware.
- On the hosted baseline, signed-in Chrome verified the C64 capacitor lesson, the IBM floppy lesson and the display lessons. This was not an actual phone, and real-phone acceptance remains pending.
- The [live manual comparison](../JUDGE-START-HERE.md#start-with-the-manual-comparison) is the entry route. The proposed `?lesson=compare` shortcut is a local candidate, described below, and is not part of this deployed baseline.
- No public release, footage, submission or usage figures exist. The final demonstration video is deferred, not assessed here.

## Proposed next cut: local compare candidate (not deployed)

Separate from the `ea88ada` baseline above. No deployment of this candidate is recorded.

- Entry: the local deep link `/room.html?lesson=compare` opens the lab. The plain room has no lab button; an earlier candidate's "Try the two-machine lab" button was removed. The live manual path and the older `?lesson=trace` are unchanged.
- Browser (historical, recorded with the since-removed button and not repeated after its removal): Chrome with software WebGL at desktop 1440 with keyboard, 390 portrait by direct query and 320 portrait by touch tap. The 390 and 320 widths are emulated, not phones.
- After the removal (independent local sandboxed Chrome, software WebGL): returning from Full workspace > Create to the zoomed-out desk gave a normal, roughly 1:1 centre proportion at 390×844 and 320×640. The cold desk matched at those sizes plus 844×390 and 1440×900, with no lab button in any. The `?lesson=compare` deep link ran real emulator workers to 1 signal versus 2, with source unchanged, at 320×640 (reversed order) and desktop 1440 (normal order). Not hosted, not a physical phone.
- Observed (earlier button version): two actual emulation workers, no autorun, unchanged editor source, visible and focused result rows, no outside requests, and one signal versus two.
- Not claimed: a new hosted route, video, official score, or the full current exact gate.
- Origin: a Kiro-authored, scoped product and test iteration. The first candidate hid the button in a truly narrow 3D parent and globally changed standard NES and Atari sample defaults. The 320 Chrome run and focused failed-side and tamper tests caught both. The fix scoped DOS/Game Boy to the explicit route with a separate layout. An earlier test failure came from the simulation and was fixed there. It is distinct from the later recorded Chrome proof. No hook execution is claimed.
- The "unrelated room test suite still open" wording applied before the 394-suite `ea88ada` baseline ran clean. It is not a statement about the new candidate, whose full gate is still pending. Historical receipts are unchanged.

## Historical evidence (prior checkpoint 3224ebd, superseded)

Recorded before the `ea88ada` baseline. None of it describes the current deployment.

- Prior deployed browser source: `3224ebde3806dfc9511d8704be2319c21e502294`, tree `0e3aeffa3d8456c07c7c67c6afb7adfe2bffc442`, at the prior private preview https://second-life-private-preview-i2eha2ert-ols-ols4.vercel.app/room.html (login required).
- For that prior deployment Vercel reported READY, and its deployed `preview-build.json` identified the exact source revision, tree and preview environment. This confirmed that deployment's identity only, not full deployed-file hash or hosted interaction acceptance.
- The previous exact runtime `48d2d4e` passed 282 configured suites. Local Firefox with software WebGL verified selected 3D keys and buttons, D-pad rocker direction, joystick recentering and action-key feedback in the room and focused views. [Input evidence](CONSOLE-ROOM-INPUT-20261121.md).
- A separate production adapter/worker/WASM regression verified exact writable ATR bytes and frame continuity through Atari warm reset. [Special controls evidence](CONSOLE-SPECIAL-CONTROLS-20261121.md).
- At the prior `c6b152a` checkpoint, 789 registered control centers hit the canvas across seven systems at three viewport sizes, and representative native presses and joystick drags reached all seven systems. That older grid did not contain the two new actions. [Previous console evidence](CONSOLE-KEYBOARD-20261120.md).
- Local Chrome ran the complete NES walkthrough in the 3D workroom with **Full workspace**, and separately in desktop and portrait-sized fallback views. [Current browser and Kiro evidence](KIRO-PLAYTEST-PROGRESS-20261121.md).
- No public release or submission was performed for these older checkpoints either.

## Local server

1. From the repository root run `python3 vintage-workbench-ui/serve.py --port 8779`.
2. Open http://127.0.0.1:8779/room.html on the same computer.
3. Keep the complete source, vendor and licence tree.
4. Use **Full workspace** if the screen is cramped.
5. Save or export unsaved work before switching machines or resetting.

## After your first guess

<details>
<summary>Reveal the measured result and native artwork</summary>

The current short guide edits the default Signal spark drawing before testing: set Paint index 3 and paint row 1, columns 3 and 5. Leave column 4 unchanged. On the default map, four Right attempts collect one signal and leave two, with no victory. This is separate from the winning recipe below.

For this edited drawing, a fresh real NES replay measured cell 37 (row 3, column 6) as floor `$00` at attempt 4, frame 92. Its generated source token and cartridge remain signal `$02`. The source token is at line 292, character 27; ROM file offset `$0255`, CPU ROM address `$8245`; RAM address `$0325`. A guess is compared with that observed RAM, not with the fixed cartridge byte.

![Actual local app feedback after committing a guess, with separate generated-source explanation](kiro-guide-visual-20261115/browser-feedback.webp)

*After commitment: actual local Chrome feedback and source explanation. This cropped app capture is not a hosted or 3D acceptance image.*

![Actual native NES frame after four Right attempts with the edited player](kiro-guide-visual-20261115/edited-after-four-right.png)

*The edited player at its new position, with two signals still remaining. This is an unaltered 256×240 frame from the independent Node-hosted NES emulator, not an app screenshot or physical-console photograph.*

Independent fresh compilation of the original and edited drawings changed exactly two native screen pixels, both at reset and after this route. At frame 92, zero-based coordinates (106, 88) and (108, 88) changed from background to ink 3; the white center and every other framebuffer pixel stayed unchanged. All game-state checkpoints stayed identical. The actual Chrome replay matched the independent input, source, cartridge and final-frame hashes. An unrelated unsaved Game Boy editor marker stayed unchanged.

Edited source SHA-256: `e2fa76aa3a6558cd0d862479c34004b0a4eaefa5b68837a5f537a754f4f25aad`. Cartridge: `0ec11e97010b4d6327bcc9d19ca863572e8fe4901e9615387b3351ec87791fb0`. Final raw RGBA: `ef37bd5d84367022626decb9b7817592d8ee1e789bb743e532fc7388fbea8820`.

[Exact measurements and controls](kiro-guide-visual-20261115/CREATIVE-EDIT-REVIEW.md) · [Actual browser record](kiro-guide-visual-20261115/browser-acceptance.json). These identities belong to this exact edited drawing and route, not every drawing or template. No score or learning outcome follows from a matching guess.

</details>

## Complete 28-attempt winning recipe (Signal spark drawing and seed world)

1. Select Nintendo NES. Open **Start here > Draw a game** and set **What should your drawing become?** to **Playable signal quest**.
2. A fresh page starts with the Signal spark seed. When revisiting, save your drawing and world first. Then use **Start from a shape > Signal spark > Load seed (undoable)** and **Restore seed world**.
3. Set **Paint index** to 3 and paint row 1, column 1 of the 8×8 drawing. Keep the seed map. **Make source for** is a separate selector and is not needed.
4. Press **Test map** and focus the playtest board, not the editable map grid. Use arrow keys or the **Move up/down/left/right** buttons. Enter: Left 1 (blocked), Right 4, Down 7, Left 2, Down 1, Right 10, Up 1, Down 1, Right 1.
5. Choose **Verify route on NES**. Expect 28 matched attempts, 0 signals remaining and exit reached, with 29 native comparisons.

The Node test passed this recipe with production ca65/ld65 and JSNES: 27 moves, 1 blocked, all 3 signals collected, exit reached. A serialized and re-parsed challenge, freshly compiled and replayed, gave identical input, source, cartridge and frame hashes. This recipe passed again in the current scoped native rerun. The current browser winning recipe was not observed. Test: [test_judge_journey_native.mjs](../vintage-workbench-ui/tests/test_judge_journey_native.mjs). From the repository root, rerun with `node --test vintage-workbench-ui/tests/test_judge_journey_native.mjs`. Both fresh builds must match the [pinned seed-run identities](../vintage-workbench-ui/tests/fixtures/judge-winning-replay.json) for the input, source, cartridge and native frame. These are not the hashes for the four-attempt exercise above. Historical log: [native-journey.log](kiro-judge-docs-20261115/native-journey.log). Current rerun: [20 native checks](kiro-judge-refresh-20261115/current-native-journeys.log).

## Challenge files and downloads

- **Save challenge** downloads title, map, drawing and route only, never proof.
- **Open challenge file (JSON, up to 16 KiB)** stages a visual and text preview. Choose **Cancel** and nothing is replaced.
- **Replace map, drawing and route** discards all old verification, even for an identical import. Map and sprite undo are separate, and the previous route is replaced. Run **Verify route on NES** again.
- A challenge file is not an editable source project or a native cartridge.
- Before leaving Foundry, download the NES cartridge, exact source and verification receipt from fresh proof. The receipt is unsigned and is not importable proof. Closing Foundry or editing inputs clears verification.

## Build & run versus Play

- **Build & run** builds the current editor source. Do not use it to launch the proof.
- **Play this verified NES cartridge** puts the exact verified bytes in the live game. It starts from RESET, not the route finale. It keeps replacement protections and leaves editor source unchanged. Use **View running screen** or **Room**. If keys do not reach the console, use **Focus keyboard**. The separate Firefox Build & run path captured NES keys without this extra step. NES arrows move one tile per press. Z restarts.

## Repair and trace

- Open **Try a repair challenge**, choose **New repair challenge** to preview a problem, then **Use this challenge map** to replace the map. Turn exactly one wall into Floor and find a route collecting all signals and reaching the exit. Multiple legal repairs can work. Completion requires a fresh matched winning NES replay, not mere reachability, prescribed keystrokes or an imported file. See the [repair record](KIRO-WORLD-REPAIR-20261115.md) and [its review](WORLD-REPAIR-PUBLICATION-REVIEW-20261115.md).
- **Follow a map cell** links a generated source token, a real linked ROM offset and observed native RAM. See the [trace record](KIRO-WORLD-CELL-TRACE-20261115.md).
- **Predict first** opens an exercise with no value selected. Choose a value; **Commit & check** captures that guess and runs a fresh trace. Matched or differed refers to that guess. **Try a new cell** then clears the answer and selects another untraced cell in this open panel. The editor model only chooses the question; a fresh explicit check reads native RAM. Closing resets this practice history. This is guided practice, not demonstrated learning transfer. [Next-cell record](KIRO-CELL-TRANSFER-20261115.md).

## Kiro: critique versus execution

- CLI 3.1.0 generated the initial `cell-prediction.mjs` in a bounded, tool-free prompt.
- The V3 subagent `second-life-prediction-reviewer` was invoked once. Its pending, in_progress and completed events are in [kiro-native-subagent-events.jsonl](kiro-cell-prediction-20261115/kiro-native-subagent-events.jsonl). It reviewed supplied source with no tools. This was source-only critique, not execution.
- Integration removed the initial-state question, labelled the map as starting context, focused Cancel while pending and restored focus conditionally.
- Independent tests found a negative-zero validation issue and partial-render cleanup. Integration fixed both.
- Kiro did not run tests or integrate code. Root `.kiro` files alone do not prove tool execution. See [the prediction record](KIRO-CELL-PREDICTION-20261115.md), [provenance](../KIRO-PROVENANCE.md) and [release readiness](../RELEASE-READINESS.md).

## Test identities

- The next-cell candidate passed 1,130 materialized Node test entries across 62 files, including 83 new tests; the Room harness also reported 157 internal cases. These are overlapping counts, not additive totals. This is a materialized subset, not full repository or hosted CI. [Recorded run](kiro-cell-transfer-20261115/final-materialized-regression.log).
- The earlier prediction feature had 114 new tests: 64 pure-boundary, 43 DOM and seven real-native cases. An independent combined run passed 263 tests. Three production hashes matched the exact commit.
- Actual local Chrome: wrong and correct guesses checked. Answer output was absent before commitment, and changing a guess cleared prior output. Keyboard commit focused Cancel, and completion returned to Commit. Pending cancellation, Return to tracing and close/reopen worked. An unsaved Game Boy editor marker was preserved. Evidence: [browser-acceptance.json](kiro-cell-prediction-20261115/browser-acceptance.json), [browser-world-cell-trace.json](kiro-cell-prediction-20261115/browser-world-cell-trace.json), [publication review](PREDICTION-PUBLICATION-REVIEW-20261115.md).

## Limits and history

- Native checks used real ca65/ld65 and production JSNES, not physical NES hardware.
- Local Chrome on Simular worked in the flat workbench fallback while the 3D room was unavailable.
- These checks do not establish all routes or machines, physical-phone or screen-reader acceptance, physical-hardware behavior or learning effectiveness.
- Seven supported lanes are not seven complete emulators ([registry](../vintage-workbench-ui/MACHINE-REGISTRY.md)).
- Older guide text cited base `b6641421` and 428 tests plus six cases. Those figures belong to that commit.
- **Start here > Remix SNEK** only selects the licensed Library entry. **Open guided remix copy** or **Open editable copy** is a separate guarded action. **Explore Game Boy source** opens the native export/reimport lesson.
- The earlier refresh used a real named Kiro writer; this visual refinement used another source-only named writer, then independent native and actual local Chrome checks. Kiro did not run those checks. See [earlier provenance](KIRO-JUDGE-REFRESH-20261115.md) and [this refinement](KIRO-GUIDE-VISUAL-20261115.md).

[Private council scorecard and release gates](KIROWEEN-COUNCIL-20261121.md).

## NES replay explorer (historical, runtime 45b7dcc)

The [replay explorer report](KIRO-NES-REPLAY-EXPLORER-20261122.md) records two named Kiro contributions and the local touch walkthrough. The private preview accepted runtime `45b7dcc`; all 517 deployment files returned by Vercel matched their expected hashes, including the three changed runtime files and build marker. The list omits 271 entries and not every file was independently returned. An anonymous request still redirects to Vercel sign-in. This is deployment and protection evidence, not hosted interaction testing.

## Hosted seven-machine replay (historical, runtime 4e0225a)

On protected runtime `4e0225a`, the recorded fourth Right collected a signal, leaving two. Changing only that move to Up left three. All seven machines returned the contrasting results using one build per machine. DOS measured its VGA signal counter; the other six inspected emulator RAM. These checks used the flat browser workbench, not the 3D room or physical hardware. Cancelling an extra DOS comparison preserved the recorded route.
