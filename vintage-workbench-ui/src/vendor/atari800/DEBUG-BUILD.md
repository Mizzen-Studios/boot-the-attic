# Atari 800 XEX debugger

The optional debugger runs genuine Atari800 7.2.1 (GPL-2.0-or-later)
with permitted Altirra replacement OS/BASIC. It suspends the emulator before
fetching an instruction, keeping ANTIC, IRQ and POKEY timing in the same core.
Ordinary XEX/ATR, disk recovery and BASIC continue to use the unchanged original
runtime. Debug mode supports editor-built XEX programs, not imported media.

- [Original corresponding source, toolchain and license notices](README.md)
- [Debugger bridge](../../licences/build-inputs/native/atari800-mature/debug-bridge.c)
- [CPU hooks patch](../../licences/build-inputs/native/atari800-mature/patch-cpu.py)
- [Rebuild script](../../licences/build-inputs/native/atari800-mature/build-debug.sh)

Use the pinned Emscripten 4.0.10 toolchain from the original build instructions,
Python 3.12+, and the same verified Atari800 7.2.1 archive (original or bundled subset; the script accepts exactly those two digests). Run
`A8_SOURCE_ARCHIVE=/absolute/path/to/atari800-7.2.1-src.tgz bash build-debug.sh`
from the corresponding build-inputs directory. The output is separate from the
original runtime. The newly measured debugger WebAssembly SHA-256 is
`f78a043fc1eda0c84c4990dfbcf04d4d1241afab999323539ba28aebfbc0a1b5`
and the debugger JavaScript SHA-256 is
`09ccab16395068bde3a6b8a4a461f65b5affcf2816fe96af578662d2ad573db7`.

The emulator Worker uses an asynchronous prefetch stop. No WebAssembly export
is called while a frame is suspended. The 16-byte RAM view is read-only backing
memory, not a read of memory-mapped I/O. Mapping uses relocated ca65 instruction
spans and identifies modified opcode bytes as unmapped.

RAM watches accept up to eight distinct plain RAM addresses in 2000-BFFF on a
48KiB Atari 400/800. The core checks watched bytes before the next opcode is
fetched. If a watch is changed while the emulator is paused, its baseline is
taken at that point, before the resume opcode. A write of the same value is not
a watch event. A watch reports the stop boundary where the change was seen, not
the instruction that wrote it.

Step Over and Step Out are not part of this runtime. The debugger does not alter
checkpoints or the normal sidecar.
