# Redistributable replacement firmware, not Commodore ROMs

Project: MEGA65/Open ROMs, https://github.com/MEGA65/open-roms
Selected release commit: `5192c683a098204e835b8c5529ecd24c808eba92`
Release banner: `DEV.210823.FC.1`
https://github.com/MEGA65/open-roms/tree/5192c683a098204e835b8c5529ecd24c808eba92

- `basic_generic.rom`: 8192 bytes, mapped at $A000–$BFFF.
- `kernal_generic.rom`: 8192 bytes, mapped at $E000–$FFFF.
- `chargen_openroms.rom`: 4096 bytes, the Open ROMs font. Not a Commodore character ROM.

The generic BASIC and KERNAL were last changed together by this release commit. The
character binary was last changed at `b9661811579418f52d201d26fc4eca3e7f0e9c4f` and is
unchanged in the selected release. All three also matched current upstream master
`ad178dbe4d48cd6a317737a8e0e7e662f7e33d32` at audit time, but current master source is
NOT substituted for the release's corresponding source.

The selected release's LICENSE applies to the entire package, except where individual
files say otherwise: copyright Paul Gardner-Stephen (2019) and Roman Standzikowski
(2019–2021), GNU LGPL version 3 or later. LICENSE, COPYING (GPLv3), and COPYING.LESSER
(LGPLv3) are shipped unchanged. The full release source snapshot, including source,
assets, per-file notices and build scripts, is shipped as `corresponding-source.tar.gz`.
It is the official unmodified GitHub source archive at the selected release commit,
not an empty source offer. General-purpose assembler submodules are not in GitHub's
archive; upstream `.gitmodules` names them and the commit git tree pins their revisions.
Firmware building instructions and configuration are in the archive's README/CONFIG
and Makefile. For a full checkout use upstream at the stated commit with submodules.
No firmware rebuild was claimed; the shipped binaries are upstream release binaries.

Character-font provenance is explicit: upstream Makefile builds `chargen_openroms.rom`
from `assets/8x8font.png` using `tools/pngprepare.c charrom`. The 8×4096 source PNG is
covered by the package license. A direct pixel-to-byte check (each white pixel sets
bit 7-x, source rows in order) reproduced the entire shipped 4096-byte character ROM
exactly. It is not the separately licensed Retrofan PXLfont option, which is not used
by this runtime. The source conversion tool preserves its X11 license notice.

Firmware remains separate and replaceable. To modify it, extract the corresponding
source, build a matched generic BASIC/KERNAL pair and character ROM, and replace the
three same-sized runtime files. There are no signatures, sealed archives or anti-debug
checks blocking replacement. Keep copyright/license notices and follow LGPL terms
when distributing modifications. Application glue and emulator are separately licensed.

Upstream explicitly warns not to mix BASIC/KERNAL builds or variants. No hybrid ROM,
original Commodore ROM, 1541 ROM or third-party game is fetched or needed by the app.
The Open ROMs interpreter is incomplete (many BASIC commands/numeric expressions and
RS-232 features are missing). This workbench supports machine-code PRGs with one exact
SYS2061 startup stub, not general BASIC compatibility. See the unchanged STATUS.md
and application runtime documentation. Provenance/license audit is not a legal opinion.
