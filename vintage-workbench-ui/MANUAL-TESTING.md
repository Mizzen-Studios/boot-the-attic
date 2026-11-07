# Private manual acceptance checklist

This is a development checkpoint, not a deployment or submission. Automated evidence uses real CPU/compiler implementations under Node plus application/scene test doubles. Actual browser rendering, mobile input and physical cartridge/PC hardware remain acceptance gates.

## Start

1. Extract the complete preview folder, keeping all vendor files and licence notices.
2. From that folder run `python3 serve.py --port 8779`.
3. On the same computer open `http://127.0.0.1:8779/`. Use that exact address, not `file://` or `localhost`.
4. Use a modern browser with WebAssembly SIMD, module Workers and Canvas2D. The room additionally uses WebGL. No account is needed to build or run a sample. The helper serves static assets only.

Record browser/version, operating system, viewport size, the checkpoint hash in CHECKPOINT.txt, and any console error. Do not include account tokens or unrelated browser information in a bug report.

## Build, play, change, export

- **Game Boy:** Build & run the default Ghost Garden. Enlarge screen, focus keyboard, move with arrows and change palette with Z. Stop, edit START_X, rebuild and confirm the sprite starts elsewhere. Export the .GB.
- **DOS PC:** Switch to IBM-compatible PC. Build & run the NASM example. Focus keyboard and type `a`: the real DOS program should calculate `ASCII = 0x61`. Stop, edit the banner, rebuild and verify the changed screen and binary hash. Export the .COM.
- **NES:** Switch to Nintendo NES and wait for Lantern Patrol source to load. Build & run. Arrows move the lantern; Z changes the star-field colour once per press. Stop, edit START_X, rebuild and confirm a changed initial position and binary hash. Export the .NES. The supported NTSC iNES mappers and remaining MMC1/MMC3 timing limits are in NES-MMC-COMPATIBILITY.md; broad cartridge compatibility is not claimed.
- **Commodore 64:** Switch to Commodore 64 and load Firefly Field if you have older notes. Build & run; allow the replacement firmware to boot and execute the generated SYS loader. Arrows move the yellow hardware sprite, and Space/fire changes the background once per press. Stop, edit START_X, rebuild and confirm a changed position and hash. Export and reimport the .PRG. Compiler output remains SYS2061; native imports allow a validated single decimal SYS line at $0801, entering supplied code below $A000. Replacement BASIC is incomplete. In C64 options, test both joystick ports, keyboard mode (Space and arrows type rather than joystick), held-key release on option changes, opt-in SID audio, pause/mute/stop silence, and repeated starts returning muted. Boot replacement firmware with dirty source and an imported PRG; verify neither source nor native exports changes. These are manual acceptance steps, not completed browser evidence.
- **Atari 800:** Build Beacon Pond. Move the gold beacon with arrows, hold Space to change colour and press Enter to recenter. Stop, change both `lda #$2e` instructions to `lda #$4e`, rebuild and verify changed native/pixel hashes. Export/reimport `.XEX` independently of source save/load. Verify pause/stop/focus-loss release and the live display shown at 4:3. Test the mature Atari800 core, Altirra replacement OS/BASIC boot, keyboard/console modes, opt-in POKEY and protected ATR workflow below. General-game compatibility and all peripherals are not qualified. See BROWSER-ATARI800.md.
- **ZX Spectrum 48K:** Switch to ZX Spectrum and focus the editor screen. Build Spectrum Lights, focus the vintage screen, use arrows and Space, pause/resume, then return to the editor. Edit INK from 6 to 2, rebuild and verify changed pixels and binary hash. Export/reimport the exact 49,179-byte .SNA. Verify 4:3 screen alignment and rubber-key travel/release, source save/load, invalid SNA rejection and clear missing-ROM failure for `JP $0000`. The export is the original compiled/imported snapshot, not a running-memory save state. See BROWSER-SPECTRUM.md for the strict assembler and machine limits.
- For each native export, import that file, select **Run imported file**, and compare with the earlier output. Imported native files are independent of source documents and must not be labelled as newly compiled editor source.
- Introduce an assembly syntax error. Build must show a compiler diagnostic, not silently run a substitute sample. Restore the source and rebuild.

## Room and input

- First pointer/touch gesture on an unfocused physical screen must only zoom/focus, without building, saving or pressing a game key. Use Room → Use the code screen / Use the vintage screen or Alt+1/Alt+2 to focus screens; use the screen close control to return to the room. After focusing, repeated deliberate clicks must work. Test readable view and 200% browser zoom separately.

- In a working 3D room, the bottom device-button row must not appear. Select each physical shelf model by pointer. Tab to **Skip to machine selector**, activate it and use the native buttons with keyboard/screen-reader navigation; the selector should appear while focused. With unavailable WebGL, the native selector must remain visible without a 3D canvas.
- Explore the shelf, select all seven models and return to the desk. DOS, Game Boy, NES, C64, Atari 800, Atari 2600 and Spectrum each need their own correctly proportioned live screen. Keep each target’s actual compatibility and firmware limits visible.
- Test keyboard focus, Escape release, Pause/Resume, Stop, and holding/releasing each touch button. Moving focus to the source editor must stop emulator key capture.
- Hide the tab during a build and during gameplay. It must pause when appropriate without a stuck held key. Return, resume and stop.
- Check a narrow viewport around 320 px, portrait orientation, browser zoom, keyboard-only navigation, visible focus and reduced-motion preferences. Check physical mobile touch separately; desktop resizing is not a mobile pass.
- Test without WebGL if your browser offers a normal supported way to do so. The flat emulator screen and editor should remain usable. Do not change system security settings for testing.

## Project safety

- Name and save a project, edit it, then switch machines. **Cancel** must retain source and the current runtime. **Save & switch** must preserve the edits. **Discard & switch** must restore the last clean source on return.
- Export a source project, reload the page, then load it from Project disks and import the exported document. Name, machine and source must survive. A source project does not store emulator RAM, cartridge save data or a real floppy image.
- While compilation is pending, Stop or switch machines. A late result must not start the old machine or replace the new screen.
- Import an invalid, oversized or wrong-machine native file. The current valid project/session must stay intact and an error must be shown.
- If you have a historical GNU AS DOS source project, load it. It must remain unchanged, show a compatibility warning and refuse the NASM build path. Replacing it with **Load NASM example** must require an explicit decision.

## Known limitations

Audio starts muted; C64 SID, Atari POKEY, Spectrum beeper and the separate DOS PC speaker need explicit activation and browser-device qualification. Live own-account Kiro acceptance, general running-memory save states, additional media/peripherals, broad software compatibility and physical-device verification remain unfinished. ATR and full DOS disk persistence are explicit workflows, not source-project saves. Project storage is local to this browser and address. Export copies before clearing browser data or moving computers/ports. No public hosting, deployment or competition submission is included.

## Optional private Kiro page

The ordinary static server remains account-free. Optional Linux-only setup is separately documented in KIRO-PRIVATE.md. It has not passed live login/chat acceptance and is not a hosted per-user service. Never paste a Kiro password or credential into a project or chat message. The local pairing token belongs only in the dedicated pairing field. No source/editor text is sent automatically; inspect and explicitly approve any text you choose to send. Disconnect keeps the isolated login saved, as explained by that interface. Do not use shared/public hosting for this private helper.

## Atari 2600 addition

Follow BROWSER-ATARI2600.md for manual compile, all-direction movement, fire, reset, export/reimport, source edit, 4:3 CRT, native import limits, project retention and mobile checks. The new Node results do not complete these browser checks. Review the complete application’s licences before public redistribution; the current Atari core uses pinned MIT source, while other components and historical commits retain their own obligations.

## Mobile renderer and shelf-only selection

Follow `MOBILE-RENDERING.md`. The normal 3D view uses physical shelf models rather than a bottom button strip. Keyboard focus reveals native selector buttons; failed 3D keeps the native selector visible. Exact failure details must persist across example loading and build/save status changes. Real Android browser testing remains required.


## Multi-file workspace acceptance (not yet browser-verified)

- Import a legacy project, create two text include files, explicitly choose the entry,
  edit the other file, then build. Confirm the entry and included source actually run.
- Save/export/reload all files. Close/reopen tabs and split groups without losing
  text, selection or session undo. Confirm closing a tab never deletes its file.
- In 390×844, 844×390 and keyboard-open visual viewports, use Files, Search, Run,
  both editor groups, Kiro/Guide and Room without hidden focus or horizontal overflow.
- Compare source and syntax mirror on 200+ lines, long lines, trailing newlines,
  tabs and native selection. Check readable-wide gutters and forced colors.
- Test native IME composition, platform undo/context-menu undo, keyboard shortcuts,
  Tab traversal, tab ARIA announcements and build/save/error live announcements.
- Search active and all files, replace/undo, and invalidate a captured match by
  editing source. Delete the focused secondary file and explicitly replace an entry.
- Edit an included dependency during a build and confirm stale output; edit an unused
  note and confirm the artifact stays current. Review Kiro replacement target vs entry.
- Move/zoom between room and code monitor. Confirm the title command is centered,
  one visible room-return route, stable scrollbar/corner styling and transformed
  control sizes measured in viewport pixels (44px touch goal, 24px floor/equivalent).

See ADVANCED-WORKSPACE.md for supported include grammar and session-only view limits.


## Focused UI / full-window follow-up (browser acceptance pending)

- Verify the main action rail, separate Room details, Code activity and Focus-group
  button are gone. Room menu discovery must stay clear in portrait and landscape.
- Open every retained Room action with pointer, keyboard and screen reader, including
  Readable, machine choice, projects and physical tools. Check menu Close/Escape and
  return focus after entering/exiting each screen, including WebGL failure.
- Split/Unsplit via icon and command. Edit both stacked mobile groups, close primary
  tabs, reopen a file from Files, and confirm all source/history survives.
- Expand from source, secondary, Search, Run and Kiro. Rotate/change window size,
  open project/file dialogs, close overlays then exit full window with Escape.
- Confirm the same selection, caret, scroll and active document are restored, native
  dialogs remain above the IDE, browser zoom stays usable, and machine input holds
  are released. View run from full window must reveal the actual vintage screen.

## Clean workbench + mature Atari integration acceptance (not yet verified)

- In Atari Keyboard mode, use the physical letter keys, Return and ESC. Check
  OPTION, SELECT and START in both Keyboard and Joystick modes. SYSTEM RESET
  must remain inactive. Compare pointer and native accessible key controls.
- Import a permitted ATR read-only, then explicitly run a writable copy. Make a
  real in-guest change. Expand the editor and try Stop, a new build, another
  machine and a project load through the Room menu. Cancel must keep exact disk
  bytes and source; Save/Export/Discard must remain distinct choices.
- While expanded, verify the ATR decision/saved-copy dialogs are visible and
  keyboard reachable above the editor. Escape dismisses the active dialog first,
  then restores full-window editing. Verify repeated cancel/reopen behavior.
- Switch between source files and compact split groups while an ATR is running.
  Source-project save/export must not claim to include disk changes. Restore a
  local ATR copy and verify it defaults to read-only and preserves source files.
- Repeat with WebGL unavailable and with GPU loss after expansion. Background
  controls remain out of Tab order until exit; the error and editor stay usable.
- Verify these flows with mobile touch, native dialogs, screen-reader navigation,
  actual IndexedDB and a same-origin second tab. Existing offline tests do not
  establish these browser/device results.


## Learning workbench acceptance (pending real browser/device check)

Follow [LEARNING-WORKBENCH.md](LEARNING-WORKBENCH.md). Complete the recommended
Game Boy predict/edit/run/explain path, then the two-file include challenge. Check
390×844 / 844×390, keyboard-only focus, 200% zoom, forced colours, screen reader,
IMEs and mobile soft keyboard. Verify current source survives cancelled sample
replacement, changed lesson, machine-switch cancellation, closed panel and failed
build. Explicit completion save must never save source or restore live evidence
after reload. Corrupt progress must remain untouched. Prepare Kiro while offline:
no request, auto-sharing or claimed feedback may appear. Actual private Kiro
authentication and a consented Learn response are a separate, still-open gate.

## Combined DOS/C64 acceptance (not yet browser-verified)

- With a dirty source project or writable ATR running, open **Room → DOS files,
  shell & disks**. It must open a separate tab without replacing the room or its
  project. Verify focus/input release and the original ATR/source remain intact.
- In the DOS tab, launch an authorized real-mode MZ EXE with data files, save and
  close its output in the guest, then download the full disk. Verify the download
  actually completes, import that copy and confirm the saved file survives reboot.
  Test Cancel at power-off and the browser’s unload warning; do not assume the
  warning is guaranteed. The room’s source path remains NASM/.COM.
- Enable PC speaker from a deliberate gesture. Verify port gating, pause/stop
  silence, mute/restart and multiple tabs. This is basic PIT tone support, not
  Sound Blaster or sample-accurate PC-speaker PWM.
- From a writable Atari disk with unsaved changes, try switching to C64. Cancel
  both the disk and source decisions separately; retain the disk and source.
  After an explicit switch, boot C64 replacement firmware, test both input modes
  and joystick ports, and verify source projects/native exports remain distinct.
- Test C64 unmute/pause/stop, rapid mute during audio permission/resume, hidden tabs
  and repeated restarts. Check actual speaker output using authorized SID-writing
  code. Node PCM and Web Audio doubles are not audio-device acceptance.
- Repeat while full-window editing and in narrow split view, with native dialogs,
  keyboard-only navigation and actual mobile touch. No step above is recorded as
  completed by the offline integration suite.


## Combined Learning and joystick acceptance (pending real browser/device check)

- On a compact screen, open Learning, choose **View vintage screen**, then use
  **Edit code** / the Room editor action to return. Focus must land on the visible
  Learning challenge action, or the selector when the action is disabled, not the
  hidden source editor. Repeat entering and
  exiting Full window, widening/narrowing, and keyboard-only navigation.
- While a writable Atari ATR and its source both have unsaved changes, use
  Learning to choose C64. Cancel the disk decision, then separately cancel the
  source decision. Both live disk bytes and edited source must survive.
- In the C64 lesson, boot replacement firmware or run imported native media.
  Neither a firmware frame nor an imported frame earns compiled lesson evidence.
  Switch Keyboard/Joystick and joystick ports deliberately; Learning must never
  alter that choice. Prepare Kiro help and verify no request occurs until Send
  and its existing explicit sharing consent are approved.
- Run the direct-joystick checklist in JOYSTICK-SCREEN.md with Learning open or
  closed, from both room and focused play. Keep the screen visible while dragging
  and using a second finger for Fire. Confirm no stuck direction after returning
  to the editor, closing panels, resizing or switching input modes.

These steps remain manual gates. Deterministic DOM, geometry and hardware
readback tests are not browser/native-dialog, GPU, touch or audio-device acceptance.


## Machine-readiness integration acceptance (not yet browser-verified)

- In the separate DOS workspace, explicitly save a disk locally, reload, select it
  for boot, update a guest file and replace the saved revision. In another tab,
  attempt a stale replacement/deletion and verify the conflict preserves the newer
  copy. Exercise quota failure, cancelled dialogs, back/forward cache and download
  completion. Source projects, local disk copies and machine states must stay distinct.
- Download a DOS machine state with guest progress, restore paused, inspect both
  text and graphics, then resume. Confirm Reset warnings and PS/2 mouse behavior
  with authorized software and a suitable guest driver. No mouse driver is bundled.
- Exercise C64 load-only, Auto, RUN/SYS, entitled tab-local firmware and state
  restore. Invalid/foreign states must preserve the running machine. Successful
  restore starts paused/muted without replacing source or the original native
  export. Cancel a pending restore, switch machines and verify no late replacement.
- Run a C64 lesson and reset before its first compiled frame. A later firmware
  frame must not earn Learning evidence. Cancelling reset must keep the original
  run eligible; deliberate rebuild must work normally. Existing earned evidence
  remains historical, not proof of what the reset firmware is doing now.
- Try all seven Learning paths and all six challenges per path, including next/back
  navigation and explicit saved completion. Verify every selector is usable with
  keyboard, screen reader, zoom, mobile keyboard and compact/full-window layouts.
- Private Kiro status must remain passive. Check supported failure guidance without
  exposing tokens, account text or paths, and no automatic retry. A genuine live
  Learn response still requires legitimate account/network access, free allowance
  and explicit source/prompt consent. Offline fake-agent checks are not that proof.

Browser storage/downloads, actual audio devices, pointer handling and accessibility
remain manual gates. No browser restriction or previous deployment denial was retried.



## Atari 2600 native-board acceptance (not yet run in a browser)

- Select Atari 2600, open Atari 2600 import options, and choose the documented
  board for an entitled original cartridge: unbanked 2K/4K, F8, F6 or F4 without
  RAM. Import exact .A26 bytes and Run imported file. Confirm board/size output,
  display, controls, pause/resume, stop and tab-hidden release.
- Reject banked bytes with Unbanked selected, mismatched sizes, extra bytes,
  unsupported formats and >32 KiB before stopping an existing session.
- Import F8, stop, select F4 without importing, then run the retained import. It
  must still run F8. Build & run must remain a 4K source build regardless of the
  import option. Source and saved projects must not change during import.
- Change the board while a slow file read is pending. The previous import stays
  selected and the same filename can be reselected. Switch machine or edit/load
  source while reading and verify stale bytes do not appear later.
- Native Export must preserve every original byte. On reimport, choose the
  board again: raw .A26 files contain no metadata or machine state.
- Verify the labelled board selector and status text in full-window, compact,
  native fallback and screen-reader workflows. No browser pass is implied by
  Node DOM/runtime doubles.
