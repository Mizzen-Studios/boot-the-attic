# Bounded read-only DOS ISO reconstruction

This is new work on `bb42d7dbd4fe108d8acd02eef87b9ea5453f2862`, the reconstructed FAT16 checkpoint. It does not recover the lost historical ISO implementation or Git history. The restored archive and earlier isolated checkouts are unchanged. No remote upload, push or deployment was performed.

## Supported behavior

- Optional D: data CD-ROM, from a private copy of a local ISO9660 image with 2048-byte sectors, at most 32 MiB. Imports check primary-volume, dual-endian fields, path-table consistency, directory/file bounds, cycles, duplicate names and bounded tree complexity before creating a Worker. No host mount, repair, resize or conversion occurs.
- New A: workspaces include source-built GCDROM and SHSUCDX, with explicit secondary-master PIO configuration and D: assignment. An imported raw A: disk is copied byte-for-byte, never injected or reconfigured; it needs its own appropriate CD startup configuration. An exported configured A: disk can be reopened with its ISO.
- Optional B: floppy and C: bounded FAT16 hard disk remain independent and writable. D: ISO downloads are read-only byte copies. The browser-local disk library stores A:/B: floppies only, not C: or D:.
- Schema 4 `.dosstate` contains A:, optional B:/C:, D: and machine state with separate SHA-256 hashes plus a read-only CD profile. Schemas 1–3 remain accepted. Restores start paused and verify live device bytes against every outer media envelope before execution.
- The pinned v86 version already rejects PIO ATA writes to ATAPI, but its ATA DMA paths do not independently enforce that distinction. Original application integration `dos-cdrom-guard.mjs` rejects both command and actual write entrypoints on the one CD device, including after restore. This guard does not modify vendor v86 source or block C: writes.
- Media selection is locked while running/paused or during asynchronous import/export. Original input bytes remain unchanged. Downloads and saved states capture live mounted buffers, not stale pre-restore copies.
- A guest that deliberately ejects D: makes D: export and all-media state capture fail clearly. The session resumes and A:/B:/C: remain available for saving; live CD swapping/ejection is not a supported UI feature. Power off before changing ISO selection.

Bounds: 32 MiB per ISO, 112 MiB maximum raw emulator state, 190,451,712-byte maximum envelope (less than 182 MiB). The raw emulator state also contains media copies, so peak memory is considerably higher than the download size. No mobile or memory-pressure acceptance is claimed.

Snapshot preflight also fixes two allocation-amplification paths found during independent review: overlapping serialized buffer ranges and forged typed-array `args`. It now accepts the pinned save format's ordered, aligned, non-overlapping buffer table and bounded typed-array/Map descriptors only. These checks reduce known malformed-state risks; they do not make arbitrary emulator snapshots a trusted format. Device-schema validation still runs in a fresh stopped Worker.

## Lawful, reproducible drivers

`src/vendor/dos-cdrom` retains official upstream archives, complete relevant original source and licenses, pinned hashes, binaries and the separate marked GCDROM source adaptation. `native/dos-cdrom` contains the offline build and integrity checks, including original failure and successful guest transcripts. Served licence pages link the corresponding source and build inputs.

- GCDROM: official FreeDOS repository package 2.4b (source identifies 2.4a), GPL-2.0-or-later. The only functional change is the legacy base-port fallback constant from `0x80` to `0x1F0`. The original remains intact, the modification is clearly marked, and its exact patch ships alongside it. The unchanged stock source fails to detect this v86 legacy IDE controller; the adaptation enables the secondary-master ATAPI CD.
- SHSUCDX 3.09: official author `adoxa/shsucd` repository at `5ea0787549f60270df5f70a0d6b8d4d9f5cb49da`, author's zlib-style license. Source is unmodified. This is not Microsoft MSCDEX.
- Both drivers rebuild byte-for-byte with the already-retained official NASM 2.16.03 source/toolchain. NASM legacy-macro warnings remain visible in build evidence. The GPL driver change is distinct from the original MIT runtime write guard.
- The ISO and guest diagnostic programs used in tests are original deterministic fixtures, not third-party software/disc images.

## Focused verification

Node 24.22.1 / V8 13.6.233.17-node.58, with `--wasm-num-compilation-tasks=0 --no-wasm-tier-up`. Validation and sandboxing remain enabled.

- ISO unit tests: parsing, malformed structures, 32 MiB bound, copied ownership, schema 4 with every optional B/C combination, hash/profile rejection, cancellation and write-guard isolation.
- Actual FreeDOS Worker: 32 MiB ISO alongside 32 MiB C:, 360 KiB A: and 720 KiB B:. Guest reads text and copies a cross-sector binary to C:, with exact contents verified. DOS file creation on D: and direct ATA/bus-master DMA writes are rejected. The latter diagnostic reads the PCI BAR, so it works after BIOS I/O-port relocation.
- Two paused restores, reads and A:/B:/C: writes after restore, subsequent snapshots, cold reset, no-B/no-C D: assignment, configured-A/ISO reimport, and raw-CD/envelope mismatch rejection. ISO bytes stay identical. Deliberate guest eject confirms failed D export/state does not lose A:/C: files or prevent later writes. 8/8 Workers terminated.
- Genuine guest stock-versus-patched driver comparison: stock fails CD detection; the marked change reads the known ISO file. 2/2 Workers terminated.
- UI protocol: pre-read file bounds, malformed/read-failure retention, last-good private copies, locks, navigation races, independent C:/D:, snapshot-owned mounts, correct `.iso` export and A:/B:-only library saves. Canvas, file loaders and DOM are test doubles, not browser acceptance.
- Driver integrity: 5 checks; licence package: 10 checks with 466 local links byte-verified. Static page: 40 unique IDs and 56 existing dependency hashes. Driver and original diagnostic rebuilds reproduce exact binary bytes.
- Independent source review found the two snapshot preflight issues above. Both have validation-only regression tests and pass real-state restores after repair. The review verified the first fix and focused UI/media/licensing checks; follow-up examination of all emulator internals was not completed. Do not treat this as an exhaustive security audit.

## Fresh full-checkpoint verification

Executable checkpoint `389e7ddf0ff09d71ba62c03f8da0e7d12c2b2aeb` was cloned with no shared Git hardlinks and tested from scratch. `artifacts/dos-iso-reconstruction/full/summary.json` records **809/809 passing records across 101 offline Node entrypoints**, zero failures/cancellations/skips, every companion check, three repeated Room runs, syntax checks and before/after manifest verification. The full run includes all prior genuine DOS floppy/FAT16/snapshot and other offline target tests. Browser acceptance scripts are explicitly excluded, not treated as passing.

Fresh offline rebuilds again reproduced the three vendored driver binaries and both original guest diagnostic binaries. Regenerated tracked artifacts and six synthetic untracked Atari fixtures were preserved in the validation evidence before restoring/cleaning the clone, which is clean. Changes after the executable checkpoint are documentation, evidence and manifest only.

## Reproduce

From `vintage-workbench-ui`:

```sh
node --wasm-num-compilation-tasks=0 --no-wasm-tier-up --test tests/test_dos_iso.mjs tests/test_dos_machine_state.mjs tests/test_dos_workspace_ui.cjs
node --wasm-num-compilation-tasks=0 --no-wasm-tier-up tests/test_dos_iso_wasm.mjs
node --wasm-num-compilation-tasks=0 --no-wasm-tier-up tests/test_dos_cdrom_stock_wasm.mjs
python3 native/dos-cdrom/test_manifest.py
python3 native/dos-cdrom/build.py --nasm /path/to/nasm-2.16.03/nasm --output /tmp/dos-cdrom-build
python3 tests/fixtures/build_cd_diagnostics.py --nasm /path/to/nasm-2.16.03/nasm
python3 scripts/build-licence-index.py --check
```

## Limits and open acceptance

Data ISO9660 primary trees only. Alternate Joliet/Rock Ridge trees, audio CD, multisession, hybrid, encrypted media, El Torito/CD boot and live swapping are not supported/verified. ISO contents are not an OS compatibility guarantee. No broad commercial game, mouse/CD-audio/Sound Blaster/OPL, browser download/rendering, mobile or low-memory acceptance was performed. No ISO or hard-disk IndexedDB library is added. C: still uses only the previously bounded FAT16 layout and A: always boots FreeDOS. Existing browser/device, provenance and release gates remain open.
