# Creative player edit: independent native review

**Recommendation:** keep the proposed two-pixel edit. It makes a small, visible change to the player's top edge without changing the map, route or lesson question. The effect is modest in a full 256×240 game frame, so pair the actual app's drawing-grid screenshot with a clearly captioned native result. The supplied PNGs are actual Node-hosted emulator output, not app or hosted-browser screenshots.

## Concise creative step for the guide

In **Start here > Draw a game**, choose **Playable signal quest**. In the **8 by 8 indexed sprite drawing** grid, set **Paint index** to **3 · Opaque shade** and paint the top row's third and fifth cells. Leave the fourth cell alone. Your player now has a three-pixel tip. Keep the default map, press **Test map**, focus the playtest board and press Right four times.

Continue to **Verify route on NES**, then let the person choose a cell/checkpoint and a prediction before **Commit & check**. Do not print the RAM answer before their guess. Four Right attempts collect one signal, leave two and do not win.

If revisiting an edited session, save/export existing work before loading **Signal spark** with **Load seed (undoable)** or using **Restore seed world**. Perform the drawing edit before recording/verifying the route.

## Accessible controls

- This is the 8×8 player grid, not the 16×12 editable map or the playtest board.
- The two cells initially have exact accessible names **Row 1, column 3, index 0, transparent** and **Row 1, column 5, index 0, transparent**. After painting, each ends in **index 3**.
- Keyboard alternative: focus the first player-grid cell, press Right twice, press **3**, press Right twice, then press **3**. The numeric key sets and paints index 3. The existing fourth cell remains index 1. Arrow keys move drawing focus here; they do not move the live player.
- Use the distinct playtest board for the four Right attempts, or its **Move right** button. Native play remains a later, explicit guarded action from reset.

These controls were checked in source. This review did not perform a browser or assistive-technology acceptance pass.

## What the real native test proves

The standalone test compiled both drawings separately with actual bundled ca65/ld65 WASM and replayed both cartridges with production JSNES CPU/PPU. Each compile/core was fresh and disposed. All 752 supplied runtime-file hashes matched before and after execution.

- Original top row: `0 0 0 1 0 0 0 0`. Edited row: `0 0 3 1 3 0 0 0`.
- Both routes have four attempts, five matching native state checkpoints, positions 33→34→35→36→37, two signals remaining and no victory. Their game-state observations are identical.
- Exactly two pixels change in the **complete framebuffer**, both at reset and after the route. At frame 60 they are zero-based screen coordinates `(74,88)` and `(76,88)`. At frame 92 they are `(106,88)` and `(108,88)`. Their actual RGBA changes from `[0,0,0,255]` to `[188,25,0,255]`, the unchanged native ink-3 color. The white center pixel stays unchanged.
- All 64 player pixels in both baseline and edited frames were checked against four distinct colors sampled from unchanged native output, at both positions. Every framebuffer pixel outside the two additions is identical.
- The cartridge changes only the two expected CHR bitplane bytes: file offset 32864 changes `$10`→`$38`; offset 32872 changes `$00`→`$28`. This byte evidence supplements, rather than substitutes for, the actual framebuffer measurements.
- Edited cartridge SHA-256: `0ec11e97010b4d6327bcc9d19ca863572e8fe4901e9615387b3351ec87791fb0`.
- Edited final raw RGBA SHA-256: `ef37bd5d84367022626decb9b7817592d8ee1e789bb743e532fc7388fbea8820`.

The first test-only attempt sampled a transparent baseline cell as its ink-3 reference. That fixture assertion failed; the sample was corrected to the existing ink-3 cell at row 2, column 5. The original failure is retained in `native-test-initial.log`. The final test passes in `native-test.log`. No product correction was needed.

## Artifacts and reproduction

- `test_creative_sprite_native.mjs`: portable standalone test using an explicit workbench directory, separate output directory and optional runtime-hash manifest.
- `native-test.log`: successful final real-native run.
- `evidence/creative-edit-native-evidence.json`: exact input, native measurements, source/toolchain identities and frame hashes.
- `evidence/seed-initial.png`, `edited-initial.png`, `seed-after-four-right.png`, `edited-after-four-right.png`: unaltered, losslessly encoded 256×240 native framebuffers. Their decoded RGBA hashes were independently checked against the evidence.

```sh
node --wasm-num-compilation-tasks=0 --no-wasm-tier-up test_creative_sprite_native.mjs /path/to/workbench /path/to/evidence /path/to/expected-runtime-hashes.json
```

Suggested result caption: **Actual NES emulator frame after four Right attempts with two added top-row player pixels. The recorded route is partial: two signals remain and the exit has not been reached. Node native replay, not a hosted app screenshot.**

No root documents, frozen guide package or production files were changed. This does not establish hosted UX, downloads, live-launch behavior, physical hardware or learning effectiveness. Actual captioned app screenshots remain the separate UX review's deliverable.
