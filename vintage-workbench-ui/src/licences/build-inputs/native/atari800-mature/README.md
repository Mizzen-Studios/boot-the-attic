# Mature Atari800 browser core

This adapter builds the **unmodified Atari800 7.2.1** `libatari800` library into an explicitly stepped WebAssembly module. CPU, ANTIC, GTIA, POKEY, PIA, memory mapping, firmware boot and SIO/XEX loading are upstream implementations, not replacements in JavaScript.

- Upstream release: `ATARI800_7_2_1`, commit `63a381884175e3cbfc745ff00dfb3d70d928eb50`.
- Source archive: `atari800-7.2.1-src.tgz`, SHA-256 `b05b7b0932a19754eef42839aa0f04aa8a5ec1e55f51054ef3f802d83c7362f7`.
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
```

If `A8_SOURCE_ARCHIVE` is omitted, the script downloads only the checksum-pinned official source release. `A8_OUT` defaults to `./build`. `A8_BUILD_ROOT` defaults to `./.build-cache`. Keep the cache on a filesystem with room for the compiler and build, not a small temporary RAM disk. The complete flags and exports are in `build.sh` and `exports.json`. `build.sh wasm` automatically runs the integration suite and writes hashes/configuration in `build/build-provenance.json`.

The source is not patched. The release defines `ULONG` twice with equivalent 32-bit types and enables `-Werror`; the script overrides `CFLAGS` with `-O2 -Wno-error` to build that unmodified API. Independent clean builds in separate source/object/output directories produced byte-identical `.mjs` and `.wasm` files. See `reports/reproducibility.json`.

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
| `_a8_load_atr(pointer, length)` | Diagnostic API: validated read-only 128/256-byte-sector ATR, at most 16 MiB, drive 1, disable BASIC and cold boot. Not an arbitrary host filename API. |
| `_a8_ram()` | Debug/test pointer to 64 KiB backing memory. Hardware reads must be executed by the emulated CPU; this is not an I/O read API. |
| `_a8_pc()` / `_a8_frame_number()` | Current real CPU PC / upstream frame counter, including startup frames. |
| `_a8_last_error()` | Last bridge/upstream failure code. |
| `_a8_shutdown()` | Idempotent termination. Create a **new module instance** for a new machine. |
| `_malloc(size)` / `_free(pointer)` | Allocate/free transfer bytes for XEX/ATR uploads. |

All mutating functions returning an integer use **0 for success**. Codes 100–104 mean not ready, bad argument, initialization failed, file I/O failed, and invalid XEX. Upstream CPU failures retain their codes. A zero display-list address is legitimate during boot or blank display, so the upstream library's display-list warning is not treated as a fatal CPU error.

Pointer views are module-owned and valid only while running. Copy frame/audio data before the next frame. Recreate typed-array views after any allocation or memory growth. Use `HEAPU8` and `HEAP16` from the current module, never a retained old heap buffer. No automatic boot frames or simulated placeholder frames are hidden by the C API. BEACON's loader completed after 23 real frames in tests; a host may execute those before declaring readiness while separately reporting startup timing.

## Verification and limits

The integration suite verifies replacement BASIC boot and keyboard input, real PIA/GTIA/POKEY input registers, INIT then RUN loader behavior, palette-to-RGBA conversion, POKEY tone generation/fractional sample counts, warm/cold resets, malformed media, shutdown, and the existing original BEACON program's movement/fire colors.

Native-vs-WASM differential tests use a fixed **test-only host power-on clock** because upstream seeds its POKEY RANDOM phase from `time(NULL)`. They compare every RAM byte, frame byte, PC, frame/sample count and audio. Upstream MZPOKEY adds ±0.25-LSB random dither through libc `rand()`, so the native/WASM audio check allows two signed16 quantization steps. The observed maximum was one; this is reported, not hidden.

The MIT **Acid800** suite completes in 1,225 real frames with **24 passed, 32 failed, 2 skipped** on this selected model. These are known compatibility limitations, not an all-pass result. Upstream's checked-in `make check` reference is **25/31/2** for a different XL/PAL configuration. XL MMU banking cannot pass on an Atari 800. Do not infer that it is the sole per-test difference. The captured per-test verdicts are a scrolling-screen scrape; closing suite totals are authoritative. Both the report and raw snapshots are retained.

This is a mature emulator integration, not a claim of perfect Atari hardware compatibility. No commercial game corpus, original Atari OS/BASIC, browser audio-device behavior, or physical controller has been tested here. No snapshots, original-ROM compatibility claim, or writable disk workflow is enabled.

## Licensing

The adapter and test/build code are `GPL-2.0-or-later`, compatible with Atari800. Keep the exact source archive, build adapter and relevant notices with redistributed runtime binaries. The upstream archive includes the replacement firmware's source and notices. The containing application's vendor directory maintains the distribution inventory. Emscripten's generated JS, libc and compiler runtime retain their own permissive notices. See the pinned Emscripten source's `LICENSE`, `AUTHORS`, `system/lib/libc/musl/COPYRIGHT`, `system/lib/compiler-rt/LICENSE.TXT`, and applicable additional runtime notices.
