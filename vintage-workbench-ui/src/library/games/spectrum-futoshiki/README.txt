ZX FUTOSHIKI
An editable, ROM-free adaptation of Jan Kmet's MIT-licensed ZX Spectrum puzzle.

GOAL
Fill the 4x4 grid with digits 1, 2, 3 and 4. Every row and every column must contain each digit once. The pointed end of each inequality sign points at the smaller number. The printed black 3 is a fixed clue. There is one solution. A green border and WIN! show completion.

CONTROLS
Q / A / O / P or arrow keys: up / down / left / right.
1-4: enter a number. 0: clear an editable square.
Space: cycle blank, 1, 2, 3, 4. Release between presses.
R: restart, including after winning.

EDIT AND RUN
Open main.asm in the Spectrum workbench and use Build & Run.
Try SELECTION_INK EQU 2 -> SELECTION_INK EQU 4 to change the cursor from red to green. This changes real Z80 program bytes and native Spectrum pixels, not an HTML overlay. No ROM or downloaded game binary is required.

SHARING
Keep LICENSE.txt and LICENSING.md with the editable source and any built SNA.
Original upstream source and licence are pinned to:
https://github.com/jankmet/zx-futoshiki/tree/cda52ce03b8558605836e3df84b3791339f5c51f

LIMITS
One puzzle. QAOP is the direct Spectrum keyboard route; arrow support uses Kempston in the integrated emulator. This adaptation uses the Second Life strict Z80 subset assembler. The upstream project cannot simply be fed to this compiler without the documented changes. Automated core tests are distinct from browser acceptance.
