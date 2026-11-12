2048 2600 / SECOND LIFE source project
=====================================

Existing game by Carlos Duarte do Nascimento (Chester), based on the original
2048 by Gabriele Cirulli. Source and inline tile/digit bitmaps are MIT-licensed.
See LICENSE.txt and LICENSING.md for exact scope, attribution and adaptations.

Play
----
Select Atari 2600, build main.asm with the real ca65/ld65 recipe, and run the
resulting 4 KiB NTSC cartridge. Press Space (joystick fire) on the title screen
to start one-player mode. Press and release one arrow key to shift the board;
equal tiles merge and add to your score. Release a direction before the next
move. Reach 2048 and continue until no move is possible. Space restarts after
game over. Enter is the console RESET button and restarts a game.

The runtime exposes the first joystick only. Stay in one-player mode; the
upstream two-player mode and PAL option are not advertised as supported here.
Right Shift maps to GAME SELECT and can switch into two-player mode, where the
second player's joystick is unavailable. Avoid it; reload the cartridge to
restore the default one-player mode. Progress and high score are not saved
across cartridge unload. Audible sound is not enabled in this runtime.

Make a visible edit
-------------------
Find the actual constant:
ScoreColor         = $28
Change it to:
ScoreColor         = $C8
Build and run again. The score/credit color changes; geometry is unchanged.
The deterministic title-frame test at frame 120 changed exactly 83 pixels in
x=92..107, y=126..136. Other arbitrary source edits can change timing or break
the cartridge; this is authentic 6502 assembly, not a simulated game wrapper.

Files
-----
main.asm: ASCII editor source including tile graphics and the complete MIT text.
LICENSE.txt: exact upstream MIT licence.
LICENSING.md: provenance, transformations, included/excluded assets and limits.
README.txt: this guide.

The project uses V2 source-project format. Saving it does not save game state.
Compiler/emulator binaries and firmware are not bundled in the source export.

Verification
------------
Fresh Node checks ran the real ca65/ld65 WASM, exact production compiler and
6502.ts Workers, and the production runtime adapter. Fire was checked against
a no-fire run at frame 122; all four arrows against a no-arrow run at frame
250. A scored merge was observed through read-only native RAM inspection.
Pause releases held keys, and exporting/reimporting the ROM reproduces the
title framebuffer. Full-comment and compact sources produce identical ROMs.

This is native execution evidence, not browser/Canvas/WebGL, mobile, audible
audio, PAL, two-player or physical Atari acceptance. No deployment is implied.

Upstream: https://github.com/chesterbr/2048-2600
Revision: 35de3c1b3b7bc4c3aadc8cf7fe630050a6984761
