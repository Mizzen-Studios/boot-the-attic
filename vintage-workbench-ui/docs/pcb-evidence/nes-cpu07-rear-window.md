# NES-CPU-07: original rear optical trace window

Eight visibly continuous paths across distinct solder joints, above the cartridge connector in the original **NES-CPU-07** solder-side photograph. The identifiers A–H are optical study IDs, not schematic net names. No CPU-09/10 donor or replica Gerbers were used.

The extractor pins Evan-Amos's [public-domain solder-side image](https://commons.wikimedia.org/wiki/File:Nintendo-NES-Mk1-Motherboard-Bottom.jpg), SHA-256 `64d52d1dbedfd123a56780def11821ef4157694e4d88d701924d567e2cb1ae10`. The image is not vendored. Path bends and endpoint solder-body centres are selected in source pixels. An independent sampling stage checks the intensity profile through the green masked copper of every segment, compares it against both nearby clearance margins, and checks for a locally metallic endpoint. In total the eight paths had contrast over the 27-level threshold at 98.5–100% of 3,676 distinct segment-profile positions; each route's median optical width was 5–6 pixels. The generator tests for intersecting study polygons; a deliberately shifted path in the dark gap and one modified input byte are rejected. Repeated JSON and GLB outputs were identical.

The GLB is a 12 kB rectangular local **study window**, not the original board outline or a replacement for any fitted scene geometry. It has 240 copper triangles in eight disjoint polygons, with copper face only; insulated masked routes are drawn as solids to make the route layout visible. The rendering scale is approximate (20 px/mm, from adjacent DIP spacing assuming 2.54 mm pitch). The display carrier's thickness, smoothed widths and ends have no manufacturing meaning. Continuity, pad/drill detail, obscured routing, side mating and original chassis fit remain unverified.

## Reproduce

From a scratch directory, with Python 3, NumPy, Pillow and Shapely 2 and the repository's normal Node exporter dependencies, run:

```sh
python /path/to/export_nes_cpu07_rear_window.py original.jpg nes-cpu07-rear-window.json contours.json
node /path/to/tools/build_pcb_mesh.mjs contours.json nes-cpu07-rear-window.glb
PYTHONPATH=/path/to/exporter/directory python /path/to/verify_nes_cpu07_rear_window.py original.jpg
blender -b -t 4 -P /path/to/render_nes_cpu07_rear_window.py -- nes-cpu07-rear-window.glb nes-cpu07-rear-window-render.png
```

The verification script also makes a source-photo overlay so the paths can be checked visually. The Blender render contains no photo.
