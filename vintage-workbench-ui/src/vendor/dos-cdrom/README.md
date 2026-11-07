# Source-built DOS CD-ROM support

## Provenance and licensing

- **GCDROM:** official FreeDOS package version 2.4b, package timestamp 2022-02-17.0; its included `XCDROM.ASM` banner says `v2.4a, 2019-11-11`. This discrepancy is recorded, not silently corrected. The package SHA-1 matches the official metadata. Its source explicitly grants GPL version 2 or later. The unmodified-source build is `GCDSTOCK.SYS` (3,878 bytes). It is a fresh NASM 2.16.03 build, not a claim that the historical prebuilt package bytes were recreated.
- **SHSUCDX:** Jason Hood's 3.09, source commit `5ea0787549f60270df5f70a0d6b8d4d9f5cb49da` in `adoxa/shsucd`. Official FreeDOS metadata links to this author repository. Its `LICENSE.txt` explicitly allows use, alteration and redistribution under zlib-style restrictions. The original John H. McCoy copyright notice remains in source. `SHSUCDX.COM` is built from this pinned source, not from the older 3.08a FreeDOS package.

Original archives, build inputs and license texts accompany the generated binaries. The manifest pins every file with SHA-256. See `native/dos-cdrom/README.md` for reproducible commands and distribution obligations. HTTPS retrieval and hash pins provide recorded provenance, not a cryptographic signature claim.

## Stock driver compatibility diagnosis

The upstream GCDROM source searches PCI programming interfaces 0x8f and 0x85 only. The pinned v86 device presents IDE compatibility mode 0x80. Furthermore, this upstream source sets the fallback `CDATA` base to 0x80, so its fallback scan table points at 0x80 and 0x00, rather than legacy IDE ports 0x1f0 and 0x170. Consequently the original should not be represented as a working v86 CD driver without a guest test. The preserved source and stock binary are available for direct comparison.

## Marked v86 legacy IDE adaptation

The genuine FreeDOS stock-driver reproduction failed to identify the secondary-master ATAPI device; SHSUCDX could not open SLCD001 and D:\README.TXT was unavailable. The retained transcript is `native/dos-cdrom/stock-guest-failure.txt`.

`GCDROM.SYS` is built from separately marked `sources/gcdrom-v86/XCDROM.ASM`. Its only functional alteration restores `CDATA` from 0x80 to 0x1f0, which makes the existing secondary fallback 0x170. The original native-mode PCI search remains unchanged; v86's compatibility-only PCI controller therefore falls through to these legacy addresses. `legacy-ide.patch` records the change and added alteration notice. Keep this modified source, patch, build instructions and GPL notice with the modified binary. No emulator, DMA, ATAPI data-path or runtime source has been changed by this adaptation.

The build script reproduces stock and modified driver outputs independently. Guest execution/read-only evidence is recorded by the integration tests separately; binary reproducibility is not a claim that those tests passed.

### Observed guest result

The marked driver passed the same genuine FreeDOS production-Worker probe against unchanged vendored v86: secondary-master ATAPI detection in PIO mode, SHSUCDX D: assignment, and a guest copy of the ISO file yielding `iso seed data`. The successful transcript is `native/dos-cdrom/patched-guest-success.txt`; one Worker was created and terminated. This is focused driver/read access evidence, not browser coverage or verification of read-only enforcement.
