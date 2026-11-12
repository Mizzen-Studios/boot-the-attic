Paddle Blocks is an adaptation of the existing open-source DOS game
mhbemani/pong-8086-asm, not an original Second Life game or upstream release.
Copyright (c) 2025 Mohamad Hosein Bemani. The exact upstream MIT licence is
included as LICENSE.txt and its full notice is also included in main.asm.
Second Life modifications use the same MIT terms, to the extent rights exist.
These changes are AI-assisted; no guarantee of copyright in generated changes
is represented. Keep the licence notice with copies and substantial portions.

Pinned upstream: https://github.com/mhbemani/pong-8086-asm/tree/b94679b1b85ee2f55b97e21485456e11bfbc24d5
The original pong.asm, LICENSE and README.md are retained byte-for-byte in the
workbench's separate upstream folder with verified Git blob and SHA-256 hashes.
The four-file source project contains main.asm, LICENSE.txt, LICENSING.md and
README.txt. All program code and game-specific digit bitmaps are inline in
main.asm. Original ball, paddle, border, score, randomized blocks and collision
routines are retained from upstream. No external game assets were imported.

Adaptations:
1. Preserve the MIT notice in the editor file; make a reproducible single-file
   ASCII build below the 32768-byte source-project limit.
2. Add bits 16 / cpu 8086. Replace PUSHA/POPA with register-save macros,
   immediate IMUL by shifts/addition and explicit near JNZ by short inverse
   condition plus JMP. The actual compiler enforces 8086 instructions.
3. Initialize DS/ES explicitly, clear DF and set BIOS pixel page zero.
4. Replace CPU-speed-dependent busy delay with one physics step per BIOS tick,
   approximately 18.2 steps/second. Keep the original one-pixel collision steps.
5. Add an explicit Space-to-launch ready state, R replay, visible controls,
   held loss/win states and reset of all game counters. Esc exits to DOS.
6. Clear the high byte before indexing the ball colour table.

The generated .COM is the game's native build. The four-file export excludes
NASM, CWSDPMI, FreeDOS, v86, SeaBIOS, firmware fonts, browser runtime, ROMs,
save states and any later user additions. Those dependencies have separate
licences in the workbench. BIOS text is rendered by the separately provided
runtime firmware; its font bytes are not copied into this source or .COM.
Trademarks are descriptive only; no affiliation or trademark rights granted.

Controls: Left/Right moves by five pixels per BIOS key event. Space launches
only from ready. R resets the board and score. Native Esc exits to DOS; the
workbench's ordinary Escape releases focus, so use its vintage Esc control to
send Esc to the guest. Typematic depends on the runtime keyboard. No sound
code or saved progress. Reach 30 paddle hits to win; blocks appear after three
initial paddle hits, then one to three hits, and take one to five hits to break.

Validation scope: production NASM 2.16.03 running in actual FreeDOS/v86 compiles
the exact source, and the .COM executes in fresh v86 guests. Tests use the
production Workers under Node and capture actual 320x200 guest framebuffers.
The configured host uses Node flags --wasm-num-compilation-tasks=0 and
--no-wasm-tier-up to avoid the retained known default-host V8 JIT crash.
This is not browser UI, Canvas/WebGL or physical-device acceptance. Unassisted
full-game victory and exhaustive random-block collisions remain unverified.
Test-only source fixtures lower the initial block threshold and set score 29
to exercise block drawing and the final victory/replay path; neither fixture
is the distributed source or native binary. Runtime and compiler dependencies
are not bundled into this source project or attributed to the game author.
