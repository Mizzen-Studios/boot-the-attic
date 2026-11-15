# SECOND LIFE: see what your game really does

**Private review checkpoint · current runtime 42110aee. Not publicly released or submitted.** [Open the protected preview](https://second-life-private-preview-p73xmqcbv-ols-ols4.vercel.app/room.html) with approved Vercel access, or follow the [local setup](docs/JUDGE-EVIDENCE-APPENDIX.md#local-server).

For curious beginners and retro creators, connecting a drawing or source file to a running program can be hard. SECOND LIFE puts making, compiling and observing in one browser workroom. Build a small original quest, predict how its memory changes, then inspect the real compiled program and emulator result.

## Try it in three steps

On a fresh page, choose **Nintendo NES** first. Save or export existing work before replacing it.

1. **Make and test.** Open **Start here > Draw a game**, choose **Playable signal quest**, and keep the default drawing and world. Press **Test map**, focus the playtest board and press Right four times. One signal is collected; two remain. This is a partial route, not a win.
2. **Predict and check.** Press **Verify route on NES**, then open **Follow a map cell**. Keep row 3, column 6, choose **Predict first**, select attempt 4 and a value, then **Commit & check**. The fresh replay reads working memory (RAM). The collected signal becomes floor `$00`; its source and fixed cartridge data (ROM) remain `$02`. Compare your guess with what actually ran.
3. **Keep and play.** **Save challenge**, then use **Open challenge file** and inspect its preview. Choose **Replace map, drawing and route**, verify again, then **Play this verified NES cartridge**. It starts from reset. The file saves your map, drawing and route, never verified proof.

Want a new problem? **Try a repair challenge** asks you to turn exactly one wall into floor and find a winning route. Multiple valid repairs can pass a fresh native check.

## What Kiro changed

Kiro authored the initial prediction helper. Its genuine named reviewer then spotted a trivial initial-state question and a focus gap. Integration removed that question and fixed Cancel/return focus; 114 new tests and actual local Chrome checks passed. Independent review caught a validation bug Kiro missed. Kiro reviewed source, not the browser, and did not run those tests. [Contribution and correction record](docs/KIRO-CELL-PREDICTION-20261115.md).

The [evidence appendix](docs/JUDGE-EVIDENCE-APPENDIX.md) has a complete winning recipe, exact identities and limits. Seven supported lanes are not seven complete emulators. Exact-build hosted 3D/mobile acceptance and learning effectiveness remain unestablished. Checks cover particular programs and routes, not all behavior or physical hardware. Runtime practice needs no Kiro account.
