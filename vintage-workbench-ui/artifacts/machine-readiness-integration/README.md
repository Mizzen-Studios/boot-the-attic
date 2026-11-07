# Machine-readiness integration evidence

Base `525d071`; parent branches DOS `1a998e5` (including `0d386dd` and `31ba832`),
C64 `8f176ba`, private Kiro `d67494c`, Learning `faf0a10`.
Production source checkpoint: `1a85f1198ffbf981b9a1924266d05c240c85d386`.
The later DOS test-lifecycle commit is `e18719c`; the exact final tested commit
is recorded in `clean-checkout/tested-commit.txt`.

The final clean-clone aggregate passes **732/732 tests across 87 entrypoints**
with zero failures or skips, on source `c16f5ca` under the recorded Node/V8 flags.
All companion checks and three sequential 148-case Room repeats pass. All 3,245
manifest entries match before/after restoration of generated reports; the clone
ends clean. This is private configured-host evidence, not default-host reliability,
browser/device/live Kiro or full-emulation acceptance.
The final aggregate uses declared Node/V8 host flags disabling background WASM
compilation tasks and optimizing tier-up. Default-host crashes remain unresolved;
passing this configuration cannot establish those crashes are fixed.

## Records

- `initial-node-tests.log`: initial working-tree run, 651 passed / 1 failed out of
  652 tests across 84 entrypoints. It began before review finished and before
  Learning merged, and is not final-source acceptance. The failure is the old
  catalog VM fixture, not a changed production validator. The corrected fixture
  explicitly distinguishes native PRG validation from the compiler contract.
- `catalog-regression.log`: corrected seven-system/readiness/validator test pass.
- `reviewer-report.md`: independent combined review, one reset/evidence defect
  corrected, 11 combined probes, 35 focused Node cases and 10 selected Kiro policy
  tests passing. These overlap the aggregate and are not additional unique totals.
- `reviewer-pre-fix.log`: retained reset failure and an unrelated lesson-ID typo
  in a preliminary probe. The typo was corrected before the final review; only
  trailing whitespace in the retained log was normalized for the package.
- `preservation.json`: 578 production/source-package paths compared to the four
  parents/base. 575 are byte-identical to their applicable parent/base. The
  reviewed combined files are room HTML, room controller and the successful-reset
  notification in the C64 panel. No unexpected changes were found.
- `first-clean-checkout/`: source `1a85f11` full aggregate failed with a Node
  SIGSEGV in the DOS lessons (726 passes / one failed entrypoint). The unchanged
  isolated retry passed 6/6. Later test-only termination drains are not a proven
  root-cause fix. Failure and fresh evidence are retained; the clone ends clean.
- `clean-checkout/`: final no-hardlinks clone, exact source commit, manifest/status before
  testing, final aggregate and companion logs, three sequential Room repeats,
  generated evidence, restored historic paths and manifest/status after testing.
- `initial-regenerated/`: sixteen generated historical reports/ATR fixtures from
  the initial run, retained before originals were restored. Original branch
  evidence remains at its historical paths.

## Reproduce from repository root

```sh
python3 vintage-workbench-ui/tests/test_checkpoint_manifest.py
WORKSPACE_TEST_NASM=1 \
  GAMEBOY_TEST_ROM="$PWD/vintage-workbench-ui/artifacts/browser-gameboy/ghost-garden.gb" \
  LEARNING_WRITE_EVIDENCE=1 LEARNING_EXPANSION_WRITE_EVIDENCE=1 \
  JOYSTICK_WRITE_EVIDENCE=1 \
  node --wasm-num-compilation-tasks=0 --no-wasm-tier-up \
  --test --test-reporter=tap --test-concurrency=1 \
  $(cat vintage-workbench-ui/artifacts/machine-readiness-integration/node-files.txt)
PYTHONPATH=kiroween-acp-bridge python3 -m unittest discover -s kiroween-acp-bridge/tests -v
PYTHONPATH=vintage-workbench-ui python3 vintage-workbench-ui/tests/test_room_routes.py
PYTHONPATH=vintage-workbench-ui python3 vintage-workbench-ui/tests/test_licence_package.py
python3 vintage-workbench-ui/tests/test_atari800_package.py
python3 vintage-workbench-ui/native/c64/verify-firmware.py
python3 vintage-workbench-ui/scripts/build-licence-index.py --check
PYTHONPATH=vintage-workbench-ui python3 vintage-workbench-ui/tests/test_browser_dos_static.py
python3 vintage-workbench-ui/tests/test_v86_csp_patch.py
node vintage-workbench-ui/tests/test_room_ui.cjs
```

The list includes all 87 offline Node entrypoints. Only browser-only
`test_private_kiro_browser.cjs` and `test_spectrum_browser.cjs` are excluded.
Historical native GNU/DOSBox `test_server.py`, `test_live_api.py` and
`test_live_dos.py` are not product-runtime tests and were not run. These omissions
are explicit, not passing or skipped browser acceptance. No denied route was retried.

Some legacy entrypoints have many assertions but count as one Node test. Do not
add assertion counts, repeats or overlapping focused runs to the aggregate.
Production Node-hosted WASM/Workers, actual core/framebuffer behavior, and DOM,
renderer and IndexedDB protocol doubles have different scope. No screenshot,
real audio output, actual downloaded file, persistent browser storage or live
account inference is established by these results.

Historical intermittent DOS Node/V8 teardown and Atari memory-comparison failures,
known Acid800 failures, broader machine gaps and release/licensing gates remain.
No public release, deployment, Vercel upload, spending or video was performed.
