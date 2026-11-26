## ZX Spectrum Issue 4B: observed front copper in the room

This change adds only three static, front-facing silhouettes beside IC6.
They come from [Pera Putnik's original Issue 4B reference](https://k1.spdns.de/Vintage/Sinclair/82/Sinclair%20ZX%20Spectrum/PCB%20Images%20%28orthogonal%29/XL/ZX%20Spectrum%20PCB%20issue%204B%20%5BPera%20Putnik%5D%20wHS.jpg),
not a reproduction CAD file. The extraction ends before uncertain joins
and does not label nets or manufacturing dimensions. No third-party
photograph is added to the package.

The original optical outlines were locally registered into the current
960×578 Fernando Sáenz / AUIC preview photo frame, Git blob
`93b991a08965d22842f28617ef19e2cc3aaee3a4`. Eight visible
correspondences fit within 1.19 target px; the two withheld trace turns
compare within 0.81 px. All projected boundary vertices and triangle
centres are on unoccluded laminate in the existing rendered board.
The offset is only a z-fighting correction, not copper thickness.
The surface mesh has no raycast target, actions, nor shadows.

A fourth observed clipped diagonal between IC7 and IC6 remains offline:
the existing generic RAM bank overlaps its target coordinates. All 39
boundary samples hit an existing black package instead of laminate.
Keep that patch out of the room until the RAM bodies and pins can be
refitted to the exact photo. No component, camera, shell geometry or
click behaviour was changed to force it into view.

Pack with NumPy:

```sh
python tools/pack_zx_issue4b_runtime.py src/teardown-photos/spectrum.webp zx-issue4b-ic6-copper.json > src/room-spectrum-front-copper-data.mjs
node --test tests/test_spectrum_observed_front_copper.mjs
```
