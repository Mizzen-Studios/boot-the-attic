# Hardware teardown: real board photographs

The screwdriver and three screws are on the right side of the desk in front of the books (lower desk on phones). Click the screwdriver to open the case, then the photo to zoom in. Hover or tap a highlighted component or choose its name. The Game Boy has mainboard and LCD assembly views, and the Atari 800 has motherboard, processor-card and RAM-card views. Close the case or press Escape. Room controls → Explore hardware provides the same photographed guide without WebGL.

The circuit boards are photographs of real examples, not procedurally generated boards. Each photo keeps its original proportions and shows a named revision when the markings identify it. The room and shell animation are still 3D illustrations. Flat photographs do not recreate hidden layers, exact assembled depths or every variant. Hotspots identify selected visible parts; the Commodore shield expressly describes the chip underneath. The photographed 5150 is historical context, not an assertion that the web DOS emulator exactly models it. The feature does not change the running program or save data.

## Image credits and reuse

Photographs are bundled with the app, converted from source thumbnails to WebP, with metadata stripped and no change to composition. The code's licence does not replace the licence of any photo. CC BY-SA applies to the corresponding image and its adaptations. Photo credits are also displayed in the feature.

| File | Depicted board | Author and terms | Source |
| --- | --- | --- | --- |
| nes.webp | NES-CPU-07 | Evan-Amos, public domain (Commons version crop by Gunnar.offel) | [Commons](https://commons.wikimedia.org/wiki/File:Nintendo-NES-Mk1-Motherboard-Top.jpg) |
| gameboy.webp | DMG-CPU-04 | Evan-Amos, public domain | [Commons](https://commons.wikimedia.org/wiki/File:Nintendo-Game-Boy-Original-Motherboard-1-Top.jpg) |
| gameboy-lcd.webp | DMG-LCD-06 and front casing | Evan-Amos, public domain | [Commons](https://commons.wikimedia.org/wiki/File:Nintendo-Game-Boy-Original-Top-Casing-Back-Flat.jpg) |
| c64.webp | ASSY 250407 Rev. B | Sven Petersen, [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/) | [Commons](https://commons.wikimedia.org/wiki/File:0430_-_C64_Mainboard_ASSY250407_RevB.jpg) |
| spectrum.webp | Sinclair ZX Spectrum 48K Issue 4B | Fernando Sáenz / AUIC Oficial, public domain as recorded on Commons | [Commons](https://commons.wikimedia.org/wiki/File:Sinclair_ZX_Spectrum_Issue_4B_Motherboard.jpg) |
| dos.webp | IBM PC 5150 16–64 KB board | German, [CC BY-SA 3.0](https://creativecommons.org/licenses/by-sa/3.0/) | [Commons](https://commons.wikimedia.org/wiki/File:IBM_PC_Motherboard_(1981).jpg) |
| atari.webp | Atari 800 main board | Evan-Amos, public domain | [Commons](https://commons.wikimedia.org/wiki/File:Atari-800-Motherboard-Flat-Top.jpg) |
| atari-cpu.webp | Atari 800 processor card with GTIA | Evan-Amos, public domain | [Commons](https://commons.wikimedia.org/wiki/File:Atari-800-Expansion-Board-CPU.jpg) |
| atari-ram.webp | Atari 800 16 KiB RAM card | Evan-Amos, public domain | [Commons](https://commons.wikimedia.org/wiki/File:Atari-800-Expansion-Board-16K-RAM.jpg) |
| atari2600.webp | Atari 2600A four-switch Rev. 16 | Evan-Amos, public domain | [Commons](https://commons.wikimedia.org/wiki/File:Atari-2600-Four-Switch-Motherboard-Flat.jpg) |

## Hardware documentation

The UI links to the following references rather than bundling manual scans.

- [NES-CPU-07 component map](https://boardmaps.silvestron.com/nintendo-entertainment-system/NES-CPU-07) and [NES architecture overview](https://www.nesdev.org/wiki/Before_the_basics).
- [Same-revision DMG-CPU-04 and DMG-LCD-06 component report](https://gbhwdb.gekkio.fi/consoles/dmg/gekkio-1.html). The [Gekkio schematic](https://github.com/Gekkio/gb-schematics) depicts the later DMG-CPU-06, not the photographed board.
- [Commodore service manual](https://zimmers.net/anonftp/pub/cbm/c64/schematics/manual-html/contents.html), board family 250407, schematic 251138.
- [Sinclair 48K service manual](https://markfixesstuff.com/wp-content/uploads/2026/11/Sinclair-ZX-Spectrum-48K-Service-Manual.pdf), including supplements for Issue 4B.
- [IBM 5150 Technical Reference, August 1981](https://retrotechwiki.com/IBM_PC_5150_Technical_Reference_(August_1981)), including the 16–64 KB board logic diagrams.
- [Atari 400/800 Field Service Manual](https://www.atariverse.com/files/technical/Atari%20400-800%20Field%20Service%20Manual%20%28Updated%29.pdf) and [Atari part-number list](https://www.atarimania.com/documents/Atari_Authorized_Service_Center_Manual.pdf).
- [Atari 2600/2600A Field Service Manual](https://www.atarimania.com/2600/files/vcs_domestic_field_service_manual.pdf), 2600A schematic for revisions 16 and up.

Automated acceptance checks the board image, original aspect, clickable regions, separate card views, case close, viewport fit and no-WebGL UI. It uses real Three.js geometry with renderer/DOM doubles; it is not a visual browser sign-off.
