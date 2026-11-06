# Optional first creation: Ghost Garden

Open the physical **code screen**, then choose **First creation**. The guide is
closed by default, lives on the same native DOM plane as the editor, and does
not add a viewport overlay, onboarding gate, account requirement or model call.
Normal source, build, machine-switch, keyboard and project controls stay usable.
**Close guide** keeps this session's checks and does not stop the machine.
**Reset lesson checks only** changes no source and stops no runtime. Reloading
the page resets checks; it does not create a fictitious persisted achievement.

## What it actually guides

1. Load the existing `examples/ghost-garden.asm` for Game Boy. It began with
   genuine Kiro output and includes disclosed assistant corrections; see
   [BROWSER-GAMEBOY.md](BROWSER-GAMEBOY.md) and the preserved authorship receipts.
   Existing replacement and unsaved-switch confirmations remain.
2. Build and run the original. A successful runtime start **and an emitted
   frame from that same runtime/build** are needed before progress advances.
3. Select the real `START_X` numeric token. The learner types `96` instead of
   `80`; the guide never edits source automatically. Other source changes are
   preserved, but require saving/exporting and reloading the sample to follow
   this deliberately narrow lesson.
4. Stop and rebuild. The source must match the sample with only this edit,
   the native cartridge hash must differ, and its own runtime must emit a frame.
   The ghost starts 16 pixels to the right. View the vintage screen to compare.
5. Open the actual edited build's source hash, cartridge hash, size and compiler
   identity. Opening evidence is recorded; comprehension is not inferred.
6. Start a verified native `.GB` download through the existing export control.
   The UI explicitly distinguishes a download request from a successful disk
   write. It does not claim to observe the browser's save dialog.
7. Choose that downloaded `.GB` through the existing native-file importer.
   The cartridge must match the edited build's SHA-256. Valid but different
   files get explicit feedback and do not advance. Replacing a matching import
   with wrong bytes returns the guide to file choice. Source is preserved.
8. Run the imported bytes. Another successful start and matching first frame
   are needed; compiling source again does not satisfy this native replay step.

The final action offers **Export editable project**. Source projects and native
cartridges are separate; neither is a running-memory snapshot or a physical
floppy. No physical Game Boy or flash-cartridge support is asserted.

## Integration and safety

`first-creation-state.mjs` contains session-only evidence state.
`first-creation-guide.mjs` owns opt-in native controls; `room.js` sends events only
at successful sample reads, verified native exports/imports, runtime starts and
the first frame of each session. Existing runtime-epoch/import/document-revision
checks still suppress superseded operations. Guide restarts additionally capture
machine, document revision and epoch so a switch/edit/Stop during asynchronous
teardown cannot run a different machine or stale source afterward.

Guide APIs expose `setOpen(boolean)` and optional `onOpen()` for coordination
with other code-screen panels. Programmatic closing preserves the initiating
control’s focus; the explicit Close guide button returns focus to its opener. The integrated Kiro panel closes this guide on
open and vice versa. No Kiro call or source-sharing consent is added here.

The code-screen header wraps inside its existing physical plane. The guide is
an inline card with native controls, an expanded-state label, live step status,
explicit close and reset, and the actual source textarea remains available.
Existing compact physical-screen and explicit readable-view layouts are used.
No document-level key handler, global click capture, forced focus on startup or
automatic camera/view change was added.

A pre-existing transition bug was exposed by guide interruption tests: switching
to a planned machine could render an old binary against a machine without a
native extension. Clearing `lastBuild` before runtime teardown avoids that
intermediate mismatch without changing cancel behavior.

## Verification boundary

Final checks: **181/181 tests passed across 38 nonbrowser Node test files**,
including 15 guide-specific tests and the existing 70-case room UI harness.
Static serving passed 3 route tests, 50 DOS dependency hashes and the v86 CSP
patch contract. Independent guide review found no remaining scoped blocker.

`artifacts/first-creation/` holds reproducible commands, complete offline test
output and real RGBDS/binjgb evidence. The real WASM test checks that only the
old/new sprite bounds change, that the sprite is shifted exactly 16 pixels,
that native bytes round-trip unchanged, and that the edited and reimported
frame hashes are identical. DOM-double tests exercise the full guide path,
failed/canceled/stale operations, no automatic edits, close/reopen/reset,
wrong-file recovery and hash-mutation rejection.

These are Node-hosted compiler/emulator and deterministic DOM/geometry tests,
not browser acceptance. Browser download/file dialogs, physical-screen layout,
text zoom, keyboard/screen-reader navigation, WebGL, mobile and real hardware
remain unverified. No browser launch, deployment, public release, video or
submission was performed for this feature.

## Browser acceptance still needed

- Open/close the guide repeatedly on the physical code screen in portrait,
  landscape and short viewports. Confirm the code and controls remain reachable
  by native scrolling and the shelf remains unobstructed.
- Keyboard through the guide, select `80`, type `96`, and use Escape to release
  emulator keyboard. Check step and mismatch announcements with a screen reader.
- Complete the actual download/file-picker/reimport flow, including cancel,
  incorrect valid cartridges, repeating an import and reopening the guide.
- If integrated with Your Kiro, verify toggles are mutually exclusive without
  losing lesson checks, source, unreviewed proposals or keyboard release.

## Later integrated checkpoint

[CREATION-KIRO-INTEGRATION.md](CREATION-KIRO-INTEGRATION.md) records the combined
guide, reviewed Kiro proposal and seven-target Atari/portrait checkpoint. Original
feature logs above retain their historical scope; the integration has fresh logs.
