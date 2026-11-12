# Unbricked: Second Life Edition

A self-contained editable Game Boy brick-breaker adapted from an existing MIT-licensed tutorial game. It is not a historical commercial cartridge.

## Play and change

Arrow Left/Right moves the paddle; A (Z) launches; Start (Enter) restarts. Clear 33 bricks before losing three balls. A! means ready to launch. PLAY, OVER and WIN! identify the state. Change `DEF SCREEN_PALETTE EQU $E4` to `$1B` and rebuild to invert all four shade mappings. The source also exposes starting paddle position and lives, with assembly-time bounds.

## Licence and source provenance

Upstream: https://github.com/gbdev/gb-asm-tutorial/tree/444ae578d4c74fa5f1fe94730f6cf4620f1996ba/unbricked/bcd

`upstream/` retains byte-exact source, hardware include and UTF-8 MIT licence from that revision. Git blob hashes in `provenance.json` match GitHub. The editable adaptation uses a reduced CC0 hardware-constant subset and keeps all art inline. The original board/logo artwork and most game logic remain attributable to upstream, while the three-life game loop and lettering additions are marked as Second Life changes. Source exports normalize only the upstream copyright symbols/year-range punctuation to ASCII, without changing the licence terms.

## Evidence and limits

Six native-WASM tests pass, including a matched no-input control, actual brick removal/score, three natural missed balls, reset, explicitly instrumented last-brick branch coverage, and a palette-edit/export/reimport comparison. The edited ROM changes all 23,040 pixels while logical state matches. Instrumented win coverage is not a full unassisted play-through. `artifacts/game-library/unbricked/` holds the ROM and actual emulator framebuffer captures.

Chromium could not launch because local process socket permissions failed. No browser page opened; browser UI integration and physical Game Boy acceptance are unverified. The test used retained Nov9 toolchain/emulator files whose pinned hashes were checked; it does not establish current-main or deployed acceptance.

Run after overlaying this patch into a complete repository:

    GAME_LIBRARY_WRITE_EVIDENCE=1 node --test vintage-workbench-ui/tests/test_game_library_unbricked.mjs

For an isolated patch, set SECOND_LIFE_UI_ROOT to a complete vintage-workbench-ui directory. No paid services or deployment are needed.
