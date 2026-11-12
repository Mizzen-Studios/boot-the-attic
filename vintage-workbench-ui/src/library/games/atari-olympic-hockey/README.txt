Olympic Hockey: one-player practice adaptation

Build and run main.asm with Second Life's Atari 800 ca65/ld65 browser recipe. It emits a native XEX loaded at $2000. Space or Enter starts. Arrow keys skate; Space shoots toward the direction you face, with up/down adding aim. Blue HOME attacks the right goal; the pink computer skater attacks the left. Dribble near the goal and shoot while the puck is between the goalposts. Release between Enter presses to restart. A match ends after about four minutes (NTSC) or nine goals; MATCH OVER appears and Enter starts a new match.

Try changing PLAYER_COLOR = $88 to PLAYER_COLOR = $C8, then rebuild. The home skater changes from blue to green, while the machine code still performs the same game logic. The original library item does not change when you edit your copy.

This is a one-player adaptation of Thomas/Tom Brown's MIT Atari BASIC game, not the upstream original. The slower computer opponent replaces a second human joystick, original BASIC drawing is rasterized into a bitmap, fonts are new geometric patterns, timing is NTSC-specific and collision behavior is adapted. No save state or persistence is included. No external BIOS, font, game file or image is needed in this project export. Keep the bundled licence and scope with redistributed source or XEX files.

Verification: real ca65/ld65 and Atari800 WASM under Node. Browser Canvas/WebGL, mobile controls, audible playback, PAL, external emulator and physical hardware acceptance are not claimed. No deployment occurred.

Repository maintenance: python3 tools/generate_rink.py --check verifies the embedded rink and glyph bitmap against the recorded coordinates and generator. Use --write only for an intentional regeneration. This helper is not needed in the four-file browser export.
