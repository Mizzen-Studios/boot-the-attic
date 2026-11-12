# Recovered 2048 2600 game

This directory accompanies an additive SECOND LIFE repository patch. It does not
replace existing catalog, UI, emulator, compiler or baseline test files.

## Integration

1. Copy the patch's repository-relative directories into the workbench checkout.
2. Integrate `catalog-candidate.json` through the existing catalog workflow.
   Its `upstreamURL` field uses the canonical capitalization. Rights, licence,
   origin, verification and export-scope fields are strings.
3. The editor source is `src/examples/library/2048-2600.asm`.
4. The four-file source project is `2048-2600.secondlife.json` in this directory.
   Its project files are retained in `project/` for inspection.
5. Exact upstream files are in `upstream/`. The fully commented adaptation is
   `main-full-comments.asm`. All byte hashes and dependencies are documented in
   `provenance.json`.
6. Captures and execution evidence are under `artifacts/game-library/2048-2600/`.

The source SHA256 is:
`863b37be08219076d9955985ada367d94ce3b9f0dfb9e03e594a5ec76e28d820`.
The ROM SHA256 is:
`8519d7852dc9663f1ad83e8863a0095236550b97f9b2be4ba19ad12c836848ed`.
The ROM exactly matches the prior recovery record. Source comments and formatting
were restored, so the source text has a new hash.

## Repeat checks from the workbench root

```
python docs/game-library/2048-2600/adapt.py
node docs/game-library/2048-2600/build.mjs
node --test tests/test_library_2048_runtime.mjs tests/test_library_2048_workflow.mjs
node docs/game-library/2048-2600/package.mjs
```

Before integration, set `WORKBENCH_UI` to a checkout containing the production
compiler, emulator and project modules. Otherwise all paths resolve relative to
this repository. Source input and evidence output remain in this patch's own
repository tree. These checks perform no downloads or dependency installations.
They use the existing production-worker Node bridges without replacing them.

The adaptation command intentionally regenerates the canonical editor source,
full-comment source and the four-file project's source copy from pinned originals.
Do not run it to preserve unrelated edits to this example.

## Verification

- 24,071-byte printable-ASCII source and 51,983-byte fully commented source build
  with actual ca65/ld65 WASM to the same 4,096-byte cartridge, without diagnostics.
- Production compiler/runtime Workers and the runtime adapter pass under Node.
- Fire differs from a matched no-fire run at frame 122. Four direction presses
  differ from a matched no-arrow run at frame 250 and produce a scored merge.
- The ScoreColor edit changes 83 pixels at x92-107, y126-136 on title frame 120,
  with identical non-black pixel geometry.
- Pause releases held keys; ROM export/reimport reproduces the title framebuffer.
- V2 project round-trip, entry build, ASCII limits and licence retention pass.
- 24 retained-baseline Atari tests also passed; their log is included separately.

The advertised mode is one-player NTSC. Right Shift selects upstream two-player
mode, but the runtime has no second joystick; reload the cartridge to recover.
Browser loading, Canvas/WebGL, mobile, audible sound, PAL, two-player gameplay,
physical hardware and preview deployment are unverified. PNGs are exact native
emulator framebuffer captures, not browser screenshots.
