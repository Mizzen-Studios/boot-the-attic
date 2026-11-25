# Hardware teardown: case-mounted 3D exhibits

**Illustrative, not electrically verified.** See the [revision-specific reconstruction audit](PCB-RECONSTRUCTION-AUDIT.md) for unresolved source gaps and the criteria for complete boards.

Open a machine with the screwdriver between the repair books and the ghost jar. The cover lifts clear while the primary PCB remains on its mounts inside the lower case. Select a board for a closer look and hover or tap a component. The Game Boy offers the DMG-CPU-04 and LCD assembly; the Atari 800 offers motherboard, GTIA processor card and 16 KiB RAM card views. Click empty room space, Close case or Escape to return without resetting your program. Room controls → Explore hardware also offers a text-based guide and reference links without WebGL.

The boards are extruded meshes, not photographs on rectangles. In each view the front outline, selected mounting holes, footprint positions, orientations and principal hardware landmarks were traced using the photo named below. Parts such as ICs, sockets, shields, contacts, fuse clips, and the Game Boy accessory harness and battery spring are separate 3D geometry. The main PCB is seated on standoffs aligned with the modeled mounting holes. The model shows an educational cutaway: shields and drive/card assemblies that would obscure the board are omitted or offered separately, so the animation is not a literal disassembly sequence. Device and board variants are not interchangeable: e.g. the C64's VIC-II is represented by the visible shield rather than an invented chip on top. The mainboards include selected visible copper runs and passive footprints traced from the same revision photographs. Runs stop where obscured; the artwork is not a complete connectivity map. Axial, ceramic and SMD bodies have modeled leads or terminations but no inferred values. Mechanical heights are estimated from component families, not measured; unverified passives, hidden copper and unseen parts are not modeled. The Game Boy LCD, bezel and controls stay aligned on the lifted front assembly, and the removed LCD is unpowered. These are documented visible-side reconstructions, not complete restoration CAD.

## Image credits and reuse

These are reference photographs, not textures in the 3D view. The retained WebP references were converted from thumbnails and stripped of metadata without changing composition. The code's licence does not replace the licence of any photo. CC BY-SA applies to the corresponding image and its adaptations. Photo credits are also displayed in the feature.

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

- [NES disassembly photographs](https://www.ifixit.com/Guide/Nintendo%2BEntertainment%2BSystem%2BDisassembly/143046) and [NES-CPU-07 component map](https://boardmaps.silvestron.com/nintendo-entertainment-system/NES-CPU-07) and [NES architecture overview](https://www.nesdev.org/wiki/Before_the_basics).
- [Same-revision DMG-CPU-04 and DMG-LCD-06 component report](https://gbhwdb.gekkio.fi/consoles/dmg/gekkio-1.html). The [Gekkio schematic](https://github.com/Gekkio/gb-schematics) depicts the later DMG-CPU-06, not the photographed board.
- [Commodore service manual](https://zimmers.net/anonftp/pub/cbm/c64/schematics/manual-html/contents.html), board family 250407, schematic 251138.
- [Sinclair 48K service manual](https://markfixesstuff.com/wp-content/uploads/2026/11/Sinclair-ZX-Spectrum-48K-Service-Manual.pdf), including supplements for Issue 4B.
- [IBM 5150 hardware maintenance manual (cover and chassis)](https://computermuseum.informatik.uni-stuttgart.de/ftp/mirrors/www.minuszerodegrees.net/manuals/IBM_5150_Hardware_Maintenance_and_Service_6025072_AUG81.pdf) and [IBM 5150 Technical Reference, August 1981](https://retrotechwiki.com/IBM_PC_5150_Technical_Reference_(August_1981)), including the 16–64 KB board logic diagrams.
- [Atari 400/800 Field Service Manual](https://www.atariverse.com/files/technical/Atari%20400-800%20Field%20Service%20Manual%20%28Updated%29.pdf) and [Atari part-number list](https://www.atarimania.com/documents/Atari_Authorized_Service_Center_Manual.pdf).
- [Atari 2600/2600A Field Service Manual](https://www.atarimania.com/2600/files/vcs_domestic_field_service_manual.pdf), 2600A schematic for revisions 16 and up.

Automated acceptance checks board thickness, no photo texture, original aspect, clickable packages, separate card views, case close, viewport fit and no-WebGL UI. It uses real Three.js geometry with renderer/DOM doubles; it is not a visual browser sign-off.
