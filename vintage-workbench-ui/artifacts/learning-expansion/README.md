# Expanded learning verification

Base: `525d071` (seven-system Learning checkpoint).

This expansion adds 34 assistant-authored exercises for **42 total challenges**,
six per machine. No live Kiro request was made or attributed to these lessons.
Existing lesson IDs and revision-1 completion records are retained. No runtime,
compiler, shipped sample or firmware bytes were changed.

## Later combined-host findings

The combined integration later hit an intermittent native Node failure in the
DOS lesson entrypoint. Test-only Worker lifecycle hardening, a retained allocator
failure, two passing default repeats and one passing declared-host-flag diagnostic
are recorded in [worker-lifecycle/README.md](worker-lifecycle/README.md). The earlier
passes below do not establish reliable default-host teardown or a crash fix.

## Original expansion checks

- `verification.txt`: **114/114 Node test records**, zero failures or skips, across
  eight entrypoints. Includes 42 production-assembler lesson edits (DOS original
  banner overlaps the dedicated DOS suite), original real-runtime regressions,
  29 new production-core behaviour cases, six genuine DOS guest lessons, model/UI
  checks and the 146-case Room regression. Nested assertion/case counts are not
  additional independent Node tests.
- `surface-accessibility.txt`: **2/2 Node entrypoints**, zero failures or skips,
  including the 441-assertion deterministic surface suite and accessibility checks.
- `runtime-evidence.json`: native hashes and observations for 29 new non-DOS
  runtime cases. Real Game Boy, NES, C64, Atari800, Atari2600 and Spectrum cores.
- `dos-evidence.json`: six actual NASM/v86/FreeDOS builds, keyboard-driven results
  and guest screens. The quit lesson returns to the guest A:\ prompt while the
  emulator remains running, explicitly distinguishing those two states.
- `git diff --check`: passed.

The runtime check caught an initially invisible proposed Game Boy crown-widening
edit because the extra dark pixels matched the garden beneath. The final lesson
instead clears two middle crown pixels, with an exact two-pixel regression. This
is why a compiler success alone is not treated as proof of the lesson's visible
claim.

## Reproduce from the repository root

```sh
node --test --test-concurrency=1 \
  vintage-workbench-ui/tests/test_learning_state.mjs \
  vintage-workbench-ui/tests/test_learning_ui.cjs \
  vintage-workbench-ui/tests/test_learning_native.mjs \
  vintage-workbench-ui/tests/test_learning_palettes.mjs \
  vintage-workbench-ui/tests/test_learning_expansion_runtime.mjs \
  vintage-workbench-ui/tests/test_learning_expansion_dos.mjs \
  vintage-workbench-ui/tests/test_seven_system_learning_integration.cjs \
  vintage-workbench-ui/tests/test_room_ui.cjs
node --test vintage-workbench-ui/tests/test_room_surfaces.cjs \
  vintage-workbench-ui/tests/test_room_accessibility.cjs
LEARNING_EXPANSION_WRITE_EVIDENCE=1 node --test --test-concurrency=1 \
  vintage-workbench-ui/tests/test_learning_expansion_runtime.mjs \
  vintage-workbench-ui/tests/test_learning_expansion_dos.mjs
git diff --check
```

The evidence flag writes only this expansion's JSON artifacts. Do not use the
older `LEARNING_WRITE_EVIDENCE` flag when preserving the original historical
reports under `artifacts/learning/`.

## Limits

These are Node-hosted actual CPU/toolchain tests and deterministic DOM tests,
not browser/WebGL/mobile/audio-device acceptance. No live Kiro authentication,
response, public upload, deployment or hardware validation was performed. The
in-app learner observation remains explicit self-report, not automatic grading.
The broader inherited runtime/provenance limits remain open. The final combined
integration must regenerate its manifest and rerun the affected merged tests.
