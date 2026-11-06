# Clean workbench / mature Atari integration evidence

Frozen production-source aggregate: **518/518 Node tests across 65 entrypoints**,
zero failures or skips, with real NASM and Game Boy fixtures. Includes 142 room
cases, 32,622 scene assertions, 412 surface assertions, actual mature Atari disk
boot/write/export and storage protocol tests, and all seven compiler/runtime lanes.

Also passed: 131 bridge/policy tests, 3 product-route checks, 9 licence tests / 387
same-origin links, 5 Atari source/runtime package tests, 56 DOS dependency hashes,
deterministic v86 scheduler patch and generated licence index verification.
Independent source/focused-test review is recorded in `independent-review.md`.
Both offline geometry-export helpers also complete for portrait Atari; these
checks export actual scene geometry and are not browser screenshots.
`preservation.json` records both merge parents, required ancestors and byte-exact
production subsystem preservation.

The initial unfiltered discovery included two existing browser-only files;
Chromium could not launch because its socket operation was not permitted.
`initial-unfiltered-tests.log` preserves those two failures. No retry or security
change was made; those browser tests did not pass. The final offline list is the
prior 64-entrypoint disk suite plus the clean-workbench test. No Kiro service call,
public deployment or browser/GPU/IndexedDB/native-accessibility acceptance occurred.

Reproduction from repository root:

```
python3 vintage-workbench-ui/tests/test_checkpoint_manifest.py
WORKSPACE_TEST_NASM=1 GAMEBOY_TEST_ROM="$PWD/vintage-workbench-ui/artifacts/browser-gameboy/ghost-garden.gb" \
  node --test --test-reporter=tap --test-concurrency=2 $(cat vintage-workbench-ui/artifacts/clean-mature-integration/node-files.txt)
PYTHONPATH=kiroween-acp-bridge python3 -m unittest discover -s kiroween-acp-bridge/tests -v
PYTHONPATH=vintage-workbench-ui python3 vintage-workbench-ui/tests/test_room_routes.py
PYTHONPATH=vintage-workbench-ui python3 vintage-workbench-ui/tests/test_licence_package.py
python3 vintage-workbench-ui/tests/test_atari800_package.py
python3 vintage-workbench-ui/scripts/build-licence-index.py --check
PYTHONPATH=vintage-workbench-ui python3 vintage-workbench-ui/tests/test_browser_dos_static.py
python3 vintage-workbench-ui/tests/test_v86_csp_patch.py
```

Tests regenerate historical timing/disk artifacts. Fresh results were retained in
`regenerated/` with hashes in `regenerated-artifacts.json`; parent evidence was then
restored. Node-hosted framebuffer evidence is not a browser screenshot. Existing
Acid800 diagnostic failures and product limits remain documented in the parent
Atari notes; no full compatibility claim is made.

## Detached-checkout confirmation

`clean-checkout/` contains the independent clean-worktree run at `36c2c3e`: all
518 Node tests and all documented companion checks pass; the 2,769-entry manifest
matches before and after, and final status is clean. Fresh generated results and
exact commands are retained there. No browser-only test was rerun.
