# NES-CPU-07 underside study

"CPU-07 underside" is a 3D-only, turned-over display view of the current NES proxy laminate. It leaves the assembled component view unchanged and adds exactly the 15 already recorded original rear paths. The display does not describe factory standoffs, chassis fit, drill diameters, net identity, other traces, plating, or the parts and finish of the original back. This is not a complete PCB.
 
## Reproduction and checks

- Regenerate `src/nes-cpu07-rear-paths.mjs` with `python tools/pack_nes_cpu07_rear.py docs/pcb-evidence src/nes-cpu07-rear-paths.mjs` (NumPy and Shapely 2). The five pinned evidence files are the aperture homography, both path batches, the independent endpoint comparison, and the laminate study. Specifically, the packer repeats the donor mapping for each centreline point and rejects dimension or pin drift and aperture collisions.
- One planar geometry contains the 442 triangles for the proper rear face. The runtime validates the full rings against the same actual proxy outline and sampled hole contours used for the extruded support. It rejects invalid polygons, boundary crossings, and holes covered by a polygon before the rear view is built. Its colour is illustrative, not a claim about the original mask. It adds no mouse/touch hotspots.
- `node --test tests/test_nes_cpu07_rear_runtime.mjs` independently raycasts from above every copper triangle to the actual support. It checks real rendering side, handedness against two mapped donor terminals, and negative fixture inputs. `node tests/test_room_teardown.cjs` checks the complete interaction sequence.
- The raw [component-side](https://commons.wikimedia.org/wiki/File:Nintendo-NES-Mk1-Motherboard-Top.jpg) and [solder-side](https://commons.wikimedia.org/wiki/File:Nintendo-NES-Mk1-Motherboard-Bottom.jpg) photographs are in the public domain (Evan-Amos). The rear runtime view does not display or require those images.
