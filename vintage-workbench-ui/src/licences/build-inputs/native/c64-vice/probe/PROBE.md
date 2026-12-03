# Main CPU instruction-boundary probe (x64sc libretro)

Opt-in debug aid. It stops the C64 main CPU before an opcode fetch, steps one
instruction, and resumes the same frame. Normal builds do not contain it.

Status: the probe has been compiled with Emscripten and run natively. The
maintainer reports that the first breakpoint, step, register and frame-ending
checks (acceptance 2 to 4) passed. Acceptance 1 and 5 to 8 have no recorded
result here. In particular, a broad stepped-versus-plain comparison showed
audio differences; see "Cross-instance repeatability" before reading anything
into acceptance 5.

Revision r4 adds the opt-in batch breakpoint list (`sl_probe_break_set`) and
the pause reason (`sl_probe_reg(10)`). Reported by the maintainer for r3: it
compiled, and real prefetch breakpoint, exact instruction step, snapshot,
media and keypress guards, and identical CPU/RAM/audio/video across
normal/step/resume passed at the frozen fixture startup. r4 was written
without a shell: it has not been compiled or run, and acceptance 9 to 15 have
no recorded result. Rebuild the probe archive before linking (see "Opt-in
build"); an r3 archive fails the link with undefined symbols, which is the
intended detection.

Revision r5 adds the opt-in code byte query (`sl_probe_code`,
`sl_probe_code_get`), see "Code byte query (r5)". It was written without a
shell or compiler and has not been compiled or run. It reads
`c64memsc.c` only; `c64meminit.c`, `c64memrom.c`, `libretro-core.c` and the
headers were not read, so the assumptions listed in that section are
unverified until acceptance 16 to 24 run. The query refuses what it cannot
prove, so a wrong assumption shows up as a `-5` result, not as wrong bytes.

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
  bound the loop runs one more prologue, stops at the boundary, and returns 4
  with pause reason 4. If an armed address matches at that same boundary the
  stop is a breakpoint: the call returns 1 with pause reason 1 (see "Pause
  reasons"). The frame stays partial and can be resumed. Every call starts a
  new budget; the bound is never carried over.
- A batch is at most 32 addresses; validation loops are bounded by that.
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
compiled out, including the probe macros in `mainc64cpu.c`. The batch list,
the pause reason and every other r4 addition live inside the same
`VICE_NATIVE_PROBE` blocks, so a normal archive, a normal link and the
exported symbols of a normal `vice.mjs` are unchanged. `link.sh` only adds
`_sl_probe_break_set` to the export list in probe mode.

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
| `sl_probe_break(enable, pc)` | Single breakpoint, behaviour unchanged. `enable=1`: `pc` (0..65535) becomes the only armed address and replaces any earlier list, including a batch. `enable=0`: clears all armed addresses. Returns 0, or -1 for a bad argument or before `sl_init`; a rejected call changes nothing. |
| `sl_probe_break_set(addresses, count)` | Opt-in batch. `addresses` points to `count` 32-bit unsigned values in the module heap (4-byte aligned); `count` 0..32. Replaces the armed list all or nothing. Returns 0 (armed; `count` 0 clears), -1 (before `sl_init`, `count` > 32, NULL with `count` > 0, or any value above 65535), or -4 (an address appears twice). Range errors win over duplicates. A rejected list leaves the previous list armed and sets `sl_error()` to a `sl_probe_break_set rejected: ...` text. Allowed while partial. |
| `sl_frame()` | With a breakpoint armed, or when the loop bound is hit, may return after a partial frame. Returns 1 as before (0 if shut down); check `sl_probe_state()`. While partial it returns 0 and refuses. |
| `sl_probe_state()` | 1 while stopped at a boundary, else 0. |
| `sl_probe_step()` | Execute one opcode. 2 = stopped before the next opcode, 3 = that opcode ended the frame (frame finished), -2 = not partial. |
| `sl_probe_resume()` | Finish the same frame. 0 = frame done, 1 = stopped at the next breakpoint, 4 = bound hit and stopped, -2 = not partial. |
| `sl_probe_reg(i)` | 0 pc, 1 a, 2 x, 3 y, 4 sp, 5 p, 6 clock low 32 bits, 7 clock high 32 bits, 8 frame end already signalled, 9 kind, 10 pause reason (0 no stop, 1 breakpoint, 2 step, 4 iteration bound). Any index above 10 returns 0, which is not a pause reason. |
| `sl_probe_code(address, count)` | r5. Read `count` (1..3) upcoming instruction bytes at the stopped PC, side-effect free. Returns 0 (every byte proven), -1 (before `sl_init`, count not 1..3, address above 65535), -2 (no live pre-opcode stop), -3 (address is not the stopped PC), -4 (range would pass $FFFF), -5 (a byte is not proven RAM, BASIC ROM or KERNAL ROM). Any non-zero return clears the results. No output pointer. Does not run the CPU. |
| `sl_probe_code_get(i)` | r5. 0 count, 1 `mem_config`, 2..4 bytes 0..2, 5..7 backing of bytes 0..2 (0 none, 1 RAM, 2 BASIC ROM, 3 KERNAL ROM). Other indexes and every index after a failed query return 0. |

Kind 1 = real values at a pre-opcode boundary. Kind 2 = values captured after
the last executed instruction (after a frame-ending step or a plain
`sl_frame`). Negative returns other than -1/-2 (-3) mean an internal error;
discard the instance. `p` is the status byte with N, Z and the unused bit
merged in; B is as stored in `reg_p`.

## Pause reasons

`sl_probe_reg(10)` is recorded by the native code that stopped the CPU. It is
never derived by comparing the PC with the armed list; do not do that in a
harness either.

| Value | Meaning | Produced by |
| --- | --- | --- |
| 0 | not stopped (frame full) | `sl_frame` or `sl_probe_resume` that finished the frame, a step that returned 3 |
| 1 | breakpoint | free-running `sl_frame` or `sl_probe_resume` reached an armed address |
| 2 | step | `sl_probe_step` returned 2 |
| 4 | iteration bound | the bound forced the stop and no armed address matched |

The value is 0 exactly when `sl_probe_state()` is 0, and is refreshed by
every call that runs the CPU. Calls that are refused or rejected (`sl_frame`
while partial, a rejected batch, `sl_probe_step` returning -2) leave it, and
the registers and clock, unchanged.

Precedence when two causes hold at one boundary:

- A step reports 2 even if the landing PC is armed. A step never reports 1.
- At the iteration bound, an armed address at the stop PC reports 1 and the
  call returns 1, not 4. Reason: a resume skips the boundary it starts from.
  A real breakpoint hit reported as "bound" would be stepped over silently.
  The bound budget is not lost; the next call starts a new one.

## Continuing from a stop

`sl_probe_step` and `sl_probe_resume` execute the opcode at the stopped
boundary first, without re-checking that boundary. Consequences:

- An armed address at the current stop PC is not hit again by the next resume
  or step. It is hit only when a later boundary has that PC. For
  `C00D: JMP $C00D` that is the very next boundary, so a resume from a stop at
  C00D returns 1 again after exactly one JMP (clock +3), unless that JMP ended
  the frame (then the resume returns 0).
- Arming or re-arming an address (`sl_probe_break`, `sl_probe_break_set`)
  while stopped does not re-evaluate the current stop. The exported pc,
  registers, clock, kind and pause reason stay as they were until the next
  call that runs the CPU.
- Requests that do not match the state are refused without running anything:
  `sl_probe_step`/`sl_probe_resume` when not partial return -2, and
  `sl_frame` while partial returns 0 with `sl_error()` containing `refused`.
  The native layer also refuses a resume with no stop pending and a new
  prologue with a stop pending, so a prologue cannot run twice.

## Code byte query (r5)

`sl_probe_code(address, count)` answers one question: which bytes will the
CPU fetch next, and what backs each of them. It is for a later source
mapping step and makes no source claim itself. There is no UI.

Rules, in the order they are checked:

1. `sl_init` done, `count` 1..3, `address` <= 65535, else -1.
2. A live pre-opcode stop: `sl_probe_state()` is 1, the pause reason is not
   0 and `retro_probe_capture` reports kind 1, else -2. After a step or
   resume that left no stop, after a finished frame, or before any stop, the
   query is refused. A stale answer cannot survive: every call that runs the
   CPU clears the result.
3. `address` equals the captured PC of that stop, else -3. This is the only
   address accepted, so it cannot be used as a generic memory reader.
4. `address + count - 1` must not pass $FFFF, else -4. There is no rollover
   to $0000.
5. Every byte is proven on its own (`c64memsc.c`), else -5. A range that
   crosses a page, or goes from RAM into ROM, is classified per byte.

Why not `mem_bank_peek`: bank 0 (CPU view) goes through
`mem_peek_with_config`, which calls `mem_read` for $00/$01 (CPU port
bookkeeping), picks cartridge and I/O only from the configuration number and
returns the raw KERNAL array for $E000-$FFFF although the CPU fetches through
the table base. Bank 1 (RAM) is always `mem_ram[]`, the RAM under ROM, never
what the CPU executes. The new `c64_probe_code_peek` reads only `mem_ram[]`,
`c64memrom_basic64_rom[]` and `c64memrom_kernal64_rom[]`; it never calls a
table function and never reads I/O.

A byte is accepted only when two derivations agree:

- The class implied by the 6510 port configuration of a no-cartridge machine:
  `mem_config` must be 0..7 and equal `(~pport.dir | pport.data) & 7`, with
  `export.exrom` and `export.game` both 0. $A000-$BFFF is BASIC ROM when
  `(config & 3) == 3`, else RAM. $E000-$FFFF is KERNAL ROM when
  `config & 2`, else RAM. $D000-$DFFF is RAM only when `(config & 3) == 0`;
  otherwise it is I/O or character ROM and is refused. Everything else is RAM.
  $0000 and $0001 are refused (CPU port).
- The live read table entry and read base pointer for that page equal the
  stock ones copied right after `c64meminit(0)` in `mem_initialize_memory`,
  and are the RAM function with base `mem_ram` (zero-page function for page
  0), or for BASIC the same function in both BASIC configurations with a base
  that is NULL or the raw BASIC array, or for KERNAL a base that is exactly
  the raw KERNAL array. A KERNAL page whose base is the trap-patched copy,
  or NULL, is refused, because those bytes may differ from the raw array.
  This is the place where cartridges, PLUS60K, PLUS256K and 256K RAM, BOARD_MAX
  holes and any later table change are caught. Those three expansion flags
  are also refused directly.

Backing is reported per byte and is separate from the value, so a ROM byte
and a RAM byte with the same value stay distinguishable. Only backing 1
(RAM) with a stop address that the harness has verified (PC equal, class
RAM) is eligible to map to program source later. Backing 2 or 3 never is.

Unverified assumptions (the files were not read): `c64meminit(0)` fills the
read tables for configs 0..7 as the monitor code implies; the BASIC read
function and base are consistent with `c64memrom_basic64_rom`; the KERNAL base
is the raw array in the default configuration. If a KERNAL stop returns -5
in acceptance 20, the base is not the raw array and the refusal is the
intended conservative result. Record which it is.

Normal builds do not contain this code. The query, the stock table copy
(8 x 256 function pointers and 8 x 256 base pointers) and the two exports
exist only with `VICE_NATIVE_PROBE`. `exports.json` is unchanged on purpose;
`link.sh` adds `_sl_probe_code` and `_sl_probe_code_get` in probe mode only.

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
   p&4 (I) set, p&0x82 (N,Z) clear, kind=1, `sl_probe_reg(10)`=1. Calling
   `sl_frame()` now must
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
   `sl_probe_resume()` with no partial frame return -2. `sl_probe_reg(11)` and
   `sl_probe_reg(0xffffffff)` return 0.

Steps 9 to 15 cover r4. Helper used below: `setBreaks(list)` copies `list` as
little-endian 32-bit values into a buffer allocated the same way as the
`sl_prg` bytes, then returns `sl_probe_break_set(ptr, list.length)`.
`setBreaksRaw(ptr, count)` passes both values through unchanged. Use the same
PAL instance, boot, 18-byte program and `sl_prg(..., 2, 49152)` as above, with
the default `VICE_PROBE_MAX_CALLS` unless a step says otherwise. Instruction
boundaries of the program are C000, C001, C003, C006, C008, C00A, C00C, C00D.
C002, C004, C005, C007, C009, C00B, C00E and C00F are operand bytes and are
never boundaries. "run until stop" means `sl_frame()` up to 600 times until
`sl_probe_state()==1`.

9. Batch hits and real guest re-hit. Fresh instance, program loaded,
   `setBreaks([0xC000, 0xC006, 0xC00A, 0xC00D, 0xC002])` returns 0. Run until
   stop, then `sl_probe_resume()` three times. Expected stops, in order, each
   with state 1, kind 1, reg(10)=1: pc = C000, C006, C00A, C00D, in that
   order. The first stop comes from `sl_frame()`, the next three from
   `sl_probe_resume()` returning 1. C002 never stops. Clock deltas between
   stops are 8 (C000 to C006: SEI 2, LDA 2, STA 4), 4 (C006 to C00A) and 4
   (C00A to C00D) when no VIC-II DMA steals cycles, otherwise larger. If a
   resume returns 0 the frame ended first; call `sl_frame()` and continue,
   the next stop is still the next address in this order. Then call
   `sl_probe_resume()` again: it returns 1 (pc C00D, reg(10)=1, clock +3 from
   the previous stop, since `JMP $C00D` re-enters the armed boundary at once).
   If it returns 0 instead, the JMP ended the frame; call `sl_frame()` and
   expect the next stop at C00D, reg(10)=1. No stop is reported at C000,
   C006 or C00A again.
10. Step versus resume at an armed address. Same setup, but arm only
    `[0xC00D]`. Run until stop (pc C00D, reg(10)=1). Record the clock `c`.
    `sl_probe_step()` returns 2, pc C00D, reg(10)=2 (not 1), clock `c+3`.
    `sl_probe_resume()` then returns 1, pc C00D, reg(10)=1, clock `c+6` (the
    JMP at the stopped boundary runs without a re-check, the next boundary is
    armed). Clock deltas assume no DMA steal. If a call returns 0 or 3, the
    JMP ended the frame; repeat from a new stop. Finally call
    `sl_probe_step()` at most 7000 times: one call returns 3 with reg(10)=0,
    state 0, kind 2.
11. Batch bounds and validation. Run all cases in one fresh instance. Arm
    `[0xC00D]` first, and re-arm it after every case that returns 0. After
    the last case run until stop: the first stop must be pc C00D with
    reg(10)=1. A stop at C006 earlier would mean a rejected list was applied,
    since C006 executes before C00D.
    - 32 distinct valid addresses (for example C000 to C01F): returns 0; then
      re-arm `[0xC00D]`.
    - 33 distinct addresses: -1. `count` 0xFFFFFFFF: -1.
    - `setBreaksRaw(0, 1)`: -1. `setBreaksRaw(0, 0)`: 0 and clears the list;
      re-arm `[0xC00D]` afterwards. `setBreaks([])`: 0 and clears the list.
    - `[0x10000]`, `[0xFFFFFFFF]`, `[0xC006, 0x10000]`: -1. `[0]`, `[0xFFFF]`:
      0; re-arm afterwards.
    - `[0xC006, 0xC00A, 0xC006]`, `[0xC006, 0xC006]`, `[0xC006, 0xC00A,
      0xC00D, 0xC006]`: -4.
    - `[0xC006, 0x10000, 0xC006]`: -1 (range is checked before duplicates).
    - 32 addresses with one repeated: -4.
    - A rejected call sets `sl_error()` to text containing `sl_probe_break_set
      rejected`. A successful call does not change `sl_error()`.
    - Before `sl_init` (separate instance): -1.
12. Legacy single call. Arm the batch `[0xC000, 0xC006, 0xC00D]`, then
    `sl_probe_break(1, 0xC006)`: returns 0 and replaces the batch. Run until
    stop: pc C006, reg(10)=1, and no earlier stop at C000. `sl_probe_resume()`
    returns 0 and 20 further `sl_frame()` calls leave `sl_probe_state()` at 0
    (no stop at C00D). In another fresh instance arm the batch
    `[0xC000, 0xC006, 0xC00D]` and call `sl_probe_break(0, 0)`: it returns 0
    and clears every address, so 600 `sl_frame()` calls never stop.
    `sl_probe_break(1, 65536)` and `sl_probe_break(2, 0)` return -1 and leave
    the armed list unchanged (check with a batch armed first). With an r3-style
    harness that only uses `sl_probe_break`, steps 2 to 8 produce the same
    results as before.
13. Stale and mismatched requests. In a fresh instance:
    - Before any stop: `sl_probe_step()` and `sl_probe_resume()` return -2;
      `sl_probe_reg(10)` is 0.
    - Stop at C00D (armed `[0xC00D]`): `sl_frame()` returns 0 and `sl_error()`
      contains `refused`; pc, registers, clock, reg(9) and reg(10) are
      unchanged. A rejected `setBreaks` (for example `[0x10000]`) and a
      successful `setBreaks([0xC00D])` made now leave state 1 and the same pc,
      registers, clock and reg(10)=1. `sl_probe_resume()` then returns 1 with
      clock +3 (the stop was not re-evaluated, the boundary was not re-hit).
    - Disarm with `sl_probe_break(0, 0)`, `sl_probe_resume()` returns 0, then a
      second `sl_probe_resume()` returns -2, as does `sl_probe_step()`.
      reg(10) is 0, state is 0, kind is 2.
    - Step until 3 as in step 4: the next `sl_probe_step()` returns -2.
    - `sl_probe_reg(11)`, `sl_probe_reg(0xffffffff)` return 0 at every point.
14. Pause reasons are not inferred. In a fresh instance arm `[0xC00D]`, run to
    the stop, then `sl_probe_break(0, 0)`. reg(10) stays 1 (nothing re-derived
    from the PC or the now-empty list). Re-arm `[0xC00D]`, `sl_probe_step()`
    returns 2, reg(10)=2 although C00D is armed. `sl_probe_resume()` returns 1,
    reg(10)=1 (or 0 if the JMP ended the frame, then reg(10)=0).
15. Bound versus an armed address. Build with `VICE_PROBE_MAX_CALLS=7`. Booting
    with this build takes many more calls (every `sl_frame()` stops after 7
    iterations): after each stop with state 1 and no breakpoint of interest
    call `sl_probe_resume()`, up to 400000 calls in total for the boot, the
    program load and the `sl_prg` command. Do this in two fresh instances.
    - Instance A: arm `[0xC000, 0xC00D]`. Resume until the stop with pc C000
      and reg(10)=1. Then `sl_probe_resume()`: the iteration count is exactly
      7 (C000, C001, C003, C006, C008, C00A, C00C), the forced boundary is
      C00D, and the call returns 1 with reg(10)=1 (the armed address wins),
      pc C00D, clock +16 when no DMA steals cycles. It does not return 4.
    - Instance B: arm `[0xC000]` only. At the same point `sl_probe_resume()`
      returns 4, pc C00D, reg(10)=4, clock +16. While stopped, arm
      `[0xC00D]`: returns 0, reg(0) and reg(10) are still C00D and 4. The next
      `sl_probe_resume()` returns 1 with pc C00D, reg(10)=1, clock +3, because
      it runs the JMP without a re-check and re-hits the armed boundary after
      one iteration of its new budget.
    Stops at other PCs during the boot have reg(10)=4 when nothing is armed
    there; a stop with reg(10)=0 while `sl_probe_state()==1` is a bug.

Steps 16 to 24 cover r5. Use a PAL instance with the bundled Open ROMs (not
Commodore ROMs), boot as above, default `VICE_PROBE_MAX_CALLS`. `rom[0..2]` is
whatever the bundled BASIC ROM holds at $A000..$A002; the test must not
hard-code it. Helper `code(addr, n)` calls `sl_probe_code` and returns
`[status, count, config, bytes[0..2], class[0..2]]` from `sl_probe_code_get`.
Plant RAM under ROM with `sl_poke` before the stop (it is refused while
partial). Keep the three program bytes for the "differing code" below:
`plant = [0x4C, 0x00, 0xA0]` (`JMP $A000`, a self-loop that is safe if RAM is
ever executed). If any `plant[i]` equals `rom[i]` (read `rom` from step 16
first), use `plant[i] = rom[i] ^ 0xFF` instead, so all three differ.

16. Default view, stop at $A000 over BASIC ROM. Fresh instance, plant at
    $A000, load a program at $C000 with `sl_prg(..., 2, 49152)`:
    `78 4C 00 A0` (`SEI`, `JMP $A000`). Arm `[0xA000]`, run until stop.
    Expect pc A000, reg(10)=1, kind 1. `code(0xA000, 3)` returns status 0,
    count 3, config 7, bytes equal `rom[0..2]`, classes `[2,2,2]`.
    `sl_peek(0xA000..0xA002)` equals `plant` and differs from `rom` in every
    position: the raw RAM view and the CPU view are different, and the query
    reports the CPU view with BASIC ROM backing. The query did not change
    pc, registers, clock, reg(9) or reg(10), and `sl_probe_state()` is still 1.
17. RAM view of the same address. Second fresh instance, same plant, program
    `78 A9 35 85 01 4C 00 A0` (`SEI`, `LDA #$35`, `STA $01`, `JMP $A000`).
    Arm `[0xA000]`, run until stop at A000. `code(0xA000, 3)` returns status
    0, config 5, bytes equal `plant`, classes `[1,1,1]`. Compare with step 16:
    `sl_peek(0xA000..0xA002)` is identical in both instances (raw RAM same),
    while the bytes and classes from `code` differ (two CPU views differ).
    Only this result, class RAM at the verified stop address, may later map to
    source.
18. Coincidental equality. Repeat step 16 with `plant[0] = rom[0]` and the
    other two differing. `code(0xA000, 3)` still returns classes `[2,2,2]`
    (BASIC), while `sl_peek(0xA000) == code byte 0`. Repeat step 17 with the
    same plant: classes `[1,1,1]`. A harness that compares only values cannot
    tell these apart; the class can.
19. Argument and state checks, in one instance stopped at A000 as in step 16.
    `code(0xA000, 0)` and `code(0xA000, 4)` return -1; `code(0x10000, 1)`
    returns -1; `code(0xA001, 1)` and `code(0x9FFF, 2)` return -3 (not the
    stopped PC); after any failure `sl_probe_code_get(0..7)` are all 0.
    Before the first stop and after `sl_probe_break(0, 0)` plus
    `sl_probe_resume()` returned 0, `code(pc, 1)` returns -2. After a
    `sl_probe_step()` that returned 2, the result of an earlier success reads
    0, and a new `code(reg(0), 1)` succeeds again. `sl_probe_code_get(8)` and
    `sl_probe_code_get(0xffffffff)` return 0.
20. KERNAL and rollover. Program `78 4C FF FF` at $C000, arm `[0xFFFF]`, run
    until stop (default view). `code(0xFFFF, 2)` returns -4 and
    `sl_probe_code_get(0..7)` are 0. `code(0xFFFF, 1)` returns either 0
    with class `[3]` and bytes equal to the KERNAL ROM byte, or -5 if the live
    KERNAL base is not the raw array. Record which. Do the same with
    `78 4C 00 E0` and `code(0xE000, 3)`; the same two outcomes apply, with
    the same result as the $FFFF case.
21. Cross-page and boundary. Program `78 4C FF 9F`, plant any byte at $9FFF,
    arm `[0x9FFF]`, run until stop (default view). `code(0x9FFF, 2)` returns
    0 with classes `[1,2]`, byte 0 equal to `sl_peek(0x9FFF)`, byte 1 equal to
    `rom[0]`. With the step 17 style program that sets `$01` to `$35` first,
    the classes are `[1,1]`.
22. Unproven regions are refused, not read. With the default view, stop at
    $D000 (program `78 4C 00 D0`, arm `[0xD000]`): `code(0xD000, 1)` returns
    -5 and all `sl_probe_code_get` values are 0. With `$01` set to `$35`
    first, stop at $D000: -5 (I/O). With `$01` set to `$34`, stop at $D000:
    `code(0xD000, 1)` returns 0, class `[1]`, config 4. Stop at $0002
    (`78 4C 02 00`, arm `[2]`): config 7 returns 0 with class `[1]`; a stop
    at $0000 or $0001 would return -5 (the harness can only reach those with a
    custom program).
23. No side effects. Record `sl_probe_reg(0..10)`, the 64 KiB `sl_peek`
    contents, `sl_pixels` hash and `sl_audio_count()` at a stop. Call
    `code(pc, n)` 1000 times with n in 1..3, and the failing forms of steps 19
    and 22. Nothing recorded changes. Then run the equivalence of acceptance
    5 once with the query called at every stop in instance A; A, B and C
    still match in registers, clock, RAM and pixels.
24. Normal build. The normal `vice.mjs` and wasm contain no `sl_probe_code`,
    `sl_probe_code_get` or `c64_probe_code_peek` string, `exports.json` is
    byte-identical to before r5, and a normal archive built without
    `VICE_NATIVE_PROBE` has the same `c64memsc.o` content as before r5
    (compare the object, not only the link).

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
