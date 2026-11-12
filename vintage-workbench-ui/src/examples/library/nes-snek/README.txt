SNEK: Second Life adaptation
Existing homebrew by Zorchenhimer, MIT; pinned 2024-03-30 revision
cb18007c9194b7ff579353115c26091f319806ef.
https://github.com/zorchenhimer/nes-snek

Build main.asm using the workbench's NES ca65/ld65 recipe. It is one complete
ASCII source with inline graphics and produces a 40,976-byte mapper-0 .NES ROM.
No downloads, external includes, paid tools or commercial ROM are needed.

Play
----
Enter / Start begins, pauses and resumes. Arrow keys / D-pad turn the snake.
Eat white food to grow; avoid the walls and your own body. The number at the
bottom shows remaining empty cells, starting at 557. A/B do nothing. After
Game Over, press Start to reset to the title and Start again to play.

Change
------
Find FIELD_COLOR = $09 and change it to FIELD_COLOR = $0C, then rebuild and
start. The lighter green squares become blue-green in the native framebuffer.
This changes 17,798 pixels in the verified matched-state capture. SPEED = 10
is frames per movement; increase it for a slower snake.

Keep LICENSE.txt and LICENSING.md with copies and distributed ROMs. The
export contains no compiler/emulator code, firmware or third-party ROM.
Read LICENSING.md for precise source, artwork and modification attribution.

Verification uses real WASM compilation and emulation hosted by Node, including
the production Worker code. Browser/Canvas/WebGL/mobile, physical hardware and
full-board endgame are not claimed. The NES runtime has no audible output or
persistent saves. The upstream game describes itself as about 80% finished.

Repository maintainers: regenerate main.asm with `python3 adapt.py` from this
directory. No Python dependencies are needed. Retained upstream files and
provenance.json explain the pinned inputs. Run from vintage-workbench-ui:
GAME_LIBRARY_WRITE_EVIDENCE=1 node --test tests/test_library_nes_snek.mjs
