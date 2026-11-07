# floooh/chips C64 core

Unchanged upstream headers at commit `9e88298ce56319953ac7a43213a1120359f7a3a6`:
https://github.com/floooh/chips/tree/9e88298ce56319953ac7a43213a1120359f7a3a6

License: zlib/libpng, Andre Weissflog. Full upstream notice is in LICENSE and every header.
This project did not write the original emulator. No upstream header has been modified.

The 6510 CPU, VIC-II, CIA and SID are genuine emulation, not a screen simulation.
The original SECOND LIFE binding and freestanding memory helpers are in `native/c64/c64-wasm.c`.
It supplies original host glue, two physical shift-key registrations, a bounded frame step,
the documented keyboard-buffer RUN command, selectable joystick port and
bounded genuine SID PCM capture, native RAM loading, SYS/reset and versioned snapshots.
Snapshot import reconstructs callbacks/maps and validates native invariants. Dedicated
ROM arrays are omitted from exports; matching selected firmware is required.
It does not force the program counter.
BASIC, KERNAL and CHARGEN firmware are separate runtime files under `../open-roms/`.
No Commodore firmware or third-party game is embedded in the WASM.

Rebuild from the UI project root:

    C64_CLANG=/path/to/emsdk/upstream/bin/clang sh native/c64/build.sh

Use the official Emscripten SDK 4.0.10 direct clang build recorded in provenance.json. This is an
offline build after obtaining that toolchain. The 4 MiB memory-limited result has zero
host imports, so the browser needs no WASI shim, network API, executable service or
npm package. libc/compiler runtime is not linked: memset/memcpy/strlen are original
small implementations in the binding. All dynamic execution lives in a disposable Worker.
Two consecutive builds with the recorded compiler produced byte-identical WASM.

Compatibility is not complete. Upstream documents known VIC timing test failures,
unimplemented CIA TOD/serial behavior, and other restrictions in systems/c64.h.
This integration disables tape and disk-drive emulation. SID PCM is user-enabled
and muted at each start. General BASIC, peripherals and broad compatibility remain open.
See C64-MACHINE-WORKFLOW.md and BROWSER-C64-RUNTIME.md for supported PRGs, controls, QA evidence and limitations.
