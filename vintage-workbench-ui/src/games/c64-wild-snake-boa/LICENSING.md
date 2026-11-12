# Wild Snake Boa: source and asset scope

Upstream: https://github.com/tstamborski/Wild-Boa-Snake
Pinned commit: 095c32469d532798e70e961c01ea20f70dd0ea97
Author: Tobiasz Stamborski. Copyright (c) 2021 Tobiasz Stamborski.
Source and embedded game assets: MIT, with the exact upstream notice in LICENSE.txt.

This is an adaptation of an existing game, not an assistant-authored original.
The source includes title sprites, custom snake/fruit/wall character bitmaps,
eight maps and SID sound routines. Upstream has a repository-wide MIT licence,
with no separate restrictive asset notice in the inspected pinned source, sprite
export, README or build instructions. This is a pinned-source licence assessment,
not a guarantee about any undisclosed third-party rights. No upstream screenshots,
prebuilt game binary or external art/music files are redistributed in this pack.

The adaptation converts TMPx directives, labels and screen-code strings to ca65.
The fixed Second Life SYS2061 stub jumps to the original entry at $0810. Fixed
asset/map addresses are padded explicitly. A TITLE_COLOR constant exposes the
original value. Comments and whitespace are reduced, and repeated data bytes use
.res, to fit the 32 KiB editor. The commented port compiles to identical PRG bytes;
eight original maps and title sprite bytes are independently checked.

The game reads character glyphs from the selected firmware at runtime. Tests use
Second Life's already bundled MEGA65 Open ROMs replacement, with its separate
LGPL notices and corresponding source in src/vendor/open-roms. No Commodore ROM
or firmware glyph dump is embedded in these game source files or exported PRG.
The compiler, emulator and firmware retain their own licences and are not
relicensed by this game's MIT notice. No emulator or firmware is exported with
the four-file game project. Do not represent this as Commodore endorsement.

Keep LICENSE.txt with source copies and distributions of substantial portions,
including native PRGs. The source project export includes the full MIT licence.
Preserve upstream authorship when describing your edited version.
