# Browser-local NES runtime

The NES route uses actual JSNES 2.1.0 CPU, PPU, controller and APU emulation in a disposable browser module Worker. It receives native `.NES` bytes produced by the genuine ca65/ld65 WASM compiler. It does not translate assembly into JavaScript, imitate a game, substitute a pre-rendered animation, invoke a runtime server, or download a ROM.

## Contract

`src/emulators/browser-nes.js` exports:

- `createBrowserNesAdapter({onFrame, onStatus, onOutput})`
- `validateNesROM(program)`

The adapter exposes `start({program: Uint8Array, filename: 'PROGRAM.NES'})`, `pause(boolean)`, `key(KeyboardEvent.code, boolean)`, `releaseKeys()`, `stop()`, `dispose()`, and a defensive-copy `status` getter. Start, stop and dispose return promises. A start cancelled by stop or replacement settles without resurrecting the old runtime. Errors reject startup and publish an explicit error status; a running core failure stops the worker and publishes an error status. No substitute output is produced.

`onFrame(canvas)` receives an owned, reused 256×240 Canvas2D surface. Copy it synchronously to the room's screen texture. Status reports `{state, frames, width: 256, height: 240, error?}` with `idle`, `loading`, `running`, `paused`, `stopping` and `error` states. Frames count actual completed emulated frames, not RAF callbacks. A batch already in flight when paused may finish and increment the frame count, but is not rendered and no further execution is scheduled while paused.

Controls for controller 1:

| Physical keyboard code | NES control |
|---|---|
| ArrowUp / ArrowDown / ArrowLeft / ArrowRight | D-pad |
| KeyZ | A |
| KeyX | B |
| Enter | Start |
| ShiftRight | Select |

The adapter has no global input listeners. The owning UI must route focused input and call `releaseKeys`, pause, or stop on blur, visibility changes, mode changes and teardown. Repeated keyboard downs are deduplicated. Pause releases all buttons. No audio device is opened; the APU still runs for CPU/IRQ correctness.

## Honest cartridge scope

Native imports and the source compiler are separate contracts. The compiler still
produces NROM-256; imports now accept these NTSC iNES 1.0 boards:

- NROM (0): 16/32 KiB PRG, 0/8 KiB CHR.
- UxROM (2): 32/64/128/256 KiB PRG, CHR RAM.
- CNROM (3): 16/32 KiB PRG, 8/16/32 KiB CHR.
- AxROM (7): 32/64/128/256 KiB PRG, CHR RAM, selectable single-screen nametables.

Every import must have an exact declared length, clean reserved bytes, standard
console flags and supported timing. The shared picker/validator maximum is
262,160 bytes. Battery-backed cartridges remain rejected until saves are supported;
NES 2.0, other boards, PAL/dual region, trainers, four-screen and VS/PlayChoice are
also rejected. No commercial-title compatibility is certified by these checks.

Original 6502 diagnostics execute real UxROM bank switches/fixed-bank reads,
CNROM CHR-bank reads through PPU registers, and AxROM bank switching plus separate
nametable pages and mirrors. The AxROM test exposed an upstream address-table
bug; `nes-core.mjs` applies an instance-local single-screen correction after load,
without editing vendored bytes. The upstream simple boards do not implement
bus-conflict behavior; tests use $FF data at the write address and do not establish
conflicting-write correctness. Header acceptance for all sizes is not a software
compatibility suite. MMC1/MMC3 and other boards remain future qualification work.

The overall audit and completion plan are in [FULL-EMULATION-PLAN.md](FULL-EMULATION-PLAN.md).

JSNES emits packed BGR integers. The adapter's core wrapper writes explicit red, green, blue and opaque-alpha bytes, preserving the upstream NTSC palette without a platform-endianness assumption. TV-border clipping is disabled to expose the full real 256×240 framebuffer.

## Lifetime and bounded execution

- Every start owns a new disposable module Worker. Only the worker loads JSNES implementation source. `nes-format.mjs` holds the small validation/constants contract shared with the main thread.
- At most one frame batch is in flight. The scheduler targets 60.0988 NTSC frames per second, does not speed up on high-refresh displays, and caps catch-up at three emulated frames. It discards long hidden-tab debt rather than running an unbounded catch-up loop.
- Startup has a 10-second watchdog; each batch has a 2-second watchdog. A stalled synchronous `JSNES.frame()` cannot block the UI thread or its Stop button. Failure terminates the worker, clears timers/RAF and releases references.
- Stop/restart invalidates older callbacks and terminates the old worker immediately. Pause resets timing and releases controller input. No unbounded frame/input history, queued animation loop, audio buffer or persistent storage is kept.
- The original cartridge bytes are copied before transfer, so caller-owned build/export data are not detached or mutated. Frame data are transferred from the worker and copied onto one reusable Canvas.
- Dependency injection for Worker, Canvas, RAF and timers exists for lifecycle tests. Production defaults use browser APIs, local module URLs and no network runtime service.

Serve the intact `src/` tree through `python3 serve.py --port 8779`, then open the local HTTP origin. Do not use `file://`: module Worker loading needs an origin and correct JS MIME types. A modern browser with module Workers, Canvas2D and WebGL for the room is required. The compiler additionally requires WebAssembly. No user account or runtime token is needed.

## Verification and reproducible evidence

Run from `vintage-workbench-ui`:

```sh
node --test tests/test_browser_nes.mjs tests/test_nes_mappers.mjs
node --test tests/test_nes_e2e.mjs
# Regenerate the exact Node-hosted frame images and JSON evidence:
NES_WRITE_EVIDENCE=1 node --test tests/test_nes_e2e.mjs
```

Fourteen adapter tests cover strict validation, correct packed-pixel conversion, upstream controller indices, all physical key mappings, release/deduplication, pause/resume, high-refresh timing, bounded catch-up, one in-flight batch, startup replacement/cancellation, malformed messages, core/transport errors, watchdogs, consumer callback exceptions, reentrant Stop, repeated disposal and every vendored upstream file's SHA-256.

Four additional integration tests run genuine ca65/ld65 WASM and the **exact production NES module Worker**, using a Node worker-threads transport bridge and a pixel-capturing Canvas double. The original assistant-authored `src/examples/lantern-patrol.asm` compiles unchanged to 40,976 bytes with SHA-256 `9e931ddeb4913cd0b054441338399bcf902afded217804c9d89b851a81a215b1`.

Verified with the actual CPU/PPU/controller:

- Stable, four-color 256×240 framebuffer after 60 emulated frames.
- Right changes 72 pixels within the hardware sprite's region; an idle control run is unchanged.
- A changes 1,918 star/background pixels through real palette-register writes. Holding A does not repeat; release/repress restores the original palette.
- Pause releases held movement before resuming.
- Exported/imported native ROM bytes boot identically in a fresh worker.
- Changing `START_X = 112` to `START_X = 128`, exporting/importing source and recompiling changes source, cartridge and frame hashes, with a 72-pixel sprite difference.
- Startup cancellation terminates a real worker; a later new runtime still executes.
- A genuine invalid 6502 opcode reports a core error and produces no substitute frame.
- A deliberately stalled original test worker is actually terminated by the main-thread watchdog; this tests termination, not additional emulator compatibility.

`artifacts/browser-nes/runtime-e2e.json` records hashes and exact changed-pixel bounds. `initial.png`, `moved.png`, `palette.png`, and `edited.png` are lossless **actual Node-hosted NES framebuffer captures, not browser screenshots**. Their capture labels are in `FRAME-CAPTURES.md`. The images have been visually inspected for real sprite and palette output.

**Actual browser rendering, Worker loading/CSP, browser performance, keyboard focus/touch, WebGL texture integration, mobile use and physical NES hardware remain unverified.** Existing browser QA blockers are native Chromium's socket permission failure, the cloud browser's inability to reach this executor's loopback server, and a failed supported Space transfer with a missing token. Those restrictions were not bypassed or retried using alternate authentication. Node Worker tests are not browser evidence.

## Provenance, licenses and authorship

- Official package: [jsnes 2.1.0](https://registry.npmjs.org/jsnes/-/jsnes-2.1.0.tgz).
- Official repository/source commit: [bfirsh/jsnes, cbad9f1db57dfb275b90ffa26f9c479c355d8d5c](https://github.com/bfirsh/jsnes/commit/cbad9f1db57dfb275b90ffa26f9c479c355d8d5c).
- License is **Apache-2.0**, not MIT. `src/vendor/jsnes/LICENSE` is the exact upstream text. No upstream NOTICE was present in the npm package.
- The entire upstream source tree is included unchanged. `package.json` and the renamed `UPSTREAM-README.md` are unchanged. No production dependency is required; development packages were not installed or bundled. The official npm tarball's published SHA-512 integrity and exact per-file SHA-256s are in `provenance.json`.
- Adapter, transport, validation, tests and original Lantern Patrol source/art are assistant-authored. The new Kiro request was blocked before any response, so no NES contribution is attributed to Kiro.
- No proprietary commercial ROM, boot ROM, BIOS, artwork or sound is bundled. JSNES initializes the emulated reset state directly.
- The NES runtime license does not cover other components. In particular, the separately bundled DOS stack has GPL obligations; complete public redistribution still needs a license/compatibility review. Nothing here asserts a whole-application license.

No remote push, public deployment, paid purchase or submission was performed for this runtime work.
