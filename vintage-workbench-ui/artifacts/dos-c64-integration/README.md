# DOS/C64 integration offline evidence

This is a private source integration, not browser/device or public-release
acceptance. The final offline suite has 70 entrypoints and 540 passing Node tests,
zero failures or skips. The 146-case Room suite also passes three sequential runs.
See ../../DOS-C64-INTEGRATION.md for preserved behavior and unresolved gates.

## Commands from repository root

```sh
WORKSPACE_TEST_NASM=1 GAMEBOY_TEST_ROM="$PWD/vintage-workbench-ui/artifacts/browser-gameboy/ghost-garden.gb" \
  node --test --test-reporter=tap --test-concurrency=2 $(cat vintage-workbench-ui/artifacts/dos-c64-integration/node-files.txt)
node vintage-workbench-ui/tests/test_room_ui.cjs
PYTHONPATH=kiroween-acp-bridge python3 -m unittest discover -s kiroween-acp-bridge/tests -v
PYTHONPATH=vintage-workbench-ui python3 vintage-workbench-ui/tests/test_room_routes.py
PYTHONPATH=vintage-workbench-ui python3 vintage-workbench-ui/tests/test_licence_package.py
python3 vintage-workbench-ui/tests/test_atari800_package.py
python3 vintage-workbench-ui/native/c64/verify-firmware.py
python3 vintage-workbench-ui/scripts/build-licence-index.py --check
PYTHONPATH=vintage-workbench-ui python3 vintage-workbench-ui/tests/test_browser_dos_static.py
python3 vintage-workbench-ui/tests/test_v86_csp_patch.py
python3 vintage-workbench-ui/tests/test_checkpoint_manifest.py
```

`node-files.txt` is the complete offline product list. The explicitly browser-only
Spectrum and private-Kiro entrypoints are excluded, as in both parent suites;
no browser restriction was bypassed. Legacy native DOSBox server/API suites are
not product-runtime tests and were not part of this browser-local checkpoint.

`initial-offline-tests.log` retains the same-name ATR helper failure. The following
aggregate passed after waiting for a new import result (`intermediate-offline-tests.log`).
`initial-room-repeat-failure.log` retains the separate C64 export observation race.
The final helper waits for the exact hash-verified download request; final aggregate
and repeated logs follow that change. No production guard was relaxed.

`preservation.json` records byte-exact subsystem checks. Test-regenerated historic
reports and ATR fixtures are retained under `regenerated/` before prior tracked
artifacts are restored. Final manifest and clean-checkout evidence are recorded
separately. Node-hosted video/audio and protocol doubles are not browser captures.


## Fresh isolated clone confirmation

A no-hardlinks clone of source merge `ae20c00` independently passes 540/540 Node
tests across 70 entrypoints and every documented companion check. All 2,891
manifest entries match before and after testing. Regenerated reports/ATR fixtures
were retained before restoring history; the clone ends clean. See the evidence
folder’s `clean-checkout/`. Follow-up edits add only docs/evidence/manifest.
