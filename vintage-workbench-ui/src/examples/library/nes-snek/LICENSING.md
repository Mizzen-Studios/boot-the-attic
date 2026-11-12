# SNEK: Second Life adaptation

This is an adaptation of the existing MIT-licensed snek.nes homebrew game by
Zorchenhimer, not a new game attributed to Second Life and not a commercial
cartridge dump.

Upstream: https://github.com/zorchenhimer/nes-snek
Pinned revision: cb18007c9194b7ff579353115c26091f319806ef
Pinned licence: https://github.com/zorchenhimer/nes-snek/blob/cb18007c9194b7ff579353115c26091f319806ef/LICENSE.md

The exact upstream MIT notice is in LICENSE.txt and in the editable main.asm.
Keep its copyright and permission notices with copies or substantial portions,
including a distributed ROM. No warranty is provided. No trademark, affiliation
or endorsement rights are granted by this package.

The retained upstream main.asm, utils.asm, food tables, tiled playfield, snake,
font and background bitmaps are covered by the repository's MIT licence. Its
README says the images were made in Aseprite and supplies exported bitmaps so a
paid editor is not required. No separately restricted asset notice was found in
these files. The original bitmaps and editable Aseprite files are retained under
upstream/images. Upstream screenshots and prebuilt ROMs were not imported.

Second Life changes
-------------------
1. Replace nes2header.inc macros with a literal iNES 1.0 NROM-256 header. The
   original uses 16 KiB PRG; the workbench's supported source recipe uses 32 KiB.
   Remap PAGE0, VECTORS0 and CHR segments to CODE, VECTORS and CHARS. Preserve the
   OAM buffer at $0200 and playfield at $0400 using BSS padding. No mapper code,
   host runtime library, firmware, or reset ROM is added.
2. Inline utils.asm, the exact checked-in food/address tables and the playfield.
   Encode the original indexed BMP artwork as NES two-bit CHR with a small
   standard-library-only Python converter. Deduplicate background tiles in
   first-seen order and retain their metatile palette IDs. The original CHR
   layout, glyph locations and $CC padding are preserved. No paid editor or
   upstream executable is required to regenerate the editor source.
3. Remove redundant feature declarations, comments and blank lines; compact
   numeric tables; shorten AddressPointer to Pointer without changing its uses.
   These steps keep the printable-ASCII source below the project's 32 KiB limit.
   Fully commented upstream files remain available separately.
4. Expose FIELD_COLOR and the existing SPEED constants for editing. The palette
   constant initially preserves the original bytes. FIELD_COLOR $09 -> $0C is
   the verified visible experiment.
5. Clear Survive, Elongate and Collided on game reset; restore the commented-out
   BinToDec call after food selection so the remaining-cell counter updates;
   correct the survival countdown's high-byte subtract from #1 to #0. The last
   correction is a code-level fix, not evidence that the full-board ending has
   been played through. Normal game-over and restart were tested after both wall
   and self-collisions, including after two natural food pickups.

The adaptation and regeneration/test code are AI-assisted contributions offered
under the same MIT terms, to the extent rights exist. This does not guarantee
copyright in AI-generated contributions or extend rights to later user additions.

Export scope
------------
The four-file editable export contains main.asm, LICENSE.txt, LICENSING.md and
README.txt. Every game instruction, lookup table and image needed to build is
inline in main.asm. No external include, image file or binary asset is required.
The separate upstream archive, regeneration script, test captures and workbench
compiler/emulator are not part of the four-file export. Their inclusion in the
workbench repository does not make this licence a whole-application licence.

The separately supplied compiler is ca65/ld65 from cc65 commit
d8a486acdef93ea1ba432a6a35b96cf1b797bda5, built with WASI SDK 31.0. The separately
supplied emulator is JSNES 2.1.0, commit
cbad9f1db57dfb275b90ffa26f9c479c355d8d5c, under Apache-2.0. Their own licence and
provenance bundles remain necessary when distributing those components. The
original build used go-nes submodule revision
33695d601a89cc77c4a780aaa69251e5dd33dee0; that tool is not bundled or executed by
this adaptation.

Verification boundaries
------------------------
Tests use genuine ca65/ld65 WASM and actual JSNES CPU, PPU and controller input.
The exact production compiler and NES runtime Workers also run via Node bridges.
Captured PNGs are exact 256x240 emulator framebuffer bytes, not browser photos,
screenshots, mockups or replacement animations. Covered: start, matched-frame
steering control, food/growth/counter, pause/resume, wall and self-collision,
clean replay, visible palette edit, and source/ROM export and reimport.

The upstream author calls the game about 80 percent finished. This adaptation
retains that game rather than claiming a complete commercial release. Full-board
survival/endgame, physical NES hardware, browser Worker/CSP loading, Canvas/WebGL,
mobile/touch, audible output and deployment are unverified. The workbench NES
runtime is muted and has no persistent saves. A/B have no game function.
