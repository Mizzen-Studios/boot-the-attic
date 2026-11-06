# Original Spectrum restoration checkpoint

Historical evidence for source checkpoint `2f26f22`. The current integrated loft results are in `vintage-workbench-ui/artifacts/loft-spectrum-integration/` and `vintage-workbench-ui/RESTORATION-LOFT-INTEGRATION.md`; counts below retain their original scope.

Base: `3f2ea99` in the isolated `second-life-v86-dos` checkout.
Implementation: `dc225b1982035effe3ed6cd8313765c4f5b149f9`.

Restores a **focused ROM-free Spectrum 48K homebrew lane**, not the lost complete
seven-target state. There are six executable lanes and the Atari 800 preview.
The full contract and exclusions are in `vintage-workbench-ui/BROWSER-SPECTRUM.md`.

Verified on this code baseline:
- 19 Spectrum CPU/compiler/worker/lifecycle/provenance tests.
- 63 shared room UI cases using DOM/adapter doubles, including five Spectrum cases.
- 997 real Three geometry assertions using renderer/DOM doubles.
- 148 room-controller assertions, nine project-state tests, seven-target catalog wiring.
- 42 existing Game Boy/NES/C64/Atari adapter regression tests, no skips when supplied
  the preserved compiler-produced Game Boy sample.
- Three static-route tests and 35 deterministic legacy frontend assertions.

Actual production Spectrum compiler and runtime Workers ran under Node. Frame
captures and source/binary/frame hashes are under `artifacts/browser-spectrum/`.
A real Chromium launch failed before browser tests at `socket() failed: Operation
not permitted`. Browser/WebGL/mobile acceptance remains unverified. No Kiro login,
external deployment, publication, competition submission, or spend was performed.

Both upstream MIT notices and exact pinned CPU source are retained. No Sinclair
ROM or original firmware is included. This does not clear the combined licences
of the entire inherited workbench. A full assembler, BASIC/ROM/tape compatibility,
audio, cycle-accurate contention and physical-machine acceptance are not provided.

Final application-code baseline after the Spectrum hardware-visibility check: `331103304924b2f25efec85e14ca15c61b3876b9`.
