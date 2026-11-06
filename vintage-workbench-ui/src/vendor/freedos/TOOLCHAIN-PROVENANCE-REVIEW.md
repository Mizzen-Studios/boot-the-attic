# FreeDOS toolchain provenance follow-up

Inspected 2026-11-06. Technical evidence only; not public-release clearance.
Existing executable bytes and complete source archives are unchanged.

## What is now established

- Official FreeCOM `com086` annotated tag resolves to commit
  `f1b8f4f464eae5a70348b6d362484d733d45c427`.
- Official kernel `ke2046` annotated tag resolves to commit
  `5ffb5502d39a10a30f5b8a9e8beeba0bf30245d3`.
- Fresh retrieval of official `ke2046_86f16.zip` contains `bin/kernel.sys`
  with the same SHA-256 as both preserved kernel copies:
  `00962622560d83d432ff32b77ca88b13329233415e844af6cac3a1a2f09696d0`.
  It also contains a link map, now preserved unchanged at
  `build-logs/official-ke2046-kwc8616.map` (91,120 bytes; SHA-256
  `e02fd002aa29ff3949b3a83061e3af31843c648adb85576af4921f53e7aff096`).
- That map identifies **Open Watcom Linker Version 2.0 beta Oct 25 2021
  00:38:10 (64-bit)**; its creation time is `26/06/29 21:18:53`.
  It names 49 modules. The sole entry under **Libraries Used** is
  `..\lib\device.lib`; its four selected members are `rdpcclk.asm`,
  `floppy.asm`, `wrpcclk.asm`, and `wratclk.asm`, all present in the
  preserved kernel source under `drivers/`.
  No external C runtime library is listed in this map. That is useful
  link evidence, not a claim that a modern compiler's default runtime was
  linked, nor an independent cryptographic attestation of the original link.
- Kernel package source has 247 byte-identical files in common with the
  tag's Git archive. Its only differing common file is `docs/fdkernel.lsm`.
  Submodule contents are additionally present in the package; the tag archive
  alone does not contain them. Packaging omissions include CI files.

FreeCOM package source has 768 byte-identical files in common with its tag
archive. Its other 36 common files are language strings differing only in
CRLF versus LF line endings. No package-only files were found; three Git
metadata/CI files are absent from the package. This comparison establishes
source-tree content correspondence, not executable reproduction.

## What the release recipes cannot establish

FreeCOM `ci_prereq.sh` downloads
`https://github.com/open-watcom/open-watcom-v2/releases/download/Current-build/ow-snapshot.tar.xz`
without a digest or immutable revision. Its release-tag workflow delegates to
that script. Kernel release-tag CI does the same. These rolling URLs cannot
identify the compiler/runtime used for an earlier build. CI availability also
does not establish that an uploaded release executable was produced by that CI.

The FreeCOM release page explains that `command.zip` and `freecom-source.zip`
were reuploaded on 2025-02-17 only to correct `fdcom.ico` after line-ending
conversion. This is consistent with, but does not independently attest, the
preserved executable's `FreeCom version 0.86 - WATCOMC [Dec 21 2024]` string.
The compiler's copyright ending in 2021 is not an exact revision identifier.

Kernel `MAKEPKGS.BAT` removes `CONFIG.BAT` before creating the source ZIP,
then copies the maintainer's working configuration back before building.
The recipe invokes `build.bat /D KERNEL_VERSION /V "..." ... win upx fat...`.
Here **`win` enables WIN31SUPPORT**, not a compiler choice. The missing working
configuration still prevents complete compiler/flag provenance. The preserved
kernel has an `UPX!` marker at byte offset 117; compressor version and original
pre-compression binary are not established by that marker.

## Exact official source candidate for a new build, not a historical match

Open Watcom's official `2024-12-02-Build` tag resolves through tag object
`c2b2975c9bf7bec0a3d858f1cd8dfe5f91b182c7` to source commit
`57ddb1284b23fc6a1223f7182ee8f9ef4db3377a`.

- Source: https://github.com/open-watcom/open-watcom-v2/tree/57ddb1284b23fc6a1223f7182ee8f9ef4db3377a
- Complete source archive route: https://github.com/open-watcom/open-watcom-v2/archive/57ddb1284b23fc6a1223f7182ee8f9ef4db3377a.tar.gz
- Runtime source subtree: https://github.com/open-watcom/open-watcom-v2/tree/57ddb1284b23fc6a1223f7182ee8f9ef4db3377a/bld/clib
- Pinned licence: https://github.com/open-watcom/open-watcom-v2/blob/57ddb1284b23fc6a1223f7182ee8f9ef4db3377a/license.txt
- Official binaries: https://github.com/open-watcom/open-watcom-v2/releases/tag/2024-12-02-Build

The pinned licence was retrieved and its SHA-256 matches the existing reference
notice (`b5e6676779126951c3bf84547b577ec7370b073791ca6072aa5568c62a2d7aef`).
The official release advertises `ow-snapshot.tar.xz` at 149,831,080 bytes and
Linux x64 C tools at 128,470,040 bytes. These compiler archives and the complete
Watcom source archive were **not downloaded, installed, or executed** in this
pass. Their digests and actual source/binary correspondence remain to be captured.
This candidate is chosen as a dated official release before the FreeCOM build,
not because there is evidence that it produced either preserved executable.
The Oct 2021 kernel linker banner in particular must not be relabeled as this
2024 toolchain.

## Zero-purchase-cost rebuild feasibility and acceptance gate

A controlled Linux build is technically plausible using the preserved complete
source packages, a pinned official Open Watcom toolchain, NASM, GNU make and
native host C tools. The source supports this route. It has not been attempted
here; host gcc/make were available but wcc, NASM and UPX were not on PATH.
No paid service or new commercial licence purchase is inherently required by
this route. This is not a legal conclusion about distribution compatibility.

For a future candidate build:

1. Preserve the chosen compiler/source archives, SHA-256 values, complete
   notices, host tool versions and exact command/environment manifest. Avoid
   `Current-build`, unpinned package repositories and mutable CI actions.
2. FreeCOM: use an isolated copy of preserved `SOURCES.ZIP`, explicit English
   XMS-swap settings and `build.sh`; preserve all generated maps, objects,
   runtime libraries and resource concatenation/heap-patch inputs. Record
   any source fixes rather than silently modifying the historical archive.
3. Kernel: use an isolated copy of `ke2046s.zip`, explicit CPU 86/FAT16
   configuration and the documented Linux Open Watcom build. Record
   WIN31SUPPORT and every other flag. First retain an uncompressed build;
   if compressing, pin UPX and preserve both pre/post hashes and maps.
4. Extract the selected runtime object inventory from link maps, connect each
   object to source and file-level notices, and review licence compatibility
   and source-delivery obligations. A new Watcom build alone does not solve
   the FreeCOM GPL/runtime compatibility question. A GCC-IA16 alternative
   also requires its own exact libi86/libc/libgcc provenance review.
5. Compare against original hashes, explain expected differences, then run
   DOS boot, command-shell, NASM compile/run, emulator and browser regressions.
   Do not replace production binaries until the candidate passes these checks
   and the remaining distribution review is complete.

## Evidence and remaining limits

Raw official release/tag responses, pinned workflow inputs, source-comparison
summaries and the binary-package check are under
`../../../artifacts/toolchain-provenance/freedos/` from this directory.
`TOOLCHAIN-PROVENANCE.json` identifies source URLs, pins and scope.

The exact historical FreeCOM compiler/runtime is still unknown. Its complete
matched Watcom runtime source and selected runtime objects have not been
established. The kernel's linker identity and package map are now known, but
its full compiler package, working configuration and byte reproduction are
still unresolved. No release gate is declared closed merely by finding a tag,
matching a licence text, or preserving a map.
