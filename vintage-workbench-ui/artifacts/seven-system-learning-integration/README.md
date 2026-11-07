# Combined seven-system Learning verification

This evidence combines DOS/C64 `b002cbe`, Learning `a80f5bf` and joystick-screen
`743171e` on shared base `0ed983d`. The final tested production source is
`ee7e9bf06a26dd2f07700db5bfe31720df67f4b5`. This is private offline verification,
not browser/device, live Kiro, legal clearance or public-release acceptance.

The final no-hardlinks clean clone passes **589/589 Node tests across 76
entrypoints**, zero failures or skips, with real NASM and the Game Boy fixture
enabled. All companion checks pass. The 146-case Room suite passes three
sequential repetitions. All 3,044 source-checkpoint manifest entries match before
and after testing; generated artifacts are preserved, original historical paths
restored and the clone ends clean. Final changes after the tested source are
documentation, evidence and the regenerated package manifest only.

## Evidence organization

- `initial-offline-tests.log`: first combined 75-entrypoint pass, 585/585 tests.
  It started before the final focus correction/new combined UI entrypoint and
  was not a pinned final-source run. Use the clean-checkout log for acceptance.
- `independent-review.md`: separate source/protocol review, reproduced compact
  Learning focus defect, correction and final focused reruns. The before-fix log
  is retained. Seventeen assertions were added; total surface checks are 441.
- `combined-ui-tests.log`: four combined controls/data/evidence/consent cases.
- `preservation.json`: 570 production/source-package files compared to the three
  parents/common base. 567 match the applicable source byte-for-byte; room HTML,
  room controller and the reviewed surface focus branch are the combined files.
  There are no unexpected emulator/compiler/vendor/bridge/data-store changes.
- `clean-checkout/`: a separate no-hardlinks clone of `ee7e9bf`, manifest/status
  before tests, final aggregate, companion checks and three sequential repeats
  of the 146-case Room suite. Generated historical reports are retained before
  restoring their original paths and validating the manifest again.
- `initial-regenerated/` and `initial-generated-evidence/`: initial run outputs,
  including regenerated disk fixtures and actual lesson/joystick evidence.
  Original parent evidence remains unchanged at its historical paths.

The Node runner counts many cases directly and treats some older assertion-based
entrypoints as one Node test. Do not add surface/scene assertions or repeated
runs to the aggregate test count. DOM/runtime protocol doubles, actual Node-hosted
WASM and Three geometry are labelled distinctly; they are not browser captures.

## Reproduce from repository root

```sh
python3 vintage-workbench-ui/tests/test_checkpoint_manifest.py
WORKSPACE_TEST_NASM=1 \
  GAMEBOY_TEST_ROM="$PWD/vintage-workbench-ui/artifacts/browser-gameboy/ghost-garden.gb" \
  LEARNING_WRITE_EVIDENCE=1 JOYSTICK_WRITE_EVIDENCE=1 \
  node --test --test-reporter=tap --test-concurrency=1 \
  $(cat vintage-workbench-ui/artifacts/seven-system-learning-integration/node-files.txt)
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

`node-files.txt` includes all 76 offline product/retained Node entrypoints. The two
browser-only entrypoints (`test_private_kiro_browser.cjs` and
`test_spectrum_browser.cjs`) are explicitly excluded and remain unrun acceptance
gates. Historical GNU/DOSBox `test_server.py`, `test_live_api.py` and
`test_live_dos.py` are not browser-local product-runtime tests and were not run.
No browser restriction or previous Vercel/C64 upload denial was retried.

The earlier Learning Atari full-memory mismatch and DOS Node/V8 teardown crash
remain disclosed in parent evidence. Passing this checkpoint does not establish
those intermittent causes have been fixed. Browser downloads/storage, native
dialogs, touch/accessibility, audio hardware, broad machine compatibility and
licence/provenance gates remain open. No live Kiro request or video was made.
