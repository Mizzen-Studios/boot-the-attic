# Atari 800 ATR disk workflow

Private engineering milestone based on `49134f2`, isolated branch
`feat/atari800-disk-workflow`. This extends the existing real Atari800 7.2.1 core;
it does not replace disk I/O with a simulated game or host-side sector edits.
No proprietary DOS/game/firmware, automatic upload, deployment or spending.

## What now works

- Import and boot a regular ATR as D1 through the real replacement OS and SIO.
  Read-only is the default. Explicit writable mode changes a separate runtime
  copy; original imported bytes and ordinary native Export remain unchanged.
- Optional replacement BASIC on disk boot, standard 128/256-byte sector geometry,
  logical or upstream-supported padded/physical boot sectors, strict exact sizes,
  3–65,535 sectors and a 16 MiB file limit. Header write protection is respected.
- Exact current-disk capture/export, including software-written sectors and changed
  format geometry. It does not reset, remount or advance the CPU to take a copy.
- Explicit browser-local saved copies with SHA-256 verification, atomic revision
  checks, eight-copy / 64 MiB bounds and defensive snapshots. No autosave, silent
  eviction, source-project changes or automatic network transmission.
- Saved-copy selection is read-only by default. Confirmed deletion uses the exact
  selected revision and leaves live disks and source projects alone. A stale tab
  cannot silently replace or delete a newer saved revision.

## Data safety

Before destructive UI transitions, a potentially writable disk is paused and
its actual bytes compared with the saved/imported baseline. Save and continue,
explicit Discard, Export without closing the decision, and Cancel are distinct.
Cancel preserves the running/recoverable disk. A sticky write-history flag keeps
protection active even when a damaged/unmounted drive later reports read-only.
Deleting a saved revision does not mistakenly make modified runtime bytes clean.

Storage transactions commit before success is reported. Corruption, quotas,
blocked/unavailable IndexedDB, concurrent revisions and interrupted transactions
surface failures without deleting existing copies. A late save is bound to its
captured disk identity and cannot mark a replacement disk saved.

Native mounting stages and preflights a new image before replacing D1. Fault-
injection tests cover filesystem/preflight/mount failures, rollback and flush
errors. Exceptional rollback failure preserves old bytes for export and explicitly
reports D1 unavailable; it does not claim the machine still has a working drive.

CPU failure recovery includes both ordinary frames and the initial boot period:
a disk that writes then JAMs before the factory returns still supplies its exact
written bytes. Worker/browser crashes, timeouts and forced closure cannot promise
recovery or unload-time saves. Browser-local storage can be cleared. Export backups.

Recovery/export validates bounded raw bytes separately from strict import/storage
validation. If software formats a tiny or otherwise unsupported disk geometry,
current bytes remain exportable instead of being destroyed because reimport is
unsupported. Saving/reimporting that image can fail clearly while export stays usable.

## Actual proof and reproduction

Native bridge tests run original emulated 6502 CIO/SIO code, not host memory writes:
read-only denial, header protection, exact sector writes/readback, 128/256-byte
images, format, export/remount and optional BASIC. Original bootable ATR fixtures
and exact exported pairs are retained in `native/atari800-mature/reports/disks/`.
Fifteen native disk checks, twelve existing core checks, three native failure-
injection groups and native/WASM differential fixtures pass. Independent clean
builds produce identical updated runtime bytes:

- JS module SHA-256: `077d5998027dc9250898c2ddfa05ef2ad123a2abdc1daef16ad1abfff337ec9b`
- WASM SHA-256: `9f68b34f4802295537f96e9efa66283cc6af3dfb5cbb31a13c5d192b62b1d3c3`

Production wrapper/Node-worker tests prove boot, joystick-triggered SIO writes,
exact export, cold reimport and disk-driven framebuffer changes, including actual
CPU-JAM recovery. UI and adapter tests exercise cancellation, stale responses,
readonly metadata, raw recovery, saved-copy restore/delete and error paths.
The 23 storage tests use an explicitly simulated IndexedDB transaction protocol,
including near-16 MiB roundtrip, byte tampering, quota and concurrent tabs. They
are not real-browser IndexedDB acceptance.

The full regression passes **507/507 Node tests across 64 entrypoints**, zero
skips, with real NASM/Game Boy fixtures. It includes 139 room integration cases,
37 adapter cases, 12 real disk-workflow tests, 10 media tests and 23 simulated
IndexedDB protocol tests. Nine licence-package checks/387 same-origin links,
five source/runtime-package checks and three product-route tests also pass.
See `artifacts/atari800-disks/verification/` for exact logs;
`workflow/` and `workflow-review/` retain real machine evidence. PNGs are valid
Node-hosted framebuffer captures, not browser screenshots. Earlier mature-core
artifacts remain historical. Build inputs, exact source/notices and served copies
are linked by Licences & source; source-index generation excludes transient caches.

## Still unfinished

This is one ATR D1 boot workflow. The product does not expose hot swapping,
multiple drives, XFD/ATX/copy-protection, tape, cartridges or whole-machine snapshots.
Upstream virtual-sector/SIO handling is not cycle-exact 810/1050 drive CPU emulation.
No bundled DOS means saving BASIC files inside a disk depends on software already
present on the user-provided image. Source projects remain separate from disk writes.

Atari800/Altirra replacement-firmware compatibility limits remain. Acid800 is still
24 passed, 32 failed, 2 skipped on the selected 48 KiB 800/NTSC model. No new broad
commercial-software, original-ROM, browser Worker/CSP/WebGL/audio/IndexedDB, mobile,
long-running or physical-device acceptance is claimed. The seven-system product
is not complete, and public-release/licensing review remains separate.

## Detached-checkout confirmation

A fresh detached checkout of `131d905756d661adc77fe4a44de6fef76b3d87db`
passes **507/507 Node tests across 64 entrypoints**, zero skips, with real
NASM/Game Boy fixtures. Nine licence checks/387 HTTP links, five package checks
and three product-route tests also pass. All 2,711 tracked manifest entries match
before and after. Fresh generated reports were retained before restoring committed
evidence and confirming a clean worktree. An environment reconnect interrupted
the first extra run; the unchanged checkpoint was rerun successfully. The final
follow-up adds confirmation evidence, without changing production code.
