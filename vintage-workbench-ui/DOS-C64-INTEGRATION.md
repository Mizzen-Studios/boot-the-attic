# Combined DOS and C64 capability checkpoint

Private integration of DOS `6bfe4f1` and C64 `ae82004`, with common base
`0ed983d`. Both histories are retained. There is no deployment, Vercel upload,
new third-party download, spending, proprietary software acquisition or live
Kiro call. The prior C64 deployment-upload denial was not retried.

## Preserved and combined

- All seven runtimes and compilers, clean Room menu, full-window source editing,
  split groups, fallback focus behavior and reviewed Kiro/source boundaries.
- Mature Atari800 with replacement OS/BASIC, protected ATR runtime copies,
  explicit disk save/export, revision checks and cancellable loss decisions.
  Opening the separate DOS tab or switching to C64 cannot silently discard it.
- [DOS file sets and MZ EXE launch, real FreeCOM shell, full disk download/reboot
  and opt-in PC-speaker tones](DOS-WORKSPACE.md). The Room NASM/.COM source path
  stays separate from the dedicated DOS workspace and its filesystem.
- [C64 bounded decimal SYS media, replacement-firmware boot, keyboard/joystick
  modes, both joystick ports and opt-in SID PCM](C64-CAPABILITIES.md). Dirty source
  and original native exports remain separate from machine execution.

Only README and the complete manifest conflicted textually. Room HTML and the
capability plan combine both parents; production room.js remains byte-identical
to the C64 parent. Nine DOS production files and sixteen C64 production/build
files match their respective parents, and 540 other production/source-package
files match the common base. No emulator, media-store or source-store logic was
rewritten by integration. The manual checklist now reflects current Atari/audio
capabilities instead of older preview-only claims.

## Verification

Evidence and exact reproduction commands are in `artifacts/dos-c64-integration/`.
The 70-entrypoint offline Node suite passes 540/540 tests and covers all seven
lanes, actual production
WASM/Workers and deterministic DOM/scene/Web Audio/storage protocol doubles.
It includes new DOS file I/O, shell, disk reopen and speaker tests, C64 SYS/CIA/SID
checks, and Atari disk recovery/revision tests. The room suite has 146 cases,
including new combined-controls and dirty Atari-to-C64 transition tests.

Independent review found no production or merge-specific blocker. It exposed a
same-name ATR import test race: the helper compared only a filename that already
matched the previous import. The helper now waits for a new completed result.
A repeated room run exposed a second test race where C64 native export checked
for a download before its hash completed. It now waits for the exact download
request. Both changes tighten observation; production cancellation/data guards
and assertions are preserved. Initial failures and later results are retained.

C64 Open ROMs release bytes, licence notices and character-font source conversion
were verified again. The source/licence index and 387 local links, Atari package,
56 DOS dependency hashes, v86 patch, product routes and 131 Kiro bridge/policy
tests pass. No live account call is involved in those bridge tests.

## Remaining gates

- Actual browser Worker/CSP/Canvas/WebGL, native dialogs, full-window focus,
  audio devices, disk-download completion, IndexedDB, mobile and accessibility
  acceptance have not run. DOM tests and generated PCM are not these results.
- DOS remains a bounded 2.88 MB FAT12 workspace with basic PIT tones, without
  mouse/full sound hardware, general disk geometry or broad compatibility.
  The earlier DOS branch’s Node/V8 JIT teardown crash remains disclosed; passing
  integration tests do not establish that intermittent host crash is resolved.
- C64 replacement BASIC is incomplete. No disk/tape/cartridge drives, arbitrary
  load addresses, general firmware/game compatibility or machine saves are added.
- Atari’s known Acid800 failures, NES timing/mapper limits and other documented
  whole-machine/peripheral gaps remain. This is not seven completed emulators.
- The bundle is not MIT-only. Open ROMs LGPL/source notices and the existing
  FreeDOS/FreeCOM/NASM/cc65 and combined-distribution provenance gates remain in
  force. Technical checks are not legal clearance. Keep repository/history private.

Follow `MANUAL-TESTING.md` for remaining acceptance. Downloads remain explicit;
source projects, imported originals and live disk state are never treated as the
same save. No automatic upload, disk autosave or public release is introduced.


## Fresh isolated clone confirmation

A no-hardlinks clone of source merge `ae20c00` independently passes 540/540 Node
tests across 70 entrypoints and every documented companion check. All 2,891
manifest entries match before and after testing. Regenerated reports/ATR fixtures
were retained before restoring history; the clone ends clean. See the evidence
folder’s `clean-checkout/`. Follow-up edits add only docs/evidence/manifest.
