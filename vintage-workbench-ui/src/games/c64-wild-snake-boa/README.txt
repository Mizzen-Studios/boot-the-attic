WILD SNAKE BOA
An existing eight-level Commodore 64 game by Tobiasz Stamborski, 2021.
Adapted to Second Life's ca65/ld65 source editor under the upstream MIT licence.

PLAY
Use the C64 chips core, replacement firmware, joystick input, port 2.
Build and start. Press Space on the title screen, wait for the board, then press
an arrow to begin. Arrow keys steer. Eat fruit, avoid the walls and your tail.
Space returns from game over. SID sound is optional through C64 audio controls.

FIRST CHANGE
Near the top of main.asm, change TITLE_COLOR=1 to TITLE_COLOR=7.
Build again. The white highlights on the title snake become yellow.
This changes the game source and native PRG, rather than a web overlay.

SOURCE AND EXPORT
main.asm is the complete editable game, including sprites, characters and maps.
The source project includes main.asm, LICENSE.txt, LICENSING.md and this README.
Keep all four files when sharing or exporting. For executable distribution,
include the MIT copyright and permission notice alongside the PRG.
The upstream original, commented ca65 port, reproducible conversion script and
pinned provenance are retained in Second Life's source distribution.

VERIFICATION LIMITS
Real compiler and emulated CPU/video/input checks cover boot, title, start,
steering, first fruit/score, a visible source edit and PRG reimport. All eight
level maps are preserved byte-for-byte; later levels have not been play-tested.
No physical C64 or broad firmware/VICE compatibility claim. Audio listening
quality and browser/mobile library acceptance are separate checks.
