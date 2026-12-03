# Judge quickstart

[Open the workbench](https://boot-the-attic.vercel.app/room.html) · [Watch the 2-minute demo](https://youtu.be/Kr7mbQ8nSY8) · [Devpost entry](https://devpost.com/software/boot-the-attic)

**Kiroween 2026 · Frankenstein.** Boot the Attic stitches a modern IDE, seven vintage runtime environments and a teardown bench into one workspace. The browser runs the programs; the virtual boards explain what those programs run on.

## The first run: edit and play

1. Open the public room in Chrome. Select **IBM PC** on the shelf, then open **Full Workspace** on the modern PC.
2. Change the text of the welcome message in the open source file. Select **Build & Run** and look for your edited message on the vintage screen.
3. Focus the vintage screen and press **Shift+A**. The program responds to real keyboard input. [See the edit and keypress in the demo](https://youtu.be/Kr7mbQ8nSY8?t=11).

Want to go further? Select **Game Boy** and try a source breakpoint and **Step** ([0:43](https://youtu.be/Kr7mbQ8nSY8?t=43)). Exit Full Workspace, select the screwdriver pot, and hover or tap a chip for an explanation ([0:48](https://youtu.be/Kr7mbQ8nSY8?t=48)). The **Learning** panel follows the machine you choose on the shelf ([1:14](https://youtu.be/Kr7mbQ8nSY8?t=74)). These are browser emulators and 3D reconstructions, not physical devices. Optional GitHub and Kiro account workflows are not needed to judge the core app.

## Kiro evidence

- **Specs and steering:** [Root `.kiro` folder](.kiro), [replay requirements](.kiro/specs/cross-machine-replay/requirements.md), [task checks](.kiro/specs/cross-machine-replay/tasks.md), and [workspace steering](.kiro/steering/browser-local-workbench.md). A replay check caught that the sample started at tile **33**, not the **17** called for by the spec. Fixing the default and a separate test fixture took the focused suite from **33/39 to 39/39**. This is historical development evidence; it does not imply a Kiro hook ran.
- **Kiro CLI contributions:** [C64 memory inspection](../../commit/0b1912badba6), [Atari 800 disk and checkpoint work](../../commit/bacd94b3463), [DOS ISO and debugger restore](../../commit/a80cfca0810), and [Kiro conversation dock integration](../../commit/4efad616f934787020aef8ffc325d94dc3dc0427). Follow the commit evidence for the exact scope; the public demo shows a reviewed edit and a lesson hint via manual context handoffs ([1:28](https://youtu.be/Kr7mbQ8nSY8?t=88)).
- **Crew bonus:** [Proof Before Merge v0.4.0](https://github.com/OlsOls4/proof-before-merge/tree/judge-v0.4.0) uses a real GitHub Actions retry to show jobs that executed again, jobs whose prior results carried forward, and skipped jobs. The included replay can be inspected without a GitHub token. It does not run checks or approve merges.

The [exact hosted runtime](../../tree/4efad616f934787020aef8ffc325d94dc3dc0427) stays separate from this guide. [Third-party licences and source notices](https://boot-the-attic.vercel.app/licences.html).

<details>
<summary>Historical private review and its test evidence</summary>

The attic matters because you can edit one line of a small game and see the result run on the Game Boy in your browser, then inspect that Game Boy's virtual circuit board.

**Private review checkpoint · runtime 348e506. Not publicly released or submitted.** [Protected preview](https://second-life-private-preview-holkpo32b-ols-ols4.vercel.app/room.html)

Vercel sign in is required.

- App commit: `348e5069e920833fea637b09c109f6aef0619b91`, deployment `dpl_FU52C3H4KFqAqMtXMWW6MvaiGwhW` (from deployment metadata).
- This document's changes are not deployed. The preview contains the app commit above, not this text.
- No public access, judge access, video or submission is claimed.

## First run: move the Game Boy ghost

1. **Open the lesson.** Open the **Protected preview** above and sign in to Vercel when asked. On the shelf, choose **Game Boy** if it is not already selected. Open **Full workspace** from the modern PC. **Room controls**, then **Use the code screen**, is a reliable alternative to entering the modern PC. **Learning** opens by default. In the Learning dropdown, choose **2. Read the other coordinate** and open the example.
2. **Predict, then run the original.** In the lesson card, choose and confirm your prediction for what increasing `START_Y` does to the ghost. Then run the original build and note where the ghost appears.
3. **Edit.** Choose **Back to lesson** to get to Edit. Use **Jump to line** to find `START_Y` and change it from `72` to `88`.
4. **Run the change and compare.** Choose **Run changed lesson-ghost-height.asm**. If the dialog asks whether to replace the current Nintendo Game Boy run with this Foundry preview, choose **OK**. That stops the running game. It does not replace your source or saved projects. Then choose **Back to lesson** and use the **Rebuild slide** to see the measured before and after. The ghost should be 16 pixels lower.

The original and rebuilt values come from emulated sprite memory (OAM) in the browser emulator. They are not readings from physical Game Boy hardware.

**Optional epilogue: the virtual circuit board.** After viewing the result, exit **Full workspace**. Then open **Room controls** and choose **Explore hardware**. That is the keyboard and menu equivalent of clicking the screwdriver pot, and it shows the virtual Game Boy boards. Hover over a chip, or tap it on a touch screen, to inspect it.

**What is and is not checked.** One local desktop Chrome session (WebGL2, 1280x800, software rendering) ran exact preview app revision `348e506`. It went from a cold, clean room through **Full workspace**, then the original and changed Game Boy runs. The two native Game Boy builds had different binary hashes. OAM X stayed 80 and OAM Y changed from 72 to 88, which is screen Y 56 to 72. The session then used an actual canvas click on the **System** chip, with the edited source preserved. It saw no off-origin traffic and no page errors.

Separately, the earlier local Chrome flat fallback passed this ghost path at 1440x900, 390x844 and 320x844. There has been no hosted interaction test of this path and no physical Game Boy test. The hosted preview has not been interaction-tested by this guide for the room's circuit boards either. The local results belong to the app commit, not to a hosted run.

<details>
<summary>Optional: two-machine comparison (DOS and Game Boy)</summary>

If this preview serves the lesson route, you can try `https://second-life-private-preview-holkpo32b-ols-ols4.vercel.app/room.html?lesson=compare`. The hosted route has not been tested by this guide, so treat it as untested. If it does not open the lab, use the Game Boy ghost path above.

To reproduce the comparison locally, start the [local server](docs/JUDGE-EVIDENCE-APPENDIX.md#local-server), open `http://127.0.0.1:8779/room.html?lesson=compare`, choose your prediction, then run the recorded Right move and the alternate Up move yourself. Expect 1 signal left on each machine for Right and 2 for Up. Details: [local comparison check](docs/JUDGE-EVIDENCE-APPENDIX.md#local-comparison-check-348e506).

The lab opens only the lesson. Nothing runs by itself. Choose your prediction, then run the comparison yourself.

The comparison records one route on a small map and replays it in two actual browser emulators. Its hosted desktop readings are from an earlier checkpoint (see Historical below) and were not repeated on the newest app commit. These are emulator readings, not physical hardware.

</details>

## Evidence for the newest app commit

Exact revision `348e5069e920833fea637b09c109f6aef0619b91`:

- 235 focused Node checks passed.
- 14 Python checks passed.
- Local Chrome at 1440x900, 390x844, 320x844 and 390x520.
- A fresh clean full regression of this exact revision passed all 415 configured suites and the complete inventory.
- One local desktop Chrome WebGL2 session (1280x800, software rendering) on this exact revision: cold clean room, **Full workspace**, original and changed Game Boy runs (OAM X 80, OAM Y 72 to 88, distinct hashes), then an actual canvas click on the **System** chip with the edited source preserved. No off-origin traffic or page errors.

These are local results. They are not a hosted test of the newest URL, not a physical phone or device test, and not hosted 3D or mobile acceptance. `preview-build.json` was not inspected. Local setup: [local server](docs/JUDGE-EVIDENCE-APPENDIX.md#local-server).

## The beginner problem

A beginner changes one number in a small game and cannot tell whether the screen really changed because of that number. Boot the Attic lets you predict the effect, make the one-line edit, rebuild, and compare your prediction with a value read back from the emulated Game Boy.

## Optional: NES memory trace (local)

This lesson was not interaction-tested on any hosted preview listed here. Run the [local setup](docs/JUDGE-EVIDENCE-APPENDIX.md#local-server), then:

1. Open the local `room.html?lesson=trace`.
2. Click the lesson button yourself. Nothing starts automatically.
3. Choose your prediction, then select **Check prediction**. Pick it before you see any result.
4. Compare the unchanged cartridge ROM line with the NES working memory before and after. Open **Details** for the five readings, with the first change marked in text.

The check runs locally in your browser.

## Optional: three steps (NES)

On a fresh page, select **Nintendo NES**, open the modern PC's workspace, and choose **Full workspace**. The flat fallback already shows the workspace. Save or export existing work before switching machines.

1. **Make a visible change.** Open **Learning**, choose the lesson picker, select the **Draw a game** project lesson, then **Open Create drawing** and choose **Playable signal quest**. Set **Paint index** to 3. In the 8×8 player drawing, paint the **3rd and 5th cells from the left in the top row**, leaving the middle cell unchanged. Keep the default map. Choose **Test map**, then tap **Move right** four times (or focus the board and press → four times). Check that you've collected **one signal**, with **two left**.
   - **Optional: Try another move.** Choose **NES**, keep **Attempt 4** and **row 3, column 6**, set **Try** to **Up**, then predict whether the signal is still collected before clicking **Compare runs**. Both runs stop after the selected attempt.
2. **Predict, then check.** **Verify route on NES**, open **Follow a map cell**, keep row 3, column 6 and choose **Predict first**. Select **attempt 4**, when the player collects the signal on that tile. Predict what the tile will contain *after* the pickup, then choose **Commit & check**. Compare your guess with the fresh emulator reading. Afterward, **Try a new cell** gives you another example and requires another check.
3. **Keep and play.** **Save challenge**, reopen it with **Open challenge file**, and inspect its preview. Choose **Replace map, drawing and route**, verify again, then **Play this verified NES cartridge**. Play starts from reset. Files never restore verified proof.

![Player drawing with two new top-row pixels, before checking memory](docs/kiro-guide-visual-20261115/browser-drawing.webp)

*Two added pixels in the actual local Chrome drawing grid. Editor, not emulator output. See the [post-guess result](docs/JUDGE-EVIDENCE-APPENDIX.md#after-your-first-guess) only after trying.*

Want a new problem? **Try a repair challenge** asks for one wall changed to floor and a winning route. Several repairs can pass.

## A test failure and its fix (no hook execution)

Kiro wrote [`requirements.md`](.kiro/specs/cross-machine-replay/requirements.md), [`design.md`](.kiro/specs/cross-machine-replay/design.md) and [`tasks.md`](.kiro/specs/cross-machine-replay/tasks.md) before any product file. The spec fixed the sample start tile at **17**. The first test run passed 33 of 39, so 6 checks failed. They had at least two causes. One was a product error: the `createWorld` default start was **33**, not the spec's 17. The sample now explicitly starts at **17** (`test_world_replay_sample`, lines 19 and 35). Another was a test-fixture issue: a fake `select` double had no default, and it was fixed in the double. The same five Node test files then passed 39/39 with no assertion weakened or skipped. This note does not assign all six failures to either cause. No hook execution is claimed, and no native Kiro hooks are configured or tested. Details are in the [spec tasks](.kiro/specs/cross-machine-replay/tasks.md).

Fixture tests use the real world and playtest model. View tests use a fake DOM and a deterministic fake runner, so they are not WASM/CPU tests. Chrome runs with real workers are separate from live-account or physical-device evidence.

## What Kiro changed

When you click **Try a new cell**, the app calls the selector written by Kiro's named builder. The [response and contribution record](docs/KIRO-CELL-TRANSFER-20261115.md) ties the generated module to that shipped action. Review rejected a separate counter proposal that could count one cell twice. Integration added current-result guards; 83 independent tests passed, including real NES checks. Kiro proposed source, not those test results.

- **Current Learning panel.** Commit `7178b803b517126bdc20be268b13dcdddb586187` records Kiro implementing the shelf-driven picker, carousel, compact layout and migrated tests. Commit `348e5069e920833fea637b09c109f6aef0619b91` is the Kiro-authored dock follow-up. Example: Kiro anchored the Help drawer to the pane at 500–599px to fix a clipped Close button. Dot independently verified Help Close by tap at 390x520 in local Chrome and handled the build and deploy checks. The [project constraints](.kiro/steering/browser-local-workbench.md) are configuration, not proof that any hook ran.

## Still open

Hosted 3D/mobile acceptance remains open. That covers physical phone, hosted 3D and mobile/landscape WebGL QA, hosted interaction testing of the newest URL, live-account acceptance and any public release. Signed-out access is not available. Seven lanes are not seven complete emulators. Checks concern particular programs and routes, not physical hardware or proven learning. [Evidence and limits](docs/JUDGE-EVIDENCE-APPENDIX.md).

## Historical (superseded)

Everything in this section describes earlier checkpoints. It does not describe the newest app commit `348e5069e920833fea637b09c109f6aef0619b91`, and none of it is proof for that commit.

### Earlier checkpoint: runtime 4f468cf

- Alias (historical, not the current entry point): [boot-the-attic-github-preview-ols-ols4.vercel.app/room.html](https://boot-the-attic-github-preview-ols-ols4.vercel.app/room.html). Its earlier lab link was [`?lesson=compare`](https://boot-the-attic-github-preview-ols-ols4.vercel.app/room.html?lesson=compare) (preview login required).
- Runtime deployment: commit `4f468cf705acfd64d300f5379def354422aa2280`, tree `e09de96df40eb81bb8ce842800df8138c323b583`, deployment `dpl_8BnQUdhKuCsUrJJY2UdB6VFMxYHv`. Private. The exact 394 offline configured suites passed for that commit.
- Those documents were staged separately from the runtime, so the commit that held that text was not the deployed runtime.
- Hosted desktop proof for 4f468cf (separate from the local 320 runs below): a signed-in desktop Chrome stable session opened that direct route on that alias. Nothing ran automatically, and an explicit **Recorded run** is described below. Signed-out access was not available.
- Not claimed then or now: hosted 3D or mobile acceptance, a physical phone, a new demo, public judge access or submission.
- Earlier fallback (manual): open that alias's room, then **Full workspace > Create > World > Try the sample**. Pick **DOS + Game Boy**, choose your prediction and run.

### Historical measured values (4f468cf)

**Hosted desktop (signed in), 4f468cf.** In desktop Chrome stable, signed in to Vercel, on that alias at the same direct route, the sample did not autorun. After an explicit **Recorded run**, DOS and Game Boy each displayed 1 signal for Right and 2 for Up. Game Boy showed row 3, column 4 for Right and row 3, column 3 for Up. DOS displayed counts only. These hosted readings were not repeated on the newest app commit; the local re-measurement is in the [appendix](docs/JUDGE-EVIDENCE-APPENDIX.md#local-comparison-check-348e506).

**Local (not hosted), 4f468cf.** Local Chrome with real emulation workers, at desktop 1440 and at 320 with touch emulation (not a phone), recorded:

| Machine | Recorded move **Right** | Alternate move **Up** |
| --- | --- | --- |
| DOS and Game Boy | one signal remaining | two signals remaining |
| Game Boy position | 35 (row 3, column 4) | 34 (row 3, column 3) |

DOS shows signal counts only, so no DOS position exists. The editor workspace stayed unchanged. These are emulator readings, not physical hardware.

### Other earlier checkpoints

Earlier checkpoints, including runtime `ea88ada` and its observations of a since-removed "Try the two-machine lab" button, are kept in the [appendix](docs/JUDGE-EVIDENCE-APPENDIX.md#historical-evidence-superseded-checkpoints). They do not describe the current runtime.

</details>
