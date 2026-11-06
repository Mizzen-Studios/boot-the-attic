# Official NASM DOS compiler

Pinned NASM **2.16.03**, from its official DOS distribution:
https://www.nasm.us/pub/nasm/releasebuilds/2.16.03/dos/nasm-2.16.03-dos.zip

The official release source is `nasm-2.16.03-source.tar.xz`, downloaded unchanged from:
https://www.nasm.us/pub/nasm/releasebuilds/2.16.03/nasm-2.16.03.tar.xz

Release source commit: `b9b8718a0878523d5c45f0ab583261a3ab835ae6` (the release's official `git.id`). [manifest.json](manifest.json) records the official zip hash and all vendored file hashes. The compiler validates the SHA-256 of `NASM.EXE` and `CWSDPMI.EXE` before starting them. These files are unchanged. No authenticity claim beyond the official HTTPS download and these recorded pins is made.

## Licenses and source rights

NASM is **BSD-2-Clause**, with the full upstream notice in [LICENSE.txt](LICENSE.txt). Its source, documentation and upstream readme are included. Original authorship belongs to the NASM Authors, not Second Life, the assistant or Kiro.

The official NASM DOS distribution also contains **CWSDPMI release 7** by Charles W. Sandmann. Its full original terms and documentation are included unchanged in [CWSDPMI-LICENSE-AND-DOC.txt](CWSDPMI-LICENSE-AND-DOC.txt). It offers GPL redistribution with source, or redistribution of the unchanged binary under the notice's conditions. This copy uses the unchanged-binary permission. **Users have the right to receive CWSDPMI source code and binary updates.** The author source/update site referenced by the project is http://sandmann.dotster.com/cwsdpmi/ (the older upstream NASM notice names http://clio.rice.edu/cwsdpmi/). The official FreeDOS source project is also at https://gitlab.com/FreeDOS/tools/cwsdpmi. The NASM source archive does not contain CWSDPMI source. We do not claim to have rebuilt CWSDPMI.

This prototype runs on v86 (principally BSD), SeaBIOS (principally LGPLv3) and FreeDOS/FreeCOM (GPL with additional library/per-file notices). Their exact sources, notices and limitations are documented in `../v86/README.md`. The combined bundle is not permissive-only. Review distribution obligations before any release; no legal clearance is claimed.

## How compilation runs

`NASM.EXE` is the full official 32-bit DOS compiler, running inside a dedicated browser v86 + FreeDOS WebAssembly Worker with 32 MB of emulated DOS memory. The compiler can generate genuine 16-bit COM files. It is **not a direct WASM port of NASM**, a JavaScript instruction subset, a Node product backend, or a server build service.

Each build starts a fresh emulated filesystem containing only the verified compiler, its DPMI dependency, the exact user source, and a fixed build script. DOS memory and files disappear when the build worker is terminated. CWSDPMI swapping is disabled without modifying its binary. The native executable never runs as a process on the user's OS.

`NDISASM.EXE` was not copied or used. No extra operating-system image, BIOS, secret, account or cloud service is involved.

## Embedded runtime attribution

NASM.EXE also embeds DJGPP stub/libc material. See [DJGPP-RUNTIME-NOTICE.md](DJGPP-RUNTIME-NOTICE.md) and the retained official reference terms. Exact historical runtime/object correspondence remains a public-release gate; NASM's BSD notice alone does not cover every linked component.

The complete official DJGPP 2.05 library source archive is retained in [djgpp-2.05-library-source.zip](djgpp-2.05-library-source.zip). Its notices match the bundled DJGPP notices byte for byte. The inspected official development package has a different libc build string from NASM, so this source is historical reference evidence, not a claim of exact runtime correspondence. See [DJGPP-HISTORICAL-PACKAGE-EVIDENCE.json](DJGPP-HISTORICAL-PACKAGE-EVIDENCE.json).
