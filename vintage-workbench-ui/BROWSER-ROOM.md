# Combined browser-local workroom

Run `python3 serve.py --port 8779` and open `http://127.0.0.1:8779/` on that same computer. This serves static files only. It does not start a native compiler or emulator, expose a runtime API, or require a token. A static website can serve the same src directory.

The room uses authentic browser WASM for DOS and Game Boy, plus authentic JSNES JavaScript in a browser Worker for NES. Game Boy supports real RGBDS source compilation, execution, project save/load and native export. DOS supports genuine NASM source compilation in a disposable browser DOSBox worker, execution and native COM export, alongside separately labelled bundled/imported COM execution. Legacy GNU AS source is preserved and explicitly blocked from the NASM path rather than silently converted. NES adds full ca65/ld65 WASM assembly and linking into NTSC NROM cartridges, authentic JSNES CPU/PPU execution and native export. Its original Lantern Patrol sample is assistant-authored, not Kiro-authored. C64 adds authentic chips hardware WASM plus legal Open ROMs replacement firmware, full ca65 PRG compilation and a native 392×272 PAL CRT. Its supported path is a fixed $0801/SYS2061 machine-code PRG, not complete BASIC or arbitrary software compatibility. Atari remains an explicitly planned preview, not a running emulator.

The desk/shelf includes a distinct Game Boy handheld with a native 160×144 framebuffer and the DOS CRT with 640×400 display. A distinct NES console/controller uses its own 256×240 CRT texture, without replacing either existing surface. Source documents are browser storage records, not floppy images or emulator snapshots. Compiling/loading/switching is guarded against stale results and unsaved edits. Keyboard/touch controls release on focus loss, pause, stop and hidden pages.

The old native server.py is historical evidence only. It serves the archived engineering view from legacy/ and is not linked from the product's static landing page. Use serve.py for the product. Historical files and tests remain for provenance; they do not establish browser compliance.

## Verification boundary

Automated tests exercise real WASM compilers/emulators under Node, actual Three geometry/raycast math, and DOM-double application workflows. No actual browser screenshot, WebGL rendering, Worker/CSP loading or physical mobile/real-device test is claimed yet. Installed Chromium is blocked before startup by a process socket error; remote cloud Chromium cannot reach this executor's loopback server. A supported private Space transfer was also attempted, but its download page required an access token absent from that cloud-browser session. No alternate credential route was attempted. Actual browser acceptance remains blocked.

See BROWSER-DOS.md, BROWSER-NASM.md, BROWSER-GAMEBOY.md, BROWSER-NES.md, BROWSER-NES-RUNTIME.md, BROWSER-C64-COMPILER.md and BROWSER-C64-RUNTIME.md for specific runtime/toolchain provenance and licence obligations. DOS includes GPL runtime corresponding source; do not assume the GB stack's permissive licences apply to every component. No commercial game ROM or proprietary Game Boy boot ROM is supplied. Kiro sample authorship and assistant changes are separately recorded.

No paid spending, public deployment, remote push or submission has occurred. This is an implementation checkpoint, not completion of the many-system product or judge-ready release.

Use MANUAL-TESTING.md for the private browser acceptance checklist. Real browser verification remains pending for all targets.
