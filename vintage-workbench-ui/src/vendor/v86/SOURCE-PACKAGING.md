# Source archive packaging change

The file `v86-source.tar.gz` is now a **modified source archive**, not the exact
upstream tarball. It retains the source tree from commit
`315b2b0b758703ef0e6cc7b4088d6068f83f3c20` while omitting exactly six unused prebuilt
BIOS files: `bios/bochs-bios.bin`, `bochs-vgabios.bin`, `seabios-debug.bin`,
`seabios.bin`, `vgabios-debug.bin` and `vgabios.bin`.

These alternative binary firmware builds are not loaded by the application.
The v86 library/WASM build rules compile JS/Rust/C source; those six firmware
files are guest inputs, not compiler inputs. Source files, build scripts,
configuration, examples, tests, vendored SoftFloat/Zstandard code, firmware
fetch/build script, licence texts and per-file notices remain unchanged.
Upstream firmware-dependent tests/examples may need separately supplied firmware.
This is not a new v86 reproducible-build claim or a firmware source audit.

`source-packaging.json` records original and repacked SHA-256 values, the six
removed entry hashes and the content hash/type/mode/link target of **every**
retained archive entry. `repack-source.py` is the deterministic transformation;
it accepts only the recorded exact original archive and refuses an in-place
overwrite. The original is preserved in the private baseline/history and remains
obtainable from the recorded official upstream URL. Do not copy that historical
archive or private Git history into a public snapshot without a new review.

The actual firmware is still `../seabios/seabios.bin` and `vgabios.bin`, with its
own full source/configuration archive, GPL/LGPL terms and recorded rebuild proof.
Nothing in this repack removes source required for those delivered BIOS files.
All application runtime binaries and integrity pins remain unchanged.

From the repository root, to reproduce privately without downloading software:

```sh
git show 84259a6:vintage-workbench-ui/src/vendor/v86/v86-source.tar.gz > /tmp/v86-original.tar.gz
python3 vintage-workbench-ui/src/vendor/v86/repack-source.py /tmp/v86-original.tar.gz /tmp/v86-repacked.tar.gz /tmp/v86-report.json
cmp /tmp/v86-repacked.tar.gz vintage-workbench-ui/src/vendor/v86/v86-source.tar.gz
cmp /tmp/v86-report.json vintage-workbench-ui/src/vendor/v86/source-packaging.json
```
