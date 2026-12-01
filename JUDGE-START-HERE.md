# Boot the Attic: make it yours, then see what runs

**Private review checkpoint · runtime ea88ada. Not publicly released or submitted.** [Protected preview](https://boot-the-attic-github-preview-ols-ols4.vercel.app/room.html) · [Local setup](docs/JUDGE-EVIDENCE-APPENDIX.md#local-server).

Current baseline: commit `ea88adaafba52a50bec9a2b8f51fcbf8aae2e54c`, tree `88a5a9e4d7b139ed4236dff05068cf6d68cd0a30`, deployment `dpl_F8tZfZBpCqmDuod7NHh5LEkWL2wF` ready, 394 clean suites. Authentication covers all deployments. No public or judge access is claimed. `preview-build.json` was not checked for this commit. Details: [evidence appendix](docs/JUDGE-EVIDENCE-APPENDIX.md).

## Start with the manual comparison

This route exists in the live app today. Open **Full workspace**, then **Create/Foundry**, then **World**. Pick **DOS + Game Boy**, choose your prediction, then run.

This manual path remains available. The `?lesson=compare` deep link below is a local candidate only.

## Proposed next cut: the two-machine lab

Not deployed. The header and baseline above stay on `ea88ada` with Vercel authentication until a deployment is recorded.

The candidate opens the lab from the local deep link `/room.html?lesson=compare` (run the [local setup](docs/JUDGE-EVIDENCE-APPENDIX.md#local-server) first). The plain room shows no lab button, and the manual path above still works. The older `?lesson=trace` is unchanged. The link does not run anything.

**Historical evidence.** The Chrome observations below were recorded when the room still had a button labelled "Try the two-machine lab". That button has since been removed. They were not repeated after the removal. Afterward, independent local sandboxed Chrome with software WebGL checked the removal and the deep link:

- Returning from Full workspace > Create to the zoomed-out desk at 390×844 and 320×640 showed a normal, roughly 1:1 centre proportion.
- The cold desk matched at those sizes and at 844×390 and 1440×900. No lab button appeared in any of them.
- The `?lesson=compare` deep link ran the real emulator workers to 1 signal versus 2, with source unchanged, at 320×640 (reversed order) and desktop 1440 (normal order).

These were not hosted or physical-phone checks.

Observed in Chrome with software WebGL on that earlier candidate:

- Desktop 1440 with keyboard.
- 390 portrait, opened by direct query.
- 320 portrait, opened by touch tap.
- Two actual emulation workers started. Nothing autoran, and the editor source stayed unchanged.
- Result rows were visible and focused. No outside requests were made.
- The result was one signal versus two.

The 390 and 320 widths are emulated, not phones. No new hosted route, video, official score or full current exact gate is claimed.

**Origin of this change.** This was a Kiro-authored, scoped product and test iteration. The first candidate hid the button in a truly narrow 3D parent and changed the standard NES and Atari sample defaults globally. The 320 Chrome run and focused failed-side and tamper tests caught both problems. The fix scoped the DOS/Game Boy behavior to the explicit route and gave it a separate layout. A first test had failed because of a flaw in the simulation, and that was fixed in the simulation. The Chrome observations above are separate, later recorded proof. No hook execution is claimed.

## The beginner problem

A beginner changes a small game, then wonders whether the result belongs to the game or to the machine running it. On one machine a route collects a signal. On another, the same route seems to behave differently, and nothing says which difference matters.

Boot the Attic lets you record one route on a small map and replay it in two actual browser emulators. In local Chrome, at desktop 1440 and 390 portrait widths, the DOS and Game Boy pair each gave **1 signal** for the recorded move (`Right`) and **2 signals** for the changed move (`Up`). Position was not measured for this pair. These are emulator readings, not a physical Game Boy, PC or phone.

On the hosted baseline, signed-in Chrome verified the C64 capacitor lesson, the IBM floppy lesson and the display lessons. That was not an actual phone.

These docs add no new footage and claim no hook execution. No native Kiro hooks are configured or tested. The earlier sandbox measurements, from the prior `3224ebd` checkpoint, are in the [spec tasks](.kiro/specs/cross-machine-replay/tasks.md) and are historical.

## How a Kiro spec caught a wrong starting tile

Kiro wrote [`requirements.md`, `design.md`](.kiro/specs/cross-machine-replay/design.md) and [`tasks.md`](.kiro/specs/cross-machine-replay/tasks.md) before any product file. The spec fixed the sample world's start tile at **17**.

1. **Wrong default.** The first test run passed 33 of 39 tests. One failure showed that the initial `createWorld` default start was **33**, which violated the spec's 17. The test caught the product default, not the spec.
2. **Correction.** The final Kiro sample explicitly begins at **17** (`test_world_replay_sample`, lines 19 and 35), not 33. No assertion was weakened, removed or skipped. A second failure came from a test double: the fake `select` had no default value. It was fixed in the double.
3. **Tests.** The same five Node test files then passed 39/39. Fixture tests use the real world and playtest model. View tests use a fake DOM and a deterministic fake runner, so they are not WASM/CPU tests. The separate Chrome runs used real replay workers. They are not live-account or physical-device evidence. Historical Kiro receipts are unchanged.

Still open: physical phone, hosted interaction beyond the lessons named above, mobile/landscape WebGL QA, live-account acceptance and a full exact gate for the next-cut candidate. The 394 suites ran clean for the `ea88ada` baseline, so the older "unrelated room test suite" item no longer applies to that baseline. [Details](.kiro/specs/cross-machine-replay/tasks.md).

## Optional: NES memory trace (local)

This direct lesson is in the current local source. It was not verified in the protected preview. No public judge URL exists. Run the [local setup](docs/JUDGE-EVIDENCE-APPENDIX.md#local-server), then:

1. Open the local `room.html?lesson=trace`.
2. Click the lesson button yourself. Nothing starts automatically.
3. Choose your prediction, then select **Check prediction**. Pick it before you see any result.
4. Compare the unchanged cartridge ROM line with the NES working-memory before and after. Open **Details** for the five readings, with the first change marked in text.

The check runs locally in your browser.

**Game Boy video path.** To reproduce the Game Boy video, first open the modern editor from the Room menu if it is not already open, and pick **Game Boy**. Then use **Start here > Explore Game Boy source > Build & run original > Find START_X in source > 80 to 96 > rebuild > Follow this byte**. The result is the byte value actually measured in your run in the local emulator. It does not involve a physical Game Boy or board.

## Three steps

On a fresh page, select **Nintendo NES**, open the modern PC's workspace, and choose **Full workspace**. The flat fallback already shows the workspace. Save or export existing work before switching machines.

1. **Make a visible change.** Open **Start here > Draw a game** and choose **Playable signal quest**. Set **Paint index** to 3. In the 8×8 player drawing, paint the **3rd and 5th cells from the left in the top row**, leaving the middle cell unchanged. Keep the default map. Choose **Test map**, then tap **Move right** four times (or focus the board and press → four times). Check that you've collected **one signal**, with **two left**.
   - **Optional: Try another move.** Choose **NES**, keep **Attempt 4** and **row 3, column 6**, set **Try** to **Up**, then predict whether the signal is still collected before clicking **Compare runs**. Both runs stop after the selected attempt.
2. **Predict, then check.** **Verify route on NES**, open **Follow a map cell**, keep row 3, column 6 and choose **Predict first**. Select **attempt 4**, when the player collects the signal on that tile. Predict what the tile will contain *after* the pickup, then choose **Commit & check**. Compare your guess with the fresh emulator reading. Afterward, **Try a new cell** gives you another example and requires another check.
3. **Keep and play.** **Save challenge**, reopen it with **Open challenge file**, and inspect its preview. Choose **Replace map, drawing and route**, verify again, then **Play this verified NES cartridge**. Play starts from reset. Files never restore verified proof.

![Player drawing with two new top-row pixels, before checking memory](docs/kiro-guide-visual-20261115/browser-drawing.webp)

*Two added pixels in the actual local Chrome drawing grid. Editor, not emulator output. See the [post-guess result](docs/JUDGE-EVIDENCE-APPENDIX.md#after-your-first-guess) only after trying.*

Want a new problem? **Try a repair challenge** asks for one wall changed to floor and a winning route. Several repairs can pass.

## What Kiro changed

When you click **Try a new cell**, the app calls the selector written by Kiro's named builder. The [response and contribution record](docs/KIRO-CELL-TRANSFER-20261115.md) ties the generated module to that shipped action. Review rejected a separate counter proposal that could count one cell twice. Integration added current-result guards; 83 independent tests passed, including real NES checks. Kiro proposed source, not those test results.

Seven lanes are not seven complete emulators. Checks concern particular programs and routes, not physical hardware or proven learning. Hosted 3D/mobile acceptance remains open. [Evidence and limits](docs/JUDGE-EVIDENCE-APPENDIX.md).
