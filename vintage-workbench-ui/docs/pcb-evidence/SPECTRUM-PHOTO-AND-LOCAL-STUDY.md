# ZX Spectrum Issue 4B coverage and prototype

## Normal room mode: original-photo geometry

The release path uses the already archived Fernando Sáenz / AUIC Oficial
[Public Domain Mark photograph](https://commons.wikimedia.org/wiki/File:Sinclair_ZX_Spectrum_Issue_4B_Motherboard.jpg)
(960×578 working image, Git blob `93b991a…`). Visible passive body anchors
and footprints were marked in the existing scene's frame. There are 120
passive bodies: 75 tan axial components, 16 visibly red axial capacitors,
11 electrolytics, 11 diode-shaped parts and seven ceramic bodies.
The 16 DRAM bodies use the same crop, retaining the Lower RAM and Upper RAM
learning groups. Passive identifiers are local observation IDs, not
manufacturing refdes. Package heights, colors, leads and band colors in
the model are illustrative, not exact value or polarity measurements.
Coverage excludes occlusion by the heatsink/RF module and visually
ambiguous packages. Three separately checked original top copper
fragments remain present. No replica data is required.

```sh
python tools/pack_zx_issue4b_photo_passives.py src/teardown-photos/spectrum.webp > src/room-spectrum-observed-passives-data.mjs
node --test tests/test_spectrum_photo_passives.mjs tests/test_spectrum_observed_front_copper.mjs
```

## Optional, local-only replica route study

Only use your own copy of the CAD and where you have the necessary rights.
The author flags coil and modulator placement; the licence to redistribute
their design or our derived routing payload has not been verified.
Do not publish the generated payload, rendered study, or bundle it into the app.

The optional renderer accepts injected data instead of importing it.
Use KiCad 9's Python `pcbnew`, and generate your own local data:
```sh
/usr/bin/python3 tools/extract_zx_issue4b_study.py /path/to/pinned-replica.kicad_pcb > src/room-spectrum-complete-data.mjs
python -m http.server 8778 --bind 127.0.0.1
```
Open `http://127.0.0.1:8778/local-spectrum-study.html`, click Load my local
replica study, then select either face. The pinned file is Ian Bremner's
Issue 4B recreation at `f011802faa84f648caadfcc677cacde6a33d442b`, SHA-256
`fae744a0c7e91b8d7780d9616b9db05836243805189a62d1e1d1ca0ae9bc0f16`.
The 190 bodies estimate every CAD footprint except its nine uncertain or
non-fitted records (eight ambiguous jumper/header sites and a pad-only
edge connector); they are not a claim of 190 verified factory bodies. All
5,111 explicit CAD track segments are displayed on their assigned sides,
along with simplified copper shapes from 904 pad records and 429 vias.
The eight legacy-filled zones, any actual copper missing from the
reproduction, solder mask, plated hole walls and internal electrical
connections are not shown. Some parsed keep-out/footprint shapes do not
match the photographed donor; the older Gerbers and CAM drills are not
mixed into this study. No actual net identity is asserted.
