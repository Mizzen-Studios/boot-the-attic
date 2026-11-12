# ZX Futoshiki licensing and provenance

This is a ROM-free adaptation of Jan Kmet's existing ZX Futoshiki game, not a new game passed off as an upstream release. Original game copyright (c) 2018 Jan Kmet, MIT. Integration code and original replacement glyphs copyright (c) 2026 Second Life contributors, MIT.

Pinned source: https://github.com/jankmet/zx-futoshiki/tree/cda52ce03b8558605836e3df84b3791339f5c51f
Pinned licence: https://github.com/jankmet/zx-futoshiki/blob/cda52ce03b8558605836e3df84b3791339f5c51f/LICENSE

The original MIT notice and permission terms are retained in LICENSE.txt. Keep that file with source and built snapshots when sharing the game. provenance.json records the pinned upstream text blobs, byte-level hashes, build identity and the changes made here. Upstream code, the board and inequality arrows are covered by the upstream MIT grant.

## Asset boundary

The upstream utils.asm numbers block cites an external 16x16 font document. Its separate redistribution rights were not verified, so that block is completely excluded. All four number glyphs are newly generated geometric seven-segment shapes. The control legend uses newly drawn 5x7 patterns. Both replacement sets are MIT under the adaptation notice. No upstream images, screenshots, binary game, ROM font, firmware, music, sampled audio or third-party external font are bundled. Bleeps come from an original ROM-free ULA routine.

## Changes and limits

The original selection, grid, sprite, board and fixed-solution logic remain recognisable in editable Z80 assembly. ROM-dependent entry, input, clear, print and beep calls were replaced. The adaptation adds locked-clue protection, press-edge input, restart and solved feedback. It preserves the original single, uniquely solvable puzzle. The integrated compiler accepts a documented subset, not arbitrary upstream assembler syntax. The source builds to a standard 48K SNA and runs without Spectrum firmware.

Automated tests validate the exact source, native CPU/input/framebuffer behavior and a visible source edit. They do not claim browser integration or compatibility with every external Spectrum emulator has been tested. The package uses existing free local tooling and no deployment or paid service.
