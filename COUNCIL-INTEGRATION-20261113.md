# 13 November 2026 integration review

This private development increment starts from commit
`f6c0704e72a44a5f4f239a60b73c69b1a24f6064`, tree
`8213f01f2624505f8b13ff5efad26a1e06307446`. It combines four independently reviewed
changes. It is not a submission, public release, complete security certification
or claim of universal emulator compatibility.

## Changes to try

- **One complete learning loop:** the optional [SNEK remix guide](vintage-workbench-ui/LIBRARY-REMIX-JOURNEY.md)
  opens a separate verified copy of the licensed NES game, waits for original
  compiled runtime start and frame, guides one source edit, verifies a different
  compiled cartridge starts and frames, records a learner explanation, and checks
  the exact editable project was explicitly saved. Observation and explanation
  are self-reported. Native cartridges, source projects and receipts are distinct.
- **Safer drawing imports:** [Sprite Foundry](KIRO-SPRITE-IMPORT-RUN.md) retains
  prepared source after rejected or unchanged imports. Actual artwork changes
  still invalidate it. This includes genuine Kiro development output and clearly
  disclosed assistant corrections.
- **Clearer dialogs:** the library's intended wide layout now outranks a generic
  dialog cap. Unsaved-work and saved-project dialogs have names and descriptions
  linked to their existing visible text. This is not a screen-reader certification.
- **Honest source provenance:** [Ghost Garden's retrospective disclosure](GHOST-GARDEN-MODIFICATION-REVIEW.md)
  explains and hashes the existing assistant corrections without altering the
  original Kiro response, historical receipt or current assembly.

## Verification boundaries

The final 25-file focused Node run passes 346 checks with no failures, skipped
tests or TODOs. It covers source/runtime identity, late callbacks, library
copy cancellation, saved-source identity, transactional storage, native SNEK
compiler/emulator behavior, Foundry import preservation, dialogs and Room state.
The 165 development-tool checks also pass normally and with Python optimization.
The bounded provenance auditor passes with Ghost Garden `modified_disclosed`;
this is consistency of a disclosure, not independent attribution of the whole app.

The [interactive Chromium acceptance report](vintage-workbench-ui/artifacts/council-browser-20261113/acceptance.json)
and adjacent original screenshots/downloads record the combined SNEK journey at
500×727 CSS pixels: original game, normal keyboard palette edit, changed native
cartridge and visible field, explanation, actual browser save and parsed source
project/receipt downloads. Invalid and unchanged Sprite imports preserve reviewed
source. The low-contrast library paragraphs were reproduced, fixed and rechecked;
final text measures 11.74:1 on the dialog and 8.09:1 on the green introduction.
All 721 served files matched the frozen integration source. Separate baseline
checks exercised all seven examples and licensed library games plus one complete
Game Boy lesson; their earlier source identity is retained rather than silently
attributed to the combined tree.

WebGL was disabled on that host, so the browser evidence covers the 2D fallback.
It does not establish 3D, physical mobile/touch, assistive-technology, audio-device,
protected-origin, all-lessons or comprehensive gameplay acceptance. Native
compiler/core tests and deterministic DOM/storage doubles have their own scope.
An explicit browser runner for SNEK is included outside offline discovery.

The available checkout contains 2,017 original files verified against the base
Git tree. Another 2,996 unchanged baseline files, including nine vendor-source
archives, are retained by their existing Git identities rather than newly read
bytes. Missing files are not deletions. Final manifest construction retains their
already recorded SHA-256 values and changes only verified edited/new bytes.
This does not constitute a full clean checkout. The required full product/licence
aggregate gate has not been rerun on this combined tree and remains open.

Publication metadata identifies the actual source commit/tree and protected
preview, if published. No production promotion, public repository change, paid
resource, credentials, external data-sharing feature or competition submission
is introduced. Historical evidence keeps its original scope and status.
