# v86 DOS replacement checkpoint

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
