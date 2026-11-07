# Sprite Foundry: one drawing, two real cartridges

Sprite Foundry adds an account-free creative workflow to the workroom: draw an
original indexed 8×8 character, compare its Game Boy and NES encodings, review
editable assembly, and build/play/export it through the existing native tools.
It is a bounded art-to-source generator, not a game converter or a fake emulator.

## Measure your own drawing

The new [Follow my pixels experiment](FOUNDRY-PIXEL-EXPERIMENT.md) compiles the
captured drawing for both real consoles, measures every framebuffer pixel against
independently compiled controls, links selected cells to actual cartridge bytes
and source rows, and explicitly exports the exact artifacts. It is separate from
the open editor/live game and from the original START_X byte lesson. It is bounded
to these same two templates; real-browser/manual acceptance remains open.

## Try the complete journey

1. Open **Sprites** on the code screen. Choose one of four pixel indices and draw.
   Click cells, or use arrows to move and Space/Enter to paint. Number keys 0–3
   paint directly; Tab exits the grid. Undo/Redo, Mirror and Rotate are local.
2. Expand **One drawing, two byte layouts**. A selected pixel identifies its
   actual plane bits and offsets: Game Boy interleaves low/high rows; NES stores
   all eight low rows before the eight high rows. Both occupy 16 bytes.
3. Select Game Boy or NES as the draft target, then **Review source**. This only
   reads a bundled original template and generates local source. It does not
   change the editor, switch machines, build, run or request Kiro.
4. Read the generated assembly. If necessary, use **Choose machine**, preserving
   the existing source and writable-disk save/discard/cancel protections. A
   canceled switch never automatically applies the source later.
5. Explicitly replace the named build-entry source and confirm. Other workspace
   files remain intact, including an active dependency/split file. Source is
   marked dirty. An existing run remains unchanged until a new build.
6. Stop an old run if needed, then use **Build & run**. View the vintage screen:
   the drawn character uses the real sample's arrow controls, and Z/A retains
   the background-palette control. Export a native .GB/.NES and source project
   separately, using the normal verified-hash export controls.
7. Return to Sprites and repeat for the other target. The drawing survives panel
   close and machine changes. The hardware palettes differ; indexed art and
   shape are shared, not identical RGB colors.

**Keep the drawing:** Export drawing writes a small `second-life-sprite` version
1 JSON file. Import drawing validates the exact schema, size, 64 cells and all
indices before changing the grid; Undo restores the prior art. No autosave or
upload occurs. A download start does not prove a file reached disk. A source
project is not a cartridge or emulator state. Editing source does not sync back
into the pixel editor; use the drawing file to continue visual editing.

## What actually runs

- Game Boy: full RGBDS assembly and binjgb CPU/video execution, replacing the
  first moving-ghost tile in the original Ghost Garden sample.
- NES: full ca65/ld65 assembly and JSNES CPU/video execution, replacing tile 2 in
  the original Lantern Patrol sample.
- Both templates are checked against their complete pinned SHA-256 hashes.
  Unsupported/changed templates fail closed rather than patching a near match.
- Only 16 sprite bytes and descriptive comments change. The native controls,
  surrounding artwork, palette code and program logic are preserved.
- Index 0 is transparent in these sprites; indices 1–3 select each machine's
  opaque palette entries. The indexed editor preview is clearly not runtime
  output. The source/byte preview never claims compilation or execution.

There are no imported commercial sprites, firmware additions, account calls,
new remote services, model-generated runtime verdicts or hidden ROM patches.
This feature and its original Signal spark seed are assistant-authored. Existing
sample authorship remains in the generated source. It is not additional Kiro
contribution evidence, and it does not remove any release/licensing gates.

## Verification and evidence boundary

- `test_sprite_foundry_core.mjs`: exhaustive individual cell/index roundtrips,
  distinct bitplane order, strict malformed inputs, asynchronous pixel capture,
  pinned templates, project exports and bounded drawing-file roundtrips.
- `test_sprite_foundry_native.mjs`: three asymmetric four-index drawings on both
  production compiler/runtime stacks. Independent literal-assembly palette
  controls verify all 64 intended cells and every surrounding framebuffer pixel.
  Held Right moves the sprite exactly 12 pixels, release stops it, A press edges
  preserve palette behavior, and exported/reimported native bytes restart with
  identical frames. This is real CPU/video execution hosted by Node, not a
  physical-device or browser acceptance claim.
- `test_sprite_foundry_ui.cjs`: actual room/controller/Foundry modules with DOM
  doubles. Covers opt-in behavior, keyboard editing, undo/transforms, target
  switch cancellation, protected named-entry replacement, extra-file retention,
  stale async results, drawing imports/exports and support-panel coordination.

The first frozen implementation, local commit `34ab7e9`, passed all 25 new
Foundry tests independently. Its full review gate passed 13 of 14 suites; the
Node suite recorded 893 passes and two process-level SIGKILL failures in
`test_dos_iso_wasm.mjs` and `test_learning_expansion_dos.mjs`. Those are not passing
tests or diagnosed assertion regressions. Concurrent test work was reported on
the host, but the cause of SIGKILL is not proven. The original failed receipt and
logs are retained in [initial-gate](artifacts/sprite-foundry/initial-gate/report.json).
The source checkout stayed clean and its commit/tree matched at the end.

Independent review also identified three UI defects: compact resizing could leave
focus in a hidden editor; modified browser-number shortcuts could paint; and the
index-2 numeric label needed stronger contrast. Corrections add both focus paths,
preserve Ctrl/Meta/Alt browser shortcuts (with Ctrl+Home/End grid navigation),
and meet a calculated 4.5:1 minimum for all opaque index labels. Four additional
regressions cover those fixes and an old example fetch arriving after source
application. Final consolidated testing is required after integration, including
any compiler changes; the earlier full-gate failure is not erased by focused passes.

The pre-existing Ghost Garden byte lens remains narrowly pinned to its original
START_X experiment. It does not claim to trace arbitrary Foundry artwork.

## Council selection and remaining manual checks

Independent product/judge, UI/simulated-user and technical reviews converged on
this capability because the existing 42 exact-edit lessons lacked a supported
way to create personal artwork across machines. This is an internal qualitative
assessment, not real user validation, an official score or a chance of winning.

Expected benefit is strongest for creative usefulness, cross-machine learning
and a demonstrable result. Kiro-specific judging evidence remains a separate
honest requirement. The official rubric has five equally weighted criteria, including
Kiro-specific technological implementation and presentation. Consult the current
rules rather than treating this document as a compliance determination: https://kiroween.devpost.com/rules

Manual acceptance remains required before submission: a reachable real browser
at desktop, 390px and 320px widths; pointer and keyboard-only painting; resizing
while source/explorer has focus; browser shortcuts; forced colors and zoom;
drawing download/reimport; both native builds; source/disk cancel paths; and
returning to Guide/Learning/Kiro. Local CUA could not reach this executor's
loopback server (ERR_CONNECTION_REFUSED); no security flag or workaround was
used. Physical phone/screen-reader/GPU acceptance remains unverified. Video is
still deferred, and no submission or public publication is authorized here.
