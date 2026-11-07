# Focused workbench verification

Final frozen-source result: **340/340 Node tests, zero failures or skips**.
Surface regression: **325 assertions**; scene: **31,212**; pointer: **58**; room UI:
**93**; accessibility: **41**. This folder records the offline suite for
CLEAN-WORKBENCH.md.
`node-files.txt` lists the 53 aggregate test files. `node-regression.tap` contains
real compiler/runtime coverage plus deterministic native UI, surface projection,
focus, pointer, accessibility and cleanup regressions. Real NASM/v86 is enabled.

Other results:
- `bridge-policy.txt`: 131/131 private helper/security tests.
- `routes.txt`: 3/3 loopback module/static-serving tests, including new module/CSS.
- `licences.txt`: 9/9 tests; 326 local licence/source/document links byte-verified.
- `review.txt`: independent source-level review findings and remaining browser gates.

Reproduction from repository root:

```
WORKSPACE_TEST_NASM=1 GAMEBOY_TEST_ROM="$PWD/vintage-workbench-ui/artifacts/browser-gameboy/ghost-garden.gb" \
  node --test --test-reporter=tap --test-concurrency=2 $(cat vintage-workbench-ui/artifacts/clean-workbench/node-files.txt)
PYTHONPATH=kiroween-acp-bridge python3 -m unittest discover -s kiroween-acp-bridge/tests -v
PYTHONPATH=vintage-workbench-ui python3 vintage-workbench-ui/tests/test_room_routes.py
PYTHONPATH=vintage-workbench-ui python3 vintage-workbench-ui/tests/test_licence_package.py
python3 vintage-workbench-ui/tests/test_checkpoint_manifest.py
```

Verify the manifest before running tests, because they regenerate four historical
DOS timing artifacts. Those historical artifacts were restored after this run;
fresh evidence is retained here. No browser/GPU screenshot, mobile acceptance,
live Kiro request, deployment or release is claimed. Native browser focus, IME,
projection hit targets and visual layout remain manual acceptance gates.
