# Browser-local project and learning storage

Source Project disks and saved learning records use an IndexedDB document authority.
Each read/compare/update happens in one transaction. Only transaction completion
reports a saved result; request success followed by abort is a failure. Different
project slots and lesson records merge without depending on localStorage cache
visibility or Web Locks. This does not change Atari/DOS native disk-image storage.

## Loading and saving source

Project disks reads asynchronously and shows pending state. Closing it cancels a
late display result, not any committed save. Load re-reads the selected slot and
checks that the editor, runtime, dialog and storage intent have not changed while
waiting. Only an accepted Load or committed Save grants an editor baseline.
Browsing the list or refreshing a saved label never grants overwrite permission.
A differing stale same-slot save is refused. Keep editing, export a backup, use a
new project name, or explicitly load the latest copy before editing it. Every file
in a source workspace participates in content comparison.

Save captures the current source and baseline before awaiting storage. Later edits
remain unsaved even if that older snapshot commits. Duplicate Save actions are
ignored while pending. The saved label refreshes on explicit list reads and window
focus, but it is informational: the transaction rechecks the baseline regardless.

## Upgrade and recovery

Close or reload **all older workbench tabs before using upgraded storage**. The
first successful authority initialization validates and imports the corresponding
legacy localStorage payload once, including empty state. Concurrent initializers
recheck the authority transactionally. A retained initialized marker prevents
remigration after Clear. Legacy source-project and learning bytes are not deleted;
an upgrade recovery copy also remains in IndexedDB.

An unmodified older app can still change its legacy key. It does not participate
in this protocol. The upgraded app cannot promise atomic coexistence or silently
merge those edits into newer records. A detected mismatch is reported rather than
used as replacement authority. Keep old tabs' unsaved source open and export it,
then close/reload those tabs. Preserve browser data for recovery. Use **Export upgrade recovery copies** to start a local JSON download containing
separately labeled original, previously acknowledged and currently observed legacy
bytes. Confirm that download is saved. **Keep using current saved records** then
re-reads the recovery snapshot before confirmation and transactionally checks it
again. A changed snapshot requires a new export/decision. This explicitly keeps
current records instead of importing older-version edits; it changes only recovery
acknowledgment metadata, grants no project overwrite baseline, and retains all raw
copies. The history is bounded; hitting its limit refuses the action without
purging a copy. Failed/aborted acknowledgment is not success. There is no automatic
merge, backup restore or backup-purge feature. Do not clear
site data as a repair step: that can remove current data and recovery copies.

**Clear current learning records** confirms an authoritative revision and keeps
legacy recovery bytes. Both its confirmation and result disclose that boundary.
It does not delete source projects, emulator state, native disks or session checks.
Source-project backups are never silently purged.

## Failure and limits

Corrupt/foreign/oversized legacy payloads, unavailable storage, blocked opens,
quota errors, closed connections and transaction aborts surface errors without
resetting the database or discarding legacy bytes. No localStorage write fallback
is used. Editing, exporting source and running native programs remain available.
An error is not a successful save or Clear. Browser/profile/address boundaries,
site-data clearing, eviction and device failure remain outside this guarantee.
Export important source projects to a separate location.

Protocol and UI-double tests are not a browser-isolation certificate. Release
acceptance must exercise separate real browser connections, fresh readers, stale
same-slot conflicts, Clear races, migration, aborts and preserved native workflows.
