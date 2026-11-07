# Follow this byte: Ghost Garden

Optional, browser-local lesson on the original Ghost Garden sample. In **Guide**, build and run the original, change only `DEF START_X EQU 80` to `96`, and rebuild. **Follow this byte** becomes available alongside the normal lesson steps. It does not edit source, advance lesson checks, rebuild a hidden baseline, stop the live game, or request Kiro.

## What is measured

The lens creates two disposable fresh binjgb instances from the exact captured cartridge bytes, with no input. It shows:

1. Source definition line 24 and consuming instruction line 118. The definition itself emits no bytes.
2. Actual linked `LD A, immediate` bytes at `$01A3`: `3E 50` → `3E 60`. The global-checksum byte at `$014F` also changes, so this is a two-byte ROM diff.
3. Genuine CPU/memory observations: register A, WRAM `$C004`, shadow OAM `$C001` and hardware OAM `$FE01`. Expand the recorded PC/tick observations.
4. Actual 160×144 RGBA frames and native-pixel crops after 4,194,304 emulated ticks. The complete 8×8 sprite translates 16 pixels; 108 changed pixels lie only in the old/new sprite bounds. Screen X is OAM X−8.

Values, differences and picture measurements are calculated from the replay. No predicted fallback values, patched ROM, memory writes, register writes, injected input or fake breakpoint events are used. This shipped core's breakpoint exports are no-ops; the runner makes bounded four-tick execution requests and observes actual PCs instead.

## Narrow, fail-closed scope

The source and complete ROM hashes must match the pinned original sample or its exact START_X=96 variant. The compiler must match RGBDS v1.0.4 / rgbds-live a8eb8bbbad57. Real rgblink symbol output derives source-line and named-memory addresses, and the corresponding opcodes are checked. The compiler still builds arbitrary supported source normally; unavailable/ambiguous optional metadata only disables this lens.

Each replay verifies its captured source, cartridge and single-entry workspace hashes, and retains symbol, frame, compiler and runtime identities. The worker verifies the shipped binjgb WASM digest before execution. Line symbols are a pinned rgbds-live implementation dependency, not a portable RGBDS debug-format promise. Imported cartridges are separate and do not acquire source provenance merely by opening this lens.

The two captured builds are copied before worker transfer. Source edits, workspace/project/machine changes, new builds, imports, closing the lens/guide, resetting lesson checks and explicit cancellation terminate or invalidate pending work and clear displayed evidence. Late replies cannot restore stale results. Repeated clicks supersede the older replay. The runner bounds steps, ticks, events and wall time, releases allocations in `finally`, and a 20-second outer worker deadline also bounds runtime startup.

## Privacy, accessibility and honest limits

No source, cartridge, frame, account details or results are uploaded. Only local static JS/WASM assets load. Nothing is automatically persisted or exported. Identity details may contain project filenames but stay in this tab. Replays do not read or alter the live game's input/session.

Native buttons, disclosure controls, polite status messages, text equivalents, focus-visible styles and wrapping layouts support keyboard and small-screen use. Canvas labels describe the measured coordinates. Native pixels use nearest-neighbor rendering. There is no animated stepping, modal gate or reduced-motion dependency.

This is a bounded teaching recipe, not a general debugger, arbitrary-code dataflow analysis, physical-hardware proof or cycle-accuracy certification. The final image is the latest completed framebuffer at the fixed target tick, not an instantaneous image at every instruction checkpoint.

## Verification

- `tests/test_ghost_byte_proof.mjs`: genuine RGBDS/binjgb compilation, exact hashes, symbols/opcodes, checkpoints and timings, complete RGBA comparison, repeated identical results; malformed/duplicate/oversize symbols, unsupported source, forged hashes and imports, cancellation, failures/budgets and allocation cleanup. Worker entrypoint executes with Node transport shims and genuine WASM. This is not browser worker/CSP acceptance.
- `tests/test_ghost_byte_lens.mjs`: deterministic DOM and promise lifecycle checks for cancellation, repeated opens, context changes, late results, no fake output, labels and source navigation. This is not a screen-reader or browser layout test.
- Run both with `node --wasm-num-compilation-tasks=0 --no-wasm-tier-up --test tests/test_ghost_byte_proof.mjs tests/test_ghost_byte_lens.mjs`.
- `artifacts/ghost-byte/wasm-evidence.json` contains measurements from the real compiler/core, without source or frame payloads.
- Independent review found no blocker. Its canvas border-scaling observation was corrected to an outline, preserving 160-pixel full-frame and 4× crop sizing when space allows.

Fresh aggregate verification of source commit `237583a` in a separate no-hardlinks checkout passed **all 68 configured commands**: **842/842 Node tests across 105 offline entrypoints**, with no failures, skips or cancellations; 148 bridge/policy tests; route, licence, firmware, package, syntax and repeated Room checks. Commands, environment overrides, logs and regenerated-artifact inventory are in `artifacts/ghost-byte/full/`. The run used Node v24.22.1 with `--wasm-num-compilation-tasks=0 --no-wasm-tier-up --test-concurrency=1`. Earlier default-host aggregate crashes are not resolved by this configured-host result. Historical evidence files were restored after preserving regenerated outputs. The checkpoint manifest passed before and after testing.

The final independent reviewer also reran both new suites on `237583a`: **17/17 passed**, zero skips, and no blocking issues. The final package adds only records/documentation after that frozen source commit.

Actual cloud-browser testing of the local server was attempted, but that browser cannot reach this executor's loopback address (`ERR_CONNECTION_REFUSED`). Browser worker/CSP/network, keyboard/screen-reader, real compact viewport, GPU/mobile/device acceptance remain open. No deployment or remote write was performed for this feature.

This is new assistant-authored work on the recovered private source baseline, not a new Kiro contribution or proof of public-release clearance. Existing licensing and provenance gates remain unchanged.

The [source-reveal follow-up](TRACE-SOURCE-REVEAL.md) fixes the consuming-instruction
jump so its native selection is scrolled into view using the current textarea
size. Focused offline regressions pass; rendered browser acceptance remains open.
