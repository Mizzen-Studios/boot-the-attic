# DOS floppy reconstruction checkpoint

This is newly rebuilt code on the verified `f4ffa40a504ce1a4c455a571afa74f8cad430fd2` source snapshot. It is **not** recovery of the later lost DOS implementation or its Git history. The canonical recovered directory and original archive were not changed. The new local baseline commit is `a5d3b9d20938c863fd60a36f8cec930aa2af8bff`; its root tree exactly matches the recovered tree `5a5465f213cda3fe170727d288710db8286ca31d` (3,407 files). No remote write or deployment was made by this reconstruction task.

## Rebuilt capabilities

- Five bounded FAT12 geometries: 360 KiB (368,640 bytes), 720 KiB (737,280), 1.2 MiB (1,228,800), 1.44 MiB (1,474,560), and 2.88 MiB (2,949,120). The familiar formatted capacities are labels; exact byte counts are authoritative.
- A: can boot a new FreeDOS workspace or an imported compatible floppy. B: can mount a newly created blank data floppy or an imported compatible floppy. Different A:/B: sizes are supported.
- The standalone DOS page has new A: size, optional B: media, import destination, and export/save drive controls. Change media only while the session is stopped. Neither import nor boot rewrites the caller's original bytes.
- Both drives are private, writable copies. Download/save each disk separately to preserve guest files, or save one machine state containing CPU/RAM/devices and both disks. There is no autosave or upload.
- Version 1 single-floppy machine states remain readable. Version 2 dual-floppy states include bounded lengths and SHA-256 hashes for A:, B: and the v86 state. Restore is paused and requires the pinned runtime.
- The eight-record browser-local disk store now accepts the five geometries without changing its schema, maximum per-disk size or maximum total byte budget. Revision/concurrency, integrity, and no-eviction protections remain.

## Write-after-restore defect repaired

The pinned v86 implementation replaces each floppy SyncBuffer's backing ArrayBuffer when restoring a machine state. The earlier Worker kept exporting the original boot array, which could silently omit guest writes made after restore. Exports, file reads and later snapshots now use `get_disk_fda()` / `get_disk_fdb()` to capture the **live mounted buffers**. A restored raw-device image must also match the separately hashed snapshot disk envelope before the guest is allowed to resume.

No image is silently resized, reformatted, repaired or normalized. Unsupported file sizes/BPB layouts are rejected. FAT12 file reads have bounded allocations, cluster-range checks, cycle detection and end-of-chain checks. Small-format file-set preparation reserves all five FreeDOS boot/readiness directory entries before starting a Worker.

## Fresh verification

Evidence is in `artifacts/dos-media-reconstruction/`:

- `unit-ui.txt`: 68/68 focused Node test records across adapter/compiler protocol, media, snapshots, storage, disk library, standalone UI protocol, geometry and VGA checks; zero failed, skipped or cancelled.
- `real-worker.json` and `.txt`: all five sizes boot in real FreeDOS as A:, read seeded B: files, write guest files, restore twice, write **after** restore to both drives, capture those writes in the next snapshot, cold-reset without losing disk changes, and reopen hash-identical browser-store copies. Mixed 360 KiB A:/2.88 MiB B: restore and deliberately inconsistent raw-device/envelope rejection also pass. 18/18 Workers terminated.
- `legacy-runtime.txt`: 9/9 native regression records, including actual NASM pipeline/adapter, FreeDOS COM/MZ EXE/file/shell/media/speaker behavior and all six expanded DOS lesson cases. Zero skipped.
- `legacy-state-worker.json` / `.txt`: real v86/NASM CPU/RAM, text and mode 13h graphics restore, paused restore, reset, corruption rejection and PS/2 packets; 8/8 Workers terminated.
- `legacy-persistence-worker.json` / `.txt`: existing actual-FreeDOS guest-write/export/store-reopen/reboot test; 2/2 Workers terminated.
- `static.txt`: 33 unique page IDs, local links and 56 pinned dependency hashes verified.

Host: Node 24.22.1, V8 13.6.233.17-node.58. Main final runs use `--wasm-num-compilation-tasks=0 --no-wasm-tier-up`, the recovered project's documented configured-host settings. The separate legacy persistence check also passed with `--wasm-num-compilation-tasks=1 --wasm-lazy-compilation`. Validation/sandboxing remain enabled. Earlier documented default-host reliability limitations are not claimed fixed.

An independent read-only review found no blocking correctness issues. It separately reran unit/UI/static checks and a real 720 KiB/mixed-size/restore-integrity subset (6/6 Workers terminated). Its two minor disk-library wording observations were corrected and the final 68-record focused suite was rerun.

One broadened legacy test initially expected the old “exactly 2.88 MB” error string. Its assertion was updated to the new bounded FAT12 diagnostic; validation was not weakened.

## Reproduce

From `vintage-workbench-ui`:

```sh
node --wasm-num-compilation-tasks=0 --no-wasm-tier-up --test \
  tests/test_browser_dos.cjs tests/test_browser_nasm.cjs \
  tests/test_dos_workspace.mjs tests/test_dos_machine_state.mjs \
  tests/test_dos_disk_store.mjs tests/test_dos_disk_library.mjs \
  tests/test_dos_workspace_ui.cjs tests/test_dos_multimedia.mjs \
  tests/test_v86_disk_screen.mjs
node --wasm-num-compilation-tasks=0 --no-wasm-tier-up tests/test_dos_multimedia_wasm.mjs
node --wasm-num-compilation-tasks=0 --no-wasm-tier-up tests/test_dos_machine_state_wasm.mjs
node --wasm-num-compilation-tasks=0 --no-wasm-tier-up tests/test_dos_disk_persistence_wasm.mjs
node --wasm-num-compilation-tasks=0 --no-wasm-tier-up --test \
  tests/test_browser_dos_adapter_wasm.cjs tests/test_browser_nasm_wasm.cjs \
  tests/test_dos_workspace_wasm.mjs tests/test_learning_expansion_dos.mjs
python3 tests/test_browser_dos_static.py
```

## Open limits

This first checkpoint does **not** rebuild FAT16 hard disks, ISO CD-ROM, a four-drive session, hot-swapping or a read-only drive option. The recovered FreeDOS assets do not include a CD-ROM driver/MSCDEX replacement, and no new third-party runtime binary was fetched. Those later historical capabilities need a separate bounded implementation and real-guest proof.

Only the listed standard BPB layouts are accepted, not every possible floppy image with those byte sizes. Root file-set imports retain their original DOS 8.3 and executable limits. Smaller floppies have less capacity. There is no broad commercial-software, arbitrary corrupted filesystem, or cross-runtime snapshot compatibility claim.

Canvas, asset loading and IndexedDB are protocol doubles around the real CPU/WASM/FreeDOS. Actual browser rendering, physical/mobile input, downloads, browser IndexedDB durability/quota/private mode, and browser crash recovery remain unverified. This was the focused DOS suite, not a new all-seven-system aggregate or the lost historical 990-check run.
