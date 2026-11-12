# 2048 2600: licensing and adaptation

This is an adaptation of the existing 2048 2600 game, not an original SECOND
LIFE game. Upstream is https://github.com/chesterbr/2048-2600 at commit
35de3c1b3b7bc4c3aadc8cf7fe630050a6984761.

Copyright (c) 2014 Carlos Duarte do Nascimento (Chester).
The original source additionally states:
Original 2048 game Copyright (c) 2014 Gabriele Cirulli.
The source retains those notices and the complete MIT permission/disclaimer.
LICENSE.txt is the exact upstream LICENSE, including its original final-byte
behavior. Its text is not replaced with the project's original-work licence.

Included scope
--------------
main.asm contains the adapted upstream game and the upstream graphics.asm tile
and digit bitmaps. Upstream releases this software under MIT. Keep LICENSE.txt,
this file, README.txt and the source copyright notices with redistributed copies
or substantial portions. The MIT permission includes modification and commercial
distribution, subject to its notice condition. No extra attribution permission
is represented here and no trademark or affiliation rights are granted.

Cartridge art credited to Jenn Harrison, upstream screenshots, prebuilt upstream
ROMs, external vcs.h or macro.h files, firmware, compiler/emulator binaries and
later user additions are not included in this four-file source project. Cartridge
art has a separate credit in the README and was not imported or treated as MIT
artwork. The original source's attribution of its cleanup routine to Andrew
Davie/DASM is preserved in the separately retained fully commented upstream
source. This package relies on the upstream MIT grant for code already in that
source, not on an imported macro library.

Changes for SECOND LIFE
-----------------------
1. DASM PROCESSOR 6502 becomes ca65 .setcpu "6502"; REPEAT and REPEND become
   .repeat and .endrepeat; END becomes a comment.
2. INCLUDE "vcs.h" becomes an independently enumerated list of numeric TIA/RIOT
   addresses. No third-party header file is copied into this project.
3. graphics.asm is inlined without changing its bitmap data.
4. Original ORG $F800 becomes .segment "CODE" and a $800-byte $FF prefix in
   SECOND LIFE's $F000 CODE segment. Original ORG $FFFA becomes the existing
   VECTORS segment. All three vectors still point to Initialize. The output is
   a 4096-byte unbanked .A26 image; the original game occupies its $F800 region.
5. Malformed upstream line 1052, "lda #", is explicitly "lda #0". The accumulator
   is overwritten by "lda CellTable,x" before it can be used, while the immediate
   instruction's two bytes and two-cycle timing are retained. This is an explicit
   compatibility edit, not an assertion that unmodified source is ca65-valid.
6. The editor copy drops explanatory comments and blank lines to meet the V2
   project's printable-ASCII, 32768-byte-per-file requirement. All instructions,
   data, symbols, copyright notices and the full MIT grant remain. The original
   UTF-8 files and a fully commented adapted source are retained separately.
   Both adapted versions compile to byte-identical ROMs.

Build and verification boundaries
---------------------------------
The recipe uses the workbench's pinned ca65/ld65 WASM toolchain and 6502.ts CPU,
TIA and RIOT runtime. These are separately licensed dependencies of the
workbench; their binaries and licence bundle are not part of this source export.
ca65/ld65 source commit: d8a486acdef93ea1ba432a6a35b96cf1b797bda5.
6502.ts source commit: 9c59f7d01e316a290480dd432a41cbab4e0238a9 (MIT).

This recovery passed actual WASM compilation, production compiler and runtime
Workers under Node bridges, native game-control checks, source edit/rebuild,
ROM export/reimport, and V2 project round-trip checks. Captured PNGs are exact
160x192 emulator framebuffer pixels, not browser screenshots. Browser loading,
Canvas/WebGL, mobile, audible sound, PAL, two-player controls, physical hardware
and preview deployment have not been verified for this entry.

Recovered ROM SHA256:
8519d7852dc9663f1ad83e8863a0095236550b97f9b2be4ba19ad12c836848ed
This exactly matches the previous recovery record. Editor source formatting and
comments were rebuilt, so the editor source hash differs from the previous one.

Pinned source links
-------------------
https://github.com/chesterbr/2048-2600/blob/35de3c1b3b7bc4c3aadc8cf7fe630050a6984761/2048.asm
https://github.com/chesterbr/2048-2600/blob/35de3c1b3b7bc4c3aadc8cf7fe630050a6984761/graphics.asm
https://github.com/chesterbr/2048-2600/blob/35de3c1b3b7bc4c3aadc8cf7fe630050a6984761/LICENSE
https://github.com/chesterbr/2048-2600/blob/35de3c1b3b7bc4c3aadc8cf7fe630050a6984761/README.md
