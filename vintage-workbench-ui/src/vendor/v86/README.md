# Pinned v86 DOS prototype dependency set

The application uses official `v86.wasm` and `v86-fallback.wasm` from npm **v86 0.5.473**, associated with upstream commit **315b2b0b758703ef0e6cc7b4088d6068f83f3c20**. The official JS library is preserved as `libv86.upstream.mjs`; the executed `libv86.mjs` has one documented scheduler adaptation for same-origin-only CSP. See `PATCHES.md`, the deterministic patch script and source diff.

- Package: https://registry.npmjs.org/v86/-/v86-0.5.473.tgz
- Source: https://github.com/copy/v86/tree/315b2b0b758703ef0e6cc7b4088d6068f83f3c20
- Source archive: https://codeload.github.com/copy/v86/tar.gz/315b2b0b758703ef0e6cc7b4088d6068f83f3c20
- Registry attestation: https://registry.npmjs.org/-/npm/v1/attestations/v86@0.5.473

The downloaded package SHA-512 was checked against registry metadata and the attestation subject. The saved attestation payload names the exact source commit. This is a recorded provenance association, **not an independent cryptographic Sigstore verification or a local reproducible v86 build claim**.

## License boundaries

v86's core is BSD-2-Clause (`LICENSE`). QEMU-derived floppy code is MIT (`LICENSE.MIT`). The included SoftFloat 3e code is BSD-3-Clause (`SOFTFLOAT-NOTICE.txt`); Zstandard 1.4.5 has a BSD-or-GPL dual license, with its BSD option and full notice in `ZSTD-LICENSE.txt`. The repackaged source archive preserves all source-level notices, including additional xxHash notices and unused GPL test sources. Exactly six unused prebuilt BIOS files were removed; every other entry is retained unchanged. See SOURCE-PACKAGING.md and source-packaging.json for the exact transformation, hashes and build-input boundary. The archive is not the unchanged official tarball.

The browser guest stack is **not permissive-only**:

- `../seabios/`: SeaBIOS rel-1.16.2, principal firmware LGPLv3, with GPLv3 terms incorporated and ancillary source notices. Both BIOS and VGA BIOS were built from the archived source/config and reproduced byte-for-byte. See its audit README, rebuild script, source archive and license texts.
- `../freedos/`: FreeDOS kernel 2046 and FreeCOM 0.86, GPL-2.0-or-later source notices, plus FreeCOM SUPPL LGPL-2.0-or-later and public-domain components. Official kernel/shell binaries were not locally rebuilt. Full official source packages, boot source and build information accompany them.
- `../nasm/`: NASM 2.16.03 BSD-2-Clause and unchanged CWSDPMI release 7 under its included redistribution/source-rights notice.

The FAT12 boot sector was assembled from the exact FreeDOS kernel source using NASM 2.16.03. No Microsoft DOS, proprietary BIOS or prebuilt v86 demo disk image is used. The in-memory disk layout is constructed by original application code each boot. File contents and source/binary exports never leave the browser product path.

This technical provenance record is **not legal clearance**. Firmware and guest are separately loaded programs in an emulated machine; replacing js-dos does not by itself settle the legal classification of a distributed combined product. Review complete source-offer, notice and distribution obligations before release. A static browser deployment distributes these binaries.

## Integrity and offline use

`manifest.json` inventories shipped dependency files. Runtime WASM, firmware, kernel, shell and boot sector are checked by SHA-256 before guest creation. NASM/CWSDPMI are similarly checked before builds. JavaScript integrity is checked by the repository test/inventory, not self-attested at runtime. All product URLs are same-origin local files; no CDN, relay, telemetry, account, token or network adapter is configured. The complete static folder must be locally available or cached by the host: no service worker/PWA offline installation is claimed.
