# DOS machine controls and protected saved disks

This checkpoint completes several missing DOS workflows on the existing real
v86 + FreeDOS machine. It does **not** claim universal DOS software compatibility,
complete PC audio or a fully qualified browser product. It adds no dependency,
firmware, proprietary program, network service, deployment or paid resource.

## Available in the DOS workspace

Open **Room → DOS files, shell & disks**. Existing NASM builds, COM/MZ file sets,
the FreeCOM shell, keyboard, mode 13h VGA, PC speaker and exact disk downloads
remain. The following controls are now implemented:

- **Download machine state** captures CPU, RAM, device state and the exact
  writable floppy at one stopped-CPU boundary, then returns the existing guest
  to its running/paused state. The `.dosstate` container has an explicit schema,
  exact v86 build/configuration, bounded lengths and SHA-256 for both payloads.
  Imported caller buffers are copied before asynchronous validation. Input and
  mouse buttons are released before capture. It is a consistent machine snapshot,
  not just a copy of source or disk files.
- **Restore CPU, memory and disk** verifies the container before creating a
  Worker. It restores only into a fresh, stopped machine, never over a live guest.
  Restoration starts **paused**, allowing the user to review the screen before
  Resume. Both VGA text and mode 13h graphics restore, together with execution
  position. Corrupt, foreign-version or incompatible configurations are rejected.
  Save-state files can contain everything in guest RAM and on its disk; keep them
  private. No cross-runtime migration or general hostile-snapshot certification
  is claimed.
- **Reset PC** preserves the mounted disk but resets the emulated machine. It
  requires an explicit warning because unsaved RAM and interrupted filesystem
  writes can be lost or damaged. A paused machine remains paused after reset.
- **Enable mouse** sends relative movement and left/middle/right buttons over
  the real emulated PS/2 controller. Move the pointer over the flat screen, or
  drag with touch. Pointer cancellation, blur, pause and capture release buttons.
  DOS software still needs a guest mouse driver; none is added or implicitly
  downloaded. No pointer lock, host permission request or physical-device claim.
- **Browser-local saved disks** provides explicit Save as new, Select for next
  boot, Replace selected revision, Download selected copy, Refresh and Delete. Each copy is an exact
  2.88 MB image, separate from source projects and CPU snapshots. IndexedDB opens
  only after a storage action, not at page load. SHA-256 validation, atomic
  revision comparisons and quota/failure handling prevent stale tabs from
  overwriting newer copies. Replacement/deletion ask for confirmation; no
  automatic eviction, autosave or upload occurs. Up to eight copies are retained.
  Browser data clearing can remove them, so downloaded backups remain advisable.

Save inside DOS and return to its prompt before disk-only copies. The emulator
resumes after capture, so later guest writes are not included in a saved copy.
A machine-state download does preserve unsaved guest RAM. Neither a download
request nor an accepted browser save prompt proves that a user kept the file.

## Validation

Commands from `vintage-workbench-ui`:

```sh
node --test tests/test_dos_machine_state.mjs tests/test_dos_disk_store.mjs tests/test_dos_disk_library.mjs tests/test_dos_workspace.mjs tests/test_atari800_disk_store.mjs
node tests/test_dos_workspace_ui.cjs
node tests/test_dos_machine_state_wasm.mjs
node tests/test_dos_workspace_wasm.mjs
node tests/test_dos_disk_persistence_wasm.mjs
node tests/test_browser_dos.cjs
node tests/test_browser_nasm.cjs
node tests/test_v86_disk_screen.mjs
python3 tests/test_browser_dos_static.py
python3 tests/test_v86_csp_patch.py
```

`test_dos_machine_state_wasm.mjs` runs the production Worker, pinned v86 WASM,
SeaBIOS, FreeDOS and real DOS NASM build under Node. Original assembly diagnostics
prove execution-position/RAM restoration, text and mode 13h framebuffer restore,
running/paused captures, reset, actual guest PS/2 button/movement packets, and
corruption rejection before Worker creation. All eight Workers are awaited on
termination. The state test produces an approximately 11 MB container without
persisting its guest RAM to the repository. The file-loading and Canvas surfaces
are test doubles. The separate workspace test exercises actual DOS data-file
writes, disk export/reboot, MZ EXE execution and PC-speaker signal behavior.

Unit tests cover version/length/hash rejection, immutable input copies, stop and
dispose cancellation, input bounds/release, persistence corruption/quota/abort,
revision races, stale selection, failed saves, deletion confirmation and busy UI
locking, speaker toggles during storage operations and back/forward-cache
recovery. Stale import/download completions cannot modify the restored page.
IndexedDB tests model transaction semantics but are not real-browser
persistence acceptance. Existing Atari storage regression tests are unchanged.

A real headless Chromium launch was attempted with its sandbox enabled. It
failed **before opening the page** because the environment rejected the browser's
process-singleton `socket()` with `Operation not permitted`; Chromium also found
its default crash-report configuration read-only. No sandbox-disabling or
restriction-bypassing retry was made. Actual browser modules/CSP, downloads,
IndexedDB reload/multi-tab behavior, audio, WebGL and mobile-device acceptance
remain unverified here. Node results do not replace these checks.

## Remaining scope

The media lane remains a fixed 2.88 MB FAT12 A: workspace: no arbitrary floppy
geometry, mounted hard disks/CDs, nested host-directory import or hot swapping.
Guest-created directories are preserved by full-disk/state copies. The room's
source/build lane remains COM-oriented; the dedicated workspace runs qualified
real-mode MZ executables. FreeDOS differs from MS-DOS; protected-mode and broad
commercial-game compatibility need explicit qualification. Sound Blaster, OPL,
MIDI and DAC output remain unconnected, and the PC speaker is approximate.
Cross-version save states, browser/mobile acceptance and long-run performance
remain open. Existing FreeCOM/Open Watcom, FreeDOS build correspondence and
NASM/DJGPP distribution provenance gates are unchanged. Keep the history private
pending the existing release/compliance review.
