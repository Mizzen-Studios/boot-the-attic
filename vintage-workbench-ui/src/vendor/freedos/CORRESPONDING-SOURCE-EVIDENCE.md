# FreeDOS / FreeCOM corresponding-source evidence

Inspected 2026-11-06. This is a bounded evidence report, not legal clearance or a claim of complete corresponding source.

## Preserved upstream inputs

The complete archives `sources/ke2046s.zip` and `sources/command.zip` remain unchanged. Their official URLs and SHA-256 values are in manifest.json. FreeCOM's complete nested source archive is `SOURCE/FREECOM/SOURCES.ZIP` inside command.zip; it contains the `freecom/` tree, including the SUPPL sources and notices. It has SHA-256: a23f3324e8186481e289f9f7dd161c7d79be99f5d813a9dda878b255e26e2fa9.

The bytes of `BIN/COMMAND.COM` inside command.zip match both local COMMAND.COM copies exactly. This establishes package-to-binary identity, not source-to-binary reproducibility.

## FreeCOM toolchain and linked-library evidence

- command.zip `DOC/COMMAND/VERSION.TXT` reads `FreeCom version 0.86 - WATCOMC [Dec 21 2024]`.
- COMMAND.COM embeds `0.86 - WATCOMC - XMS_Swap` and the runtime attribution:

    Open Watcom C/C++16 Run-Time system. Copyright (c) Open Watcom Contributors 2002-2021. Portions Copyright (C) Sybase, Inc. 1988-2002.

- Nested `freecom/build.sh` defaults to Watcom, enables XMS swap, builds SUPPL, libraries, strings, the critical-error resources and shell; then concatenates command.exe, infores, the critical-error resources and strings.dat to command.com and patches its heap size to 6KB. These are source-tree build instructions, not an attested record of the particular upstream binary build.
- Nested `freecom/shell/makefile.mak` lists cmds.lib, freecom.lib, strings.lib and `suppl_$(SHELL_MMODEL).lib` and includes compiler-dependent startup objects and library settings. `freecom/config.std` includes `mkfiles/$(COMPILER).mak`; `freecom/mkfiles/watcom.mak` selects Watcom tools and the DOS linker target.
- Complete GPL and SUPPL copying files are already preserved under licenses/ and inside the complete source archive. The actual Open Watcom runtime is additional material; the FreeCOM GPL notice alone is not an exhaustive runtime attribution.

## Open Watcom reference notice and source route

`licenses/Open-Watcom-reference-license.txt` is an unchanged download of the official project's current Sybase Open Watcom Public License version 1.0 text. OPEN-WATCOM-NOTICE-PROVENANCE.json records its URL and hash. This is a reference copy, not proof of the licence or exact revision of every runtime object embedded in this FreeCOM binary.

Official project and available source:
- https://github.com/open-watcom/open-watcom-v2
- https://github.com/open-watcom/open-watcom-v2/blob/master/license.txt

The reference licence's executable-deployment provisions include source-availability notices (section 2.2(d)); source/distribution conditions and scope require review. No runtime exception or GPL compatibility conclusion is asserted. Reading or preserving this licence does not establish that this package satisfies all applicable conditions. Do not infer release clearance from a private repository or these notices.

## Kernel evidence

The kernel archive includes `SOURCE/ke2046/kernel/makefile`, compiler settings under `mkfiles/`, `lib/makefile` and build scripts. The kernel makefile names device.lib and libm.lib. The lib makefile extracts/inserts compiler-dependent math objects; Watcom settings leave those extraction lists empty and state that the kernel uses its own implementations. The Open Watcom Linux settings link device.lib. Other compiler settings exist, so none of these branches alone proves which objects were linked into the preserved official kernel.sys. No kernel rebuild, map-file comparison or exact toolchain identification has been completed in this review.

## Unresolved release blockers

1. The exact upstream FreeCOM compiler/runtime package and revision, link map and incorporated runtime objects are not established; the displayed copyright years do not identify a toolchain revision.
2. The complete exact Open Watcom runtime source and applicable file-level notices for those objects are not included or matched. Whether the available upstream source archives meet all applicable corresponding-source obligations, including runtime/system-library treatment and licence compatibility, remains unresolved.
3. The preserved kernel binary has not been rebuilt or matched to an attested toolchain/configuration and linked-object inventory.
4. Preserving whole project source archives and these additional notices is useful evidence, not a substitute for the missing correspondence and licensing review. Runtime binaries were not changed.

## 2026-11-06 follow-up: official kernel map recovered

See [TOOLCHAIN-PROVENANCE-REVIEW.md](TOOLCHAIN-PROVENANCE-REVIEW.md) and
[TOOLCHAIN-PROVENANCE.json](TOOLCHAIN-PROVENANCE.json). A fresh official kernel
package contains a byte-identical kernel and its preserved link map. The map
identifies the Oct 25 2021 Open Watcom linker and 49 modules, with only the
kernel's device.lib listed under Libraries Used. This supersedes the absence
of map evidence above, but does not establish the exact compiler package,
working configuration or reproduction. FreeCOM's historical runtime remains
unresolved; a dated official toolchain source pin is a future-build candidate
only, not an asserted match.
