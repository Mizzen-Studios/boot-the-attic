# FreeDOS private prototype package

This directory preserves upstream source archives, selected runtime binaries, a locally assembled boot sector, notices and build provenance. It is not legal clearance or a claim of exhaustive compliance.

## Sources and binaries

- `sources/ke2046s.zip`: full official kernel 2046 source archive.
- `sources/command.zip`: full official FreeCOM 0.86 distribution, including nested `SOURCE/FREECOM/SOURCES.ZIP`.
- `binaries/kernel.sys`: official 8086 FAT12/FAT16 release binary.
- `binaries/COMMAND.COM`: official FreeCOM package shell.
- `binaries/fat12com.bin`: unmodified upstream FAT12 boot assembly output, 512 bytes. Apply image-specific BPB fields separately and record those modifications.

Official URLs and SHA256 hashes are in manifest.json. No unidentified full disk image is included.

## Build

NASM 2.16.03 was compiled from the existing vendored official source archive with `./configure && make -j2`, without installation. Its build logs and license are included. Keep the original NASM source archive with the parent project backup.

From boot-source, using NASM 2.16.03:

    nasm -dISFAT12 boot.asm -lfat12com.lst -ofat12com.bin

This follows the upstream makefile with its default empty NASMBOOTFLAGS. The generated listing is included.

## Notices

Kernel main.c and boot.asm carry GPL-2.0-or-later notices. boot.asm credits Svante Frey (1997); magic.mac states Public Domain, E. C. Masloch (2024). Preserve their source headers and kernel-COPYING.

FreeCOM includes GPLv2 text and shell assembly with GPL-2.0-or-later notices. Its SUPPL supplemental library carries LGPL-2.0-or-later notices. Both SUPPL copying texts and the FreeCOM license are included. Complete source archives preserve additional individual notices.

## Unresolved limits

The official kernel.sys and COMMAND.COM were not rebuilt here. Exact compiler/runtime and complete linked-object correspondence remain unverified. Targeted notice inspection is not an exhaustive file/object audit. No legal clearance is asserted. A private GitHub backup must remain private; public deployment or browser delivery requires a fresh distribution/compliance review, including corresponding-source requirements. No upload or deployment has been performed by this packaging step.

## Additional runtime evidence

[CORRESPONDING-SOURCE-EVIDENCE.md](CORRESPONDING-SOURCE-EVIDENCE.md) records the verified Open Watcom runtime attribution in COMMAND.COM and source build/link instructions. The official reference licence is retained, but exact runtime source/object correspondence and applicable compatibility conditions remain unresolved release gates.
