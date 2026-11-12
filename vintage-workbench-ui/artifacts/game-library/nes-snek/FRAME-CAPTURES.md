# Actual NES framebuffer captures

Every PNG here is an unmodified, lossless 256x240 RGBA output from the production
JSNES CPU/PPU running this exact game source, compiled with the production
ca65/ld65 WASM toolchain under Node. These are not browser screenshots or mockups.

- title.png: stable title waiting for real Start input.
- started.png: Start pressed, title cleared, initial snake and remaining count.
- turned.png / straight.png: matched-frame Down-turn run and no-turn control.
- food.png: a food pickup has grown the snake to four cells; counter reads 556.
- paused.png: in-game Start pauses and changes the palette.
- over.png: natural wall collision produces a stable Game Over screen.
- selfCollision.png: two natural pickups then a turn into the body.
- paletteBaseline.png / edited.png: exact same gameplay state before/after
  changing FIELD_COLOR from $09 to $0C in source and genuinely recompiling.

verification.json records source/ROM/frame hashes, state observations and pixel
differences. snek.nes is built from the included MIT source, not an upstream
prebuilt ROM. Run `GAME_LIBRARY_WRITE_EVIDENCE=1 node --test
tests/test_library_nes_snek.mjs` from vintage-workbench-ui to reproduce.

Browser loading, Canvas/WebGL, audio output, mobile/touch and physical hardware
were not validated by these captures. The full-board ending was not played.
