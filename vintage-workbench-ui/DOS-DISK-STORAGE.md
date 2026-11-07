# Protected browser-local DOS disks

The standalone DOS workspace can keep **explicitly saved disk copies in this
browser**, separate from source projects, Atari disks and whole-machine snapshots.
This is an extension of the protected Atari storage design, using a dedicated DOS
IndexedDB database. No runtime, firmware or third-party dependency was added.

## Workflow

Save within your DOS program and return to the prompt first. Then use **Browser-local
saved disks → Save current disk as new copy**. A save captures the exact mounted
2.88 MB disk through the adapter's stopped-CPU export. It does not rebuild its FAT
filesystem, overwrite imported originals, or include unsaved application memory.
The CPU can continue after capture, so later writes require another explicit save.

**Refresh saved disks** opens the local list. Selecting a saved disk and choosing
**Select for next boot** requires the DOS session to be off. Power on reboots a
private copy; it does not resume CPU state, and saved AUTOEXEC commands may run
again. The saved revision remains unchanged until explicitly replaced.

**Download selected copy** requests the exact saved bytes without booting them or
changing the live guest. Verify the download completed before deleting a backup.

**Replace selected revision** and **Delete selected revision** ask for confirmation
of that filename and revision. A newer revision from another tab cannot silently
be replaced, deleted or selected from a stale list. Save as a new copy or refresh
when the UI reports a conflict. No automatic eviction, overwrite-by-filename,
source mutation, upload, background save or unload-time save occurs.

Keep downloaded backups. Browser storage can be cleared or become unavailable.
The app does not promise recovery after a killed/crashed tab. Its conservative
power-off/navigation protection remains in place even after saving a capture.
An open DOS file or interrupted guest write can still produce an incomplete
filesystem; consistent bytes are not a guarantee that DOS finished saving.

## Storage guarantees and limits

- Up to eight copies, each exactly 2,949,120 bytes, using the existing supported
  workbench FAT12 geometry. Duplicate filenames create separate IDs.
- Inputs and outputs use independent byte copies. SHA-256 verifies saved bytes
  on read/list and before changes. Invalid metadata, geometry or hashes fail
  without repairing or deleting existing copies.
- Replace/delete require the exact prior revision. The final readwrite transaction
  compares the complete verified snapshot before changing it, including byte
  changes that did not advance a revision. Unrelated concurrent changes may also
  conservatively require retrying from a refreshed list.
- Writes report success only after transaction completion, not request success.
  Quota, abort, blocked access and storage failure preserve earlier copies.
  A successful save remains clearly reported as committed if only the following
  list refresh fails.
- Disk storage opens only on an explicit library action. It never touches project
  storage. Corruption cannot trigger a database reset or silent migration.
- Storage validation is intentionally stricter than raw export. If guest software
  changes unsupported geometry or destroys a boot signature, save/reimport can
  fail while the existing raw disk download remains available for recovery.

## Integration contract

`createDosDiskLibrary` renders inside a supplied root and accepts the adapter,
`onSelectDisk(record)`, `say`, `onBusy`, `canSelect` and `canCapture`. Selection
provides independent bytes plus ID/revision metadata without starting the machine.
`update()` refreshes control availability; `close()` cancels late completions.
The host includes storage busy state in its other operation guards. Conversely,
`canSelect` and `canCapture` report *other* host operations and must not include
this module's own busy flag, because they are rechecked during a storage action.

The only stylesheet addition is `src/dos-disk-library.css`. No shared room source
or page wiring is included in the module's first commit; the DOS expansion wires
it into the standalone workspace.

## Verification

From `vintage-workbench-ui`:

```sh
node --test tests/test_dos_disk_store.mjs tests/test_dos_disk_library.mjs tests/test_atari800_disk_store.mjs
node tests/test_dos_disk_persistence_wasm.mjs
```

The first command passes 58 tests: 23 DOS storage cases, 12 DOM protocol cases
and 23 unchanged Atari storage cases. Coverage includes quotas, corrupt bytes and
metadata, closure during capture/open/write, transaction abort, two-tab revision
conflicts, cancelled replace/delete, repeated actions, stale selection, external
operation locks, and committed saves followed by failed list refreshes.

The real-Worker test writes `LOCAL.TXT` through FreeCOM, captures and commits the
disk through the production store, reopens storage, boots the saved bytes in a
new v86/FreeDOS Worker and reads the file again through FreeCOM. Its IndexedDB is
explicitly a transaction-protocol double, not a real browser. The JSON report
records exact bytes/hash and remaining limits in `artifacts/dos-disk-storage/`.

Real-browser IndexedDB reload, private-mode, quota, multi-tab, module/CSP, mobile,
keyboard, download completion and accessibility/device acceptance remain open.
No public deployment, broad DOS compatibility or release-provenance clearance
is claimed by these tests.
