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
original runtime. The currently shipped debugger hashes, measured on the
private candidate, are WebAssembly SHA-256
`b03cf1886c86148fd1bbebe788de3a910cd83c07d2c725250f050f19d03e669c`
and JavaScript SHA-256
`ff4a66b58da1b7bc043cc79bf0d4a1fb13ac83dd2dadeef99adb5a3fb7e1d245`.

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

## Same-run memory Save/Restore (cold replay)

The debugger offers one volatile slot per run. The slot is valid only for the
same editor-built XEX run.

- Requires at least one painted frame.
- Replay is bounded to 1800 emulated frames (about 30 seconds of running
  emulation, not a wall-clock pause) and at most 100 million instructions.
- Not portable and not persistent. No disk or BASIC sessions.
- There is no direct native snapshot, and no saved call or watch proof is kept.
  Restore preserves the currently configured watches and breakpoints.
- Restore is a transactional cold replay in a new worker. It must reach the
  exact recorded ordinal and match all six registers and the 64 KiB RAM.
  Video comes from the last painted frame.
- If any step fails, the old worker stays in place.

Reported verification (not rerun in this edit):

- Verified 3-frame held Right, with keyboard input queued while paused.
  The original and restored runs gave identical RGBA and PCM for the remainder
  and for the next frame.
- A callback from the old Worker was ignored for both a stale frame and an
  error.
- Real room Save and Restore, twice each, at desktop 1440 px and 390 px touch
  emulation. The source line went 8 to 9 and the source was unchanged.

Limits: 390 px is viewport and touch emulation, not a physical phone. This is
not exhaustive coverage. No push, deploy or release is made or implied.
