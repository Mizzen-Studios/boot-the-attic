# Atari 800 with a mature machine core

The production seventh target now runs **Atari800 7.2.1**, built from pinned C
source to WebAssembly, with its bundled permissively licensed **Altirra replacement
OS/BASIC**. This replaces the earlier limited JavaScript ANTIC implementation in
the production worker. It is a substantial machine implementation, not a painted
BASIC screen or a sample-specific interpreter. The whole product is **not yet a
fully qualified Atari emulator**: media, peripheral, compatibility and actual
browser/device acceptance limits below remain.

## Machine and firmware

- Atari 400/800 model, 48 KiB RAM, NTSC 262 scanlines, approximately 59.922745 Hz.
- Upstream CPU, ANTIC, GTIA, POKEY, PIA, RAM/ROM mapping, interrupt and XEX loader
  paths. This includes player/missile graphics and collisions, DLI/VBI/IRQ,
  scrolling and GTIA modes that the former hand-built implementation lacked.
  Core coverage is not a claim that every feature passes a hardware diagnostic.
- Real reset executes Altirra OS; BASIC boot executes the replacement BASIC.
  XEX loading uses upstream BINLOAD, including segmented loads and INITAD.
- 384×240 RGBA framebuffer, shown on the existing physical CRT and accessible
  flat view. Existing seven machines, project saves and Kiro workflow remain.
- Real upstream POKEY samples, 44.1 kHz mono. Audio starts muted and requires the
  user's Enable POKEY audio action. Buffers are bounded and released on pause,
  focus loss, input-mode changes, restart and Stop.

No proprietary original Atari ROM or commercial game is bundled or acquired.
Altirra replacements have their own permissive notice and are not byte-identical
original Atari firmware. Firmware-dependent software may behave differently.
The original firmware downloader and host network/serial features are disabled
at configure time and rejected by compile/build guards.

## Use it

Select Atari 800 and build the original **Beacon Pond** ca65 example. Arrows move
the beacon, Space changes colour and Enter recentres it in default joystick mode.
Edit both `lda #$2e` instructions to `lda #$4e`, rebuild, export and reimport the
native XEX. The original mixed-mode `src/examples/antic-field-guide.asm` remains
available for RAM-font and display-list experiments.

Open **Atari options** to boot replacement BASIC without changing editor source
or the current exportable native file. Choose **Keyboard** input to type commands.
Letters, digits, common punctuation, Shift/Ctrl, Return, Backspace, Tab, cursor
keys, Insert/Delete and Caps are mapped. Backquote supplies Atari Escape; the
room's Escape key continues to release keyboard capture. F2 is Option, F3 Select,
F4 Start and F7 Break in both modes. The console buttons expose the same actions.
Joystick mode maps arrows/Space to port 0 and Enter to Start. Input release and
input-mode changes clear held keys. There is no second joystick/gamepad/paddle UI.

Import accepts structurally valid Atari binary **XEX** files up to **2 MiB** and **8,192 segments**:
multiple segments, overlap and INITAD/RUNAD records are handled by the real loader.
It no longer imposes the compiler sample's single-$2000-segment restriction.
Initialization is bounded to 600 emulated frames; an INITAD that never returns
fails instead of hanging startup. The browser's separate worker watchdog is an
additional wall-clock bound. Valid syntax does not guarantee compatibility with
the selected machine and replacement firmware.

The source compiler intentionally remains the existing single-file ca65/ld65
workflow: CODE at $2000, zero page $80–$FF, payload through $BFFF and RUNAD. No
includes, library linking or source rewriting. This compiler configuration is
separate from what native XEX import can load. Export preserves the exact original
compiled/imported file, not current RAM or a machine snapshot. Source/project
save/load behavior remains separate and unchanged.

## Exact limits

- Product imports **XEX only**. Disk ATR/XFD, tape CAS, cartridge CAR/ROM, DOS disk
  workflows, disk writes/export and attached peripherals are not exposed. The
  native bridge has a read-only ATR diagnostic entry point, not a product route.
- No XL/XE/5200, PAL, expanded RAM, original-firmware selector, turbo/paddles,
  controller 2, gamepads, stereo POKEY or analog/composite calibration UI.
- No persistent emulated-machine save state, disk, battery or BASIC program save.
  Stop/restart discards machine RAM. Existing source-project/local saves remain.
- Only original probes and the lawful upstream Acid800 diagnostic were exercised,
  not a commercial-software library. Acid800 completes with **24 passed, 32 failed,
  2 skipped** on this 800/NTSC setup. Upstream's checked baseline is **25/31/2** on a
  different XL/PAL setup. These are not equivalent configurations, nor an all-pass
  hardware certification. See raw diagnostic evidence and its caveats.
- Browser Worker/CSP/WebGL, audio-device playback, mobile/physical keyboard,
  prolonged sessions and physical Atari comparisons remain unverified. Node
  execution, DOM doubles and framebuffer PNGs are not those acceptance tests.
- Upstream core behavior, replacement firmware and the integration may contain
  bugs. A mature core is broader coverage, not a promise of universal compatibility.

## Rebuild, source and licensing

Upstream tag `ATARI800_7_2_1`, commit
`63a381884175e3cbfc745ff00dfb3d70d928eb50`, GPL-2.0-or-later. The exact unchanged
release source archive, complete replacement-firmware assembly/font inputs,
notices and generated ROM arrays are in `src/vendor/atari800/atari800-7.2.1-src.tgz`.
The bridge/build scripts are in `native/atari800-mature/`, with byte-identical
served copies available from **Licences & source**. Emscripten 4.0.10 is pinned.
Read that directory's README for exact build and test commands.

The original per-file notices apply. This does not make the workbench MIT-only,
resolve combined-work obligations or clear public distribution. Firmware assembly
was inspected but not independently rebuilt byte-for-byte. No network is required
for runtime once local static assets are available; the build toolchain is a
separate download. A remote website still needs its files cached or served locally
for offline reload; this is not a service-worker cache.

## Evidence and historical baseline

Current evidence lives under `artifacts/atari800-mature/`: actual WASM/Node worker
runs, native differential checks, build provenance, Acid800 results and original
fixture frame/audio hashes. Generated PNGs are CPU-framebuffer captures under
Node, **not browser screenshots**. The current machine, media, adapter/audio,
compiler and worker tests are complemented by the existing seven-target suite.

`atari800-core.mjs`, its strict format parser, tests and `artifacts/atari800-antic/`
remain the historical limited-core baseline and are no longer the production
worker runtime. Their original evidence is preserved, not silently relabelled as
mature-core output. Nothing in this milestone was deployed, purchased or attributed
to a new Kiro invocation.
