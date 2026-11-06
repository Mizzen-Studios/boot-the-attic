# Recovery verification

PASS. Rebuilt the baseline and edited source into genuine 242-byte DOS COM binaries and executed both through the already extracted DOSBox. Each passed all 95 printable-ASCII complete-output comparisons, with process exit 0. Rebuilt binaries exactly match original build files. Two consecutive baseline builds are identical. The assembler rejected the deliberately unsupported 32-bit-register instruction.

Original source, build outputs and evidence are unchanged, checked against `original-files.sha256`; results are in `original-preservation.log`. New tests ran only within this recovery directory. `work/vendor` points to the existing project vendor directory. No download, installation, deployment, Kiro invocation, external transmission or credential access was performed.

## Commands

From the copied project in `work/`:

```sh
./build.sh
cp build/PROOF.COM ../first-build.COM
./build.sh
cmp build/PROOF.COM ../first-build.COM
cmp build/PROOF.COM ../../../build/PROOF.COM
as --32 -o build/reject.o tests/reject_386.s # Expected failure; observed failure.
as --32 -o build/EDITED.o tests/fixtures/EDITED.S
ld -m elf_i386 -T src/com.ld -o build/EDITED.COM build/EDITED.o
cmp build/EDITED.COM ../../../build/EDITED.COM
python3 tests/run_emulator_tests.py --label recovery-baseline
python3 tests/run_emulator_tests.py --binary build/EDITED.COM --banner 'EDITED SOURCE REBUILT' --label recovery-edited
```

The package check compared all four Debian files with the recorded sizes and SHA-256 digests, then used `dpkg-deb --fsys-tarfile vendor/dosbox_0.74-3-5+b1_amd64.deb` and an in-memory tar reader to compare its DOSBox binary with the already extracted executable. This validates consistency with recovered provenance, not an independent package-signature authentication.

See `RECOVERY-VERIFICATION.json` for timestamps, hashes and run directories. Each run contains actual DOS output files and its exact configuration. Build/static logs, architecture rejection, package checks and preservation checks are beside this report.

## Scope and remaining gaps

Real source-to-COM-to-DOSBox execution is confirmed. The emulator uses a 386 configuration executing 8086-compatible instructions. This is not a cycle-accurate 8086 hardware test. Execution is headless with DOS file redirection; graphical display, physical keyboard input, browser embedding, two-computer UI, and a high-level language compiler are not established by this proof.
