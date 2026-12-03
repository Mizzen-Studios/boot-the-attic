# Boot the Attic: start here

> **Historical private-preview notes.** For the submitted release, start with the [public judge guide](JUDGE-START-HERE.md). No sign-in is needed for the [public workbench](https://boot-the-attic.vercel.app/room.html).

**Private review checkpoint · runtime 348e506. Not publicly released or submitted.** [Protected preview](https://second-life-private-preview-holkpo32b-ols-ols4.vercel.app/room.html)

Newest private preview app commit `348e5069e920833fea637b09c109f6aef0619b91` (deployment `dpl_FU52C3H4KFqAqMtXMWW6MvaiGwhW` from deployment metadata, private, Vercel sign in required). These docs are staged separately; their text is not deployed and their commit is not the runtime. No public access, judge access, video or submission is claimed.

**First click path:** open the protected preview and sign in to Vercel, choose **Game Boy** on the shelf, open **Full workspace** on a modern PC, then use **Learning**, which opens by default. The two-machine lab route `?lesson=compare` on the hosted newest URL is untested. A local Chrome check of that route on `348e506` is in the [appendix](docs/JUDGE-EVIDENCE-APPENDIX.md#local-comparison-check-348e506). If the hosted route does not open the lab, use the Game Boy path. Nothing runs automatically.

**Evidence for `348e506`:** 235 focused Node checks and 14 Python checks passed, and local Chrome ran at four viewports (1440x900, 390x844, 320x844 and 390x520). The prior revision `dcdf742` passed 415 configured suites, which is earlier baseline evidence and not a result for `348e506`. No hosted interaction was asserted on the newest URL. `preview-build.json` was not inspected. Signed-out access is not available.

**Historical measurements for `4f468cf` (older alias, not the newest URL).** For the earlier runtime `4f468cf` (deployment `dpl_8BnQUdhKuCsUrJJY2UdB6VFMxYHv`, 394 offline configured suites), a signed-in desktop Chrome stable session on its older alias opened the direct lab route. Nothing autoran, and after an explicit Recorded run DOS and Game Boy each displayed 1 signal for Right and 2 for Up, with Game Boy at row 3, column 4 and row 3, column 3. DOS shows counts only. Separately, local Chrome with real workers, at desktop 1440 and 320 with touch emulation, measured Game Boy position 35 (row 3, column 4) versus 34 (row 3, column 3), with the workspace unchanged. These `4f468cf` readings are historical and were not repeated on the hosted newest URL. The local re-measurement on `348e506` is in the [appendix](docs/JUDGE-EVIDENCE-APPENDIX.md#local-comparison-check-348e506), and the 394 suites are not a result for it. No physical phone, hosted 3D/mobile acceptance, new demo or submission is claimed. Earlier `ea88ada` observations are also historical; see the [judge guide](JUDGE-START-HERE.md) and [appendix](docs/JUDGE-EVIDENCE-APPENDIX.md#historical-evidence-superseded-checkpoints).

**Test failure and fix (no hook execution):** the first run of the replay spec's tests passed 33 of 39, so 6 checks failed, from more than one cause. The `createWorld` start tile defaulted to 33, not the spec's 17 (a product error), and a fake `select` fixture needed a fix. Both were fixed and 39/39 then passed with no assertion weakened. See the [requirements](.kiro/specs/cross-machine-replay/requirements.md), [design](.kiro/specs/cross-machine-replay/design.md) and [spec tasks](.kiro/specs/cross-machine-replay/tasks.md).

Make a small NES quest your own, predict a memory change, check a real emulator, then keep work you can reopen.

## Three steps

On a fresh page, select **Nintendo NES** and open the modern PC's workspace, which opens on **Learning** by default. Save or export existing work before switching machines.

1. **Make.** Open **Learning**, choose the lesson picker, select the **Draw a game** project lesson, then **Open Create drawing** and choose **Playable signal quest**. Set **Paint index** to 3 and paint the 8×8 drawing's **3rd and 5th cells from the left in the top row**. Keep the default map. Choose **Test map**, then tap **Move right** four times. Check for **one signal collected, two left**.
2. **Predict and check.** **Verify route on NES**, open **Follow a map cell**, keep row 3, column 6 and choose **Predict first**. Select **attempt 4**, predict what the tile contains after the pickup, then **Commit & check**. Afterward, **Try a new cell** is optional.
3. **Keep and play.** **Save challenge**, reopen and review it, explicitly **Replace map, drawing and route**, then verify again and **Play this verified NES cartridge**. Imported files never restore proof.

The [judge guide](JUDGE-START-HERE.md) shows the drawing edit. The same Learning lesson picker lists **Project lessons**: **Draw a game**, **Remix SNEK** and **Explore Game Boy source**. They are a separate track from the native challenges, so they add no goals, completions or generic verification. There is no Start here tab. The path is Learning lesson picker → named project → explicit next action. Working-copy path, verified in local desktop and phone-size Chrome; not included on the separate portable lesson private preview.

[Access and evidence](docs/JUDGE-EVIDENCE-APPENDIX.md). Runtime needs no Kiro account. Seven lanes are not seven complete emulators. Hosted 3D/mobile acceptance remains open. Hardware and learning-effectiveness results are not established.
