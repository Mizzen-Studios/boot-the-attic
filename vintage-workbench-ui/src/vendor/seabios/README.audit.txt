SeaBIOS firmware source-build audit

Official source: https://git.seabios.org/seabios.git
Tag: rel-1.16.2
Commit: ea1b7a0733906b8425d948ae94fba63c32b1d425
Tag is lightweight, not cryptographically signed; git tag -v cannot verify it.
Fetched through ordinary configured HTTPS proxy without bypasses.

Configuration provenance:
https://github.com/copy/v86/blob/315b2b0b758703ef0e6cc7b4088d6068f83f3c20/bios/seabios.config
That revision's bios/fetch-and-build-seabios.sh pins rel-1.16.2.
source/.config matches that configuration byte for byte. No upstream source changes.

Initial commands:
git clone --depth 1 --branch rel-1.16.2 https://git.seabios.org/seabios.git seabios-rel-1.16.2
cp <pinned-v86>/bios/seabios.config seabios-rel-1.16.2/.config
cd seabios-rel-1.16.2 && make -j2

Rebuild the included source, which omits .git:
tar xzf seabios-corresponding-source.tar.gz
cd source
make -j2 EXTRAVERSION=-gea1b7a0
The supplied .version contains rel-1.16.2-0; EXTRAVERSION reconstructs the exact
original git version string and prevents timestamp/hostname embedding by the
upstream buildversion.py. Upstream sources are unchanged.
Outputs: source/out/bios.bin and source/out/vgabios.bin.

Toolchain: gcc (Debian 14.2.0-19) 14.2.0; GNU binutils 2.44;
GNU Make 4.4.1; Python 3.12.14.
Build succeeded despite compiler low-address array-bound warnings associated
with segmented BIOS memory access and linker RWX segment warnings.
No boot/runtime test performed here. Rebuilt binaries intentionally replace
opaque v86-shipped binaries; matching their original hashes is not claimed.

Licenses:
SeaBIOS and SeaVGABIOS principal source files are GNU LGPLv3; GNU GPLv3 terms
are incorporated by LGPLv3. COPYING and COPYING.LESSER are included, and ALL
upstream source file notices are preserved. Build scripts include GPLv3 notices;
ancillary headers/components include BSD, MIT-style, LGPLv2 and other notices.
Do not relabel the entire corresponding source as a single permissive license.
Distribute source archive and configuration with binary firmware; retain notices.

Verification: rebuilding supplied source with documented EXTRAVERSION produced
byte-identical BIOS and VGA BIOS (cmp passed for both).
