# Boot the Attic: make it yours, then see what runs

**Private review checkpoint · runtime 4f468cf. Not publicly released or submitted.** [Protected preview](https://boot-the-attic-github-preview-ols-ols4.vercel.app/room.html)

Deployed runtime `4f468cf705acfd64d300f5379def354422aa2280`. [Open the two-machine lab (preview login required)](https://boot-the-attic-github-preview-ols-ols4.vercel.app/room.html?lesson=compare) · [Local setup](docs/JUDGE-EVIDENCE-APPENDIX.md#local-server).

## Start here: the two-machine lab

1. Open the direct link above. It needs only the Vercel preview authentication. No other account is needed, and no public or judge access is claimed.
2. The link opens the lab. It does not run anything by itself. The plain room has no lab button, and there is no restored room button.
3. Choose your prediction, then run the comparison yourself.

**Fallback (manual).** If the link does not open the lab, open the [room](https://boot-the-attic-github-preview-ols-ols4.vercel.app/room.html), then **Full workspace > Create > World > Try the sample**. Pick **DOS + Game Boy**, choose your prediction and run.

### Identity of what this guide describes

- Runtime deployment: commit `4f468cf705acfd64d300f5379def354422aa2280`, tree `e09de96df40eb81bb8ce842800df8138c323b583`, deployment `dpl_8BnQUdhKuCsUrJJY2UdB6VFMxYHv`. Private. The exact 394 offline configured suites passed.
- These documents are staged separately. The commit that holds this text is not the deployed runtime, so do not read either identity as the other.
- Hosted desktop proof (separate from the local 320 runs below): a signed-in desktop Chrome stable session opened this same direct route on the stable alias. Nothing ran automatically, and an explicit **Recorded run** is described below. Signed-out access is not available.
- Not claimed: hosted 3D or mobile acceptance, a physical phone, a new demo, public judge access or submission. `preview-build.json` was not inspected.

### What was measured

**Hosted desktop (signed in).** In desktop Chrome stable, signed in to Vercel, on the stable alias at the same direct route, the sample did not autorun. After an explicit **Recorded run**, DOS and Game Boy each displayed 1 signal for Right and 2 for Up. Game Boy showed row 3, column 4 for Right and row 3, column 3 for Up. DOS displayed counts only. Hosted 3D/mobile acceptance remains open. The hosted desktop check is separate from the local runs below.

**Local (not hosted).** Local Chrome with real emulation workers, at desktop 1440 and at 320 with touch emulation (not a phone), recorded:

| Machine | Recorded move **Right** | Alternate move **Up** |
| --- | --- | --- |
| DOS and Game Boy | one signal remaining | two signals remaining |
| Game Boy position | 35 (row 3, column 4) | 34 (row 3, column 3) |

DOS shows signal counts only, so no DOS position exists. The editor workspace stayed unchanged. These are emulator readings, not physical hardware.

### A test failure and its fix (no hook execution)

Kiro wrote [`requirements.md`](.kiro/specs/cross-machine-replay/requirements.md), [`design.md`](.kiro/specs/cross-machine-replay/design.md) and [`tasks.md`](.kiro/specs/cross-machine-replay/tasks.md) before any product file. The spec fixed the sample start tile at **17**. The first test run passed 33 of 39, so 6 checks failed. They had at least two causes. One was a product error: the `createWorld` default start was **33**, not the spec's 17. The sample now explicitly starts at **17** (`test_world_replay_sample`, lines 19 and 35). Another was a test-fixture issue: a fake `select` double had no default, and it was fixed in the double. The same five Node test files then passed 39/39 with no assertion weakened or skipped. This note does not assign all six failures to either cause. No hook execution is claimed, and no native Kiro hooks are configured or tested. Details are in the [spec tasks](.kiro/specs/cross-machine-replay/tasks.md).

Fixture tests use the real world and playtest model. View tests use a fake DOM and a deterministic fake runner, so they are not WASM/CPU tests. The Chrome runs above used real workers and are separate from live-account or physical-device evidence.

## The beginner problem

A beginner changes a small game, then wonders whether the result belongs to the game or to the machine running it. Boot the Attic records one route on a small map and replays it in two actual browser emulators, so you can compare the readings after you predict them.

## Optional: NES memory trace (local)

This lesson was not interaction-tested on the hosted preview. Run the [local setup](docs/JUDGE-EVIDENCE-APPENDIX.md#local-server), then:

1. Open the local `room.html?lesson=trace`.
2. Click the lesson button yourself. Nothing starts automatically.
3. Choose your prediction, then select **Check prediction**. Pick it before you see any result.
4. Compare the unchanged cartridge ROM line with the NES working memory before and after. Open **Details** for the five readings, with the first change marked in text.

The check runs locally in your browser.

**Game Boy video path.** Open the modern editor from the Room menu if it is not already open, and pick **Game Boy**. Then use **Learning > lesson picker > Explore Game Boy source > Build & run original > Find START_X in source > 80 to 96 > rebuild > Follow this byte**. The result is the byte value measured in your run in the local emulator, not a physical Game Boy. The path is Learning lesson picker → named project → explicit next action. Working-copy path, verified in local desktop and phone-size Chrome; not included on the separate portable lesson private preview.

## Three steps (NES)

On a fresh page, select **Nintendo NES**, open the modern PC's workspace, and choose **Full workspace**. The flat fallback already shows the workspace. Save or export existing work before switching machines.

1. **Make a visible change.** Open **Learning**, choose the lesson picker, select the **Draw a game** project lesson, then **Open Create drawing** and choose **Playable signal quest**. Set **Paint index** to 3. In the 8×8 player drawing, paint the **3rd and 5th cells from the left in the top row**, leaving the middle cell unchanged. Keep the default map. Choose **Test map**, then tap **Move right** four times (or focus the board and press → four times). Check that you've collected **one signal**, with **two left**.
   - **Optional: Try another move.** Choose **NES**, keep **Attempt 4** and **row 3, column 6**, set **Try** to **Up**, then predict whether the signal is still collected before clicking **Compare runs**. Both runs stop after the selected attempt.
2. **Predict, then check.** **Verify route on NES**, open **Follow a map cell**, keep row 3, column 6 and choose **Predict first**. Select **attempt 4**, when the player collects the signal on that tile. Predict what the tile will contain *after* the pickup, then choose **Commit & check**. Compare your guess with the fresh emulator reading. Afterward, **Try a new cell** gives you another example and requires another check.
3. **Keep and play.** **Save challenge**, reopen it with **Open challenge file**, and inspect its preview. Choose **Replace map, drawing and route**, verify again, then **Play this verified NES cartridge**. Play starts from reset. Files never restore verified proof.

![Player drawing with two new top-row pixels, before checking memory](docs/kiro-guide-visual-20261115/browser-drawing.webp)

*Two added pixels in the actual local Chrome drawing grid. Editor, not emulator output. See the [post-guess result](docs/JUDGE-EVIDENCE-APPENDIX.md#after-your-first-guess) only after trying.*

Want a new problem? **Try a repair challenge** asks for one wall changed to floor and a winning route. Several repairs can pass.

## What Kiro changed

When you click **Try a new cell**, the app calls the selector written by Kiro's named builder. The [response and contribution record](docs/KIRO-CELL-TRANSFER-20261115.md) ties the generated module to that shipped action. Review rejected a separate counter proposal that could count one cell twice. Integration added current-result guards; 83 independent tests passed, including real NES checks. Kiro proposed source, not those test results.

## Still open

Physical phone, hosted 3D and mobile/landscape WebGL QA, live-account acceptance and any public release. Hosted 3D/mobile acceptance remains open, although we separately verified the signed-in hosted desktop sample described above. Signed-out access is not available. Seven lanes are not seven complete emulators. Checks concern particular programs and routes, not physical hardware or proven learning. [Evidence and limits](docs/JUDGE-EVIDENCE-APPENDIX.md).

## Historical (superseded)

Earlier checkpoints, including runtime `ea88ada` and its observations of a since-removed "Try the two-machine lab" button, are kept in the [appendix](docs/JUDGE-EVIDENCE-APPENDIX.md#historical-evidence-superseded-checkpoints). They do not describe the current runtime.
