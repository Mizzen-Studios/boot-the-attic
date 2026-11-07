# DOS file sets, shell and durable disk copies

The newer [machine controls and protected saved disks](DOS-MACHINE-COMPLETION.md)
adds CPU/RAM states, reset, PS/2 mouse and a revision-protected local disk library.
The evidence below records the original file-set checkpoint; current acceptance
boundaries and added tests are in that follow-up.

Offline expansion based on private integration `0ed983d`. This is a functional
step beyond single-program demos, not a claim of a complete DOS PC or broad
software compatibility. No deployment, purchase, proprietary DOS/firmware
acquisition, live Kiro call or new third-party dependency occurred.

## Use it

Open **Room → DOS files, shell & disks**. The dedicated workspace opens in a new
tab without changing the room's source or running machine. The room's existing
NASM/.COM creation flow is unchanged.

- **Empty FreeDOS shell** boots COMMAND.COM to a real `A:\>` prompt.
- **Imported file set** takes up to 200 root-directory 8.3 files, with letters,
  digits and underscores. Case is normalized; conflicting names, DOS devices
  and workbench boot/system names are rejected. Each file is at most 2 MiB and
  the whole set must fit the 2.88 MB FAT12 disk alongside FreeDOS. Choose a COM
  or real-mode MZ EXE entry, or start in the shell. Data files are copied intact.
  Nested directory import is not provided. The guest can create directories;
  full-disk copies preserve them. The selected entry rejects Windows NE/PE and
  LE/LX formats. Other files are treated as data and copied unchanged, so a
  user-entered shell command may attempt to run an unqualified executable.
  Header validation is not compatibility certification: DOS memory and drivers
  still determine which programs can run.
- **Download current disk** briefly stops the virtual CPU while copying the
  disk, then preserves the existing running/paused state. Save within your DOS
  application and return to the shell first. Data still only in application
  memory is not a disk save, and an open file or interrupted DOS write can yield
  an incomplete filesystem even though the bytes are copied consistently.
- **Imported workbench disk** reopens a private copy of a previously exported
  2.88 MB image. It boots again and may rerun its saved AUTOEXEC program.
  Disk-only reopening is
  filesystem persistence, not CPU/RAM state restoration. Use a `.dosstate` file
  for the separately implemented full-machine restoration workflow. Other floppy
  geometry,
  hard disks, CD-ROMs and hot swapping are not supported.
- **Enable PC speaker** is explicit and muted by default. It routes PIT channel
  2 mode-3 square-wave frequency plus both port 61 gate bits to Web Audio.
  Pause/stop/restart silence it. This is approximate PC-speaker tone playback,
  not sample-accurate PWM, Sound Blaster, OPL, MIDI or DAC support. PS/2 mouse
  input is now connected in the follow-up, with a guest mouse driver
  required; ordinary keyboard scancodes and US-ASCII touch typing remain.

The follow-up now adds an explicit IndexedDB disk-copy manager and machine-state
downloads. There is still no autosave, source-project mutation, network upload,
or overwrite of an imported original. Power-off asks before losing a live disk;
page navigation
requests the browser's unload warning. Browsers can suppress that warning or kill
a tab without a callback. A download request does not prove that the user saved
the file; the UI explicitly asks them to verify it before discarding the guest.
Import and media selection are disabled while a session is active.

## Implementation boundaries

- Existing pinned v86 WASM, SeaBIOS, FreeDOS and NASM bytes are unchanged.
- Disk geometry and aggregate allocations are bounded before file reading/copying.
  File names cannot inject shell commands. Launch only uses a validated 8.3 name.
- Export never rebuilds the FAT filesystem or drops unrecognized/guest-created
  entries. It copies the exact backing disk after stopping v86. Malformed disk
  geometry is rejected on import; root file reads retain bounded chain checks.
- Worker commands are serialized so pause/export/resume do not race. Pending disk
  requests reject on stop and time out after 15 seconds without discarding the
  running disk. One in-flight RGBA frame and speaker-state message are permitted;
  speaker changes are coalesced. These bounds do not certify hostile guest
  isolation or the browser's total memory/thermal behavior.
- The speaker bridge retains the exact upstream I/O write before checking port 61
  bit 1 as well as bit 0. Upstream's speaker-enable event tests only bit 0, which
  is insufficient to determine audible output. No vendor file was patched.

## Verification

Run from `vintage-workbench-ui`:

```sh
node --test tests/test_dos_workspace.mjs
node tests/test_dos_workspace_ui.cjs
node tests/test_dos_workspace_wasm.mjs
node tests/test_browser_dos.cjs
node tests/test_browser_nasm.cjs
node tests/test_v86_disk_screen.mjs
node tests/test_browser_nasm_wasm.cjs
node tests/test_browser_dos_adapter_wasm.cjs
node tests/test_browser_dos_wasm.cjs
node tests/test_v86_browser_scheduler.cjs
python3 tests/test_browser_dos_static.py
python3 tests/test_v86_csp_patch.py
PYTHONPATH=. python3 tests/test_room_routes.py
```

The new real-Worker probe compiles original NASM code into an MZ executable,
launches it in FreeDOS, reads INPUT.DAT and creates/writes/closes RESULT.DAT through
DOS INT 21h. It checks byte-for-byte data after export/reboot, independent caller
buffers, paused and running exports, actual FreeCOM `echo`/`type` commands across
reboot, PIT frequency, both speaker gates and pause/stop silence. It launches and
terminates five real Workers, including the compiler. No commercial binaries or
proprietary DOS images are part of the probe. `artifacts/dos-workspace/` records
fresh results.

Other tests cover filename/device/system-file protections, MZ bounds and Windows
rejection, capacity preflight, fixed geometry, copied inputs, speaker gesture and
mute/dispose races, request timeout/cancellation, unload warning, discard Cancel,
export failure recovery and UI download requests. These use test doubles where
stated. The actual module Worker, CPU/WASM, BIOS, FreeDOS and NASM execute under
Node; asset reads, DOM, Canvas, Web Audio and downloads are doubles. Real browser
module/CSP/download/audio/mobile acceptance has not been run. No live-browser,
commercial-game or physical-hardware claim is made.

## Provenance still open

This change does not resolve FreeCOM's historical Open Watcom runtime/linkage,
FreeDOS kernel build configuration or NASM/DJGPP source correspondence. Their
existing archives/notices and `../RELEASE-COMPLIANCE.md` gates remain in force.
No new rebuild evidence was obtained, and their current references cannot prove
historical binary correspondence. Keep the repository/history private. Original
workspace, speaker bridge and tests use the project's original-work MIT scope;
that does not relicense or legally clear the combined runtime distribution.

### Fresh-checkout and review qualification

An independent source review and sequential test run found no serious correctness
or data-loss blocker. Its entry-validation wording correction is applied above.
A separate clean clone passed the initial manifest/unit/UI checks, then Node
v24.22.1 crashed in native V8 JIT teardown with
`jit_page_->allocations_.erase(addr) == 1`, before the real-Worker result. The
unchanged Worker test passed its single retry. The Node-only harness now waits
for Worker termination promises before reopening sessions, and that final harness
passed in both source and clone, along with the remaining focused checks. This
is not proof that the intermittent V8 crash is resolved. Initial failure, retry
and final results are all retained in `artifacts/dos-workspace/`; no green-only
clean-checkout or browser-stability claim is intended.
