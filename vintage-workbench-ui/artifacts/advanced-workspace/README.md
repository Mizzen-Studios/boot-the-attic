# Advanced workspace verification

Fresh final-source offline aggregate: **327/327 tests, zero failures/skips**, across
52 test files. `node-regression.tap` includes 31 workspace compiler tests, 29
workspace state/Kiro/guide tests and 23 workspace UI tests, plus previous target,
editor, scene, runtime and accessibility regressions. Real NASM/v86 was enabled;
all seven compilers produce actual split-source output with dependency diagnostics.
Scene regression: 25,423 assertions. Surfaces: 159. Pointer controls: 53. Room UI:
93 cases. No fake DOM test is evidence of a browser rendering or mobile pass.

Other checks:
- `bridge-policy.txt`: 131/131 private helper/security tests.
- `routes.txt`: 3/3 loopback module/static-serving tests including new modules/CSS.
- `licences.txt`: 9/9 tests; 326 local licence/source/document links byte-verified.
- `review.txt`: independent source-level UX findings fixed and remaining browser gates.

Reproduction from repository root:

```
WORKSPACE_TEST_NASM=1 GAMEBOY_TEST_ROM="$PWD/vintage-workbench-ui/artifacts/browser-gameboy/ghost-garden.gb" \
  node --test --test-reporter=tap --test-concurrency=2 $(cat vintage-workbench-ui/artifacts/advanced-workspace/node-files.txt)
PYTHONPATH=kiroween-acp-bridge python3 -m unittest discover -s kiroween-acp-bridge/tests -v
PYTHONPATH=vintage-workbench-ui python3 vintage-workbench-ui/tests/test_room_routes.py
PYTHONPATH=vintage-workbench-ui python3 vintage-workbench-ui/tests/test_licence_package.py
python3 vintage-workbench-ui/tests/test_checkpoint_manifest.py
```

Check the checkpoint manifest before a run, since tests regenerate four retained
historical DOS timing JSON files. Those historical artifacts were restored after
the final run; fresh output is retained here. No deployment or browser/phone/live
Kiro acceptance was performed. See ../../ADVANCED-WORKSPACE.md for exact feature
boundaries and ../../MANUAL-TESTING.md for outstanding acceptance work.
