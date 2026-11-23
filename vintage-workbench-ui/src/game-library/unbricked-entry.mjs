// Verified existing homebrew adaptation. Kept separate from shared catalog.
export const UNBRICKED_ENTRY = Object.freeze({
  "id": "unbricked",
  "revision": 1,
  "machineId": "gameboy",
  "machine": "Game Boy",
  "title": "Unbricked: Boot the Attic Edition",
  "kind": "game",
  "description": "Clear 33 bricks with three balls. Adapted from an existing open-source Game Boy tutorial game, with launch, replay and visible score.",
  "language": "RGBDS / SM83",
  "recipe": "RGBDS to ROM-only 32 KiB .GB",
  "controls": "Left/Right arrows move the paddle. A / keyboard Z launches each ball. Start / Enter restarts. A! means ready; PLAY, OVER and WIN! show state.",
  "limits": "One 33-brick board, three lives, one-pixel ball speed, no sound, save state or cartridge banking. Browser integration and physical hardware acceptance remain unverified.",
  "sourcePath": "./examples/library/unbricked.asm",
  "sourceSha256": "ddfbb3cc36a10dbe280218e7fbd567ccbbb2e322baa40cdb3ae4033fbf22ae45",
  "origin": "Existing MIT homebrew tutorial game, adapted for the Boot the Attic single-file editor with explicit launch, replay, lives and win/loss states.",
  "sourceLicense": "MIT: Eldred Habert (2021-2022) and gb-asm-tutorial contributors (2022-2023). Reduced hardware.inc constants: CC0-1.0. Adaptation uses the same MIT terms.",
  "assetLicense": "Upstream inline board, tiles, paddle, ball, digits and logo: repository MIT licence. Added status lettering: same MIT terms, to the extent rights exist.",
  "rightsStatus": "third-party-licensed",
  "author": "Eldred Habert and gb-asm-tutorial contributors; Boot the Attic adaptation is AI-assisted.",
  "upstreamURL": "https://github.com/gbdev/gb-asm-tutorial/blob/444ae578d4c74fa5f1fe94730f6cf4620f1996ba/unbricked/bcd/main.asm",
  "upstreamRevision": "444ae578d4c74fa5f1fe94730f6cf4620f1996ba",
  "licenseText": "Copyright (c) 2021-2022 Eldred Habert\nCopyright (c) 2022-2023 gb-asm-tutorial contributors\n\nPermission is hereby granted, free of charge, to any person obtaining a copy\nof this software and associated documentation files (the \"Software\"), to deal\nin the Software without restriction, including without limitation the rights\nto use, copy, modify, merge, publish, distribute, sublicense, and/or sell\ncopies of the Software, and to permit persons to whom the Software is\nfurnished to do so, subject to the following conditions:\n\nThe above copyright notice and this permission notice shall be included in\nall copies or substantial portions of the Software.\n\nTHE SOFTWARE IS PROVIDED \"AS IS\", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR\nIMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,\nFITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE\nAUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER\nLIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,\nOUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN\nTHE SOFTWARE.\n\nHardware constants: CC0-1.0, from hardware.inc 5.3.0.\nTo the extent possible under law, the authors of this work have\nwaived all copyright and related or neighboring rights to the work.\nSee https://creativecommons.org/publicdomain/zero/1.0/ for details.\n\nSecond Life modifications are provided under the same MIT terms above,\nto the extent rights exist in those modifications.\n\nThe two upstream copyright lines are transcribed in ASCII: (c) substitutes\nfor the copyright symbol and hyphens substitute for year-range en dashes.\nNo licence clause has been changed.\n",
  "exportScope": "This editable game is an adaptation of Unbricked from gbdev/gb-asm-tutorial, not a commercial cartridge dump. The source and original inline tiles, sprites, score digits and logo are covered by the upstream MIT licence. Keep the upstream copyright and permission notices with copies and substantial portions. The small hardware-constant subset comes from hardware.inc 5.3.0 under CC0-1.0. Added status-letter graphics and the Second Life game-state/reset code use the same MIT terms, to the extent rights exist.\n\nUpstream: https://github.com/gbdev/gb-asm-tutorial/blob/444ae578d4c74fa5f1fe94730f6cf4620f1996ba/unbricked/bcd/main.asm\nRevision: 444ae578d4c74fa5f1fe94730f6cf4620f1996ba\nLicence: https://github.com/gbdev/gb-asm-tutorial/blob/444ae578d4c74fa5f1fe94730f6cf4620f1996ba/LICENSE\n\nAdaptations: inlined only the needed hardware constants for the single-file compiler; added a reset-safe stack/register setup, editable palette/start/lives constants, three-ball limit, A-to-launch, Start-to-restart, score/lives/status labels, an explicit win/loss state and a missing return after handling a left brick. Retained the existing board, tiles, paddle/ball artwork, input routine, collision approach and packed-BCD score.\n\nThis four-file source export contains main.asm, LICENSE.txt, LICENSING.md and README.txt. All code and graphics needed for this build are inline in main.asm. No external includes or binary assets are required. It does not include the compiler or emulator binaries, firmware, a commercial ROM, runtime save states, or later user additions. Their own licences and rights remain separate. Game Boy and other product names imply no affiliation or trademark grant. The upstream licence copyright lines are ASCII-normalized for this text-project format; their meaning and all licence clauses are retained.\n",
  "verification": "Fresh real RGBDS/binjgb WASM checks pass: native build, matched no-input paddle/launch/brick-score test, three natural misses, replay, instrumented last-brick win, visible palette source edit and source/ROM roundtrip. Chromium launch blocked by local socket permissions; browser UI and physical-device acceptance are not claimed.",
  "change": {
    "fromText": "DEF SCREEN_PALETTE EQU $E4",
    "toText": "DEF SCREEN_PALETTE EQU $1B",
    "explanation": "Reverse the four shade mappings, rebuild and see every screen pixel change while gameplay state stays identical."
  }
});
