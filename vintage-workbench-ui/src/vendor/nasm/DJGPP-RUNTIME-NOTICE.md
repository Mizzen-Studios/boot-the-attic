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

## Remaining verification boundary

These are current official reference notices retrieved on 2026-11-06, not a verified extraction from the exact 2015 DJGPP package used to build this NASM binary. The complete historical DJGPP package, original NASM link map, library provenance, modification status and exact object-level notices remain unverified. No claim is made that NASM's BSD-2-Clause notice alone covers its embedded runtime, that the runtime exceptions have been conclusively established for this binary, or that this package is cleared for public redistribution. The full upstream NASM source archive and unchanged binaries are preserved.
