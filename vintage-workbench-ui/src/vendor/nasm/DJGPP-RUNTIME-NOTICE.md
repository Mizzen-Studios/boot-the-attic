# DJGPP runtime in the NASM DOS executable

## Attribution and obtaining DJGPP

NASM.EXE contains DJGPP runtime material by DJ Delorie and contributors, in addition to NASM itself. DJGPP information, downloads, updates, source information and package selection are available from the official project:

- https://www.delorie.com/djgpp/
- https://www.delorie.com/djgpp/zip-picker.html
- https://www.delorie.com/djgpp/dl/ofc/simtel/v2/

The embedded stub carries the following notice (copied from NASM.EXE, without changing the executable):

    The STUB.EXE stub loader is Copyright (C) 1993-1995 DJ Delorie.
    Permission granted to use for any purpose provided this copyright
    remains present and unmodified.
    This only applies to the stub, and not necessarily the whole program.

## Verified binary evidence

NASM.EXE contains `go32stub, v 2.05T` and `$Id: DJGPP libc built Oct 18 2015 02:31:53 by gcc 4.9.3 $`. These identify the stub version and the embedded library build string, not an exhaustive list of linked objects or proof of an unmodified official library. The gcc version in that string identifies the compiler used to build that libc, not necessarily the compiler used for every part of NASM.

The unchanged official reference documents DJGPP-COPYING.DJ, DJGPP-COPYING (GPLv2), and DJGPP-COPYING.LIB (LGPLv2.1) accompany this notice. Their exact download URLs, sizes and hashes are in DJGPP-NOTICE-PROVENANCE.json. COPYING.DJ excludes independently copyrighted BSD, FSF and other material from its own terms. It provides specific source-distribution exceptions for runtime objects/libraries supplied by DJ when linked into an application, conditioned on giving recipients sufficient information to obtain DJGPP. Read the complete documents, not just this summary.

Official explanatory guidance:
- https://www.delorie.com/djgpp/v2faq/faq19_1.html
- https://www.delorie.com/djgpp/v2faq/faq19_2.html
- https://www.delorie.com/djgpp/doc/ug/basics/copy-redist.html

## Historical source and notice verification (2026-11-06)

The complete, unmodified official DJGPP 2.05 base-library source archive is now
included as [djgpp-2.05-library-source.zip](djgpp-2.05-library-source.zip).
It was retrieved from https://www.delorie.com/pub/djgpp/current/v2/djlsr205.zip
and retains all 1,970 ZIP members, including source-level copyright notices,
build files, documentation and package metadata. This is reference source for
the historical release, **not verified corresponding source for NASM.EXE's
particular runtime build**. Its metadata names `djdev205` as its binary package;
the DSM's `version: 2.05 beta 1` wording is retained, not silently rewritten.

All three accompanying DJGPP notice files are byte-identical to their members
in the official `djlsr205.zip`, `djdev205.zip` and `djcrx205.zip` archives. Thus
these are no longer merely current website reference texts: their presence in
those historical packages is verified. Package URLs, hashes, member counts,
libc hashes and extracted build strings are recorded in
[DJGPP-HISTORICAL-PACKAGE-EVIDENCE.json](DJGPP-HISTORICAL-PACKAGE-EVIDENCE.json).
The development and cross-development packages were inspected, not installed
or executed; their binaries are not added to this distribution.

Critically, both inspected official development packages contain a libc with:

    $Id: DJGPP libc built Oct 18 2015 09:40:43 by gcc 4.7.4 $

NASM's embedded string instead names **02:31:53 by GCC 4.9.3** on the same day.
The official package filenames, release number and date therefore do not
establish that these are NASM's original linked library bytes. The different
build string is concrete contrary evidence to claiming an exact match.

## NASM build and GCC/libgcc boundary

The preserved NASM source archive's `INSTALL` recommends DJGPP for DOS, and its
`tools/release` script creates source and documentation distributions. Neither
identifies the exact toolchain used for the official DOS executable. The
inspected official 2.16.03 DOS directory lists executable ZIP distributions, not
a link map or toolchain manifest:
https://www.nasm.us/pub/nasm/releasebuilds/2.16.03/dos/

The libc string does not identify NASM's own GCC version or establish which
libgcc objects, if any, were linked. No exact GCC source package or GCC Runtime
Library Exception version is assigned on the strength of that string. An
original build recipe/toolchain archive and link map, or a controlled rebuild
with pinned toolchain sources and object inventory, is still needed to close
this part of the evidence gap. No compiler was installed or binary replaced.

## Remaining verification boundary

The historical DJGPP 2.05 source package and its matching notice texts are now retained and verified, but the exact package used to build NASM is not identified. The original NASM link map, actual library provenance, modification status and exact object-level notices remain unverified. No claim is made that NASM's BSD-2-Clause notice alone covers its embedded runtime, that the runtime exceptions have been conclusively established for this binary, or that this package is cleared for public redistribution. The full upstream NASM source archive and unchanged binaries are preserved.
