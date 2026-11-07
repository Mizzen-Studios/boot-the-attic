# Configured-host full offline verification

Source/test checkpoint: 952121a. Fresh no-hardlinks clone. Node 24.22.1 / V8 13.6.233.17-node.58 with `--wasm-num-compilation-tasks=0 --no-wasm-tier-up`; test concurrency 1. No sandbox or validation was disabled.

All 95 offline Node entrypoints passed: 786 test records, 0 failed/cancelled/skipped. Real NASM and the supplied homebrew Game Boy fixture were enabled. Learning and joystick evidence generation was enabled. The 148 deterministic Room cases and six VICE Room lifecycle tests also passed three sequential repeats; repeated/focused assertions overlap the aggregate.

Companion checks passed: 148 bridge/policy tests; three product routes; nine licence checks and 422 fetched/byte-verified same-origin links; five Atari package and five VICE package checks; C64 firmware identities; licence index; 33 DOS page IDs and 56 dependency hashes; exact v86 patch verification. Syntax checks passed for all 30 changed JS/MJS/CJS files.

Manifest passed before and after tests. Thirteen modified historical reports were preserved under `regenerated/`, then their original tracked paths restored from the tested commit. Six new generated ATR fixtures were also moved to `regenerated/`. Nothing from the test output was discarded. The verification clone ends clean. `summary.json` records the intermediate new fixture paths and final clean status.

The exact executed Python runner is retained one directory above. It handles tracked report restoration; this run then moved the six untracked ATR fixtures as explicitly recorded in `generated-new-artifacts.json`. To repeat, run in a new clean no-hardlinks clone with a separate output directory: `python3 run.py /path/to/clean-clone /path/to/evidence`. Preserve any newly generated fixtures before resetting or removing the clone.

The two browser acceptance scripts (`test_spectrum_browser.cjs`, `test_private_kiro_browser.cjs`) were not launched. Historical native-host DOSBox API tests are not part of this browser-local configured suite. No browser/device, actual IndexedDB/download, genuine 1541 DOS guest SAVE, live Kiro, full compatibility or default-host reliability claim is made. The prior documented default-host crashes are not declared fixed. Source reconstruction branch evidence remains historical and separate from this new aggregate.
