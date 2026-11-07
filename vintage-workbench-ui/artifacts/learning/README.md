# Learning workbench verification

Built from private baseline `0ed983d`. No deployment or live Kiro request.

## Verified scope

- Full offline aggregate: **558/558 Node tests, 69 entrypoints, no failures or
  skips**, with actual DOS NASM and the real Game Boy cartridge fixture enabled.
- New learning coverage: 14 pure state/catalog/storage cases, 11 actual
  UI/controller cases with DOM/runtime doubles, 10 real native compilation/runtime
  cases and five actual palette framebuffer comparisons.
- Actual native behaviour includes all eight documented edits producing changed
  binaries; Game Boy sprite movement of exactly 16 pixels; all five palette
  effects; the DOS edited banner on the real v86 VGA text screen and Shift+A
  producing ASCII `0x41`; Atari colour restoration after releasing Fire.
- Also passed: 131 private bridge/policy tests, 3 product route tests, 9 licence
  tests with 387 byte-verified same-origin links, 5 Atari source-package tests,
  56 DOS dependency hashes, the deterministic v86 patch and licence-index checks.
- Independent source and real-core review identified three issues, all corrected
  and covered by maintained regressions. See `independent-review.md`.

`node-tests.log` is the final full aggregate, `native-evidence.json` and
`palette-evidence.json` hold actual artifact/frame hashes, and `state-ui-tests.txt`
holds the focused lesson checks. `final-ui-tests.log` is an additional focused
run. Older `editor-regression-tests.txt` and `pre-review-node-tests.log` are
historical intermediate results, not the final feature acceptance.

## Failures and limitations retained honestly

`initial-node-tests.log` records the first aggregate: 546 passed, one inherited
Atari800 full-memory batching comparison failed, and one Game Boy fixture test
was skipped because its environment variable had not been supplied. The Atari
comparison passed immediately in `atari-isolated.log` and in subsequent complete
runs without changes to the emulator or that test. Its intermittent cause was
not established. This earlier failure is not erased or reclassified as a pass.
The final documented aggregate supplies the correct fixture and has zero skips.

The first direct route invocation omitted its required PYTHONPATH; the corrected
command below passes. Chromium failed twice before page load because local
process socket creation was not permitted, including an escalation attempt.
No further attempt was made. `browser-attempts.json` states this boundary.
**No browser rendering, WebGL projection, screen-reader, touch/mobile keyboard,
real-device, or live authenticated Kiro acceptance is established.**

Some inherited tests regenerate their historical timing/disk reports. Fresh
results are preserved in `regenerated/` with hashes in
`regenerated-artifacts.json`; the original inherited artifact files were then
restored. Production compiler, emulator, vendor, project schema and Kiro backend
modules are unchanged. The browser-local learning UI and its tests are new.

## Reproduce from repository root

```
python3 vintage-workbench-ui/tests/test_checkpoint_manifest.py
WORKSPACE_TEST_NASM=1 \
  GAMEBOY_TEST_ROM="$PWD/vintage-workbench-ui/artifacts/browser-gameboy/ghost-garden.gb" \
  LEARNING_WRITE_EVIDENCE=1 \
  node --test --test-concurrency=2 $(cat vintage-workbench-ui/artifacts/learning/node-files.txt)
PYTHONPATH=kiroween-acp-bridge python3 -m unittest discover -s kiroween-acp-bridge/tests
PYTHONPATH=vintage-workbench-ui python3 vintage-workbench-ui/tests/test_room_routes.py
PYTHONPATH=vintage-workbench-ui python3 vintage-workbench-ui/tests/test_licence_package.py
python3 vintage-workbench-ui/tests/test_atari800_package.py
PYTHONPATH=vintage-workbench-ui python3 vintage-workbench-ui/tests/test_browser_dos_static.py
python3 vintage-workbench-ui/tests/test_v86_csp_patch.py
python3 vintage-workbench-ui/scripts/build-licence-index.py --check
```

The file list explicitly excludes the two browser-only entrypoints. Their
omission is a pending acceptance gate, not a browser pass.
