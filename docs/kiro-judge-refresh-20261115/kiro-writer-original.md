FILE: JUDGE-START-HERE.md
```markdown
# SECOND LIFE: check what your drawing really becomes on a NES

**Private review checkpoint. Not publicly released or submitted.** Current base: `42110aee`. The GitHub repository is private, and the hosted preview needs a Vercel login. Access and local-server steps are in the [evidence appendix](docs/JUDGE-EVIDENCE-APPENDIX.md).

**Audience:** curious beginners and retro creators.
**Problem:** it is hard to connect a drawing, map or assembly source to the program and machine state that actually run.
**Outcome:** you make a small NES quest, guess what the cartridge holds, check the guess against a real compiled run, and keep work you can reopen and play.

SECOND LIFE is a browser-local workroom. It compiles native programs, shows real emulator output and keeps editable work. Its seven supported lanes are not seven complete emulators ([machine registry](vintage-workbench-ui/MACHINE-REGISTRY.md)).

## Three-step journey

Choose Nintendo NES first. This avoids a machine-switch interruption later.

1. **Make.** Open the room. Choose **Start here > Draw a game** and set the drawing to **Playable signal quest**. Keep the default drawing and world. In the playtest board, press Right four times. This route is incomplete: two signals remain and the exit is not reached. It is not a win.
2. **Predict, then check actual state.** Choose **Verify route on NES**. Then use **Follow a map cell** on the signal at row 3, column 6, attempt 4. Guess first, then choose **Commit & check**. A fresh trace shows the generated source value and cartridge ROM value (`$02`) beside the value in the running machine's RAM (`$00`). ROM is the cartridge's fixed data. RAM is its working memory while it runs. Guessing Signal `$02` differs. Guessing Floor `$00` matches. The editor simulation is not native evidence.
3. **Own it.** Choose **Save challenge**, reopen the file, and choose **Replace map, drawing and route**. The file never carries proof, so run **Verify route on NES** again. Then explicitly choose the play button for the verified cartridge. It starts from reset.

Optional: a generated one-wall repair challenge accepts any legal repair that passes a fresh native route ([record](docs/KIRO-WORLD-REPAIR-20261115.md)).

## One concrete Kiro result

Kiro CLI 3.1.0 first generated the cell-prediction module in a tool-free prompt. A separate named subagent, `second-life-prediction-reviewer`, was invoked once to critique the supplied source. It had no tools and did not run anything. It found that the initial-state question was trivial and that focus handling had a gap. Integration removed that question and fixed focus. Independent tests caught a negative-zero validation bug that the reviewer missed, and that was fixed too. Kiro did not run the tests or integrate the code. See the [prediction record](docs/KIRO-CELL-PREDICTION-20261115.md).

## Limits

- Only this recorded route was checked, on a real compiler and emulator. Other routes, machines and physical hardware were not checked.
- Hosted 3D and mobile use of the exact build is not established. No learner study or learning-efficacy result is claimed.
- Imported files never bring verified proof. Confirmations stay on, and Cancel replaces nothing.
- The static preview does not run Kiro. Runtime practice needs no Kiro account.

## Records

[Evidence appendix](docs/JUDGE-EVIDENCE-APPENDIX.md), [cell trace](docs/KIRO-WORLD-CELL-TRACE-20261115.md), [publication review](docs/PREDICTION-PUBLICATION-REVIEW-20261115.md), [Kiro provenance](KIRO-PROVENANCE.md), [release readiness](RELEASE-READINESS.md).
```

FILE: START-HERE.md
```markdown
# SECOND LIFE: start here

**Private review. Not publicly released or submitted.** Current base: `42110aee`. Access is private.

**Who it is for:** curious beginners and retro creators.
**The problem:** it is hard to see how a drawing, map or source file becomes the program that runs.
**What you get:** you make a small NES quest, predict what the machine holds, check it against a real compiled run, and keep editable work.

## Three steps

Choose Nintendo NES first.

1. **Make.** Open **Start here > Draw a game**. Choose **Playable signal quest** and test the default map.
2. **Predict and check.** Verify the route on NES. Guess a map cell's value, choose **Commit & check**, then read the fresh trace of what actually ran.
3. **Keep and play.** Save the challenge, reopen it, verify again, then explicitly play the verified cartridge.

Four Right moves are only a test route. They do not win.

## Run it

Local setup and the private preview are in the [judge appendix](docs/JUDGE-EVIDENCE-APPENDIX.md). Save or export work before switching machines or resetting.

## Limits

- Seven supported lanes are not seven complete emulators ([registry](vintage-workbench-ui/MACHINE-REGISTRY.md)).
- Only the recorded route was checked. Physical hardware, mobile and learning results are not established.
- Imported files never bring verified proof.

Next: the [judge guide](JUDGE-START-HERE.md).
```

FILE: README-OPENING.md
```markdown
# SECOND LIFE browser-local checkpoint

**Private review checkpoint. Not publicly released or submitted.** Current base: `42110aee`; access is private. SECOND LIFE helps curious beginners and retro creators connect a drawing, map or source to the native program that really runs. Make a NES quest, predict a map cell's state, check a fresh native trace, then save, reopen and play the verified cartridge. Start with the [judge guide](JUDGE-START-HERE.md), [Start here](START-HERE.md) or the [evidence appendix](docs/JUDGE-EVIDENCE-APPENDIX.md). Seven supported lanes are not seven complete emulators. Hosted UX, user research and hardware testing are not claimed.
```

FILE: docs/JUDGE-EVIDENCE-APPENDIX.md
```markdown
# Judge evidence appendix

Details behind the [judge guide](../JUDGE-START-HERE.md). Private review checkpoint; not publicly released or submitted.

## Identity and access

- Current base: `42110aee4b5388ce187f7e5765db58cc9fcfe83a`, tree `dde8dc629f4b58c939d0bb20e9a051fb9a254f3a`.
- The GitHub repository is private.
- The preview requires Vercel login: https://second-life-private-preview-p73xmqcbv-ols-ols4.vercel.app/room.html
- The publisher verified changed hosted source identities. Exact-build hosted 3D and mobile UX is not established.
- No public release, submission or final video exists.

## Local server

1. From the repository root run `python3 vintage-workbench-ui/serve.py --port 8779`.
2. Open http://127.0.0.1:8779/room.html on the same computer.
3. Keep the complete source, vendor and licence tree.
4. Use **Full workspace** if the screen is cramped.
5. Save or export unsaved work before switching machines or resetting.

## Short prediction recipe (default drawing and world)

After four Right attempts, signal cell 37 has these values:

- Source token `$02` at line 292, character 27.
- ROM offset `$0255`, CPU ROM address `$8245`.
- RAM address `$0325` reads `$00` at frame 92.

Guess Signal `$02` differs. Guess Floor `$00` matches. ROM remains `$02`. Do not apply these addresses to changed drawings or templates. Four Right attempts leave two signals and no exit, so they are not a winning route. Nothing here adds a score or stored history.

## Complete 28-attempt winning recipe (Signal spark drawing and seed world)

1. Select Nintendo NES. Open **Start here > Draw a game** and set **What should your drawing become?** to **Playable signal quest**.
2. A fresh page starts with the Signal spark seed. When revisiting, save your drawing and world first. Then use **Start from a shape > Signal spark > Load seed (undoable)** and **Restore seed world**.
3. Set **Paint index** to 3 and paint row 1, column 1 of the 8×8 drawing. Keep the seed map. **Make source for** is a separate selector and is not needed.
4. Focus the playtest board, not the editable map grid. Use arrow keys or the **Move up/down/left/right** buttons. Enter: Left 1 (blocked), Right 4, Down 7, Left 2, Down 1, Right 10, Up 1, Down 1, Right 1.
5. Choose **Verify route on NES**. Expect 28 matched attempts, 0 signals remaining and exit reached, with 29 native comparisons.

The Node test passed this recipe with production ca65/ld65 and JSNES: 27 moves, 1 blocked, all 3 signals collected, exit reached. A serialized and re-parsed challenge gave identical input, source, cartridge and frame hashes. The current browser winning recipe was not observed. Test: [test_judge_journey_native.mjs](../vintage-workbench-ui/tests/test_judge_journey_native.mjs). Log: [native-journey.log](kiro-judge-docs-20261115/native-journey.log).

## Challenge files and downloads

- **Save challenge** downloads title, map, drawing and route only, never proof.
- **Open challenge file (JSON, up to 16 KiB)** stages a visual and text preview. Choose **Cancel** and nothing is replaced.
- **Replace map, drawing and route** discards all old verification, even for an identical import. Map and sprite undo are separate, and the previous route is replaced. Run **Verify route on NES** again.
- A challenge file is not an editable source project or a native cartridge.
- Before leaving Foundry, download the NES cartridge, exact source and verification receipt from fresh proof. The receipt is unsigned and is not importable proof. Closing Foundry or editing inputs clears verification.

## Build & run versus Play

- **Build & run** builds the current editor source. Do not use it to launch the proof.
- The explicit verified-cartridge **Play** puts the exact verified bytes in the live game. It starts from RESET, not the route finale. It keeps replacement protections and leaves editor source unchanged. Use **View running screen** or **Room**, then **Focus keyboard**. NES arrows move one tile per press. Z restarts.

## Repair and trace

- The generated one-wall repair challenge accepts multiple legal repairs. A successful current native route decides completion, not prescribed keystrokes. See the [repair record](KIRO-WORLD-REPAIR-20261115.md) and [its review](WORLD-REPAIR-PUBLICATION-REVIEW-20261115.md).
- **Follow a map cell** links a generated source token, a real linked ROM offset and observed native RAM. See the [trace record](KIRO-WORLD-CELL-TRACE-20261115.md).
- **Predict first** captures a blank-choice guess. **Commit & check** runs a fresh trace. Matched or differed refers to that guess.

## Kiro: critique versus execution

- CLI 3.1.0 generated the initial `cell-prediction.mjs` in a bounded, tool-free prompt.
- The V3 subagent `second-life-prediction-reviewer` was invoked once. Its pending, in_progress and completed events are in [kiro-native-subagent-events.jsonl](kiro-cell-prediction-20261115/kiro-native-subagent-events.jsonl). It reviewed supplied source with no tools. This was source-only critique, not execution.
- Integration removed the initial-state question, labelled the map as starting context, focused Cancel while pending and restored focus conditionally.
- Independent tests found a negative-zero validation issue and partial-render cleanup. Integration fixed both.
- Kiro did not run tests or integrate code. Root `.kiro` files alone do not prove tool execution. See [the prediction record](KIRO-CELL-PREDICTION-20261115.md), [provenance](../KIRO-PROVENANCE.md) and [release readiness](../RELEASE-READINESS.md).

## Test identities

- The publisher independently ran 1,047 materialized Node test entries. The Room harness reported 157 internal cases, with no failures or skips. This is a materialized subset, not the full aggregate or hosted CI.
- The 114 new prediction tests are 64 pure-boundary, 43 DOM and seven real-native cases. An independent combined run passed 263 tests. Three production hashes matched the exact commit.
- Actual local Chrome: wrong and correct guesses checked. Answer output was absent before commitment, and changing a guess cleared prior output. Keyboard commit focused Cancel, and completion returned to Commit. Pending cancellation, Return to tracing and close/reopen worked. An unsaved Game Boy editor marker was preserved. Evidence: [browser-acceptance.json](kiro-cell-prediction-20261115/browser-acceptance.json), [browser-world-cell-trace.json](kiro-cell-prediction-20261115/browser-world-cell-trace.json), [publication review](PREDICTION-PUBLICATION-REVIEW-20261115.md).

## Limits and history

- Native checks used real ca65/ld65 and production JSNES, not physical NES hardware.
- Local Chrome on Simular worked in the flat workbench fallback while the 3D room was unavailable.
- Not established: physical phone, screen reader, other routes, other machines, hardware, learning efficacy.
- Seven supported lanes are not seven complete emulators ([registry](../vintage-workbench-ui/MACHINE-REGISTRY.md)).
- Older guide text cited base `b6641421` and 428 tests plus six cases. Those figures belong to that commit.
- A proposed cell-transfer feature is not implemented and is not part of this build.
- The Remix SNEK and Game Boy lessons remain as alternatives. Remix needs a separate explicit copy step.
```

Editorial concerns: I ran nothing and read no files. Every number and fact comes from your supplied evidence, and I did not check the word limits with a counter. They were estimated and may be slightly off. The README opening drops the previous "Latest" notes, so the existing section below it needs a quick check. Step 2 verifies a four-Right route that is deliberately incomplete. I wrote that as stated in your evidence, but a judge may find it odd that the "verified" cartridge in step 3 is not a win. The recipe has not been observed in a browser for the current build.