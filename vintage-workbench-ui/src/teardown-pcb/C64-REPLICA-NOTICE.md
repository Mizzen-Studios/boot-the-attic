# C64 Rev. B replica visual study: licence, source and changes

This display uses the [bwack C64 250407 Replica KiCad project (pinned release revision)](https://github.com/bwack/C64-250407-Replica-KiCad/tree/9bf17bb868248b12fb12210d66be3a37ec4ab832) by bwack and upstream contributors. That design's [license](./C64-COPYING.txt) is CERN Open Hardware Licence 1.2. The upstream project remains the original Documentation Location; its native PCB digest is SHA-256 `77a929c5f9506e355429bd419ba7c7db1057dd6a577b0631bda4fe4b49c10ed7`.

Modified by Boot the Attic contributors on 2026-11-26: converted the two copper/mask layers to neutral educational appearance surfaces in the exhibit photo datum, clipped them to the display plate, and omitted original-photo-observed contact and cassette-tail regions from the replica top layer. Generated an approximate 3D body for each named CAD footprint not already represented, applying separately measured XY overrides for eight visible original parts. No change to the native PCB file, and no claims about actual layer thickness, unverified package dimensions, donor factory assembly, or manufacturing-suitable artwork.

The reproducible native sources for the modified scene documentation are in [the C64 replica scene source packet](./c64-replica-scene-source.zip). It includes the original unmodified KiCad board, exact licence, conversion and rendering source, and selected optical-override evidence. This location and the project repository are the Documentation Location for the modification. The derived copper/mask visual layers and placement documentation are under CERN-OHL-1.2. The site's other assets and software are not retroactively licensed under it.

Reference for original photographed positions and overrides: [Sven Petersen's original WG A 47284 component-side photograph](https://commons.wikimedia.org/wiki/File:0430_-_C64_Mainboard_ASSY250407_RevB.jpg), CC BY-SA 4.0. No source photograph is embedded in either texture or bundled into the source packet. The other PAL serial is comparison material, not substituted into this exhibit. All rights and trademarks in upstream notices remain unaffected.

## Rebuild

From the extracted packet, run with KiCad 9's Python (pcbnew, NumPy and Pillow), then use the project's normal JavaScript runtime:

```sh
python export_pcb_contours.py 250407_.kicad_pcb contours.json \
  --sha256 77a929c5f9506e355429bd419ba7c7db1057dd6a577b0631bda4fe4b49c10ed7
python export_c64_250407_replica_scene.py 250407_.kicad_pcb contours.json \
  c64-250407-wg-power.json c64-250407-wg-filter.json generated replica-scene.json
```
