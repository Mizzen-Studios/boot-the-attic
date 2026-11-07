# C64 native programs, firmware and recoverable machine states

This checkpoint expands the PAL chips integration from a restricted sample player
into a broader native-program workflow. It **does not complete C64 emulation**.
A true drive-capable core remains necessary for disk loaders, cartridge hardware,
NTSC and broad compatibility. No deployment, paid service or proprietary firmware
acquisition was performed.

## Implemented and tested

- **Native PRG loading is separate from source compilation.** Imports accept a
  two-byte load address plus 1–65,536 payload bytes. The address and length may
  not wrap beyond $FFFF. Data is loaded into RAM, including RAM behind ROM/I/O;
  this avoids the upstream quickloader's 16-bit end-address wrap. Compiler output
  retains its exact SYS2061 stub and lower-memory restrictions.
- **Explicit launch control.** Auto still runs the existing validated single-SYS
  programs. Other imports load without execution. Select BASIC RUN for $0801
  programs, or a decimal SYS address. RUN/SYS are consumed by the selected real
  firmware, never simulated by forcing the CPU PC. Firmware compatibility still
  determines whether BASIC statements or firmware calls work.
- **Local firmware.** Select an 8192-byte BASIC ROM, an 8192-byte KERNAL ROM and a
  4096-byte character ROM only when entitled to use them. They replace bundled
  incomplete Open ROMs for this tab, without upload or project persistence.
  Forgetting returns future sessions to Open ROMs. Firmware inputs accept only
  those three ROM keys, never an emulator-WASM override.
- **Hardware reset.** A confirmed reset uses the upstream reset path and releases
  held inputs. It leaves source and the original native export unchanged.
- **Machine-state downloads and restoration.** Pause and download a `.slc64` file.
  It preserves CPU, RAM, VIC, CIA and SID continuation separately from source and
  the original native file. Restoration starts paused and muted, with a real
  non-advancing framebuffer preview and the saved keyboard mode/joystick port.
  Held input is released. There is no automatic browser save or upload.
- **Loss-resistant restore.** Validate checksum, exact WASM hash, exact firmware
  hash, snapshot schema/length and native bounds inside a separate paused Worker.
  Only a fully restored candidate replaces the old runtime. Failed firmware/core
  checks or malformed states leave the old runtime and source untouched. Late
  candidates cannot replace a session selected while their load was pending.

## State format and trust boundary

The 128-byte header contains `SLC64ST1`, upstream snapshot version, payload size,
SHA-256 hashes of the exact WASM and concatenated BASIC/KERNAL/character ROMs,
a checksum over header (with checksum field zeroed) plus payload, a 32-bit frame
counter, input mode and joystick port. Reserved bytes must be zero. The file is
bounded to 1 MiB; this pinned build's file is 801,344 bytes.

The payload uses the pinned wasm32 `c64_t` layout. Dedicated BASIC/KERNAL/character
ROM arrays are zeroed on export and reconstructed from matching selected firmware
on import. **RAM still contains program data, potentially including ROM bytes a
program copied there.** This is not a filter that can prove arbitrary RAM contains
no copyrighted data. State exports are private user downloads, not repository
fixtures. The machine state excludes source documents.

Native restoration does not trust serialized callbacks, memory maps, debugger
hooks, peripheral state or input bindings. It reconstructs them from the running
core, validates indexing/clock/display invariants and rejects nonfinite SID state
or pending audio. Checksums detect corruption, not authenticity. The Worker has
fixed 4 MiB WASM memory, zero host imports and bounded frame/capture watchdogs.
No finite set of malformed-state probes certifies the entire emulator against all
crafted inputs; core/build mismatches fail explicitly rather than migrating raw
struct layouts.

## Verification

See `artifacts/c64-machine-workflow/` for commands, results and build receipt.
Tests execute real compiled chips WASM with the bundled replacement firmware,
including $C000 SYS entry, $FFFF final-byte load, nonzero SID continuation and
exact CPU/RAM/framebuffer/audio state round-trip. DOM doubles exercise source/native
separation, candidate restoration, failure preservation, cancellation and late reads.
They are not actual browser, speaker, WebGL, mobile or physical-hardware acceptance.

The wrapper is rebuilt with the previously installed official Emscripten SDK
4.0.10 clang toolchain; two builds must match. No upstream header, bundled firmware,
firmware source archive or licence is changed. Same-origin source/build copies and
per-file provenance are refreshed alongside the WASM.

## Still not implemented or qualified

- D64/G64 disk mounting and true 1541 drives, disk writes, multi-load chains,
  TAP/T64 tape loading and CRT cartridge hardware. In this pinned chips source,
  `c1541_insert_disc` and `c1541_remove_disc` are explicit FIXME no-ops.
- NTSC selection, complete CIA TOD/serial, cycle-exact VIC behavior, full SID analog
  fidelity, browser gamepads and physical SHIFT LOCK.
- Complete replacement BASIC or general commercial-game compatibility. Original
  user-local Commodore firmware has not been acquired or exercised in these tests.
- A broad lawful software corpus, real browser/audio/mobile/device acceptance,
  long-duration testing and backwards-compatible state migrations.

A possible mature-core route is a pinned VICE x64sc source build with ROM embedding
disabled and a lawful user-local firmware workflow. Stock embedded-ROM browser
cores are not an acceptable shortcut. That adoption and its licensing/source/build
qualification are separate, unfinished work, not part of this implementation.
