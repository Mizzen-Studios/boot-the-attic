# Rebuild the DOS CD-ROM components

These are independent third-party DOS programs, not Microsoft MSCDEX or proprietary CD-ROM drivers. The matching sources and licenses are shipped in `src/vendor/dos-cdrom`. No proprietary DOS installation or toolchain is required.

## Toolchain

Use NASM **2.16.03** with `-f bin -O9`. The repository already retains the official NASM source at `src/vendor/nasm/nasm-2.16.03-source.tar.xz` (SHA-256 `1412a1c760bbd05db026b6c0d1657affd6631cd0a63cddb6f73cc6d4aa616148`). On a development host with a C compiler and make:

```sh
mkdir -p /tmp/dos-cdrom-toolchain
tar -xJf src/vendor/nasm/nasm-2.16.03-source.tar.xz -C /tmp/dos-cdrom-toolchain
(cd /tmp/dos-cdrom-toolchain/nasm-2.16.03 && ./configure && make -j4)
python3 native/dos-cdrom/build.py \
  --nasm /tmp/dos-cdrom-toolchain/nasm-2.16.03/nasm \
  --output /tmp/dos-cdrom-build
```

The script validates every vendored input against `manifest.json`, checks the assembler version, copies source into a temporary build directory, assembles, and verifies the exact expected output hashes. It retains assembler warnings and a machine-readable result in the selected output directory. No download, install, upload or network action is performed by this script. For GCDROM, it creates a temporary lowercase alias for `XCDMSGS.ENG`, matching DOS case-insensitive filename resolution without editing original source bytes. NASM's legacy-macro warnings are retained, not hidden; they do not make these builds fail.

Equivalent DOS commands, with sources and includes in the working directory:

```bat
REM In the original gcdrom source directory:
NASM -f bin -O9 -o GCDSTOCK.SYS XCDROM.ASM
REM In the separately marked gcdrom-v86 directory:
NASM -f bin -O9 -o GCDROM.SYS XCDROM.ASM
NASM -f bin -O9 -o SHSUCDX.COM SHSUCDX.NSM
```

The SHSUCDX build uses its default 386 instructions, High Sierra and Joliet support. It does not define `i8086`, `CDROOT`, or any additional options. The source's `CDIMAGE` option is retained unchanged.

## Guest integration

Use one shared device name (maximum eight DOS filename characters). For a single ISO on the pinned v86 secondary-master ATAPI device, reserve D: and use a writable boot disk separate from the read-only ISO:

```ini
LASTDRIVE=Z
DEVICE=GCDROM.SYS /D:SLCD001 /UX /SM
```

```bat
SHSUCDX /D:SLCD001,D
```

`/UX` disables UltraDMA and selects PIO; `/SM` selects the secondary-master drive. `SHSUCDX` assigns D: to that CD-ROM device. `GCDSTOCK.SYS` is the preserved unmodified-source baseline and can be substituted for comparison. Do not assume the stock driver detects v86: see the vendor README and the integration test results. SHSUCDX success alone is not proof that a disc was read. Verify a known file's bytes in the guest and verify write rejection before claiming ISO support.

## Distribution requirements

GCDROM is GPL-2.0-or-later. Retain the notices and ship the complete corresponding source, any local changes, the build script and the GPL text with the binaries. SHSUCDX uses the author's zlib-style license: retain its notice, do not misrepresent origin and clearly mark altered source. SHSUCDX source is unmodified; the GCDROM v86 fallback change is prominently marked and accompanied by its patch and unmodified original. Do not label SHSUCDX as public domain or GPL. Separate vendor components are not relicensed under this application's license.

The original official GCDROM package, including its source archive, and the complete pinned SHSUCD author repository archive are retained in `upstream/`; the extracted files required to build the two specific outputs are under `sources/`. These are reconstruction inputs, not recovered historical project bytes.

## Offline integrity tests

Run `python3 native/dos-cdrom/test_manifest.py`. Tests check every retained file hash, original archive availability, license notices, the exact functional adaptation, and the marked modified binary. The stock failure transcript is retained as an integration baseline. Run `build.py` above to independently reassemble all three outputs and compare against the manifest.

## Observed guest comparison

With the genuine FreeDOS production Worker and unchanged vendored v86, the stock driver failed to detect the secondary-master drive (`stock-guest-failure.txt`). With only the marked GCDROM legacy-base adaptation, the same probe detected the v86 ATAPI CD-ROM in PIO mode, SHSUCDX installed D:, and the guest copied the ISO file into `CDREAD.TXT` containing `iso seed data` (`patched-guest-success.txt`). The probe reported one Worker created and one terminated in both runs.

This establishes actual guest CD detection and file-byte access for that probe, not full browser integration, read-only enforcement, multi-drive coverage or general physical-hardware compatibility. Those checks belong to the separate runtime/integration suite.
