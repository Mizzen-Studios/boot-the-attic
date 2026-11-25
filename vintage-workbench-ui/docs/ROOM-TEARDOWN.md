# Hardware teardown
The screwdriver and three loose screws are on the right side of the desk in front of the books (on the lower desk on portrait screens). Click the screwdriver to lift the selected machine’s shell, click its board to focus, then hover over or tap a part. Touch and keyboard users can also select labelled buttons. Close the case or press Escape to return. Room controls → Explore hardware opens the same exhibit and provides a text-only component guide if WebGL is unavailable.

## Design and acceptance
- A separate cutaway replaces the original shell only while the exhibit is open. It uses original geometry, illustrations and explanatory copy. No software, save, native media, or emulator state is replaced; keyboard input is released and suspended while exploring.
- All seven machine families have separate board sizes, shell details and relevant components. Package sizes, positions, traces and shell lift are illustrative. Do not use this as a repair guide or as an exact depiction of a specific board revision. The 5150-style PC is the historical hardware example, not an assertion that the modern DOS emulator exactly models it.
- Builds boards only when first opened. Geometry and textures are owned and disposed by the room. No third-party images, downloads or account needed.
- Automated acceptance: screwdriver picks in three viewport classes, visibly lifted lid, original shell visibility, circuit-board click and 108 component hover/pin checks, escape/close and machine switching. The tests use real Three.js geometry/raycasting with renderer/DOM doubles; visual/browser acceptance is separate.

## Hardware references
- NES CPU/APU and PPU: [NESdev hardware overview](https://www.nesdev.org/wiki/Before_the_basics).
- Game Boy memory map and on-chip functions: [Pan Docs](https://gbdev.io/pandocs/Memory_Map.html).
- ZX Spectrum 48K: [Sinclair service manual](https://archive.org/download/en-sinclair-zx-spectrum-48-k-service-manual/EN%20-%20Sinclair%20Zx%20Spectrum%2048K%20Service%20Manual.pdf).
- Commodore 64: [Commodore service manual scan](https://markfixesstuff.com/wp-content/uploads/2026/11/Commodore-64-Service-Manual-314001-02-Sep-1985.pdf).
- DOS PC: [IBM PC Technical Reference, August 1981](https://studylib.net/doc/28105724/ibm-5150-technical-reference-6025005-aug81).
- Atari 800: [Atari 800 Technical Reference Notes](https://www.atarimania.com/documents/atari-800-technical-reference-notes.pdf).
- Atari 2600: [Atari Stella Programmer’s Guide](https://www.atariage.com/2600/programming/2600_101/docs/stella.html).
