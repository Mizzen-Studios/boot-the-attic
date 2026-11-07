# Atari 2600: 6502.ts hardware and explicit cartridge boards

The current integration uses pinned 6502.ts CPU/TIA/RIOT hardware with original
SECOND LIFE unbanked 2K/4K and F8/F6/F4 board mapping. The hardware bundle and
all upstream sources are unchanged. The original AGPL Javatari prototype remains
historical only. Atari 800 is a separate mature Atari800 runtime, not this console.
See [banked-cartridge evidence and limits](ATARI2600-CARTRIDGES.md).

## Runtime and formats

- Real pinned 6502.ts CPU/TIA/RIOT hardware executes in a disposable browser module Worker. No host emulator, account, native compiler or network API is required at runtime.
- Existing full ca65/ld65 WASM tools compile unmodified single-file 6502 source. CODE starts at $F000, VECTORS occupies $FFFA–$FFFF, and the cartridge is 4 KiB total. The shared project schema limits source to 32 KiB; standalone compiler limit is 64 KiB.
- Native imports/exports use exact raw .A26 bytes: unbanked 2K/4K, F8 (8K), F6 (16K) or F4 (32K). Choose the board in Atari 2600 import options before importing. Raw files have no board metadata; banked formats are never inferred from size. Only plain ROM variants are supported, not Superchip/RAM. Native reset vectors may use any cartridge mirror (A12 set); unused IRQ/NMI words are not policed. Source builds retain the exact 4K/$F000 linker and three-vector validation. No PAL, paddles or arbitrary cartridge compatibility claim.
- NTSC 60 Hz, 160×192 crop of genuine TIA pixel output, displayed at 4:3 television aspect. Upstream frameStart is explicitly 36 scanlines after VSYNC ends; its 160×212 surface is cropped to the first 192 rows. Not every historical game fits this fixed crop.
- Each frame request ticks at most 68,400 TIA color clocks (300 scanlines). A missing frame produces opaque black rather than unbounded CPU work. Stable Signal Garden frames measure exactly 262 scanlines. A separate two-second Worker watchdog remains active.
- Sound output is disabled. No audio device, audio playback, save states or physical-hardware testing is implemented here.
- Signal Garden is original assistant-authored homebrew. Arrows move the lantern, Space changes color once per press, Enter resets, right Shift drives Select. The example does not act on Select. Export preserves exact program bytes.
- Pause, Stop, switching machines, hidden tabs and keyboard release retain the original cleanup behavior. Compiler cancellation/timeout and emulator stop terminate their disposable workers.

## Source and licensing audit

Source: https://github.com/6502ts/6502.ts/tree/9c59f7d01e316a290480dd432a41cbab4e0238a9

The selected upstream source headers and root licence declare MIT, copyright Christian Speckner and contributors. ToneGenerator.ts additionally carries a 2003 Adam Wozniak permissive notice requiring its copyright header to remain intact. Its full comment is preserved in both the original source and generated runtime banner. `src/vendor/6502ts` retains unchanged source, full notices, Git blob and SHA-256 hashes for 99 upstream/source-dependency files, the build entry points, actual bundle input graph and unminified runtime output.

Only the microevent Event API and seedrandom Alea are required beyond 6502.ts. A documented local microevent replacement removes its dynamic Function dispatcher without changing hardware code. Only unmodified Alea is linked from seedrandom. The exact dependency pins, modifications and excluded files are in `src/vendor/6502ts/README-SECOND-LIFE.md`.

All upstream aux ROMs/test suites, sample games, EhBASIC, icons/fonts/UI and exotic cartridge/ARM/BIOS code are excluded. No proprietary BIOS or commercial game is bundled. The current served tree no longer contains Javatari. Original Javatari files remain in Git history and the separate original checkout; historical test evidence is retained and labelled.

This removes Javatari from the current Atari runtime dependency graph. It does **not** claim that the complete workbench is MIT-only or legally cleared for redistribution. Existing compiler/runtime components retain their own licences, and upstream historical authorship has not been independently adjudicated. No deployment, release, submission or paid action was made.

## Original unbanked checkpoint verification (historical)

From `vintage-workbench-ui`:

```
ATARI2600_WRITE_EVIDENCE=1 node --disallow-code-generation-from-strings --test tests/test_atari2600*.mjs tests/test_browser_atari2600*.mjs
node --test tests/*.cjs tests/*.mjs
python3 -m unittest discover -s tests -p test_room_routes.py
```

The 23 Atari checks execute actual ca65/ld65 WASM, hardware and production module Workers through Node bridges. They cover exact NTSC timing, all supported TIA/RIOT switches, source edits, export/reimport identity, pause/release, invalid input, cancellation, watchdogs, source hashes and the CSP-safe dependency boundary. New evidence is under `artifacts/browser-atari2600-mit`; the older `artifacts/browser-atari2600` is historical Javatari evidence only.

Node disables string code generation for the Atari test run; this is useful evidence about runtime evaluation but is not a browser CSP test. Canvas/DOM are test doubles. Three.js geometry, matrices and raycasting in the room tests are real; its renderer is a double. The separate TypeScript 5.9.3 no-emit check passed for the selected upstream source graph. The upstream full test suite was not run.

The complete Node sweep recorded 141 passes, one optional Game Boy ROM test skipped, and one existing private-Kiro browser test failing before any browser assertions because Chromium could not create its process-singleton socket in this environment. The subsequent explicitly nonbrowser sweep recorded 141 passes, one skip and zero failures. The three Python static-route/security checks passed. Exact logs are retained; no full-suite pass is claimed.

**Browser loading, browser CSP, actual Canvas/WebGL rendering, visual crop acceptance, touch ergonomics, mobile Safari/Chrome and physical Atari hardware remain unverified.** Node results cannot complete these gates.

## Manual acceptance still needed

Run `python3 serve.py --port 8779`, open the local workbench, select Atari 2600 and build Signal Garden. Verify console/joystick, 4:3 CRT and flat fallback; all-direction movement, fire, reset, pause/resume, stop, machine switching, edit/rebuild, native export/reimport and source project persistence. Check invalid/truncated files, dirty-switch cancellation, hidden-tab release, repeated builds, narrow/mobile layouts and browser consoles. Do not label these passed before observing a real browser.

## Current native-board verification

The new focused run passes 37 tests, including actual CPU reset/read/write probes
for every F8/F6/F4 bank, pure mapping checks, 2K mirroring, exact source-linker
regressions, Worker transport and source-built bank-switching cartridges with
unchanged Signal Garden TIA frame hashes. Room state tests cover explicit board
selection, validation before stop, selection/file-read races and preserving the
board bound to previously imported bytes. See `ATARI2600-CARTRIDGES.md` for current
focused verification, historical provenance and exact limitations. These are Node tests, not browser acceptance.