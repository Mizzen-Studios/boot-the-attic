# Revive an existing game: SNEK remix journey

The **Library** now offers one bounded, opt-in first-use path through an existing
licensed game, rather than another unrelated example or machine target.

1. Choose **Explore the guided SNEK remix**. Read the game's source, author,
   controls, rights and limits. Browsing never changes a project.
2. Choose **Open guided remix copy**. The existing verified-copy bridge protects
   current and destination drafts and writable media. The separate, uniquely
   named four-file project keeps the upstream MIT licence and provenance.
3. **Build & run original**, then view the machine, press Enter and steer with
   arrows. Confirm the observed original field. The guide does not infer that
   you played or understood the game from the emulator merely producing a frame.
4. Find and manually change only `FIELD_COLOR = $09` to `FIELD_COLOR = $0C`.
   Rebuild and view the blue-green field. The running program does not change
   merely because source text was edited.
5. Write and explicitly record an observation and explanation. It is self-reported,
   not graded by the app or Kiro.
6. Save the editable source project. Export its four files and the separate
   lesson receipt as backups. A native `.NES` cartridge is not editable source,
   and a started download is not proof of a file on disk.

**Remix** reopens the guide. Closing it keeps session checks and never stops a
machine. Compact editing closes the support pane to reveal source; use Remix to
return. Escape closes the guide and returns focus to its named opener. Opening
another support pane closes the guide. No automatic requests, edits, saves,
uploads, account setup or model credits are involved.

## Evidence and interruption boundaries

The guide starts only after successful completion of the existing guarded copy.
Normal copies stay unguided. Failed, cancelled, closed or superseded copies do not
start the guide. The sole edit targets one unambiguous definition in the pinned
SNEK source, which is hash-verified by the library before any copy is offered.

A baseline or changed build needs both runtime-start and first-frame events from
the same exact compiled workspace, current runtime epoch and build object. Either
event may arrive first. Imported binaries, stale source/dependencies, other
machines, unrelated entry files, old callbacks and identical native bytes do not
qualify. The original must be run and observed before the changed cartridge can
be credited. Arbitrary edits pause the lesson without replacing source. Runtime
proof remains session-only and does not assert pixel comparison, gameplay
completion, audio, browser compatibility or physical hardware acceptance.

The final save state comes from the existing authoritative browser project store
and exact current project-content identity. Storage errors do not complete the
save step. The explanation and checks are not silently stored with the source;
the receipt explicitly exports them. The receipt contains game/upstream identity,
original and changed source/cartridge hashes, byte counts, runtime-event evidence,
the learner's text and current saved-source status. It excludes editor source and
internal workspace identity. Reload resets the guide, not saved projects.

## Verification scope (2026-11-13)

- Focused state, library, actual room-handler and storage-failure tests pass.
- Existing SNEK tests pass with genuine ca65/ld65 WASM and JSNES CPU/PPU/input,
  including source-colour change, different native pixels, equal gameplay state,
  native reimport and production Workers through Node transport bridges.
- Broader deterministic room/accessibility/first-creation regressions pass. These
  use a DOM/scene double and are not screenshots or browser rendering acceptance.
- An explicit browser runner is included at `tests/browser_library_remix.cjs`.
  It checks the real library, builds, keyboard edit, runtimes, browser save, file
  downloads, compact layout and dismissal at 1440/390/320px. It is deliberately
  outside the `test_*` offline discovery pattern. Run it on a host permitted to
  launch Chromium; `WEBGL=1` additionally requires the real 3D scene.
- This host could not launch Chromium: its IPC socket is prohibited (`EPERM`),
  including the authorized escalated attempt. No page loaded and no rendered
  browser or physical-device acceptance is claimed.
- The recovered source subset lacks historical tracked evidence/archive files;
  this focused result is not a complete clean-checkout aggregate gate or remote
  publication proof. Do not regenerate historical evidence to mask that gap.

Run focused checks using the established host profile:

```
node --wasm-num-compilation-tasks=0 --no-wasm-tier-up --test --test-concurrency=1 \
  vintage-workbench-ui/tests/test_library_remix_state.mjs \
  vintage-workbench-ui/tests/test_library_remix_ui.cjs \
  vintage-workbench-ui/tests/test_game_library.mjs \
  vintage-workbench-ui/tests/test_library_nes_snek.mjs
```

The game's existing MIT scope, muted NTSC NROM-256 lane, one-board limits and
upstream attribution are unchanged. No new source/asset rights are implied.
