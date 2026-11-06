# Browser DOS: v86 + FreeDOS prototype

This isolated branch replaces **both** the js-dos program runner and NASM compiler runtime with an owned module Worker containing genuine v86 x86 WebAssembly, source-built SeaBIOS and a minimal FreeDOS guest. The existing Atari, C64, NES and Game Boy lanes remain separate. This is an implementation prototype, not a release or a legal opinion.

## Run privately

From `vintage-workbench-ui`:

```sh
python3 -m http.server 8766 --bind 127.0.0.1 --directory src
```

Open `/browser-dos.html` for the standalone input proof or `/room.html` for the combined workbench. Serve JavaScript/modules and WASM with their normal MIME types. HTTPS or localhost is needed for Web Crypto. Permit same-origin module Workers and WebAssembly/JIT compilation under CSP; no SharedArrayBuffer or cross-origin isolation is required by this adapter. Upstream v86’s browser scheduler used a blob Worker, so this prototype applies a narrow, documented change to an external same-origin scheduling Worker. Default worker-src remains self-only. The source diff, unchanged original JS and deterministic patch are retained in vendor/v86. A Node browser-global shim exercises that branch with blob creation forbidden; actual browser/CSP enforcement remains unverified here.

Everything required is vendored. Operation needs no external service, CDN or network connection when served locally. Opening `file://` and offline-first/PWA installation are not supported claims.

## Public adapter API

`createBrowserDosAdapter({onFrame, onStatus, onOutput})` retains `start({program,filename})`, `key(KeyboardEvent.code,down)`, `releaseKeys()`, `pause(boolean)`, `stop()`, `dispose()` and `status`. Program bytes are copied before asynchronous work. Startup waits for a file written by the real FreeDOS autoexec before reporting running. Stop/cancel terminates the owned worker even during asset loading or boot. Starting again requires stopping first; disposal is permanent.

`onFrame` receives an owned reusable Canvas. Text pixels use real guest VGA glyph memory, colors, font pages, cursor and blinking state. Graphics use v86's actual VGA pixel layers. This is original presentation glue, not a DOS program/output simulation. Text mode normally produces 720×400; VGA mode 13h produces the emulator's display geometry. This renderer is a prototype, not a fully validated VGA implementation.

**Output change:** `onOutput` now reports labeled snapshots of actual VGA text memory, not intercepted DOS stdout. Snapshots can repeat previous lines and do not contain graphics. ASCII text is represented; extended character transcript fidelity is limited, though glyph pixels come from VGA memory. The real flat and CRT screens remain the primary output.

Keyboard codes become native XT make/break scan codes, including extended arrows, modifiers, PrintScreen and Pause sequences. Repeated keydowns are deduplicated. Pause, blur and stop release held keys. Audio is disabled; there is no external network adapter. The guest has 32 MiB RAM, and each session owns a new 2.88 MiB FAT12 floppy containing only kernel, shell, configuration and requested files. No guest files persist to host storage automatically.

The native `.COM` size is 1–65,280 bytes. Presentation dimensions and guest virtual VGA dimensions are bounded; source/diagnostic/output size caps and independent deadlines remain. These are responsiveness controls, **not a complete browser memory or hostile guest security boundary**. v86's emulated CPU is substantially newer than an 8086; `cpu 8086` in the sample is an assembler constraint, not proof arbitrary imports work on original hardware.

## Provenance and licensing

See `src/vendor/v86/README.md` and its cross-dependency manifest. v86 is BSD-2-Clause with permissive third-party notices. SeaBIOS is principally LGPLv3. FreeDOS/FreeCOM are GPL with library/per-file notices. NASM is BSD and CWSDPMI retains its original notice. **The bundle is not permissive-only.** Exact source archives/configs/notices are included. SeaBIOS reproducibility and the boot-sector build are verified; v86 npm provenance is recorded, and kernel/shell are official binaries whose exact object-level correspondence has not been locally reproduced.

No deployment, publication, submission, third-party contact or purchase occurred. Kiro authentication was already blocked at its endpoint, so no Kiro usage or authorship is claimed for this implementation.

## Verification

Run the commands in `BROWSER-V86-PROTOTYPE.md`. Evidence is in `artifacts/browser-dos-v86`. Genuine v86 WASM/firmware/FreeDOS and official NASM run through the unchanged product Worker under Node worker_threads. Canvas and file loading are test shims. These tests are functional CPU/file/transport evidence, **not real browser, Canvas/GPU or physical Android QA**. An aggregate regression command invoked the existing private-Kiro browser fixture; Chromium failed before page load with the documented socket permission restriction. No bypass or escalation was attempted, and this is not browser validation.
