# Offline C64 capability evidence

Real production chips WASM, replacement firmware and Worker execution plus
explicit deterministic adapter/DOM/Web Audio doubles. Not browser, speaker,
WebGL or physical-hardware acceptance. See ../../C64-CAPABILITIES.md.

Reproduce from repository root:

```
C64_CLANG=/path/to/emsdk/upstream/bin/clang sh vintage-workbench-ui/native/c64/build.sh
WORKSPACE_TEST_NASM=1 GAMEBOY_TEST_ROM="$PWD/vintage-workbench-ui/artifacts/browser-gameboy/ghost-garden.gb" \
  node --test --test-reporter=tap --test-concurrency=2 $(cat vintage-workbench-ui/artifacts/c64-capabilities/node-files.txt)
node --test vintage-workbench-ui/tests/test_browser_c64.mjs vintage-workbench-ui/tests/test_c64_e2e.mjs vintage-workbench-ui/tests/test_c64_capabilities.mjs vintage-workbench-ui/tests/test_c64_audio.mjs vintage-workbench-ui/tests/test_browser_c64_compiler.mjs
node vintage-workbench-ui/tests/test_room_ui.cjs
python vintage-workbench-ui/native/c64/verify-firmware.py
PYTHONPATH=vintage-workbench-ui python vintage-workbench-ui/tests/test_licence_package.py
PYTHONPATH=vintage-workbench-ui python vintage-workbench-ui/tests/test_room_routes.py
python vintage-workbench-ui/tests/test_atari800_package.py
PYTHONPATH=vintage-workbench-ui python vintage-workbench-ui/tests/test_browser_dos_static.py
python vintage-workbench-ui/tests/test_v86_csp_patch.py
python vintage-workbench-ui/scripts/build-licence-index.py --check
python vintage-workbench-ui/tests/test_checkpoint_manifest.py
```

Set C64_WRITE_EVIDENCE=1 only to regenerate the SID JSON and existing C64 captures.
Tests can regenerate historical timing/disk evidence. New output is retained in
regenerated/; prior historical files were restored. No browser-only test was run.
