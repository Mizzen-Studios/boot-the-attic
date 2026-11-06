# Real DOS build and execution proof

## Verified result

**Built and executed:** `build/PROOF.COM` is an actual 242-byte DOS .COM executable containing 8086 machine instructions. It was assembled and linked using installed GNU binutils, then run in **DOSBox 0.74-3** from official Debian packages.

The real emulator passed **95 of 95 printable-ASCII cases**, from space (`0x20`) through tilde (`0x7E`). It calculated the expected hex value for each input, including:

- `A` → `0x41`
- `z` → `0x7A`
- `0` → `0x30`

A second source variant changed the visible banner to `EDITED SOURCE REBUILT`, was rebuilt into a different real binary, and also passed **95 of 95 cases** with the changed banner observed in the DOS output.

These are real emulator results, not a terminal animation, interpreted substitute, mocked DOS API, or prewritten output. Python creates input files and checks the output files written by DOSBox's DOS shell. It does not execute or interpret the machine code.

## What this proves, and what it does not

This proves the first technical slice: **assembly source → real vintage executable → real emulated execution → observed output**, including a source edit and rebuild.

The tests used SDL's headless display driver and DOS input/output redirection. They verify execution and calculated output, not physical keyboard input, visible window rendering, browser-hosted emulation, the two-computer interface, arbitrary legacy software, or compilation from a high-level language such as C.

## Reproduce

With GNU binutils, Python 3, and DOSBox installed:

```sh
./build.sh
python3 tests/run_emulator_tests.py
```

For an interactive DOSBox window on a machine with a working display:

```sh
./run-dosbox.sh
```

Reproduce the edited-source test:

```sh
as --32 -o build/EDITED.o tests/fixtures/EDITED.S
ld -m elf_i386 -T src/com.ld -o build/EDITED.COM build/EDITED.o
python3 tests/run_emulator_tests.py --binary build/EDITED.COM --banner 'EDITED SOURCE REBUILT' --label edited-source
```

No MS-DOS disk image, proprietary BIOS dump, or vintage commercial software is required. DOSBox supplies its own DOS-compatible environment.

## Implementation

The source declares `.arch i8086` and `.code16`. The linker resolves addresses at DOS's COM load offset `0100h`. `PROOF.COM` is a flat binary without an ELF header; `PROOF.o` is only a modern intermediate object.

The program uses real DOS INT 21h services to print, read a character, print a dynamically calculated hexadecimal result, and terminate. The assembler rejects instructions unavailable on the original 8086 CPU. DOSBox's tested configuration emulates a 386-compatible CPU executing these 8086 instructions.

Two consecutive source builds produced the same original binary hash:

```text
f55d34fe824beca1cf47995c3a1589f337ca753432fa2f10a7939f653a0d566f
```

## Emulator source and local installation

User approval was obtained before downloading and running the emulator. The normal system package install could not acquire root/package-manager access. Instead, official packages were downloaded over HTTPS and extracted into `vendor/dosbox` inside this proof directory, without changing system directories or credentials.

Exact packages used:

- [dosbox 0.74-3-5+b1, amd64](https://deb.debian.org/debian/pool/main/d/dosbox/dosbox_0.74-3-5+b1_amd64.deb)
- [libsdl-net1.2 1.2.8-6+b2, amd64](https://deb.debian.org/debian/pool/main/s/sdl-net1.2/libsdl-net1.2_1.2.8-6+b2_amd64.deb)
- [libsdl-sound1.2 1.0.3-9+b5, amd64](https://deb.debian.org/debian/pool/main/s/sdl-sound1.2/libsdl-sound1.2_1.0.3-9+b5_amd64.deb)
- [libmikmod3 3.3.13-1, amd64](https://deb.debian.org/debian/pool/main/libm/libmikmod/libmikmod3_3.3.13-1_amd64.deb)

The other required libraries already existed in the development environment. Package URLs, downloaded sizes, and SHA-256 hashes are recorded in `evidence/emulator-source.json` and `evidence/dependency-sources.json`. Acquisition used official Debian HTTPS, not a third-party mirror or unsigned replacement binary; a detached package-signature validation was not performed.

The downloadable proof archive deliberately excludes the emulator packages and extracted third-party libraries. Their licensing remains with their respective upstream projects. On another Debian-compatible machine, use the official `dosbox` package, or reproduce the authorized local extraction described above. The test script automatically uses a local extracted executable if present, otherwise installed `dosbox`.

## Evidence

- `evidence/EXECUTION-RESULTS.json`: concise combined final results and key cases.
- `evidence/baseline-emulator-run.txt`: path to the final original-binary run.
- `evidence/edited-source-emulator-run.txt`: path to the edited-binary run.
- Each final run directory contains the DOS batch file, 95 input files, 95 actual output files, full per-case results, emulator logs, and exact configuration.
- `evidence/emulator-tests.txt` and `evidence/edited-source-tests.txt`: final test summaries.
- `evidence/disassembly.txt`, `linker.map`, `SHA256SUMS`, and `reproducibility.txt`: build evidence.
- `evidence/architecture-guard.txt`: the assembler rejected a 32-bit-register instruction under `.arch i8086`.
- `evidence/installation-notes.md`: initial blockers and test-harness corrections, distinguished from final passing results.

## Scope

No costs, deployment, Kiro prompt, user project source, or personal data transmission was involved. Original source and test code were written in this new proof directory. External traffic downloaded only the official emulator packages and their public metadata. The installation permission was not used to change the user's computer or any existing project.
