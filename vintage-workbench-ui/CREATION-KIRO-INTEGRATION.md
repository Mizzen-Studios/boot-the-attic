# First creation, reviewed Kiro and seven-target workbench

This private integration combines these actual source histories:

- Atari 800 and revised portrait workstations: `b7fb26167d44e9c23bbb9612d1a0cff76396eb0f`.
- Reviewed Kiro source proposals: `21e86f282e8e18ce38ac36725f710ae9ed6988af`.
- Optional first-creation guide and its focus correction: `12b7270653045253c1d0055e8812c080a2eccddf`.

The first merge is `241781ed78e175685fc0ebe8b3074f0af3c1c2de`; the following
merge includes the guide. All input commits remain in ancestry. The current
package is identified by Git HEAD and root MANIFEST.json, not a claimed remote
commit identity. GitHub backups may have different commit hashes when the exact
files and parent graph are re-created by the backup API.

## Integrated experience

Both optional tools live inside the physical modern code monitor. **First
creation** opens the account-free Ghost Garden lesson and closes **Your Kiro**.
**Your Kiro** closes the lesson without resetting its checks. Programmatic closes
preserve the initiating control's focus. Explicit Code/skip controls return to
the source editor; Close guide returns to its opener. The code header wraps
within the existing physical screen plane.

Panel switches do not edit source, start builds, stop the running program, send
requests, clear proposals or save projects. They release captured play keys.
Pending Kiro responses do not reopen a hidden panel. Source/revision checks still
prevent applying an answer over later lesson edits, and approved Kiro edits
refresh the guide's session state. Existing cancellation, machine-switch,
import/export and guarded-undo behavior remains in place.

The Kiro branch previously classified Atari 800 as a planned preview. This
integration adds its strict single-source ca65/XEX constraints, ROM-free ANTIC
E/F bitmap capabilities and hardware exclusions. All seven implemented targets
now have proposal guidance. This does not establish general Atari compatibility,
model-generated code quality or live-account acceptance.

The lower modern workstation, raised vintage workstation, distinct Atari 800
hardware and native physical screen geometry are unchanged from `b7fb261`.
Both feature test suites are retained. The obsolete test asserting Atari could
not enter Kiro proposals was updated to require sharing/apply approval before
its now-implemented local XEX build/run.

## Provenance and boundaries

This merge, target-guidance correction and its tests are assistant-authored.
Root `.kiro/` specifications remain assistant-authored configuration. The steering
file's obsolete Atari-preview statement was corrected with attribution. Its
presence is not proof of a Kiro spec run, hook execution or model request.
[KIRO-PROVENANCE.md](../KIRO-PROVENANCE.md) indexes the actual preserved historical
Kiro receipts and later assistant work. Historical feature evidence retains its
original scope and is not overwritten with integration results.

Fresh evidence is under `artifacts/creation-kiro-integration/`. Node runs real
local compilers, emulators and production Workers, and tests room/guide/panel
state with DOM and renderer doubles. The new Atari proposal test uses an explicit
assistant fixture, real ca65/ld65 WASM and 6502/ANTIC execution, proves changed
pixels and identical native-byte/frame replay, and disables network fetch.
The real Game Boy guide and proposal tests use RGBDS/binjgb; the guide verifies
an exact 16-pixel sprite move and matching exported/reimported frames.
Python tests use fake private agents and local loopback HTTP, never a live Kiro
CLI login or inference request.

The final offline pass is **214/214 Node tests across 45 files**, zero failures
and zero skips, including 89 room UI cases, 39 proposal contract cases and six
new cross-panel tests. The bridge/policy/private suite passes all 131 Python
tests. Three product-route cases, 50 DOS dependency hashes, deterministic v86 CSP
checks, syntax and exact pinned CPU source rebuild pass. Independent read-only
review found no remaining scoped code/focus/cancellation/privacy blocker.

See `verification.json` for exact final counts, `node-files.txt` for the complete
nonbrowser suite and `commands.txt` for reproduction. Manifest verification must
run before tests that regenerate older tracked timing artifacts. Those historical
DOS artifacts are restored afterward; fresh complete test output stays here.
The Atari CPU rebuild uses the already-installed pinned esbuild 0.28.2 and must
reproduce the committed CPU and build-input files exactly.

## Remaining acceptance gates

- Real browser/CSP, WebGL, phone layout/input, text zoom, screen reader and actual
  download/file-picker acceptance remain unverified. Deterministic geometry and
  DOM checks do not replace them.
- Genuine own-account Kiro sign-in, free-credit accounting and full live protocol
  acceptance remain unverified. The previously denied authentication route was
  not retried, and no new model request or spending occurred.
- Atari remains a narrow ROM-free bitmap homebrew lane without OS/BASIC, POKEY,
  sprites, interrupts or general compatibility. External emulators and physical
  devices are unverified. See BROWSER-ATARI800.md for all limits.
- Combined-licence/public-release review is still required. Nothing was deployed,
  publicly released or submitted. Video remains deferred.

Manual follow-up should exercise repeated Guide/Kiro/Code switches, paused
lesson recovery across all targets, stale proposal rejection after lesson edits,
real source export/download/reimport, and keyboard focus on both physical screens.

## Fresh-checkout confirmation

A detached worktree of `12089a7f6bcad95fd9d179e632577ddaa73db3c8` verified all
2,140 tracked file hashes before running the complete regression again. It passed
214/214 Node tests across 45 files with zero failures/skips, all 131 Python bridge
cases, product routes/dependency/CSP checks and the identical Atari CPU source
rebuild. Logs use the `clean-` prefix. Source-preservation checks separately confirm
all three input histories remain ancestors, Atari/portrait geometry and execution
files are unchanged, and historical Kiro/guide evidence is preserved byte-for-byte.
Later commits add only this evidence, documentation and regenerated manifest.
