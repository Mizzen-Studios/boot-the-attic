# SECOND LIFE: make it yours, then see what runs

**Private review checkpoint · runtime 1e658edd. Not publicly released or submitted.** [Protected preview](https://second-life-private-preview-g5trao5ht-ols-ols4.vercel.app/room.html) · [Local setup](docs/JUDGE-EVIDENCE-APPENDIX.md#local-server).

For beginners and retro creators, connecting a drawing to a running program can be hard. SECOND LIFE puts drawing, compiling and observing a small game in one browser workroom.

## Three steps

On a fresh page, choose **Nintendo NES**. Save or export existing work first.

1. **Make a visible change.** Open **Start here > Draw a game** and choose **Playable signal quest**. Set **Paint index** to 3. In the 8×8 player drawing, paint the top row's third and fifth cells; leave the fourth alone. Keep the default map. Press **Test map**, focus its board and press Right four times. One signal is collected, two remain: not a win.
2. **Predict, then check.** **Verify route on NES**, open **Follow a map cell**, keep row 3, column 6 and choose **Predict first**. Select attempt 4, choose a value, then **Commit & check**. Compare your guess with the fresh emulator reading. Afterward, **Try a new cell** gives you another example and requires another check.
3. **Keep and play.** **Save challenge**, reopen it with **Open challenge file**, and inspect its preview. Choose **Replace map, drawing and route**, verify again, then **Play this verified NES cartridge**. Play starts from reset. Files never restore verified proof.

![Player drawing with two new top-row pixels, before checking memory](docs/kiro-guide-visual-20261115/browser-drawing.webp)

*Two added pixels in the actual local Chrome drawing grid. Editor, not emulator output. See the [post-guess result](docs/JUDGE-EVIDENCE-APPENDIX.md#after-your-first-guess) only after trying.*

Want a new problem? **Try a repair challenge** asks for one wall changed to floor and a winning route. Several repairs can pass.

## What Kiro changed

Kiro's named builder wrote the next-cell selector. Review rejected its misleading counter: retrying one cell could claim two. Integration added current-result guards; 83 independent tests passed, including real NES checks. Kiro proposed source, not those test results. [Contribution record](docs/KIRO-CELL-TRANSFER-20261115.md).

Seven lanes are not seven complete emulators. Checks concern particular programs and routes, not physical hardware or proven learning. Hosted 3D/mobile acceptance remains open. [Evidence and limits](docs/JUDGE-EVIDENCE-APPENDIX.md).
