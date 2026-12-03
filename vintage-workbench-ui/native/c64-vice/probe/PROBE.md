# Main CPU instruction-boundary probe (x64sc libretro)

Opt-in debug aid. It stops the C64 main CPU before an opcode fetch, steps one
instruction, and resumes the same frame. Normal builds do not contain it.

Status: the probe has been compiled with Emscripten and run natively. The
maintainer reports that the first breakpoint, step, register and frame-ending
checks (acceptance 2 to 4) passed. Acceptance 1 and 5 to 8 have no recorded
result here. In particular, a broad stepped-versus-plain comparison showed
audio differences; see "Cross-instance repeatability" before reading anything
into acceptance 5.

## What it does

A "boundary" is the point in one main loop iteration after the alarm and
interrupt prologue and before the opcode fetch. `reg_pc`, the registers and
`maincpu_clk` there are the real values the next opcode will see.

- `6510dtvcore.c` (read only, unchanged) has three macros that are empty by
  default: `PROBE_ENTRY()`, `PROBE_BOUNDARY()`, `PROBE_RESUME_POINT`. Their
  call sites are: `PROBE_ENTRY()` before the alarm loop, `PROBE_BOUNDARY()` and
  `PROBE_RESUME_POINT` right after the interrupt block and before
  `FETCH_OPCODE`.
- `mainc64cpu.c` defines them only when `VICE_NATIVE_PROBE` is defined. A stop
  makes `maincpu_mainloop()` return at the boundary. A resume sets a flag so
  the next `maincpu_mainloop()` jumps from `PROBE_ENTRY()` to
  `PROBE_RESUME_POINT`, skipping the alarm dispatch and interrupt entry, then
  executes exactly one opcode. Registers are already `static` in the libretro
  loop, so they survive the return.
- Stops and resumes only happen inside `maincpu_probe_call()`. Snapshot traps
  and any other caller of `maincpu_mainloop()` never stop or resume.
- `libretro-core.c` splits `retro_run` in the probe build only: the part before
  the CPU loop (option update, input poll) runs once per frame, the part after
  it (`retro_run_tail`: video, audio, geometry, restart) runs once when the
  frame completes. Resuming never re-polls input and never repeats the head.
- `bridge.c` adds the `sl_probe_*` exports and the refusals below.

## Frame boundary during a step

`retro_run` loops `while (retro_renderloop) maincpu_mainloop();`, so a frame
ends after the instruction during which `retro_renderloop` became 0. The code
that clears it is outside the files this change touches; this is assumed from
the loop above and is part of acceptance test 4.

- Cleared while the stepped instruction runs: the step finishes the frame
  (video and audio are delivered) and returns 3. The next prologue is not run;
  it belongs to the next `sl_frame`. This matches `retro_run`.
- Cleared during the prologue that precedes a stop: the stop is reported with
  `sl_probe_reg(8)` = 1. The next step or resume still executes that one
  instruction, then finishes the frame. `retro_run` also executes it.

## Refused while a frame is partial

Core (`libretro-core.c`): `retro_run`, `retro_serialize_size`,
`retro_serialize`, `retro_unserialize`, `retro_load_game`,
`retro_unload_game`, `retro_reset`, and the disk-control mutators
`retro_disk_set_eject_state`, `retro_disk_set_image_index`,
`retro_disk_replace_image_index`, `retro_disk_add_image_index`. The disk
mutators return false, `retro_reset` returns without effect (it does not set
the restart request or change the disk index), and each logs
`<name> refused: partial frame in progress` through the log callback. The
getters (`get_eject_state`, `get_image_index`, `get_num_images`,
`get_image_path`, `get_image_label`) are not guarded.

The core guard reads the flag that is 0 whenever core code itself runs
(`retro_run`, step, resume, snapshot traps), so internal callers such as
`emu_reset()` and `dc_sync_index()` are not refused.

Bridge (`bridge.c`): `sl_init`, `sl_frame`, `sl_load`, `sl_reset`,
`sl_state_size`, `sl_save`, `sl_restore`, `sl_prg`, `sl_port`, `sl_key`,
`sl_joystick`, `sl_release`, `sl_poke`, `sl_protect_disks`, `sl_disk_flush`,
`sl_disk_writable`, `sl_disk_attach`, `sl_disk_detach`. Each returns 0 (or
nothing for void functions) and sets `sl_error()` to `<name> refused: partial
frame in progress`. Allowed while partial: raw reads (`sl_peek`, `sl_pixels`,
`sl_audio`, `sl_audio_count`, `sl_width`, `sl_height`, `sl_fps`,
`sl_sample_rate`, `sl_error`) and the probe calls (`sl_probe_*`). There is no
way to snapshot a partial frame: finish it with `sl_probe_resume` first.

`sl_init` is already a no-op once initialised, and a frame can only be partial
after initialisation. The guard only makes the refusal explicit and sets the
error text.

`sl_joystick` is guarded on purpose. It only writes the host array `joy[]`,
but the core reads that array through the input callback, and the files
reviewed for this change do not show every caller of that callback. Without a
proof that the in-flight frame cannot observe the write, it is treated as a
mutation. Send joystick state after the frame completes; the next `sl_frame`
input poll picks it up.

The disk-control callbacks are not reachable from the JavaScript bridge: its
environment callback does not accept the disk-control interface, so the core
never hands the callbacks to the host. The core guards matter for a native C
harness or another host linked against the same core build.

## Bounds

- Per `sl_frame`, `sl_probe_resume` call: at most `VICE_PROBE_MAX_CALLS` main
  loop iterations (default 200000; a PAL frame needs under 10000). At the
  bound the loop runs one more prologue, stops at the boundary, and returns 4.
  The frame stays partial and can be resumed.
- A step runs at most two main loop iterations.
- Unchanged and unbounded: the stock `while (!save_trap_happened)` and
  `while (!load_trap_happened)` loops in `retro_serialize_size`,
  `retro_serialize` and `retro_unserialize`. They are unreachable while
  partial, because each function returns before it allocates
  `snapshot_stream`, calls `autostart_reset()`, sets
  `retro_sound_keep_alive` or queues a trap. A refused call therefore leaves
  all of that state untouched. Outside the partial case the loops end only if
  the queued trap runs, which depends on `mainc64cpu.c` (not re-read for this
  change) serving it on the first main loop iteration and the probe never
  stopping inside `maincpu_mainloop()` calls made from these loops. This was
  not re-verified here and is part of acceptance 6. Snapshot support is
  unchanged, including these pre-existing limits.

## Opt-in build

Normal build: do nothing different. Without the flags below the new code is
compiled out, including the probe macros in `mainc64cpu.c`.

1. Build the x64sc libretro emscripten archive with the same command you use
   for the normal one, in a separate clean copy of the source tree (or after a
   clean), adding `VICE_NATIVE_PROBE=1`. Optional: `VICE_PROBE_MAX_CALLS=<digits>`.
   `vice-source/Makefile.x64sc` turns that into `-DVICE_NATIVE_PROBE`; any value
   other than unset, 0 or 1 is a make error. Object files do not depend on this
   flag, so a stale tree will silently give a normal archive; the link in step 3
   then fails with undefined `retro_probe_*` symbols, which is the intended
   detection.
2. Copy the resulting `vice_x64sc_libretro_emscripten.bc` to a probe-specific
   path. Do not leave it where the normal link reads it.
3. Link:

   ```
   VICE_SOURCE=<source tree> VICE_BUILD=<build dir> \
   VICE_PROBE=1 VICE_PROBE_BC=<probe .bc path> VICE_PROBE_OUT=<probe output dir> \
   ./link.sh
   ```

   Output is `<VICE_PROBE_OUT>/vice-probe.mjs`. `link.sh` refuses (exit 2) if
   `VICE_PROBE_BC` or `VICE_PROBE_OUT` is missing, if `VICE_PROBE_OUT` is the
   normal output directory, if `VICE_PROBE` is not 0 or 1, or if
   `VICE_PROBE_BC`/`VICE_PROBE_OUT` are set while `VICE_PROBE` is not 1. It
   compiles `bridge.c` with `-DVICE_NATIVE_PROBE` into `bridge-probe.o` and
   uses `libvice-probe.a`, so normal intermediates are not overwritten.
   `exports.json` is not changed; `link.sh` appends the probe exports in
   probe mode only.

## Probe API (probe link only)

| Export | Meaning |
| --- | --- |
| `sl_probe_break(enable, pc)` | Arm (1) or clear (0) a stop before the opcode fetch at `pc` (0..65535). Returns 0, or -1 for a bad argument or before `sl_init`. |
| `sl_frame()` | With a breakpoint armed, or when the loop bound is hit, may return after a partial frame. Returns 1 as before (0 if shut down); check `sl_probe_state()`. While partial it returns 0 and refuses. |
| `sl_probe_state()` | 1 while stopped at a boundary, else 0. |
| `sl_probe_step()` | Execute one opcode. 2 = stopped before the next opcode, 3 = that opcode ended the frame (frame finished), -2 = not partial. |
| `sl_probe_resume()` | Finish the same frame. 0 = frame done, 1 = stopped at the next breakpoint, 4 = bound hit and stopped. |
| `sl_probe_reg(i)` | 0 pc, 1 a, 2 x, 3 y, 4 sp, 5 p, 6 clock low 32 bits, 7 clock high 32 bits, 8 frame end already signalled, 9 kind. |

Kind 1 = real values at a pre-opcode boundary. Kind 2 = values captured after
the last executed instruction (after a frame-ending step or a plain
`sl_frame`). Negative returns other than -1/-2 (-3) mean an internal error;
discard the instance. `p` is the status byte with N, Z and the unused bit
merged in; B is as stored in `reg_p`.

## Acceptance

Run in this order on a probe link. Use a PAL instance (`sl_init(0, 0)`) with
the usual ROMs, `sl_load("")`, and call `sl_frame()` 200 times to reach BASIC
READY. Test program, 18 bytes, load with `sl_prg(bytes, 18, 2, 49152)`:

```
00 C0                 load address $C000
C000 78               SEI
C001 A9 0B            LDA #$0B
C003 8D 11 D0         STA $D011       screen off, no badline DMA
C006 A9 11            LDA #$11
C008 A2 22            LDX #$22
C00A A0 33            LDY #$33
C00C 18               CLC
C00D 4C 0D C0         JMP $C00D
```

Call `sl_frame()` 10 more times so it is running, then:

1. Build checks. (a) A normal build has no probe code: `vice.mjs` and the wasm
   contain no `sl_probe` or `retro_probe` string. (b) With `VICE_PROBE` unset,
   running `VICE_PROBE_OUT=/tmp/x ./link.sh` exits 2 and writes nothing.
   (c) `VICE_PROBE=1` without `VICE_PROBE_OUT` exits non-zero.
   (d) `make ... VICE_NATIVE_PROBE=2` fails.
2. Breakpoint and registers. Fresh instance, load the program with
   `sl_prg(..., 2, 49152)`, `sl_probe_break(1, 0xC006)`, then call `sl_frame()`
   up to 600 times until `sl_probe_state()==1`. Expect pc=0xC006, a=0x0B,
   p&4 (I) set, p&0x82 (N,Z) clear, kind=1. Calling `sl_frame()` now must
   return 0 with `sl_error()` containing `refused`, and the registers and clock
   must not change.
3. Step. Record clock `c0`. `sl_probe_step()` five times; each returns 2.
   Expect (pc,a,x,y) = (C008,11,?,?), (C00A,11,22,?), (C00C,11,22,33),
   (C00D,11,22,33), (C00D,11,22,33). Clock deltas are >=2 each (exactly 2, 2,
   2, 2, 3 once no VIC-II DMA is stealing cycles; the first pass can still be
   in a frame where `$D011` had the display enabled at line $30, so only the
   test in step 5 asserts exact deltas). The same state is reported if
   `sl_probe_reg` is read twice.
4. Frame boundary. Continue calling `sl_probe_step()` at most 7000 times. One
   call must return 3 and none may return a negative value. After it:
   `sl_probe_state()==0`, `sl_audio_count()>0`, `sl_width()>0`, and the next
   `sl_frame()` succeeds normally.
5. Exact cycles and equivalence. Run three instances (A, B, C) with identical
   inputs: boot, load the program, then 100 frames with no breakpoint armed.
   Instance A: `sl_probe_break(1, 0xC00D)`, `sl_frame()` (must stop with
   pc=0xC00D), step until 3 (at most 7000 calls); every step before the last
   must advance the clock by exactly 3 with pc staying 0xC00D. Instance B: one
   plain `sl_frame()`. Instance C: arm 0xC00D, `sl_frame()` (stops),
   `sl_probe_break(0, 0)`, `sl_probe_resume()` must return 0. After that frame,
   A, B and C must have identical `sl_probe_reg(0..7)` (kind 2), identical
   pixel buffers (`sl_pixels`, `sl_width()*sl_height()*4` bytes), identical
   audio (`sl_audio_count()` samples), and identical `sl_peek` for 0..65535.
   Any difference means a repeated or skipped prologue, instruction or input
   poll, or cross-instance nondeterminism. Compare pc, registers, clock, RAM
   and pixels first. Audio is only meaningful once the repeatability control
   below passes for the same build.
6. Refusals while partial. Re-stop an instance at 0xC00D and record pc,
   registers and clock. Each of `sl_state_size()`, `sl_save(buf, n)`,
   `sl_restore(buf, n)`, `sl_load("")`, `sl_prg(...)`, `sl_disk_attach(8,
   "/content/WORKBENCH.d64")`, `sl_disk_detach(8)`, `sl_disk_writable(8, 0)`,
   `sl_disk_flush(8)`, `sl_protect_disks()` must return 0 with `sl_error()`
   containing `refused`. `sl_reset()`, `sl_key(32, 1)`, `sl_port(1)`,
   `sl_release()`, `sl_poke(1024, 1)`, `sl_joystick(1, 1)` must return without
   effect and set the same error. `sl_init(0, 0)` must return 0 with the same
   error. `sl_peek(1024)` must return the unchanged byte. Afterwards
   `sl_probe_state()==1` and pc, registers, clock and the RAM byte are
   unchanged. The core-level guards (`retro_reset`, disk-control mutators) are
   not reachable from the JavaScript bridge; check them in a native harness or
   by inspection. Then `sl_probe_break(0, 0)`, `sl_probe_resume()` returns 0,
   and `sl_state_size()` returns a non-zero value.
7. Bound. Build with `VICE_PROBE_MAX_CALLS=100`. With no breakpoint armed,
   `sl_frame()` must return, `sl_probe_state()==1`, kind 1. Repeated
   `sl_probe_resume()` returns 4 until one call returns 0 (about 70 calls for
   the loop program). The instance never hangs.
8. Argument checks. `sl_probe_break(1, 65536)` returns -1. `sl_probe_step()` and
   `sl_probe_resume()` with no partial frame return -2.

If step 5 differs from B in pc, registers, clock, RAM or pixels, do not use the
probe for timing work until the cause is found. An audio-only difference is
inconclusive until the repeatability control below has been run.

## Cross-instance repeatability (open item)

A broad stepped-versus-plain comparison showed audio differences. Two
separate instances are not guaranteed to match: nothing in the bridge seeds
the core, and the sources of variation are not yet identified. Audio-only
differences with identical CPU state, clock, RAM and pixels point at the sound
path (resampling, buffer fill, speed adjustment) or at a time or random
source, not at the probe. That is a hypothesis, not a result. The core and
VICE sources were not searched for `rand`, `srand`, `time`, `gettimeofday`,
`clock_gettime` or `emscripten_get_now`; do that first.

Control, with no change to emulator code, guardrails or the shipped build:

1. Run same-mode pairs before any cross-mode pair: plain/plain, plain/plain
   again, stepped/stepped. Same ROMs, inputs and frame count, each instance in
   its own Worker, one browser or Node build, same machine.
2. Per frame, record a hash of pixels, audio samples (plus `sl_audio_count()`),
   the 64 KiB RAM, and `sl_probe_reg(0..7)`. Compare per frame and report the
   first differing frame and which of the four channels differs first.
3. If same-mode pairs already differ, the stepped/plain audio difference is
   not evidence against the probe. Vary only host pacing (0 ms versus a few ms
   of idle time between frames) in plain mode. A change in audio with pacing
   alone indicates a wall-clock dependency.
4. In the test harness only, replace the Worker's time and random sources
   before the module loads: `Date.now`, `performance.now`, `Math.random` and
   `crypto.getRandomValues` return values derived from a fixed seed and the
   frame number. Re-run step 2. Bisect (time only, then random only) to name
   the source. This changes the test environment, not the emulator.
5. If cold boots differ but runs restored from one snapshot match, the
   variation is in startup. Use this only as a diagnostic; it does not make
   snapshots a proof of equality.
6. Silence control: run a program that leaves the SID idle. If audio still
   differs, the difference is in the resampler or output path, not in the SID
   state driven by the program.

Acceptance 5 compares audio only after step 2 shows identical hashes for
same-mode pairs under the pinned time and random sources.
