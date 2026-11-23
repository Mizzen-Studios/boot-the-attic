import {NES_SNEK_ENTRY} from './game-library/nes-snek-entry.mjs';
import {HOCKEY_ENTRY} from './game-library/hockey-entry.mjs';
import {DOS_PADDLE_BLOCKS_ENTRY} from './game-library/dos-paddle-blocks-entry.mjs';
import {UNBRICKED_ENTRY} from './game-library/unbricked-entry.mjs';
export const EXISTING_LIBRARY=Object.freeze([UNBRICKED_ENTRY,DOS_PADDLE_BLOCKS_ENTRY,NES_SNEK_ENTRY,HOCKEY_ENTRY,...[
  {
    "id": "2048-2600",
    "revision": 2,
    "machineId": "atari2600",
    "machine": "Atari 2600",
    "title": "2048 2600",
    "kind": "game",
    "description": "Chester's existing Atari 2600 port of 2048: slide, merge and chase 2048 with real 6502 code.",
    "language": "ca65 / 6507 (adapted from DASM)",
    "recipe": "ca65 + ld65 WASM to NTSC unbanked 4 KiB .A26; original game at $F800",
    "controls": "Space/fire starts one-player mode and restarts after game over. Press and release arrows to shift tiles. Enter: console RESET.",
    "limits": "NTSC one-player path only. Right Shift selects unsupported two-player controls; reload to recover. No persistent saves or audible audio. PAL, two-player, browser/mobile and physical hardware unverified.",
    "sourcePath": "./examples/library/2048-2600.asm",
    "sourceSha256": "863b37be08219076d9955985ada367d94ce3b9f0dfb9e03e594a5ec76e28d820",
    "origin": "Existing third-party game: https://github.com/chesterbr/2048-2600 at 35de3c1b3b7bc4c3aadc8cf7fe630050a6984761. Mechanically adapted for Boot the Attic.",
    "upstreamURL": "https://github.com/chesterbr/2048-2600",
    "upstreamRevision": "35de3c1b3b7bc4c3aadc8cf7fe630050a6984761",
    "sourceLicense": "MIT; exact upstream LICENSE and source-level notices retained",
    "assetLicense": "MIT for included upstream graphics.asm tile/digit bitmaps. Jenn Harrison cartridge art and upstream screenshots excluded.",
    "rightsStatus": "third-party-licensed",
    "author": "Carlos Duarte do Nascimento (Chester), 2014; original 2048 by Gabriele Cirulli",
    "licenseText": "The MIT License (MIT)\n\nCopyright (c) 2014 Carlos Duarte do Nascimento (Chester)\n\nPermission is hereby granted, free of charge, to any person obtaining a copy\nof this software and associated documentation files (the \"Software\"), to deal\nin the Software without restriction, including without limitation the rights\nto use, copy, modify, merge, publish, distribute, sublicense, and/or sell\ncopies of the Software, and to permit persons to whom the Software is\nfurnished to do so, subject to the following conditions:\n\nThe above copyright notice and this permission notice shall be included in all\ncopies or substantial portions of the Software.\n\nTHE SOFTWARE IS PROVIDED \"AS IS\", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR\nIMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,\nFITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE\nAUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER\nLIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,\nOUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE\nSOFTWARE.",
    "exportScope": "# 2048 2600: licensing and adaptation\n\nThis is an adaptation of the existing 2048 2600 game, not an original SECOND\nLIFE game. Upstream is https://github.com/chesterbr/2048-2600 at commit\n35de3c1b3b7bc4c3aadc8cf7fe630050a6984761.\n\nCopyright (c) 2014 Carlos Duarte do Nascimento (Chester).\nThe original source additionally states:\nOriginal 2048 game Copyright (c) 2014 Gabriele Cirulli.\nThe source retains those notices and the complete MIT permission/disclaimer.\nLICENSE.txt is the exact upstream LICENSE, including its original final-byte\nbehavior. Its text is not replaced with the project's original-work licence.\n\nIncluded scope\n--------------\nmain.asm contains the adapted upstream game and the upstream graphics.asm tile\nand digit bitmaps. Upstream releases this software under MIT. Keep LICENSE.txt,\nthis file, README.txt and the source copyright notices with redistributed copies\nor substantial portions. The MIT permission includes modification and commercial\ndistribution, subject to its notice condition. No extra attribution permission\nis represented here and no trademark or affiliation rights are granted.\n\nCartridge art credited to Jenn Harrison, upstream screenshots, prebuilt upstream\nROMs, external vcs.h or macro.h files, firmware, compiler/emulator binaries and\nlater user additions are not included in this four-file source project. Cartridge\nart has a separate credit in the README and was not imported or treated as MIT\nartwork. The original source's attribution of its cleanup routine to Andrew\nDavie/DASM is preserved in the separately retained fully commented upstream\nsource. This package relies on the upstream MIT grant for code already in that\nsource, not on an imported macro library.\n\nChanges for SECOND LIFE\n-----------------------\n1. DASM PROCESSOR 6502 becomes ca65 .setcpu \"6502\"; REPEAT and REPEND become\n   .repeat and .endrepeat; END becomes a comment.\n2. INCLUDE \"vcs.h\" becomes an independently enumerated list of numeric TIA/RIOT\n   addresses. No third-party header file is copied into this project.\n3. graphics.asm is inlined without changing its bitmap data.\n4. Original ORG $F800 becomes .segment \"CODE\" and a $800-byte $FF prefix in\n   SECOND LIFE's $F000 CODE segment. Original ORG $FFFA becomes the existing\n   VECTORS segment. All three vectors still point to Initialize. The output is\n   a 4096-byte unbanked .A26 image; the original game occupies its $F800 region.\n5. Malformed upstream line 1052, \"lda #\", is explicitly \"lda #0\". The accumulator\n   is overwritten by \"lda CellTable,x\" before it can be used, while the immediate\n   instruction's two bytes and two-cycle timing are retained. This is an explicit\n   compatibility edit, not an assertion that unmodified source is ca65-valid.\n6. The editor copy drops explanatory comments and blank lines to meet the V2\n   project's printable-ASCII, 32768-byte-per-file requirement. All instructions,\n   data, symbols, copyright notices and the full MIT grant remain. The original\n   UTF-8 files and a fully commented adapted source are retained separately.\n   Both adapted versions compile to byte-identical ROMs.\n\nBuild and verification boundaries\n---------------------------------\nThe recipe uses the workbench's pinned ca65/ld65 WASM toolchain and 6502.ts CPU,\nTIA and RIOT runtime. These are separately licensed dependencies of the\nworkbench; their binaries and licence bundle are not part of this source export.\nca65/ld65 source commit: d8a486acdef93ea1ba432a6a35b96cf1b797bda5.\n6502.ts source commit: 9c59f7d01e316a290480dd432a41cbab4e0238a9 (MIT).\n\nThis recovery passed actual WASM compilation, production compiler and runtime\nWorkers under Node bridges, native game-control checks, source edit/rebuild,\nROM export/reimport, and V2 project round-trip checks. Captured PNGs are exact\n160x192 emulator framebuffer pixels, not browser screenshots. Browser loading,\nCanvas/WebGL, mobile, audible sound, PAL, two-player controls, physical hardware\nand preview deployment have not been verified for this entry.\n\nRecovered ROM SHA256:\n8519d7852dc9663f1ad83e8863a0095236550b97f9b2be4ba19ad12c836848ed\nThis exactly matches the previous recovery record. Editor source formatting and\ncomments were rebuilt, so the editor source hash differs from the previous one.\n\nPinned source links\n-------------------\nhttps://github.com/chesterbr/2048-2600/blob/35de3c1b3b7bc4c3aadc8cf7fe630050a6984761/2048.asm\nhttps://github.com/chesterbr/2048-2600/blob/35de3c1b3b7bc4c3aadc8cf7fe630050a6984761/graphics.asm\nhttps://github.com/chesterbr/2048-2600/blob/35de3c1b3b7bc4c3aadc8cf7fe630050a6984761/LICENSE\nhttps://github.com/chesterbr/2048-2600/blob/35de3c1b3b7bc4c3aadc8cf7fe630050a6984761/README.md\n",
    "verification": "Fresh real ca65/ld65 WASM, production compiler/runtime Workers under Node, four-direction input and scored merge, matched-frame no-input controls, export/reimport and V2 project round-trip passed. The 4 KiB ROM exactly matches the prior recorded SHA256. ScoreColor edit changes 83 pixels without geometry change. This is native evidence; browser, Canvas/WebGL, mobile, audible audio, PAL, two-player, deployment and physical hardware are unverified.",
    "change": {
      "fromText": "ScoreColor         = $28",
      "toText": "ScoreColor         = $C8",
      "explanation": "Change the score/credit color. Native title frame 120 changes 83 pixels while preserving geometry."
    }
  },
  {
    "id": "spectrum-futoshiki",
    "revision": 1,
    "machineId": "spectrum",
    "machine": "ZX Spectrum",
    "title": "ZX Futoshiki",
    "kind": "game",
    "description": "Jan Kmet's existing number puzzle, adapted for ROM-free editing. Fill a 4x4 grid while respecting inequality signs.",
    "language": "Z80 assembly",
    "recipe": "Existing strict Z80 assembler to ROM-free 48K .SNA",
    "controls": "Q/A/O/P or arrow keys move. 1-4 enter digits, 0 clears, Space cycles, R restarts. Release between presses.",
    "limits": "One uniquely solvable puzzle. ROM-free 48K SNA; strict documented assembler subset. Integrated arrows use Kempston; QAOP uses the Spectrum keyboard matrix. No saved progress. Browser and physical-device acceptance remain pending.",
    "sourcePath": "./library/games/spectrum-futoshiki/main.asm",
    "sourceSha256": "a2c4f71b247f12e8f8830e195b3356628404fa1632f1e936ecbe17314f5f8f45",
    "origin": "Existing Jan Kmet game, adapted for Boot the Attic; not an upstream release.",
    "sourceLicense": "MIT: Jan Kmet (2018), plus Second Life adaptation contributions (2026).",
    "assetLicense": "MIT upstream board/arrows; original MIT replacement number and legend glyphs. Externally cited upstream font excluded.",
    "rightsStatus": "third-party-licensed",
    "author": "Jan Kmet; Boot the Attic contributors (AI-assisted ROM-free adaptation).",
    "upstreamURL": "https://github.com/jankmet/zx-futoshiki",
    "upstreamRevision": "cda52ce03b8558605836e3df84b3791339f5c51f",
    "licenseText": "MIT License\n\nCopyright (c) 2018 Jan Kmet\n\nPermission is hereby granted, free of charge, to any person obtaining a copy\nof this software and associated documentation files (the \"Software\"), to deal\nin the Software without restriction, including without limitation the rights\nto use, copy, modify, merge, publish, distribute, sublicense, and/or sell\ncopies of the Software, and to permit persons to whom the Software is\nfurnished to do so, subject to the following conditions:\n\nThe above copyright notice and this permission notice shall be included in all\ncopies or substantial portions of the Software.\n\nTHE SOFTWARE IS PROVIDED \"AS IS\", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR\nIMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,\nFITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE\nAUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER\nLIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,\nOUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE\nSOFTWARE.\n\n\nAdditional adaptation code and original replacement glyphs:\nCopyright (c) 2026 Second Life contributors.\nLicensed under the same MIT terms above.\n",
    "exportScope": "Original game source copyright (c) 2018 Jan Kmet, MIT, pinned to jankmet/zx-futoshiki commit cda52ce03b8558605836e3df84b3791339f5c51f. The adaptation retains its puzzle/grid/selection logic and replaces ROM-dependent input, clearing, printing and sound. It adds restart, press-edge input and fixed-clue protection. The upstream number font cites a separate external document without independently verified rights, so that entire number-glyph block is excluded. All shipped digits and control lettering are original geometric patterns under the adaptation MIT notice. Board and inequality arrows retain the upstream MIT licence. No firmware, ROM font, upstream images, sampled audio or compiler/emulator code is included. New contributions grant only rights held by their contributors; AI-assisted authorship does not guarantee copyright. Later user additions and trademarks are outside this grant. Keep LICENSE.txt, LICENSING.md and README.txt with source and built snapshots. Pinned licence: https://github.com/jankmet/zx-futoshiki/blob/cda52ce03b8558605836e3df84b3791339f5c51f/LICENSE",
    "verification": "Nine focused tests passed on exact source: deterministic native build, ROM-free CPU/ULA, equal-frame movement versus no-input pixels, editing and held-key handling, clue protection, unique solution, complete solve/restart, ULA audio, reimport and visible source-ink edit. Browser integration and physical-device acceptance are not claimed.",
    "change": {
      "fromText": "SELECTION_INK EQU 2",
      "toText": "SELECTION_INK EQU 4",
      "explanation": "Change the selected square from red to green in actual Spectrum display memory."
    }
  },
  {
    "id": "c64-wild-snake-boa",
    "revision": 1,
    "machineId": "c64",
    "machine": "Commodore 64",
    "title": "Wild Snake Boa",
    "kind": "game",
    "description": "An existing eight-level snake game with a hand-drawn title, fruit to collect and maps to explore.",
    "language": "6502 assembly / ca65",
    "recipe": "ca65 + ld65 WASM to PAL C64 .PRG; default chips/OpenROMs runtime, joystick port 2",
    "controls": "Space starts from the title. Wait for the board, then press an arrow to begin. Arrows steer (joystick port 2). Space restarts after game over.",
    "limits": "PAL chips core + Open ROMs tested. Eight original maps retained; later levels, audio quality, physical hardware and general VICE compatibility are unverified.",
    "sourcePath": "./games/c64-wild-snake-boa/main.asm",
    "sourceSha256": "03dd8a0b2185dfee8d63ed2e5a224151f55557214ea92f557034e2cf0a9501b8",
    "origin": "Existing open-source game, adapted from pinned upstream TMPx assembly.",
    "sourceLicense": "MIT",
    "assetLicense": "MIT (embedded game assets); runtime firmware is separately licensed and not exported.",
    "rightsStatus": "Pinned upstream MIT source and embedded assets inspected; notice retained.",
    "author": "Tobiasz Stamborski (2021)",
    "upstreamURL": "https://github.com/tstamborski/Wild-Boa-Snake",
    "upstreamRevision": "095c32469d532798e70e961c01ea20f70dd0ea97",
    "licenseText": "MIT License\n\nCopyright (c) 2021 Tobiasz Stamborski\n\nPermission is hereby granted, free of charge, to any person obtaining a copy\nof this software and associated documentation files (the \"Software\"), to deal\nin the Software without restriction, including without limitation the rights\nto use, copy, modify, merge, publish, distribute, sublicense, and/or sell\ncopies of the Software, and to permit persons to whom the Software is\nfurnished to do so, subject to the following conditions:\n\nThe above copyright notice and this permission notice shall be included in all\ncopies or substantial portions of the Software.\n\nTHE SOFTWARE IS PROVIDED \"AS IS\", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR\nIMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,\nFITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE\nAUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER\nLIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,\nOUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE\nSOFTWARE.\n",
    "exportScope": "Editable game source, full MIT notice, licence scope and README. No firmware/emulator; keep the MIT notice with native PRG distribution.",
    "verification": "Real ca65/ld65 build, real 6510/VIC-II/CIA execution, matched idle-control steering and fruit score, visible colour edit, exact eight maps and sprite bytes, four-file V2 and PRG roundtrip. Browser library acceptance remains separate.",
    "change": {
      "fromText": "TITLE_COLOR=1\n",
      "toText": "TITLE_COLOR=7\n",
      "explanation": "Change the white highlights on the title snake to yellow, then rebuild."
    }
  }
].map(item=>Object.freeze(item))]);
