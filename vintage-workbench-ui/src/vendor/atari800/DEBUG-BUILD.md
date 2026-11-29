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
`bce8462f25450aa2383ef9e4d7f05827717882874e829b2a48cb897bea64554f`
and the debugger JavaScript SHA-256 is
`f0a4e6364e80f2cdd4e5ca9de33756e008ad27a71dd920375ca777fe051ad2f7`.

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

Step Over and Step Out are narrow and apply to source-mapped editor-built XEX
programs only. Step Over steps across a JSR as one unit. Step Out is offered
only directly after a proven Step Into of a JSR. The core records the actual
fetched opcode and keeps it for the retirement event, so a modified opcode byte
is reported as fetched. Completion requires proof from both the stack pointer
and the stack contents (return address), not the opcode alone. If the program
unwinds the stack manually (for example PLA/PLA) or an IRQ intervenes, the
operation ends as untracked rather than reporting false success. The default
budget is 100,000 instructions and the maximum is 120,000. Breakpoints and
RAM watches still pause an in-progress Step Over/Out under their existing
policy. The existing watch and normal run/step paths are unchanged. The debugger
does not alter checkpoints or the normal sidecar.
