# Boot the Attic: make it yours, then see what runs

**Private review checkpoint · runtime 3224ebd. Not publicly released or submitted.** [Protected preview](https://second-life-private-preview-i2eha2ert-ols-ols4.vercel.app/room.html) · [Local setup](docs/JUDGE-EVIDENCE-APPENDIX.md#local-server).

For beginners and retro creators, connecting a drawing to a running program can be hard. Boot the Attic puts drawing, compiling and observing a small game in one browser workroom.

## Quick local start

This direct lesson is in the current local source. The protected preview linked above is an older private build and lacks it. No public judge URL for this candidate. Run the [local setup](docs/JUDGE-EVIDENCE-APPENDIX.md#local-server), then:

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
