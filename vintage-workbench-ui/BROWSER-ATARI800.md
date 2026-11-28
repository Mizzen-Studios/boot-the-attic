# Atari 800 with a mature machine core

The production seventh target now runs **Atari800 7.2.1**, built from pinned C
source to WebAssembly, with its bundled permissively licensed **Altirra replacement
OS/BASIC**. This replaces the earlier limited JavaScript ANTIC implementation in
the production worker. It is a substantial machine implementation, not a painted
BASIC screen or a sample-specific interpreter. The whole product is **not yet a
fully qualified Atari emulator**: remaining media, peripheral, compatibility and actual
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

Binary import accepts structurally valid Atari **XEX** files up to **2 MiB** and **8,192 segments**:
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

## ATR disks and local saved copies

Native import now also accepts **ATR disk images** for drive 1, up to **16 MiB
including the header**, with 128- or 256-byte sectors and 3–65,535 sectors. Header
length must match exactly. Logical 128-byte boot sectors and upstream-supported
padded/physical 256-byte boot layouts are preserved; metadata is not rewritten.
ATR protection byte 15 always takes precedence over a writable-copy request.

Import an ATR and choose **Run imported file** to cold-boot it through the real
replacement OS and SIO disk path. It starts **read-only**. Before boot, explicitly
select writable-copy mode if software should modify its separate runtime copy.
The original imported file is never edited. An optional BASIC setting controls
whether replacement BASIC stays enabled for that disk boot. This does not bundle
Atari DOS; use disk images you are entitled to use.

**Export current ATR** downloads the exact current drive bytes. Ordinary native
Export still returns the original imported/compiled file. **Save disk locally**
explicitly stores a separate copy in this browser, without uploads or autosave.
The saved-copy picker restores a chosen copy read-only by default. Saved copies
have SHA-256 integrity checks, atomic revision checks against other tabs, and a
bounded capacity of eight copies / 64 MiB total. Quota, corruption and stale-revision
failures preserve prior saved copies and do not overwrite newer data. Deleting a
saved copy requires confirmation and never deletes the live disk or source project.

Before Stop, machine/source/native replacement or another destructive transition,
a disk that may have been writable is paused and its exact bytes are compared with
the saved/imported baseline. Changed data requires Save and continue, explicit
Discard, or Cancel. Export keeps the decision open because starting a download does
not prove that the user retained it. Cancel leaves the disk available. Source
project saves do not contain disk writes; browser data clearing can remove local
copies, so keep exported backups.

Real CPU errors, including failures during disk boot, return a best-effort recovery
copy before shutdown. Worker/browser crashes or timeouts cannot guarantee recovery.
The page warns before leaving a potentially writable session where the browser
supports that warning, but it cannot guarantee unload-time saves. Save/export first.
If software self-formats outside the supported import geometry, bounded raw current
bytes remain exportable; local Save and later import still reject unsupported images.

Disk operations are upstream virtual-sector/SIO emulation, not cycle-exact 810/1050
drive CPU or copy-protection emulation. Current UI boots one D1 image per session;
hot disk swapping, extra drives, XFD/ATX, tape and cartridge workflows remain open.
The lower-level tested mount/eject APIs are not additional exposed product controls.

## Exact limits

- Product imports **XEX and ATR** only. ATR is one bootable D1 virtual disk; XFD/ATX,
  tape CAS, cartridge CAR/ROM, multiple drives, hot swapping and attached peripheral
  workflows remain unsupported. No third-party DOS/game disk is bundled.
- No XL/XE/5200, PAL, expanded RAM, original-firmware selector, turbo/paddles,
  controller 2, gamepads, stereo POKEY or analog/composite calibration UI.
- No persistent whole-machine state or battery/RTC model. Stop/restart discards
  machine RAM. ATR sector writes can be explicitly saved/exported separately from
  source projects; saving a BASIC file inside a disk requires appropriate software
  on the user-provided disk, not merely the standalone replacement BASIC boot.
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
`63a381884175e3cbfc745ff00dfb3d70d928eb50`, GPL-2.0-or-later. The bundled
`src/vendor/atari800/atari800-7.2.1-src.tgz` is the release source minus exactly
`util/colors.xex` and `util/colormix.xex` (SHA-256
`318ae6ace4c4747ed8a2c82dd821b51bf4aa67647acfb0b5cb8f9b01d7cc3210`; the original
is `b05b7b0932a19754eef42839aa0f04aa8a5ec1e55f51054ef3f802d83c7362f7`). It
retains those utilities' ASX sources, the complete replacement-firmware
assembly/font inputs, notices and generated ROM arrays.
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

Current disk evidence lives under `artifacts/atari800-disks/`; preceding mature-core
evidence remains under `artifacts/atari800-mature/`: actual WASM/Node worker
runs, native differential checks, build provenance, Acid800 results and original
fixture frame/audio hashes. Generated PNGs are CPU-framebuffer captures under
Node, **not browser screenshots**. The current machine, media, adapter/audio,
compiler and worker tests are complemented by the existing seven-target suite.

`atari800-core.mjs`, its strict format parser, tests and `artifacts/atari800-antic/`
remain the historical limited-core baseline and are no longer the production
worker runtime. Their original evidence is preserved, not silently relabelled as
mature-core output. Nothing in this milestone was deployed, purchased or attributed
to a new Kiro invocation.
