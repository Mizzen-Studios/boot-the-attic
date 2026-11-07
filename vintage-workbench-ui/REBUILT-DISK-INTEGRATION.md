# Rebuilt DOS/C64 disk integration

This is a new local integration of independently rebuilt DOS and C64 changes on the exact recovered `f4ffa40a504ce1a4c455a571afa74f8cad430fd2` source tree. It does **not** recover the later lost commits, their full feature set, or original Git ancestry. The recovered original archive and canonical recovered directory remain unchanged.

## Source provenance

The original tree is `5a5465f213cda3fe170727d288710db8286ca31d` (3,407 tracked files). DOS synthetic baseline `a5d3b9d20938c863fd60a36f8cec930aa2af8bff` and C64 synthetic baseline `3d8dff6001f7430b05962c42061686b832ac340e` both have that exact tree. The DOS reconstruction is `489f7c45c6113f9d4422675eb9b8358231937422`; the C64 reconstruction is `fcc1bbabaab7084362b12b3143dede75c836a9bb`, cherry-picked with attribution as `931d33095050e43d8ede584b0f31d1aa91f218cb`.

The supplied changes have no overlapping changed paths and merged without textual conflicts. C64 Room guards and their test harness are retained. DOS changes the standalone DOS page and shared runtime modules, not Room's source-workflow controls. The manifest is regenerated from all tracked paths, rather than keeping either branch's partial state. See `artifacts/rebuilt-disk-integration/provenance.json`.

## Combined behavior

- DOS: five standard FAT12 geometries, A: boot plus optional B: data media, per-drive save/export, dual-disk snapshots, and live-buffer capture that retains guest writes after restore. The expanded controls are on the standalone DOS page. See [DOS reconstruction](DOS-MEDIA-RECONSTRUCTION.md).
- C64: explicit writable D64 copies, current-D64 download, discard warnings, bounded firmware/core-bound `.slvice` snapshots, and candidate restore that keeps the old session until success. Restores start paused/muted. See [C64 reconstruction](C64-PERSISTENCE-RECOVERY.md).
- Existing source projects, chips C64 lane, seven-system compilers/runtimes, learning evidence and protected Atari ATR workflows remain separate from imported disk bytes.

## Verification

A fresh no-hardlinks clone of source/test checkpoint `952121a` passes **786/786 Node records across all 95 offline entrypoints**, with zero failed, skipped or cancelled. Host: Node 24.22.1 / V8 13.6.233.17-node.58; flags: `--wasm-num-compilation-tasks=0 --no-wasm-tier-up`; test concurrency 1. Real NASM, the supplied homebrew Game Boy fixture and Learning/joystick evidence generation were enabled. No sandbox or validation was disabled.

All companion checks pass: 148 bridge/policy tests, three product routes, nine licence checks with 422 verified local links, five Atari and five VICE package checks, firmware identities, licence index, DOS static/dependency checks, v86 patch audit and syntax checks for all 30 changed JS/MJS/CJS files. The 148-case deterministic Room suite plus six VICE Room tests pass three sequential repeats. Focused/repeated assertions overlap the aggregate.

The manifest covers all 3,439 tracked source-checkpoint files other than itself and passes before and after testing. Thirteen regenerated historical reports and six newly generated ATR fixtures were preserved separately before restoring the test clone to a clean state. Every one of the 3,407 canonical recovered original files also still matches its archived Git blob hash.

Independent read-only review found no blocking correctness defects. It separately passed 96 focused combined records, 23 native records, VICE/licence/package/static checks and the combined manifest. See `artifacts/rebuilt-disk-integration/independent-review/` and `full/` for scope and logs.

The full aggregate applies to the executed configured host, not default-host reliability, browser behavior or performance. The two actual-browser acceptance scripts and historical native-host DOSBox API tests are not part of this offline browser-local suite. Final changes after `952121a` are documentation, evidence and manifest only. Earlier reconstruction branch reports retain their original focused scope.

## Remaining limits

This checkpoint does not implement DOS FAT16 hard disks, ISO CD-ROM/four-drive sessions, hot-swap, or C64 tape/cartridge snapshots, disk library/autosave or multi-disk UI. Real guest SAVE/CLOSE through a genuine 1541 DOS ROM is unverified. Native write tests use VICE virtual-drive/disk-image APIs; D64 snapshot tests use an inert original firmware fixture.

Actual browser Worker/CSP/Canvas/WebGL, browser storage durability, downloads, mobile/physical input and audio-device acceptance remain open. Node-hosted tests with protocol doubles are not browser evidence. Default-host reliability, broad software compatibility, live Kiro account acceptance and licensing/release gates remain open. No remote write or deployment is part of this integration.

For any later authorized publication, apply the baseline-relative patch on authenticated original upstream ancestry. Never represent the local synthetic baseline as the recovered original commit or force-push it over upstream history.
