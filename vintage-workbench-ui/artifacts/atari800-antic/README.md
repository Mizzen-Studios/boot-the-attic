# Atari 800 ANTIC evidence

Baseline `46e6f17`, feature branch `feat/atari800-hardware`. Implementation and
mature-core research: `../../ATARI800-ANTIC-COMPATIBILITY.md`.

- `all-node-tests.tap`: final 418/418 passes across 59 entrypoints, zero skips.
  The real NASM/v86 opt-in and original Game Boy ROM fixture were supplied.
- `focused-tests.txt`: 54/54 Atari/real Kiro-fixture compilation cases.
- `licence-tests.txt`: current index, 9 tests and 327 verified local links.
- `static-tests.txt`: 3 route tests, 56 DOS dependency hashes, exact v86 patch.
- `review.md`: independently reproduced DMACTL issues, corrections and recheck.
- `worker-results.json`: exact original/edited source/binary/frame hashes.
- `ANTIC.XEX`: native export of `../../src/examples/antic-field-guide.asm`.
- `all-modes.png` and `edited-font.png`: exact 384×240 CPU framebuffers generated
  under Node. No browser screenshot or physical hardware claim.
- `png-validation.txt`: Pillow decoded all five new/regenerated capture files.
- Four DOS JSON files preserve this run's actual-WASM timings without rewriting
  the historical DOS artifacts at their original paths.

The sample, hardware code, tests and all new text are assistant-authored. There
are no new upstream dependencies, proprietary ROMs, fonts or Kiro receipts.
The strict native loader and missing full-machine hardware remain documented.

## Reproduce from repository root

Node 24.22.1 and Python 3.12 were used. Node zlib independently checks generated
PNG chunk CRCs; image QA used the existing Pillow installation.

    GAMEBOY_TEST_ROM="$PWD/vintage-workbench-ui/artifacts/browser-gameboy/ghost-garden.gb" WORKSPACE_TEST_NASM=1 node --test --test-reporter=tap --test-concurrency=2 $(cat vintage-workbench-ui/artifacts/atari800-antic/node-files.txt)
    node --test vintage-workbench-ui/tests/test_atari800_antic.mjs vintage-workbench-ui/tests/test_atari800_hardware.mjs vintage-workbench-ui/tests/test_atari800_compiler.mjs vintage-workbench-ui/tests/test_atari800_workers.mjs vintage-workbench-ui/tests/test_browser_atari800.mjs vintage-workbench-ui/tests/test_kiro_proposal_runtime.mjs
    python3 vintage-workbench-ui/scripts/build-licence-index.py --check
    python3 vintage-workbench-ui/tests/test_licence_package.py
    PYTHONPATH=vintage-workbench-ui python3 vintage-workbench-ui/tests/test_room_routes.py
    python3 vintage-workbench-ui/tests/test_browser_dos_static.py
    python3 vintage-workbench-ui/tests/test_v86_csp_patch.py
    python3 vintage-workbench-ui/tests/test_checkpoint_manifest.py

Check the manifest before aggregate tests regenerate historical timing reports.
Focused/static/licence tests are deterministic and leave the committed files
unchanged. Browser/CSP/WebGL/mobile, physical hardware, heard audio and broad
software acceptance remain separate unfinished gates. Nothing was deployed.

## Fresh detached verification

The exact implementation commit `9f5dbe4b3b8fe825cdcacfb1bdc4af3ac402d81b`
was checked out separately and passed all 54 focused Atari/Kiro runtime tests,
103 deterministic room UI cases, the licence index, 9 licence tests/327 links,
and 3 route tests. Its 2,499-file manifest passed before and after the checks,
and Git stayed clean. `clean-checkout.txt` contains the full log. This subsequent
checkpoint adds only the verification record and refreshed inventory.
