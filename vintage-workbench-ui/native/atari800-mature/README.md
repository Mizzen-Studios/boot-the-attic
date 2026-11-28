# Mature Atari800 browser core

This adapter builds the **unmodified Atari800 7.2.1** `libatari800` library into an explicitly stepped WebAssembly module. CPU, ANTIC, GTIA, POKEY, PIA, memory mapping, firmware boot and SIO/XEX loading are upstream implementations, not replacements in JavaScript.

- Upstream release: `ATARI800_7_2_1`, commit `63a381884175e3cbfc745ff00dfb3d70d928eb50`.
- Original source archive: `atari800-7.2.1-src.tgz`, SHA-256 `b05b7b0932a19754eef42839aa0f04aa8a5ec1e55f51054ef3f802d83c7362f7`.
- Bundled source subset (same file name): SHA-256 `318ae6ace4c4747ed8a2c82dd821b51bf4aa67647acfb0b5cb8f9b01d7cc3210`. It omits exactly `util/colors.xex` and `util/colormix.xex`; the other 564 entries, including both utilities' ASX sources, firmware sources and notices, match the original. Both archives were built independently offline into byte-identical shipped WASM and `.mjs` files (normal and debugger).
- Toolchain: Emscripten **4.0.10**, commit `b7dc6e5747465580df5984e723b9d1f10d8e804b`, emsdk release `8103ffedfb0c42d231c6af6859a5a1a832260b43`.
- Target: Atari 400/800, 48 KiB, NTSC, 384×240 indexed/RGBA video, mono signed 16-bit POKEY PCM.
- Firmware: upstream's redistributable **Altirra OS and Altirra BASIC**, selected explicitly, never `AUTO`. These are replacement firmware, not original Atari ROMs.
- Host download/network/serial interfaces are compiled out. No proprietary ROM acquisition, remote filesystem mount, or host filesystem bridge is exposed.
- No saved-state support is advertised. No browser, WebGL or SDL dependency is required.

## Rebuild

Requires Bash, Python 3.12+, curl, GNU make, and the pinned Emscripten SDK. Native differential testing also requires a C compiler and zlib development library. The generated configure script is already in the release; autoconf is unnecessary.

```sh
./install-toolchain.sh /path/with/at-least-2GB-free/toolchain
EMSDK=/path/with/at-least-2GB-free/toolchain/emsdk-4.0.10 \
  A8_SOURCE_ARCHIVE=/path/to/bundled/atari800-7.2.1-src.tgz \
  A8_BUILD_ROOT=/path/to/build-cache ./build.sh wasm
A8_SOURCE_ARCHIVE=/path/to/bundled/atari800-7.2.1-src.tgz \
  A8_BUILD_ROOT=/path/to/build-cache ./build.sh native
node differential-test.mjs /path/to/extracted/upstream/test/acid800.atr
node acid800-test.mjs /path/to/extracted/upstream/test/acid800.atr
node disk-test.mjs
```

If `A8_SOURCE_ARCHIVE` is set, it must name an existing file whose SHA-256 is exactly the original or the bundled-subset digest above (optionally `A8_SOURCE_SHA256` must equal it); a missing path or any other digest fails, and nothing is downloaded. If it is omitted, the script downloads only the official source release and requires the original digest. Extraction and build directories are keyed by the actual archive digest, so the two archives never share a cache. `build.sh wasm` also writes `build/build-source-input.json`, which records the original upstream URL and digest separately from the archive actually used. Existing `reports/` provenance files are historical and unchanged; their `build.sh` hash describes the earlier script. `A8_OUT` defaults to `./build`. `A8_BUILD_ROOT` defaults to `./.build-cache`. Keep the cache on a filesystem with room for the compiler and build, not a small temporary RAM disk. The complete flags and exports are in `build.sh` and `exports.json`. `build.sh wasm` automatically runs the original integration and disk suites and writes hashes/configuration in `build/build-provenance.json`.

The source is not patched. The release defines `ULONG` twice with equivalent 32-bit types and enables `-Werror`; the script overrides `CFLAGS` with `-O2 -Wno-error` to build that unmodified API. Independent clean builds in separate source/object/output directories produced byte-identical `.mjs` and `.wasm` files. For the current disk-capable runtime, see `reports/disks/reproducibility.json`.
The top-level `reports/` files remain historical mature-core evidence; current disk
verification, hashes and failure-injection results are under `reports/disks/`.

## API contract

Import the default factory from `atari800.mjs`, await a fresh module, then call its underscored C exports. The module does not start a timer or a frame loop. For Node, `wasmBinary` may be supplied to avoid file loading; for browsers, locate the adjacent `atari800.wasm` using the normal Emscripten `locateFile` option when necessary.

| Export | Contract |
| --- | --- |
| `_a8_init(sampleRate)` | Start a new 400/800 with Altirra BASIC. Rate 8192–65535 Hz. Exactly once per module instance. |
| `_a8_frame()` | Execute one **real** upstream frame. Zero success; nonzero failure. |
| `_a8_rgba()` | Pointer to 384×240×4 RGBA bytes, alpha 255. |
| `_a8_screen()` / `_a8_palette()` | 384×240 palette indices / 256×4 RGBA palette bytes. |
| `_a8_audio()` / `_a8_audio_samples()` | Pointer to current frame's signed 16-bit mono PCM / number of valid samples, varying with fractional frame cadence. |
| `_a8_sample_rate()` / `_a8_fps()` | Actual output rate / approximately 59.92274475 frames per second. |
| `_a8_key(ascii, shift, control)` | ASCII 1–127 through upstream keyboard translation; ASCII 0 releases only the keyboard. State persists until changed. |
| `_a8_special(rawCode)` | Atari matrix code including shift/control bits. Up 0x8e, down 0x8f, left 0x86, right 0x87. `-5` BREAK, `-1` releases keyboard. Raw 0 is L. Host UI/exit commands are not allowed. |
| `_a8_console(mask)` | Pressed bits: 1 START, 2 SELECT, 4 OPTION. Zero releases console keys. |
| `_a8_joystick(port, bits)` | Ports 0–3; pressed bits: 1 up, 2 down, 4 left, 8 right, 16 trigger. |
| `_a8_release()` | Release all keyboard, joystick, trigger and console state. |
| `_a8_reset(cold)` | Zero warm reset, nonzero cold reset. Hardware reset, not a hidden program reload. |
| `_a8_load_xex(pointer, length)` | Validate at most 2 MiB, disable BASIC, and invoke the real upstream boot loader. Allows multiple/overlapping segments, INIT/RUN vectors, and omitted RUN vectors as upstream does. Returns before loading completes. |
| `_a8_loading()` | Whether the real XEX loader still has a pending stream/boot operation. Advance real frames until false, with a host timeout. |
| `_a8_load_atr(pointer, length)` | Backward-compatible diagnostic alias for `a8_mount_atr(pointer, length, 0, 1, 0)`. |
| `_a8_mount_atr(pointer, length, writable, boot, basicEnabled)` | Copy a validated ATR to private MEMFS and mount D1. Flags must be 0/1. Default host workflow is read-only (`writable=0`); `1` means an explicitly chosen working copy, never the original File. `boot=1` cold-boots with requested BASIC setting, `boot=0` leaves machine/BASIC/program state alone. ATR header write protection is respected in both modes. |
| `_a8_disk_size()` | Exact current ATR byte size; `0` if empty, **negative** bridge error on failure. Flushes the upstream mounted stream first. |
| `_a8_disk_copy(pointer, capacity)` | Copy the entire current ATR, including header, into caller-owned memory. Returns exact positive byte count, `0` if empty, **negative** bridge error on failure. Insufficient/null/out-of-heap destination is `-101`, never a partial successful export. |
| `_a8_disk_writable()` | Actual upstream D1 mode: `1` writable, `0` read-only/empty, negative error if not running. A header-protected ATR requested writable still reports `0`. |
| `_a8_eject_disk()` | Flush and eject D1 without resetting the CPU. Idempotent while running. Host must capture/save or explicitly discard changes first. |
| `_a8_ram()` | Debug/test pointer to 64 KiB backing memory. Hardware reads must be executed by the emulated CPU; this is not an I/O read API. |
| `_a8_pc()` / `_a8_frame_number()` | Current real CPU PC / upstream frame counter, including startup frames. |
| `_a8_last_error()` | Last bridge/upstream failure code. |
| `_a8_shutdown()` | Idempotent termination. Create a **new module instance** for a new machine. |
| `_malloc(size)` / `_free(pointer)` | Allocate/free transfer bytes for XEX/ATR uploads. |

All mutating functions returning an integer use **0 for success**, except the explicitly documented disk byte-count query/copy APIs. Codes 100–104 mean not ready, bad argument, initialization failed, file I/O failed, and invalid XEX. Code 105 means an exceptional disk-replacement rollback failure: the previous disk is no longer mounted, but its bytes remain available through disk size/copy for recovery. Disk queries/copy return negative error codes and set `a8_last_error()` to the positive code. Upstream CPU failures retain their codes. A zero display-list address is legitimate during boot or blank display, so the upstream library's display-list warning is not treated as a fatal CPU error.

Pointer views are module-owned and valid only while running. Copy frame/audio data before the next frame. Recreate typed-array views after any allocation or memory growth. Use `HEAPU8` and `HEAP16` from the current module, never a retained old heap buffer. No automatic boot frames or simulated placeholder frames are hidden by the C API. BEACON's loader completed after 23 real frames in tests; a host may execute those before declaring readiness while separately reporting startup timing.

## Disk workflow and safety

Only complete ATR images with 128- or 256-byte sectors, 3–65,535 sectors, and a total file size of 400 bytes through 16 MiB are accepted. Magic must be `96 02`; the little-endian paragraph count in header bytes 2,3,6,7 must exactly match `(length - 16) / 16`. Single density payload must divide by 128. Double density supports either three 128-byte boot sectors followed by full 256-byte sectors, or full 256-byte boot sectors; the latter uses upstream's physical/SIO2PC detection. Header bytes 8–14 are preserved uninterpreted metadata. Any nonzero byte 15 makes the image read-only. Compressed, ATX, XFD, mixed/truncated, and overlarge inputs are not accepted by this bridge.

No caller-supplied filename or host path API exists. The adapter copies uploads into one of two fixed private MEMFS paths. It validates before touching D1, writes the candidate to the inactive path, and preflights it on unexposed D8 before replacing D1. Failure leaves CPU state alone; a failed final mount restores the previous D1. The rare case where restoration also fails returns 105 and retains the previous bytes for export. Neither invalid media nor a failed flush silently discards the old disk. The original input buffer is never modified; the application must keep its source File separate from its working copy.

Snapshot is a **disk image export, not a machine saved state**. It calls `fflush(NULL)`, which flushes the upstream private mounted `FILE` without patching Atari800, then opens that same MEMFS path through a separate read stream and reads exactly its newly measured bounded length. It does not unmount, reset, step frames, change the mounted stream's position, or read a stale upload buffer. Upstream formatting can replace/resize the file without an activity callback, so a host must compare exact snapshots against its clean baseline before Stop, disk replacement, eject, or switching cores. A write-activity hint alone cannot establish cleanliness. Warm/cold reset preserves the mounted working copy.

Call size, allocate, then copy synchronously with no frame calls between them. A size/copy failure must keep the machine and working bytes available for retry, rather than authorizing discard. Recreate heap views after `_malloc` as usual. Snapshot errors are explicit; the original emulator core's SIO acknowledgement is not a guarantee against every possible host filesystem failure.

`disk-fixtures.mjs` reproducibly generates original standalone boot ATRs and a mailbox-driven XEX. `makeDiskProbeAtr()` boots three sectors at `$0700`, writes a CIO title to E:, generates a sector 4 pattern with real 6502 instructions, calls real SIOV to write/read it, and optionally formats enhanced density. It uses no DOS, original ROM, commercial game, or direct host SIO test hook. Expected write bytes are byte index XOR `0x5a`; the sector 4 file offset is 400 for the 128-byte-sector fixture. `DISK_PROBE` exports status/ready/buffer addresses for diagnostics. `disk-transaction-probe.c` injects native-only stdio failures to prove stage/preflight/final-mount rollback and flush safety; these hooks are not in the production runtime.

## Verification and limits

The integration suite verifies replacement BASIC boot and keyboard input, real PIA/GTIA/POKEY input registers, INIT then RUN loader behavior, palette-to-RGBA conversion, POKEY tone generation/fractional sample counts, warm/cold resets, malformed media, shutdown, and the existing original BEACON program's movement/fire colors.

Native-vs-WASM differential tests use a fixed **test-only host power-on clock** because upstream seeds its POKEY RANDOM phase from `time(NULL)`. They compare every RAM byte, frame byte, PC, frame/sample count and audio. Upstream MZPOKEY adds ±0.25-LSB random dither through libc `rand()`, so the native/WASM audio check allows two signed16 quantization steps. The observed maximum was one; this is reported, not hidden.

The MIT **Acid800** suite completes in 1,225 real frames with **24 passed, 32 failed, 2 skipped** on this selected model. These are known compatibility limitations, not an all-pass result. Upstream's checked-in `make check` reference is **25/31/2** for a different XL/PAL configuration. XL MMU banking cannot pass on an Atari 800. Do not infer that it is the sole per-test difference. The captured per-test verdicts are a scrolling-screen scrape; closing suite totals are authoritative. Both the report and raw snapshots are retained.

This is a mature emulator integration, not a claim of perfect Atari hardware compatibility. No commercial game corpus, original Atari OS/BASIC, browser audio-device behavior, or physical controller has been tested here. No machine snapshots or original-ROM compatibility claim is enabled. Writable disk copies and exact exports are enabled with the limits above. New disk evidence is under `reports/disks`; earlier milestone reports are retained unchanged and refer to their earlier runtime hashes.

## Licensing

The adapter and test/build code are `GPL-2.0-or-later`, compatible with Atari800. Keep the exact source archive, build adapter and relevant notices with redistributed runtime binaries. The upstream archive includes the replacement firmware's source and notices. The containing application's vendor directory maintains the distribution inventory. Emscripten's generated JS, libc and compiler runtime retain their own permissive notices. See the pinned Emscripten source's `LICENSE`, `AUTHORS`, `system/lib/libc/musl/COPYRIGHT`, `system/lib/compiler-rt/LICENSE.TXT`, and applicable additional runtime notices.
