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
original runtime. The shipped WebAssembly SHA-256 is
`11021b745f76181be3ba5701021a861fa3303d00be3e56a9004ce7d15ccb0ecc`.

The emulator Worker uses an asynchronous prefetch stop. No WebAssembly export
is called while a frame is suspended. The 16-byte RAM view is read-only backing
memory, not a read of memory-mapped I/O. Mapping uses relocated ca65 instruction
spans and identifies modified opcode bytes as unmapped. Step over, step out, and
RAM watchpoints are not part of this runtime.
