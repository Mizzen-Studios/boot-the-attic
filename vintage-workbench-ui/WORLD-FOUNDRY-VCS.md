# World Foundry: Atari 2600

`generateVCSWorld({world,pixels,signalCount,exit,tilePixels})` emits original,
self-contained ca65 source for the existing 4 KiB NTSC cartridge compiler.
The strict shared world contract is 16×12 tiles, a floor start, one exit and
1–16 signals. No commercial cartridge, firmware or external assembly include
is needed.

## Native adaptation

The TIA playfield displays the complete map centered in 128 of its 160 pixels.
Each cell occupies 8×16 display pixels, with 14 picture lines and two kernel
setup lines. Solid blue cells are walls. Thin blue cells are collectible
signals. A dedicated eight-pixel missile marks the exit: red/orange while
locked and green after the last signal. Victory changes the background and
freezes movement. The authored player bitmap is retained at 8×8; every
nonzero palette index becomes the same light player color. The other five
supplied tile textures and the original four-color palette are intentionally
not reproduced. This is a native TIA adaptation, not full bitmap parity.

Arrows move one cell for each newly pressed direction. Walls and the locked
exit block movement. Space/fire restarts once per press. A held fire button
does not repeatedly reset the game. Moving away and back never recollects a
signal. Simultaneous fresh directions have right, left, down, up priority.

The cartridge uses 85 bytes of RIOT RAM, including 72 mutable playfield mask
bytes and a two-byte collected-signal bitmap. The map and mask lookup tables
remain in ROM. The scanline loop is page-aligned and its taken path, including
WSYNC, is 72 CPU cycles; WSYNC fills the balance of each 76-cycle scanline.
Two setup lines per tile row keep state changes outside that tight loop.

## Verification

Focused command (run serially):

    node --wasm-num-compilation-tasks=0 --no-wasm-tier-up --test --test-concurrency=1 tests/test_world_foundry_vcs.mjs

Final run: **4/4 passed**, exit 0, 7.182 seconds. These tests use the real
ca65/ld65 WASM compiler and production 6502.ts CPU/TIA/RIOT implementation,
not a simulated game state. Coverage includes:

- deterministic 4,096-byte cartridge output;
- stable 262-scanline NTSC frames;
- wall collision, locked exit, collection, victory freeze and restart;
- held-direction behavior and edge-triggered fire;
- all four world boundaries and all sixteen signal bits;
- strict source input validation;
- exact 48-pixel authored test-player silhouette;
- wall/signal visibility, exit column alignment and all sixteen asymmetric
  playfield columns in the actual framebuffer.

Browser presentation, physical Atari hardware, PAL output and sound are not
verified by these Node tests. No publication or aggregate release gate was
performed for this change.
