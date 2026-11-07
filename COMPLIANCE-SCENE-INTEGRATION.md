# Private compliance and scene integration

This checkpoint merges compliance `ce8c7e8ec73e33162a4b058ced25214e5b537524`
with scene `24c6cb3f7f7de2df87a0815cdfd5b8731ceeac96`, both descended from
`84259a6fec4ad482ea8f04ca63e8ef8f748fce62`. Both actual histories are retained
as merge parents. Integration, documentation and regression work are
assistant-authored, not new Kiro authorship or a live model receipt.

## Preserved scope

- Original project contributions retain the scoped root MIT licence. `LICENSE`
  and `LICENSING.md` are unchanged from compliance. Third-party terms are not
  converted to MIT; this is not a permissive-only distribution.
- All **309 vendored files** match the compliance input byte for byte, including
  complete source archives, per-file notices, runtime binaries, provenance and
  the documented six-unused-firmware-only v86 source repack. No input file was
  removed. The browser licence index still exposes every vendor file and nine
  original C64/Atari source/build inputs.
- Scene touch feedback, first-paint hiding of the legacy selector, empty-room
  bounded camera drag/spring return, rainy window, brass lamp and olive boards
  are retained from the scene input. Physical screens and portrait placement
  remain. The licence link stays separate from the clipped machine selector;
  the focused editor has another link under Build details.
- All seven native targets retain their existing limits: DOS, Game Boy, NES,
  C64, Atari 2600, ZX Spectrum and Atari 800. Compiler/emulator/Worker source,
  native build inputs, guide/Kiro implementation and `.kiro` scaffolding are
  unchanged from the common baseline. One stale Atari 800 display-only label
  was corrected to describe the implemented ROM-free ANTIC E/F XEX lane.
- Only `room.html` and `room-immersive.css` combine product changes from both
  inputs. Scene modules match the scene input; vendor files match compliance.
  `artifacts/compliance-scene-integration/preservation.json` records the exact
  checked groups. Historical input test logs and genuine Kiro receipts remain.

## Offline validation

Evidence is in `vintage-workbench-ui/artifacts/compliance-scene-integration/`.
The initial combined tree passed:

- 216/216 Node tests across the full 47-file offline product suite, no skips.
- 131/131 private bridge/policy tests using fake account/agent fixtures.
- 9/9 licence-package tests and all 326 unique local licence/source URLs fetched
  over loopback HTTP with exact-byte checks and restrictive CSP headers.
- Three static product-route tests, 56 DOS dependency hashes and deterministic
  v86 CSP verification; pinned esbuild 0.28.2 exactly reproduced Atari CPU output.
- 22,214 real Three.js geometry/raycast/projection assertions, 39 loft-detail
  assertions and 35 pointer-lifecycle assertions. Static accessibility contracts
  now total 34 after guarding the Atari label correction.
- Desktop and portrait scene export inventories exactly match the scene input.
  These use actual Three.js geometry with a renderer stub, not WebGL or browser
  screenshots. Geometry budgets do not measure device GPU performance.

Independent source review found no merge regression. Its focused Node/licence
checks passed. A fresh detached checkout of source merge `4b13686` verified all 2,259 tracked
manifest entries before tests, then passed the full 216-test Node suite, 131-test
bridge suite, 9 licence tests with 326 HTTP links, three route tests, 56 dependency
hashes, CSP integrity and exact pinned CPU rebuild. This final tested source
includes the Atari label correction. After restoring only four known generated
historical DOS timing files, all hashes matched again and the checkout was clean.
Later final changes only record this evidence, documentation and the manifest. Root `MANIFEST.json`
covers every tracked file except itself and must be checked before tests rewrite
historical DOS timing artifacts. Those artifacts are restored, not relabelled.

## Explicitly unverified or gated

The full **offline product** suite excludes the separate Playwright browser
acceptance scripts and retained historical native DOSBox-server tests. No actual
browser/WebGL, phone, screen reader, first-paint rendering, pointer retargeting,
native pinch zoom, download UI, physical hardware or live Kiro login/chat was
verified here. CSS tests inspect source contracts, not computed visibility.
Use the browser checklist in `vintage-workbench-ui/SCENE-TOUCH-CAMERA.md` and the
room's manual test document; include licence-link access on narrow layouts.

All six unresolved gates in `RELEASE-COMPLIANCE.md` remain: historical DJGPP,
FreeCOM/Open Watcom and kernel build/source correspondence, cc65 WASI runtime
identity, remaining dependency provenance, ownership/compatibility review and
private-history protection. Source retention and passing tests do not constitute
legal clearance. Public release is **not cleared**. Keep the repository private;
never publish its ancestry. No deployment, publication, submission, sign-in,
live model request, spending or video was performed by this integration.
