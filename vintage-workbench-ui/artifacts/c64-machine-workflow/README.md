# C64 machine workflow verification

Base: `525d071`. Source work only; nothing deployed. The unchanged PAL chips core
and bundled replacement ROMs are tested, not original Commodore firmware,
commercial software, a browser UI, speaker devices or physical hardware.

- `focused-tests.log`: 63 passing tests, zero failures/skips. Exact commands:
  `node --test tests/test_browser_c64.mjs tests/test_browser_c64_compiler.mjs tests/test_c64_audio.mjs tests/test_c64_capabilities.mjs tests/test_c64_e2e.mjs tests/test_c64_machine_state.mjs tests/test_c64_workbench.mjs`
- `room-tests.log`: `node tests/test_room_ui.cjs`, 148 deterministic integration
  cases. This includes preserving an old live C64 session on restore failure,
  adopting the successful paused candidate once, and discarding late candidates.
- `licence-tests.log`: `python3 tests/test_licence_package.py`, 9 passing checks
  including 387 same-origin source/licence links byte-verified over local HTTP.
- `licence-index.log`: `python3 scripts/build-licence-index.py --check`.
- `routes.log`: `PYTHONPATH=. python3 tests/test_room_routes.py`, 3 passing checks.
- `firmware-tests.log`: `python3 native/c64/verify-firmware.py`; release ROMs,
  notices and character-font source are unchanged and verified.
- `build-receipt.json`: exact source/toolchain/WASM hashes, zero host imports,
  fixed 4 MiB memory, 801,344-byte snapshots and two byte-identical rebuilds.

The shared room test's Spectrum firmware-rejection check now awaits its actual
asynchronous hash/validation outcome instead of assuming it finishes in 2 ms.
A transient failure from that timing assumption was investigated and the fixed
suite rerun; it was not treated as a product pass.

Independent source review found and resolved restore data loss, nonfinite SID
state, firmware-key injection, stale failure messages and preview reentrancy.
Additional direct probes verified pointer/map/ROM reconstruction and pending
PCM NaN rejection. These cases are retained as portable regressions in
`tests/test_c64_machine_state.mjs`. A bounded reviewer sweep of 950 one-byte
chip-state mutations produced no WASM traps in one frame (866 accepted, 84
rejected); this limited probe is not a proof that every possible raw struct is safe.

Full seven-system aggregate testing is owned by the integration checkpoint.
Drive/tape/cartridge/NTSC, complete BASIC, broad software compatibility and actual
browser/audio/mobile acceptance remain open. See `C64-MACHINE-WORKFLOW.md`.
