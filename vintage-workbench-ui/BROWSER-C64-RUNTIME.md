# Browser-local C64 runtime

> Current native-program, local-firmware and machine-state workflow: [C64-MACHINE-WORKFLOW.md](C64-MACHINE-WORKFLOW.md). The original restricted PRG lane below describes the earlier checkpoint, not the current native-import limit. The compiler remains strict.

## What is real

The fourth room target runs original homebrew PRG files in **floooh/chips**, an
upstream PAL C64 emulator compiled into a freestanding WebAssembly module (current size/hash in vendor/chips/provenance.json).
The emulated 6510 executes every machine instruction. The VIC-II generates the
screen and hardware sprite pixels; both CIA chips handle memory-mapped input,
timers and bank selection. SID produces real 44.1 kHz PCM. Sound is opt-in and muted at every start;
queued audio is cleared on mute/pause and the context is closed on teardown. The screen is not a canvas reimplementation of the sample game.

The compiler is genuine browser-local ca65/ld65 WASM. It generates a native PRG
and fixed BASIC SYS2061 startup object. See `BROWSER-C64-COMPILER.md` for the
compiler source/diagnostics contract. No emulator server or native execution is
used. Existing DOS, Game Boy and NES adapters are unchanged by this runtime.

## Firmware and licensing

No proprietary Commodore firmware is included or downloaded. The browser loads
three **MEGA65/Open ROMs replacement** files from the same origin:

| File | Bytes | Function |
| --- | ---: | --- |
| `basic_generic.rom` | 8192 | Replacement BASIC, $A000–$BFFF |
| `kernal_generic.rom` | 8192 | Replacement KERNAL, $E000–$FFFF |
| `chargen_openroms.rom` | 4096 | Open ROMs character font |

BASIC and KERNAL are the matching generic `DEV.210823.FC.1` release at upstream
commit `5192c683a098204e835b8c5529ecd24c808eba92`. These binaries still match newer
master, but the shipped corresponding source is from the **actual release**,
not a later source snapshot. The LGPL-3.0-or-later notices, full GPL/LGPL texts,
and full corresponding source archive accompany the ROM files. The font's
8×4096 PNG source reproduces the character ROM byte-for-byte; no original
Commodore character ROM or separately supplied game is used.

Read `src/vendor/open-roms/PROVENANCE.md` and `provenance.json` for exact source,
license and per-file hashes. The emulator headers are unchanged, zlib-licensed
upstream files at `9e88298ce56319953ac7a43213a1120359f7a3a6`, with notices and
hashes in `src/vendor/chips/`. The binding is original host glue in
`native/c64/c64-wasm.c`. No system ROM is linked into the WASM. Separate files
permit firmware replacement and debugging; there is no sealed firmware or
anti-modification signature. This is a provenance/license audit, not legal advice.

## Actual boot and loading

1. Instantiate the WASM module inside a disposable module Worker. It has **zero
   host imports** and fixed 4 MiB memory, so no WASI shim or runtime package is needed.
2. Supply the three correctly sized replacement ROMs. Boot through the actual
   reset vector for two emulated seconds and verify the real screen reached `READY.`.
3. Quickload native PRG bytes through the upstream loader and update BASIC pointers.
4. Put `RUN` followed by Return in the documented C64 keyboard buffer. The real
   replacement firmware reads it, interprets the validated decimal BASIC SYS line
   and transfers control to its native entry point (compiler output uses $080D). The adapter **does not force the CPU program counter**.
5. Step bounded hardware frames, then copy actual upstream VIC palette pixels to
   a 392×272 RGBA Canvas2D surface, including the standard visible border.

One frame is exactly 63×312 machine cycles. PAL timing is
985248 / 19656 = **50.124542 Hz**; UI labels round this to 50 Hz. The full internal
VIC framebuffer stride is 504; output uses the upstream 392×272 visible area.

## Supported PRG lane

This is deliberately narrower than general C64 software compatibility:

- Native two-byte little-endian load address must be **$0801**.
- Exactly one linked, tokenized BASIC `SYS` line, with a decimal entry address,
  optional surrounding spaces, a valid line number (0–63999), and a correct
  end-of-program marker. Additional BASIC commands/expressions are rejected.
- The SYS address must lie after the marker and inside the supplied payload.
  Load address remains **$0801**; the payload ends no later than exclusive **$A000**.
  Files contain **15–38913 bytes**. Programs at $0900, $1234 and $9FF0 are tested
  through the real replacement RUN/SYS path. This is not unrestricted loading.
- Compiler output retains the exact original `10 SYS2061` prefix and code starts
  at **$080D**. Its stricter output validation is separate from native imports.
- Programs must initialize their hardware and BSS. The sample owns the machine,
  disables interrupts, uses RAM under ROM, and does not call firmware routines.
- General BASIC programs, disk/tape images, cartridges, 1541 drives, NTSC,
  loading chains and save states remain unsupported. A valid SYS header does
  not guarantee the program's firmware calls or hardware expectations will work.
- Open ROMs is an **incomplete replacement**. Upstream STATUS.md explicitly lists
  missing BASIC commands, numeric expressions/variables and other facilities.
  The emulator also documents known VIC timing failures and unimplemented CIA
  TOD/serial behavior. No full BASIC, VICE-equivalence or physical-hardware claim.

## API and controls

`src/emulators/browser-c64.js` exports `createBrowserC64Adapter`:

- Options: `onFrame(canvas)`, `onStatus(status)`, `onOutput(text)`.
- `await start({program: Uint8Array, filename: 'PROGRAM.PRG', inputMode: 'joystick', joystickPort: 2})` copies caller bytes.
- Omit `program` to boot the incomplete replacement firmware. No source is replaced.
- `setInputMode('joystick' | 'keyboard')` and `setJoystickPort(1 | 2)` release held inputs.
- `await setMuted(false)` enables genuine SID audio after an explicit user gesture.
- `pause(true/false)`, `key(physicalCode, boolean)`, `releaseKeys()`.
- `await stop()` and `await dispose()` terminate owned worker resources.
- `status` returns a snapshot with state, rendered frame count and dimensions.

In default joystick mode, arrow keys are joystick port 2: Up/Down/Left/Right map to active-low CIA1 $DC00
bits 0/1/2/3. Space is fire, bit 4. These keys do **not** also type into the
keyboard. Port 1 can be selected explicitly. Keyboard mode routes Space and
arrows to the real matrix instead. Physical keyboard aliases always retain their
keyboard meaning. A–Z, digits, Enter, Backspace/Delete, Home, Escape (RUN/STOP), physical
Shift/Control, left Alt (C=), Insert, punctuation and F1–F8 map to keyboard matrix
contacts. This is a physical-key mapping, not arbitrary host-language text input.
The exact supported list is `C64_KEYBOARD_KEYS` in `c64-format.mjs`.

The room handles focus/blur/visibility policy. The adapter itself deduplicates
keys, releases them on pause, rejects input while paused, and clears all owned
input on stop. Real keyboard/CIA matrix scans, not host-side screen edits, expose
input to the emulated program.

## Lifecycle and isolation

All CPU work is in one disposable Worker, never on the UI thread. At most one
batch (one to three frames) is in flight. High-refresh displays do not accelerate
the machine, and resume discards accumulated wall-clock backlog. A ten-second
startup watchdog and two-second frame watchdog terminate stalled workers. Normal
6502 infinite loops/KIL still permit bounded hardware stepping and Stop.

Generation tokens reject stale events after restart/stop. Pending start calls
settle on cancellation. Canvas/Worker failures, bad response types and frame lengths,
consumer callback errors and repeated stop/dispose have focused lifecycle tests.
The adapter exposes no CPU memory writes, disk, remote execution or persistent
machine storage. Native Export retains original imported/compiled bytes. Firmware
boot preserves source, source dirty state and the previous native export.

SID samples come from unchanged upstream m6581 behavior, not a host tune. At most
3072 samples arrive in a three-frame response. The local playback sink validates
finite normalized samples, drops excessive queued backlog, and uses a 20 Hz
high-pass filter. Its AudioContext is created only by Unmute. Late resume promises
cannot revive audio after mute, stop or restart. Analog SID fidelity, filter quirks
and actual browser audio-device output remain unqualified. Worker termination releases that instance's WASM memory and inputs.

## Reproducible core build

This revision uses the already installed official **Emscripten SDK 4.0.10**
LLVM clang directly, with no Emscripten JS, libc or compiler-runtime linkage.
The compiler reports clang 21.0.0git, LLVM revision
`8f7e57485ee73205e108d74abb5565d5c63beaca`. Exact executable and SDK hashes are in
the provenance record. No toolchain download was needed for this change.

From this UI directory:

    C64_CLANG=/path/to/emsdk/upstream/bin/clang sh native/c64/build.sh

`C64_SYSROOT` may select the SDK headers explicitly. `WASI_SDK_PATH` remains an
alternative build input, but this revision's output was verified with the stated
SDK only. The build uses `--target=wasm32-unknown-unknown`, `-O2 -fno-builtin -nostdlib`,
exports memory, fixes initial/maximum memory at 4 MiB, and strips metadata.
Two consecutive builds were byte-identical. Output SHA256:

`9a4cfcb6dcb377001eb235cd4d5750d6336f210276ec76cf3a0c365768c9363a`

Exact wrapper/build-script hashes, flags, source commit and import verification are
recorded in `src/vendor/chips/provenance.json` and
`artifacts/browser-c64/build-receipt.json`. No firmware rebuild is claimed: those
are the unchanged upstream release binaries, separately hashed and sourced.

## Verification and evidence

Run:

    node --test tests/test_browser_c64.mjs tests/test_c64_e2e.mjs tests/test_c64_capabilities.mjs tests/test_c64_audio.mjs tests/test_browser_c64_compiler.mjs
    C64_WRITE_EVIDENCE=1 node --test tests/test_c64_e2e.mjs
    python native/c64/verify-firmware.py

The Python provenance check uses Pillow only for reading the upstream font PNG.
Tests run the **same production Worker, WASM and ROM bytes** in Node, with a local
file-fetch bridge and a pixel-capturing Canvas test double. They prove:

- Genuine firmware reset/READY, firmware-only boot and PRG quickload/RUN/SYS.
- Non-2061 native entry execution, both CIA joystick ports and keyboard-mode switching.
- Genuine deterministic SID PCM, zero master-volume silence, 44.1 kHz pacing,
  worker transfer, mute/unmute races and audio resource cleanup.
- Firefly Field's real VIC sprite: twelve Right frames change 270 pixels.
- Fire input changes 61,712 background pixels through the actual VIC register.
- Idle control remains unchanged; held fire toggles once; pause releases joystick.
- Native export/reimport is byte-identical and cold-boots to the same frame.
- Edited source START_X 160→192 recompiles and changes 286 real output pixels.
- A separate machine-code probe reads all five joystick bits, the A keyboard
  matrix contact, and a running CIA timer via real memory-mapped CPU instructions.
- Cancellation, restart, malformed firmware, bounded CPU KIL, stalled-worker
  watchdog termination, and all focused adapter resource/lifecycle checks.
- Every vendored file matches its manifest; WASM has no host imports; the release
  archive's ROM/license bytes and character-font source match shipped files.

`artifacts/browser-c64/initial.png`, `moved.png`, `palette.png` and `edited.png` are
lossless **emulator framebuffer captures**, not browser screenshots. Exact hashes,
changed pixel bounds and evidence limitations are in `runtime-e2e.json`.

See `C64-CAPABILITIES.md` for this revision and evidence.

**Browser integration remains unverified in this execution environment.** The
existing native Chromium socket-permission launch error and cloud-browser inability
to reach executor loopback are not bypassed. No browser, actual Canvas display,
WebGL room texture, physical C64 or full BASIC compatibility is claimed by Node
results. See the manual room checklist for the outstanding end-to-end browser pass.
