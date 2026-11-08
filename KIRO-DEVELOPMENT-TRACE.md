# Kiro development trace: from response to running software

This is a short audit trail for the private SECOND LIFE checkpoint, checked
against source `6f331f603d1e6f9d8ebce7b18fec03ac39755cac`. It describes retained
historical Kiro contributions and later assistant changes, not a new model run
or a claim that Kiro built the whole workbench. [Full provenance](KIRO-PROVENANCE.md)
records the other contributions and acceptance limits.

## 1. Ghost Garden: request, correction, native result

**Task and response.** The preserved [request](vintage-workbench-ui/artifacts/kiro-gameboy-authorship/request.txt)
asks for original Game Boy DMG assembly: an 8×8 ghost, patterned garden, D-pad
movement, A-button palette changes and editable starting coordinates. The
[response](vintage-workbench-ui/artifacts/kiro-gameboy-authorship/response.asm)
and [receipt](vintage-workbench-ui/artifacts/kiro-gameboy-authorship/receipt.json)
record one Kiro CLI v3 request, `end_turn`, no tool events and no automatic tool
approvals. Historical credit readings are not current entitlement evidence.

**What was retained.** Comparing that response with the
[current sample](vintage-workbench-ui/src/examples/ghost-garden.asm) preserves the
initialization, original tile bytes, movement/clamping, shadow OAM and palette
logic. The complete source diff has only three kinds of assistant correction:

- Add `DEF` to the twelve `EQU` constant declarations for the pinned RGBDS.
- Fix `WaitVBlank`: return when the LCD is disabled; otherwise leave the old
  VBlank before waiting for the next one.
- Remove the response's un-commented explanatory prose after `TileDataEnd`.

The [original compiler failure](vintage-workbench-ui/artifacts/browser-gameboy/compiler/ghost-original-diagnostics.log)
is retained alongside the [assistant change record](vintage-workbench-ui/artifacts/browser-gameboy/compiler/assistant-changes.json).
The response did not build unchanged; its promise of fewer than 180 lines also
did not match the delivered source. Those limitations are part of the trace.

**Exact SHA-256 identities:**

| Stage | SHA-256 |
| --- | --- |
| Preserved Kiro response | `5908da7c7ac2d726dd38fef675999ef5dfd65e6103ab0305defe8bc423c4f1af` |
| Corrected source at the checked checkpoint | `b3346d3064034f82f6a504b1db326982f9e2959b8b94455ec48294303d17234b` |
| Recorded 32,768-byte cartridge | `747572a005f77ed5c8b4ba6c434921d3191189ef9b0fc6167e8ac33bf72afa57` |

**Build and observable behavior.** The retained [compiler proof](vintage-workbench-ui/artifacts/browser-gameboy/compiler/ghost-fixed-proof.log)
and [RGBDS/binjgb evidence](vintage-workbench-ui/artifacts/browser-gameboy/e2e.json)
connect that corrected source to the native cartridge, framebuffer, movement
and palette checks. The later assistant-authored [byte-lens measurements](vintage-workbench-ui/artifacts/ghost-byte/wasm-evidence.json)
use the same source/cartridge hashes. Changing `START_X` from 80 to 96 changes
the immediate operand at `$01A4` and the global-checksum byte at `$014F`; the
measured sprite moves 16 pixels. See [Follow this byte](vintage-workbench-ui/GHOST-BYTE-LENS.md)
for the bounded recipe and actual CPU/memory/frame evidence.

These are existing real compiler/core results under Node, not fresh browser,
device or live-Kiro acceptance. The guide, byte lens, 42-lesson expansion and
Sprite Foundry are later assistant-authored work, not additional Kiro outputs.

## 2. Project-state recovery: retain the failure, recover complete code

The original [project-state receipt](vintage-workbench-ui/artifacts/kiro-disk-authorship/receipt.json)
records a JSON parsing failure. The [response](vintage-workbench-ui/artifacts/kiro-disk-authorship/response.txt)
nevertheless contains a complete first `files[0].content` string. The
[recovery record](vintage-workbench-ui/artifacts/kiro-disk-authorship/recovery.json)
documents decoding exactly those 7,664 UTF-8 bytes, with no invented missing code
and no new model request:

- Recovered Kiro module: `626dfe8ed34b5a530bee35f30707221a194b3aefc2556120f93e9b64d3b2ed86`.
- Historical assistant-hardened module: `1fda60263bab32f5d8dc06efe502dd87985ab2ca65c0b08f7340b7861525a007`.
- [Current module](vintage-workbench-ui/src/project-state.js) at this checkpoint:
  `b58551f404a29d6fb5c1a0bce0bf5b458655ed37d3621c22b25022ae210d88b5`.

The factory/parse/serialize/store structure, immutable snapshots and protection
against stale save completion remain. Assistant changes harden validation and
extend the original three-machine, single-file schema to seven machine IDs and
version-2 multi-file workspaces. The recovery hash is not the current file hash.
This recovered source-project code is distinct from emulator/disk snapshots and
from recovery of any lost Git history.

## Reproduce the checks

In a complete checkout of the stated checkpoint, compare the original and current
sample, then run the existing focused suites. The native suites regenerate evidence,
so use a disposable checkout; no Kiro account or request is needed.

```sh
sha256sum vintage-workbench-ui/artifacts/kiro-gameboy-authorship/response.asm \
  vintage-workbench-ui/src/examples/ghost-garden.asm \
  vintage-workbench-ui/src/project-state.js
diff -u vintage-workbench-ui/artifacts/kiro-gameboy-authorship/response.asm \
  vintage-workbench-ui/src/examples/ghost-garden.asm
# diff exits 1 because the documented changes exist.
cd vintage-workbench-ui
node --wasm-num-compilation-tasks=0 --no-wasm-tier-up --test-concurrency=1 --test \
  tests/test_project_state.cjs tests/test_gameboy_e2e.mjs \
  tests/test_ghost_byte_proof.mjs tests/test_ghost_byte_lens.mjs
```

For this documentation check, the fetched source/evidence files were matched to
the checkpoint manifest, the complete recovery string was decoded and hashed,
and the current project-state suite passed **9/9**, with no skips. The native
build suites above were not rerun for this documentation-only change. The
[development gate](CONTRIBUTING.md) covers broader combined-tree verification.
No live Kiro request, deployment, public sharing or submission is implied.
