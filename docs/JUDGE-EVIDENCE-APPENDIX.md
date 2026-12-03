# Judge evidence appendix

> **Historical private-preview notes.** For the submitted release, start with the [public judge guide](../JUDGE-START-HERE.md). No sign-in is needed for the [public workbench](https://boot-the-attic.vercel.app/room.html).

Details behind the [judge guide](../JUDGE-START-HERE.md).

**Private review checkpoint · runtime 348e506. Not publicly released or submitted.** [Protected preview](https://second-life-private-preview-holkpo32b-ols-ols4.vercel.app/room.html)

The two-machine lab route `?lesson=compare` on the hosted newest preview has not been tested. It was tested locally on `348e506`; see [Local comparison check](#local-comparison-check-348e506). Earlier direct lab links on older aliases are in the historical sections below and do not describe the newest preview.

## Identity and access

Current private runtime:

- Deployed browser source: `348e5069e920833fea637b09c109f6aef0619b91`, deployment `dpl_FU52C3H4KFqAqMtXMWW6MvaiGwhW` (from deployment metadata). Private.
- Exact new app evidence, local only: 235 focused Node tests and 14 Python focused tests passed, and local Chrome ran at four viewports (1440x900, 390x844, 320x844 and 390x520).
- Baseline `dcdf742` passed 415 configured suites. That is earlier baseline evidence, not a result for `348e506`.
- No hosted interaction assertion was made on the newest URL. The earlier 394-suite run, the `4f468cf` measurements and the signed-in stable-alias results below are historical and are not assigned to this URL.
- The documentation commit is staged separately from this runtime. Its SHA is not the deployed runtime identity, and the two must not be conflated.
- The GitHub repository is private. Neither public nor judge access is claimed, and signed-out access is not available.
- The preview requires Vercel login: https://second-life-private-preview-holkpo32b-ols-ols4.vercel.app/room.html
- `preview-build.json` was not inspected, so this appendix does not confirm deployed-file hashes.
- No public release, video, submission, live-account acceptance or usage figures exist or are claimed. No new demonstration was made.

## Entry route

- Primary: open the newest preview, sign in to Vercel, choose **Game Boy** on the shelf, open **Full workspace** on a modern PC, then use **Learning**, which opens by default. Nothing runs automatically.
- Optional, untested on the hosted URL: `?lesson=compare` on the newest preview. A local check of that route is in [Local comparison check](#local-comparison-check-348e506). If the hosted route does not open the lab, use the Game Boy path.

## Newest app local evidence (not hosted)

- 235 focused Node tests and 14 Python focused tests passed for `348e506`.
- Local Chrome ran at 1440x900, 390x844, 320x844 and 390x520.
- These are local results. They are not a hosted test of the newest URL, not a physical phone or device test, and not hosted 3D or mobile acceptance. Hosted 3D/mobile acceptance remains open.

## Local comparison check (348e506)

Exact revision `348e5069e920833fea637b09c109f6aef0619b91`, local Chrome only (no Firefox), opening the direct route `/room.html?lesson=compare` in the flat WebGL fallback at 1440x900, 390x844 and 320x640, with real DOS and Game Boy workers:

- The recorded **Right** move left 1 signal on each machine. The alternate **Up** move left 2 on each.
- The verdict and both machine rows were visible.
- The workspace source was unchanged.
- No requests went off-origin.

This supplements the earlier local dock tests. It is not a hosted interaction test of the newest URL, not a physical phone or device test, and not hosted 3D or mobile acceptance.

## Historical hosted desktop measurements (4f468cf, signed in, older stable alias)

For the earlier runtime `4f468cf` (tree `e09de96df40eb81bb8ce842800df8138c323b583`, deployment `dpl_8BnQUdhKuCsUrJJY2UdB6VFMxYHv`, 394 offline configured suites), signed-in desktop Chrome stable opened the direct lab route on the older stable alias (https://boot-the-attic-github-preview-ols-ols4.vercel.app/room.html). The sample did not autorun. After an explicit **Recorded run**:

- DOS and Game Boy each displayed 1 signal for **Right** and 2 for **Up**.
- Game Boy displayed row 3, column 4 for Right and row 3, column 3 for Up.
- DOS displayed counts only. No DOS position exists.
- Not claimed: hosted 3D or mobile acceptance, physical phone, signed-out access. Hosted 3D/mobile acceptance remains open. These signed-in hosted readings were not repeated on the newest URL. A local re-measurement on `348e506` is in [Local comparison check](#local-comparison-check-348e506).

## Historical local measurements (4f468cf, not hosted)

Local Chrome with real emulation workers, at desktop 1440 and at 320 with touch emulation, for runtime `4f468cf`. The 320 runs are local only, not hosted and not a physical phone.

- Recorded **Right**: one signal remaining. Alternate **Up**: two signals remaining.
- Game Boy measured positions: 35 (row 3, column 4) for Right versus 34 (row 3, column 3) for Up.
- DOS shows signal counts only. No DOS position was measured.
- The workspace stayed unchanged.
- Not claimed: physical phone, hosted 3D/mobile acceptance, new demo, public judge access, submission.

## Test failure and fix (no hook execution)

A Kiro spec ([requirements](../.kiro/specs/cross-machine-replay/requirements.md), [design](../.kiro/specs/cross-machine-replay/design.md)) fixed the sample start tile at 17. The first run passed 33 of 39 tests, so 6 checks failed, from more than one cause. One was a product error: the `createWorld` default start was 33. Another was a fake `select` double issue. The product default and the double were each fixed, and the five Node test files then passed 39/39 with no assertion weakened. This record does not assign all six failures to one cause. See the [spec tasks](../.kiro/specs/cross-machine-replay/tasks.md). No hook execution is claimed.

## Historical evidence (superseded checkpoints)

None of the following describes the current runtime.

### Checkpoint ea88ada

- Source `ea88adaafba52a50bec9a2b8f51fcbf8aae2e54c`, tree `88a5a9e4d7b139ed4236dff05068cf6d68cd0a30`, deployment `dpl_F8tZfZBpCqmDuod7NHh5LEkWL2wF` reported ready, 394 clean suites. `preview-build.json` was not checked for it.
- Local Chrome ran the DOS and Game Boy pair at desktop 1440 and 390 portrait. Each gave 1 signal on the recorded Right move and 2 on the changed Up move, with position not measured then. Those readings preceded the position measurements above.
- On that hosted baseline, signed-in Chrome verified the C64 capacitor lesson, the IBM floppy lesson and the display lessons. This was not an actual phone.
- At that time `?lesson=compare` was described as a local candidate. That description is superseded.
- Earlier candidate Chrome runs (software WebGL, desktop 1440 keyboard, 390 direct query, 320 touch tap) used a room button labelled "Try the two-machine lab". The button was later removed. Afterward, local sandboxed Chrome checked the removal (no lab button on the cold desk at 390×844, 320×640, 844×390 and 1440×900; normal centre proportion after returning from Full workspace > Create at 390×844 and 320×640) and ran the deep link to 1 versus 2 signals. All were local, not hosted or physical.
- Origin of that iteration: a Kiro-authored, scoped product and test iteration. The first candidate hid the button in a narrow 3D parent and globally changed NES and Atari sample defaults. A 320 Chrome run and focused failed-side and tamper tests caught both. The fix scoped DOS/Game Boy to the explicit route. The "unrelated room test suite still open" wording predates the clean 394-suite runs.

### Checkpoint 3224ebd

Recorded before `ea88ada`.

- Prior deployed browser source: `3224ebde3806dfc9511d8704be2319c21e502294`, tree `0e3aeffa3d8456c07c7c67c6afb7adfe2bffc442`, at the prior private preview https://second-life-private-preview-i2eha2ert-ols-ols4.vercel.app/room.html (login required).
- For that prior deployment Vercel reported READY, and its deployed `preview-build.json` identified the exact source revision, tree and preview environment. This confirmed that deployment's identity only, not full deployed-file hash or hosted interaction acceptance.
- The previous exact runtime `48d2d4e` passed 282 configured suites. Local Firefox with software WebGL verified selected 3D keys and buttons, D-pad rocker direction, joystick recentering and action-key feedback in the room and focused views. [Input evidence](CONSOLE-ROOM-INPUT-20261121.md).
- A separate production adapter/worker/WASM regression verified exact writable ATR bytes and frame continuity through Atari warm reset. [Special controls evidence](CONSOLE-SPECIAL-CONTROLS-20261121.md).
- At the prior `c6b152a` checkpoint, 789 registered control centers hit the canvas across seven systems at three viewport sizes, and representative native presses and joystick drags reached all seven systems. That older grid did not contain the two new actions. [Previous console evidence](CONSOLE-KEYBOARD-20261120.md).
- Local Chrome ran the complete NES walkthrough in the 3D workroom with **Full workspace**, and separately in desktop and portrait-sized fallback views. [Current browser and Kiro evidence](KIRO-PLAYTEST-PROGRESS-20261121.md).
- No public release or submission was performed for these older checkpoints either.

## Local server

Optional. The current route above is hosted; local setup is for the NES trace and offline reproduction.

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

1. Select Nintendo NES. Open **Learning**, choose the lesson picker, select the **Draw a game** project lesson and press **Open Create drawing**. Set **What should your drawing become?** to **Playable signal quest**.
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
- In the Learning lesson picker, the **Remix SNEK** project lesson only opens Library at its guided SNEK entry, whose **Open Library guided copy** button selects the licensed entry. **Open guided remix copy** or **Open editable copy** is a separate guarded action. **Explore Game Boy source** is a project lesson that shows the native export/reimport lesson inline. These project lessons are a separate track from the native challenges and add no goals, completions or generic verification. Working-copy path, verified in local desktop and phone-size Chrome; not included on the separate portable lesson private preview.
- The earlier refresh used a real named Kiro writer; this visual refinement used another source-only named writer, then independent native and actual local Chrome checks. Kiro did not run those checks. See [earlier provenance](KIRO-JUDGE-REFRESH-20261115.md) and [this refinement](KIRO-GUIDE-VISUAL-20261115.md).

[Private council scorecard and release gates](KIROWEEN-COUNCIL-20261121.md).

## NES replay explorer (historical, runtime 45b7dcc)

The [replay explorer report](KIRO-NES-REPLAY-EXPLORER-20261122.md) records two named Kiro contributions and the local touch walkthrough. The private preview accepted runtime `45b7dcc`; all 517 deployment files returned by Vercel matched their expected hashes, including the three changed runtime files and build marker. The list omits 271 entries and not every file was independently returned. An anonymous request still redirects to Vercel sign-in. This is deployment and protection evidence, not hosted interaction testing.

## Hosted seven-machine replay (historical, runtime 4e0225a)

On protected runtime `4e0225a`, the recorded fourth Right collected a signal, leaving two. Changing only that move to Up left three. All seven machines returned the contrasting results using one build per machine. DOS measured its VGA signal counter; the other six inspected emulator RAM. These checks used the flat browser workbench, not the 3D room or physical hardware. Cancelling an extra DOS comparison preserved the recorded route.
