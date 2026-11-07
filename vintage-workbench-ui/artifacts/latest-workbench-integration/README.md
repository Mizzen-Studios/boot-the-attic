# Combined workbench verification

This directory records fresh verification of the three-branch source integration,
including the Spectrum operand fix and inert floppy batching optimization. It is
not a browser/device, live Kiro or public-release acceptance record.

Final aggregate: **329/329 Node tests**, zero failures/skips; 31,212 scene assertions,
172 surface assertions, 58 pointer checks and 422 loft geometry checks. Separate
suites pass 131 bridge/policy, three route and nine licence/source tests.

- `node-files.txt` lists the 52 offline Node suites selected for the aggregate.
- `node-regression.tap` records actual assembler/runtime and deterministic UI tests.
- `clean-node-regression.tap` repeats the entire aggregate in a fresh detached
  checkout; `clean-checkout.txt` records manifest and supporting reruns.
- `bridge-policy.txt`, `routes.txt`, `licences.txt`, `dos-static.txt` and `v86-csp.txt`
  record private bridge, static serving, licence/source and dependency checks.
- `independent-review.txt` records the separate source-level merge review and
  focused verification, including its optional DOS skip and full-suite coverage.
- `desktop-geometry.json`, `portrait-geometry.json` and `lights-off-geometry.json`
  summarize fresh exports of the combined production Three geometry. Intermediate
  texture/mesh data and Blender projects stay outside the repository.
- `offline-desktop.png` is an offline Blender geometry/material study. It omits
  native editable HTML, uses a previously captured C64 framebuffer, and does not
  represent a browser screenshot, live runtime or WebGL lighting/performance.

Reproduce from the repository root:

```
WORKSPACE_TEST_NASM=1 GAMEBOY_TEST_ROM="$PWD/vintage-workbench-ui/artifacts/browser-gameboy/ghost-garden.gb" \
  node --test --test-reporter=tap --test-concurrency=2 $(cat vintage-workbench-ui/artifacts/latest-workbench-integration/node-files.txt)
PYTHONPATH=kiroween-acp-bridge python3 -m unittest discover -s kiroween-acp-bridge/tests -v
PYTHONPATH=vintage-workbench-ui python3 vintage-workbench-ui/tests/test_room_routes.py
PYTHONPATH=vintage-workbench-ui python3 vintage-workbench-ui/tests/test_licence_package.py
python3 vintage-workbench-ui/tests/test_browser_dos_static.py
python3 vintage-workbench-ui/tests/test_v86_csp_patch.py
python3 vintage-workbench-ui/tests/test_checkpoint_manifest.py
```

The two real-browser CJS suites and historical native-service Python suites are
not included in this browser-local offline aggregate. All 52 listed files must
pass without skips; the browser/manual gates remain separate.

Tests rewrite four retained historical DOS timing JSON records. Those historical
files are restored after the run; fresh output is retained in this directory.
