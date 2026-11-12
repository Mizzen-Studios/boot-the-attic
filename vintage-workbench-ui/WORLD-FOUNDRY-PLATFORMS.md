# Native computer World Foundry backends

These original, MIT-licensed generators extend the portable 16×12 World Foundry
map without changing its rules. They do not run a JavaScript game over emulator
pixels. Collision, signal collection, locked exit, victory and restart execute in
the target CPU. The normal workbench compiler and native export path stay in use.

## Spectrum 48K

`world-foundry-platforms.mjs` produces self-contained strict-subset Z80 assembly.
The real assembler builds a standard 49,179-byte 48K SNA. No Sinclair ROM is
needed. Native ULA bitmap and attribute RAM show the map and the authored player.
Arrows/Kempston make one move on a fresh direction press; Space/fire restarts.
The border turns yellow on victory, and movement then stops until restart.

## Commodore 64

The same module produces self-contained ca65 6510 source. The real ca65/ld65 WASM
build creates a normal SYS2061 PRG, loaded through the production chips C64 core's
replacement firmware and actual RUN command. No forced host-side PC or memory
state is used. Original character data are copied to VIC character RAM. Arrows /
joystick port 2 make one move on a fresh press; Space/fire restarts. The border
turns yellow on victory. The program owns the machine until the workbench Stops it.

## Deliberate graphics adaptation

Both computers preserve all 64 positions of the authored 8×8 drawing as a one-bit
silhouette: index zero is background; indices one, two and three are ink. Each
tile uses one native ink colour. This is not preservation of the four original
indexed colours, and the UI must explain the adaptation before source review.
The five world tiles are also original 8×8 silhouettes with per-tile native ink.

## Evidence boundary

`tests/test_world_foundry_platforms.mjs` compiles and executes actual native source
and checks native RAM and video frames. It covers collision, locked exit, multiple
signals, win/freeze, held input, restart and exact frame restoration, native file
round trip, all four map edges, and the exact authored silhouette bytes in native
bitmap/character RAM. Source, native-artifact and frame SHA-256 values are logged.

On this host use:

`node --wasm-num-compilation-tasks=0 --no-wasm-tier-up --test --test-concurrency=1 vintage-workbench-ui/tests/test_world_foundry_platforms.mjs`

The default unflagged host run stalled; the first flagged four-test run passed.
The later six native cases passed; the separate all-target source-project roundtrip also passed after correcting the Atari machine ID. See artifacts/world-foundry-platforms/native-evidence.json. These focused Node-hosted checks are
not browser Worker/CSP, touchscreen, accessibility, physical-hardware or complete
release acceptance. Do not interpret a generated native file as broad emulator
compatibility or full-system certification.

## DOS

`world-foundry-dos.mjs` generates an original self-contained 8086 NASM COM game.
The actual NASM/FreeDOS compiler produces a native program, then a fresh production
v86 guest executes it. Six 8×8 indexed images retain their four indices in a fixed
VGA palette and are doubled to 16×16 pixels. Arrows move, Z restarts, and Escape
returns to DOS. BIOS typematic repeats intentionally count as further steps; this
is a disclosed difference from the edge-triggered console/joystick controls.

`tests/test_world_foundry_dos.mjs` verifies the real compiler and runtime serially,
including collision, exit lock, signals, visible exit opening, victory/freeze,
restart and top/left boundaries. The committed fixture evidence records a
2,258-byte COM, source and binary hashes, and both terminated guest workers.
These are Node-hosted tests, not browser or physical-PC acceptance.

## Atari 800

The public machine ID is `atari`; the platform dispatcher translates it to the
internal Atari generator's `atari800` target. The native ANTIC/GTIA game and three
passing focused tests are described in [WORLD-FOUNDRY-ATARI.md](WORLD-FOUNDRY-ATARI.md).
All four authored indices are retained in a fixed Atari palette. Fire/Space
restarts. Full-map redraw needs several native frames.

## Atari 2600

The registry dispatches `atari2600` to `world-foundry-vcs.mjs`. It generates a
4 KiB NTSC cartridge with a stable 262-line kernel, solid walls, thin signals,
orange locked/green open exit marker and an authored monochrome player. See
[WORLD-FOUNDRY-VCS.md](WORLD-FOUNDRY-VCS.md) for the explicit hardware adaptation.
The four focused native tests cover all columns, boundaries, 16 signals and
held-fire restart in addition to the gameplay path.
