# NES-CPU-07: north and east solder-side windows

The [original Evan-Amos rear photograph](https://commons.wikimedia.org/wiki/File:Nintendo-NES-Mk1-Motherboard-Bottom.jpg) of NES-CPU-07 gives four more visibly continuous tracks (N1–N4) in the upper area and three (E1–E3) near the opposite side. No CPU-09/10 replacement geometry or presumed connection paths are used. The IDs are study labels, not schematic net names. The seven paths use 2,384 cross-sectional measurements from unchanged donor pixels, with 98.2–100% support per path and widths of 6–7 photo pixels. The smallest in-window clearances between reconstructed polygons are 7.94 px north and 27.177 px east. A deliberately shifted path through the clearance gap is rejected. Two independent GLBs have 122 and 80 copper triangles respectively. Like the first-pass window, their plain rectangles are display carriers only. The metric viewing scale is estimated independently for each window from adjacent DIP spacing assuming a 2.54 mm pitch.

All 15 rear tracks, including the first-pass cartridge-connector window, are also mapped to the exact [component photo of the same board](https://commons.wikimedia.org/wiki/File:Nintendo-NES-Mk1-Motherboard-Top.jpg). The mapping reverses handedness and inverts the already-fitted front-to-rear transform. It predicts four independently held-out mounting apertures within 12.64 component pixels and 12 separately marked visible component-side pad/lead bodies across six new paths within 9.352 pixels. The predicted locations are stable to 0.078 px across the three threshold fits. This last number describes threshold sensitivity, not positional error. For the two E1 endpoints the opposite face is occluded under the package, so those endpoints have not been visually verified on the component side. E3 begins at the visibly connected solder body edge, not a claimed drill centre.

The mapped paths remain **rear geometry**; do not draw them on the component face. Do not interpret the photographed arrangement or cross-face registration as verified electrical continuity, package geometry, drill art, PCB stack-up, connector height, or chassis fit. Neither source photo is vendored.

## Reproduce and check

From `vintage-workbench-ui`, with Python 3.10+, NumPy, Pillow and Shapely 2, Node and the existing Three.js dependencies:

```sh
work=/tmp/nes-cpu07-optical-extended
python tools/export_nes_cpu07_north_east.py rear.jpg "$work"
for face in north east; do
  node tools/build_pcb_mesh.mjs "$work/nes-cpu07-${face}-contours.json" "$work/nes-cpu07-${face}.glb"
done
python tools/register_nes_cpu07_optical_windows.py \
  docs/pcb-evidence/nes-cpu07-registration.json \
  docs/pcb-evidence/nes-cpu07-rear-window.json \
  "$work/nes-cpu07-north-east.json" front.jpg > "$work/nes-cpu07-optical-front-rear.json"
python tools/verify_nes_cpu07_north_east.py rear.jpg \
  docs/pcb-evidence/nes-cpu07-registration.json \
  docs/pcb-evidence/nes-cpu07-rear-window.json front.jpg "$work"
```

The projection CLI checks the SHA-256 values of the already-verified face registration and two exact route evidence sources, and the front photo. The extraction CLI pins the original rear JPEG. The GLBs are reproducible byte-for-byte under the same exporter/tool versions, SHA-256:
- north: `4b893ad13a161a652b4367d86024eaefa83575893d4cb6bbe5cfc2b785485137`
- east: `75d088609cb731acca9d3cdb4030b7828773e90c294760e699e275ec80997317`
