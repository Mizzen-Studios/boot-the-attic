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
`eab9d8951bf67b78a03f6dc7940f2677ba5bf38c4886bf1f8a514f57a3b24058`
and JavaScript glue SHA-256
`58d2de60165d57878f564ced8e3b59281929c4b0b768c4ee990544fd22f07534`.
Both were reproduced twice offline with pinned Emscripten 4.0.10 and the
reduced exact source.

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

## Optional ANTIC fetch view

The source debugger can return a raw 96-byte copy that starts at the live ANTIC
fetch cursor. The cursor is treated as a 1 KiB window and wraps within it. Only
RAM in 2000-BFFF is read, and only while DMA is enabled. The view can point to an
operand byte. It does not decode display lists or graphics modes and does not
show raster output.

The copy is read at a real stop, before the Worker suspends. No WebAssembly
export is called while the frame is suspended.

Evidence from actual Worker tests and Chrome desktop and 390 px touch tests:

- DMACTL enabled reads `$22` and CHBASE reads `$44`.
- `$27FF`+1 wraps to `$2400`.
- A captured `$41` changes to `$55`, and Restore rewinds it.
- With DMA disabled, the data is hidden.

No remote release is made or implied.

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
