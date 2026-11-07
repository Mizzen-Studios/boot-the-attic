# v86 DOS replacement checkpoint

Current expansion: [DOS workspace](DOS-WORKSPACE.md) adds file sets and MZ EXE launch, a real shell, explicit disk download/reimport and opt-in PC-speaker tones. The sections below retain the historical prototype evidence; the newer report distinguishes current capabilities and remaining limits.

Isolated branch `prototype/v86-dos`, based on the audited Atari prototype at `a37d3c5`. The source Atari checkout and its branches were not edited. No deployment or public release occurred.

## Implemented and verified

- Both browser DOS execution and full official DOS NASM compilation use the same new v86 Worker/session implementation. js-dos runtime files are removed from this branch.
- Exact v86 npm 0.5.473/source commit association and archive digest verified against recorded registry attestation payload. No independent signature verification or local v86 build claimed.
- SeaBIOS system/VGA firmware built from exact rel-1.16.2 source/config and reproduced byte-for-byte.
- Minimal original FAT12 disk builder, official FreeDOS kernel 2046 + FreeCOM 0.86, source-built FreeDOS boot sector. Full corresponding source packages and notices are retained. Kernel/shell themselves were not rebuilt.
- Actual official NASM compiles exact source, edited banner source, macros and CPU-restricted source; native diagnostics, source/output hashes, oversized output, cancellation and timeout are tested.
- The resulting .COM binaries execute in real v86 CPU/WASM. ASCII arithmetic, shift input, pause/resume, restart and worker cleanup pass.
- Real VGA 13h graphics pixels and return to text mode pass. Renderer reads VGA glyphs/colors/font pages/blink state and graphic pixel layers; graphics test checks DAC conversion (6-bit palette 42 becomes 168 in v86).
- Unit tests: 59 DOS lifecycle checks plus direct assertions; 75 compiler protocol checks. They include disposal/start and concurrent session boot races, asset integrity rejection, stale callbacks and no leaked workers.

Evidence: `artifacts/browser-dos-v86/actual-pipeline.json`, `adapter-wasm-test.json`, `graphics-wasm-test.json`, `unit-tests.txt`. Their exact environment and unverified boundaries are recorded inside each result.

## Re-run

From `vintage-workbench-ui`:

```sh
node tests/test_browser_dos.cjs
node tests/test_browser_nasm.cjs
python tests/test_browser_dos_static.py
node tests/test_browser_nasm_wasm.cjs
node tests/test_browser_dos_adapter_wasm.cjs
node tests/test_browser_dos_wasm.cjs
```

These run actual CPU/WASM/firmware/guest/compiler code under a Node Worker adapter. Local file loading and Canvas are test doubles. No native host emulator is used in the product. Real browser module loading, CSP, rendering/GPU, mobile keyboard behavior, memory/thermal impact and physical Android are **not verified**. An aggregate regression invoked the existing browser fixture once; Chromium failed before page load with the known socket permission restriction. No bypass or escalation was attempted.

The text callback changed from DOS stdout to labeled ASCII snapshots of real VGA text memory; repeated lines and no graphics in that transcript are expected. Native binary exports and the onFrame Canvas contract remain intact.

## Licensing boundary

This is **not a permissive-only bundle**: v86 is principally BSD, SeaBIOS principally LGPLv3, FreeDOS/FreeCOM GPL-2.0-or-later with LGPL/public-domain components, and NASM/CWSDPMI carry their own notices. See `src/vendor/v86/README.md`. No closed-source or redistribution legal clearance is claimed. Review before any release.

## Remaining work

Broader regression: 24/25 existing JavaScript entrypoints passed. The remaining browser fixture failed before page load due to the executor socket restriction. Python discovery ran 22 tests: two older native-DOSBox server cases failed because /usr/bin/dosbox is absent, four skipped; the three static route tests passed independently. These are disclosed environment gaps, not a full-suite green claim. Clean-checkout checks are recorded in the follow-up evidence. Arbitrary DOS program compatibility, full VGA fidelity and hostile-guest resource isolation remain outside this prototype's evidence. No Kiro authorship/usage is claimed because its authentication endpoint was blocked before this work.

## Clean-checkout result

A separate ordinary Git clone of commit `888600c79c40c8fe0062422902fd10dc7538ecad` passed all eight focused commands: DOS unit, compiler unit, FAT/VGA presentation unit, dependency/static checks, real NASM pipeline, real DOS adapter/input/restart, real VGA graphics-to-text, and static room routes. See `artifacts/browser-dos-v86/clean-checkout-validation.json`. This proves tracked assets are sufficient for those tests, not browser/device or whole-suite certification. No source edits were needed in the clean clone.

The browser-compiled default sample is byte-identical to a native build from exact NASM 2.16.03 source (212 bytes; SHA-256 `ae7d9d3b7182464f6158da260bb40277d78c74ba503fe7426917beec3810a8ea`). Native tooling is test infrastructure only.

Frame transport now permits only one in-flight RGBA frame per Worker and uses transferable buffers, so a stalled consumer cannot accumulate unbounded frame messages. This does not establish a global browser memory security limit.

## CSP scheduler correction

The exact upstream library’s browser branch uses a nested blob Worker, unlike the Node branch. Review caught that this conflicted with the default self-only worker CSP. The executed library now has a narrow same-origin scheduling adaptation, retaining the original library, deterministic patch script, equivalent source diff and unchanged WASM. Default server security headers were not widened. See `src/vendor/v86/PATCHES.md`.

`node tests/test_v86_browser_scheduler.cjs` passes real NASM compilation, CPU/input and pause/resume using the library’s browser scheduler branch under a Node Worker API shim with blob creation forbidden. Two external schedulers were created at the expected same-origin-relative path. This is branch/routing evidence, not a real-browser CSP pass. Re-run `python tests/test_v86_csp_patch.py` to verify deterministic patching and `PYTHONPATH=. python tests/test_room_routes.py` for HTTP/CSP routes.

Final scheduler code checkpoint `0045f3dfa0972a1605dc98e58af5ae5af91e4460` also passed eight focused commands from a new clean clone: complete root inventory, dependency hashes, deterministic scheduler patch, HTTP/module/CSP routes, both lifecycle suites, FAT/VGA tests and the actual browser-scheduler-branch compile/run/input test. See `artifacts/browser-dos-v86/csp-clean-checkout-validation.json`. The three ordinary real-WASM suites were rerun successfully on that code before cloning. The code tree is now unchanged; later commits only record evidence and refresh package inventories.
