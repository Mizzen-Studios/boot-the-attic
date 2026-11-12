# World Foundry: Atari 800

Original direct-hardware ca65 source is emitted by `src/world-foundry-atari.mjs`. It compiles to a native XEX using the existing vendored ca65/ld65 WASM toolchain and runs on the existing Atari800 7.2.1 WASM machine.

- Complete 16×12 map, 1–16 signals, blocked walls, locked exit, victory freeze, fire/Space restart.
- Fresh joystick direction presses move one tile, including a newly pressed direction while another direction remains held. Simultaneous fresh directions prioritize up, down, left, right.
- ANTIC D narrow playfield displays 128×96 two-bit colour pixels as a 256×192 image. Each authored tile remains 8×8 with all four colour indices, using a fixed Atari hardware palette. The border turns green on victory.
- Mutable map is at $7000. Debug state is $80 position, $81 remaining signals, $82 won. Screen bytes are at $6000–$6bff. No original Atari firmware, font or game assets are generated.

Focused verification: `node --wasm-num-compilation-tasks=0 --no-wasm-tier-up --test --test-concurrency=1 tests/test_world_foundry_atari.mjs`.

Tests execute actual vendored compiler and mature machine WASMs, checking map state, controls, deterministic native binary output, authored bitmap indices and real framebuffer palette. This is Node-hosted machine verification, not browser or physical-device acceptance. Full-map redraw may take several frames; tests allow the machine to finish drawing before the next input.

Atari 2600 is deliberately rejected by this generator. A usable 2600 implementation needs an explicit low-resolution TIA rendering adaptation and a separately verified scanline kernel; it must not be represented as supported by reusing an Atari 800 image or an unrelated cartridge.
