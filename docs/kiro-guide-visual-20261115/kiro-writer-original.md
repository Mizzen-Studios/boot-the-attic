FILE: JUDGE-START-HERE.md
```markdown
# SECOND LIFE: see what your game really does

**Private review checkpoint · runtime [CURRENT_COMMIT]. Not publicly released or submitted.** The [protected preview]([CURRENT_PREVIEW]) needs approved access. Otherwise use the [local setup](docs/JUDGE-EVIDENCE-APPENDIX.md#local-server).

SECOND LIFE lets beginners and retro creators draw, compile and observe a small NES game in one browser workroom. You then compare your guess about memory with a real emulator run.

## Three steps

On a fresh page, choose **Nintendo NES**. Save existing work first.

1. **Make a visible change.** Open **Start here > Draw a game** and choose **Playable signal quest**. With **Paint index** set to 3, paint the top row of the 8x8 grid at columns 3 and 5 (counting from 1), beside the middle pixel. Press **Test map**, focus the playtest board and press Right four times. One signal is collected, two remain, and the exit is not reached.
2. **Predict, then check.** Press **Verify route on NES** and open **Follow a map cell**. Keep row 3, column 6 and choose **Predict first**. Select attempt 4, pick a value and press **Commit & check**. A fresh run supplies the actual working memory (RAM) to compare with your guess. Afterward, **Try a new cell** is optional. It picks another untraced cell and needs a new check.
3. **Keep and play.** Press **Save challenge**, then **Open challenge file** and review the preview. Choose **Replace map, drawing and route**, verify again, and **Play this verified NES cartridge** from reset. Files never carry proof.

<!-- DRAFT, remove before publishing:
- The native result of the two-pixel edit is still being verified. Keep this step only if the independent check confirms it.
- Insert the BEFORE image here only after a genuine app capture exists.
  Image: ![BEFORE_ALT] (BEFORE_IMAGE_URL)
  Alt text: "SECOND LIFE drawing grid with the edited player sprite beside the playtest map."
  Caption: "Before: your edited player and map in the app, before any check. [BEFORE_CAPTION_SOURCE]"
-->

Optional: **Try a repair challenge**. Turn one wall into floor and find a winning route. Several repairs can pass.

## What Kiro changed

Kiro wrote the next-cell helper from a written brief, without tools, tests or a browser. Integration accepted it byte for byte, then fixed a counter that let retries of one cell count as two cells, plus stale callback guards. Independent checks reported 83 new tests passing (346 combined). [Provenance](docs/KIRO-CELL-PREDICTION-20261115.md).

## Limits

The [evidence appendix](docs/JUDGE-EVIDENCE-APPENDIX.md) has the post-guess result and a separate 28-attempt winning recipe. Seven lanes are not seven complete emulators. Checks cover this program and route in a browser emulator, not physical hardware. Hosted 3D/mobile acceptance and learning effectiveness are not established.
```

FILE: START-HERE.md
```markdown
# SECOND LIFE: start here

**Private checkpoint · runtime [CURRENT_COMMIT]. Not publicly released or submitted.**

Draw or edit a small NES quest, predict a memory change, check it in a real emulator, then keep work you can reopen.

## Three steps

On a fresh page, choose **Nintendo NES**. Save existing work first.

1. **Make.** Open **Start here > Draw a game** and choose **Playable signal quest**. Paint two top-row pixels with index 3 (columns 3 and 5). Press **Test map**, then press Right four times on the focused board.
2. **Predict and check.** Press **Verify route on NES**, open **Follow a map cell**, choose **Predict first** and select attempt 4. Pick a value and press **Commit & check**. After the result, **Try a new cell** is optional.
3. **Keep and play.** Press **Save challenge**, reopen and review the file, and choose **Replace map, drawing and route**. Verify again, then **Play this verified NES cartridge**. Files never carry proof.

The [judge guide](JUDGE-START-HERE.md) has the exact details. You can also try the one-wall repair challenge, **Remix SNEK** or **Explore Game Boy source**.

[Access and local setup](docs/JUDGE-EVIDENCE-APPENDIX.md#local-server) · [Evidence and limits](docs/JUDGE-EVIDENCE-APPENDIX.md). No Kiro account is needed. Seven lanes are not seven complete emulators. Hosted 3D/mobile, hardware and learning-effectiveness results are not established.
```

FILE: README-OPENING.md
```markdown
<!-- BEGIN replacement README opening (replaces the old opening only) -->
# SECOND LIFE browser-local checkpoint

**Private review checkpoint. Not publicly released or submitted.** Base: [CURRENT_COMMIT]. Access is private.

<!-- Insert a BEFORE image here only if a genuine app capture is supplied. -->

SECOND LIFE helps beginners and retro creators connect a drawing, map or source to the program that really runs. Edit a small NES quest, predict one memory cell, compare your guess with a fresh emulator run, then save, reopen and play the verified cartridge. Start with the [judge guide](JUDGE-START-HERE.md), [Start here](START-HERE.md) or the [evidence appendix](docs/JUDGE-EVIDENCE-APPENDIX.md).

Seven lanes are not seven complete emulators. Hosted 3D/mobile, learning effectiveness and physical hardware are not established.
<!-- END replacement README opening -->

<!-- INSERT the next two lines immediately before the existing "## Earlier development checkpoints" heading. Do not edit the history below it. -->
<details>
<summary>Earlier development checkpoints (historical)</summary>

<!-- (existing history from "## Earlier development checkpoints" to EOF, byte-for-byte) -->

<!-- INSERT the next line once, at the very end of the file -->
</details>
```

FILE: AFTER-GUESS-APPENDIX.md
```markdown
<details>
<summary>After your guess: inspect the measured result</summary>

Open this only after you commit a guess.

**Scope.** These values come from independent checks on the **default** drawing and the default four-Right route. They used a fresh native RAM read in a browser emulator (local Chrome fallback), not a physical NES. They do not apply to the two-pixel edited drawing. That result is pending, and no source or frame hash is assigned to it.

| Cell checked | Source/ROM | Actual RAM | Outcome |
| --- | --- | --- | --- |
| Original cell 37 | `$02` | `$00` | Signal collected |
| Next cell 147 | not supplied | `$02` | Not a win |
| Next cell 174 | not supplied | `$03` | Not a win |

<!-- Insert the AFTER image here only after a genuine native capture is supplied.
  Alt text: "SECOND LIFE native emulator view after the verified route." [AFTER_ALT_SOURCE]
  Caption: "After: actual native result for the checked route. [AFTER_CAPTION_SOURCE]" -->

The values for the edited drawing will replace this note once independent edit evidence arrives. The separate 28-attempt winning recipe for Signal spark with row 1, column 1 ink 3 stays unchanged.

</details>
```

**Critique: details still unverified**
- The native result of the two-pixel edit (index 3, top row columns 3 and 5) is unverified. The brief says verification is in progress. The edit instructions are draft text.
- No screenshot exists. Both image slots are comments with placeholder captions and alt text. Neither document says anything was observed.
- The brief doesn't say whether 37, 147 and 174 are cell IDs or something else. It also gives no source/ROM values for 147 and 174, so I marked those "not supplied."
- The next-cell feature isn't published yet. The Kiro paragraph, the "Try a new cell" steps and the 83/346 test counts should go live only after publication. I also couldn't confirm that `docs/KIRO-CELL-PREDICTION-20261115.md` covers the next-cell work.
- I removed these claims from the original text because the brief contradicts them or doesn't support them:
  - the `$00`/`$02` byte reveal, which spoiled the answer;
  - "114 new tests";
  - the independent-review validation bug;
  - the old runtime hash and preview URL, replaced with `[CURRENT_COMMIT]` and `[CURRENT_PREVIEW]`.
- I counted words by eye: about 340 for the judge guide, 190 for Start, and 105 for the README opening. Check them with a word counter.
- I assumed the README markers go around the existing history unchanged. I haven't seen that text.