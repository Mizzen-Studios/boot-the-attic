# IBM 5150 component-face optical routing

This view adds approximate visible trace artwork to the existing fitted 3D early
16–64 KiB planar, without drawing inferred connections. Routing comes from
[German's original 3206 × 2294 photograph](https://commons.wikimedia.org/wiki/File:IBM_PC_Motherboard_(1981).jpg),
CC BY-SA 3.0. The derivative binary artwork is available under the same license.
The original photograph is not displayed as the board in this view.

The extractor restricts the output to 36 manually bounded corridors, excluding
board edges, the bulk of fitted bodies and the independently measured 13 ISA
spans. It retains elongated contrast ridges on green substrate. The visible
parts of junctions can be interrupted by silkscreen, pins or lighting; neither
short gaps nor portions under components are filled by guessing. The output is
59,859 sampled pixels in a 1603 × 1147 one-bit mask. That is **not** a count of
traces or nets. The layer is not interactive. Rear routes and buried layers
remain absent.

Rebuild with Python, NumPy, Pillow and SciPy:
```sh
python tools/pack_ibm5150_optical.py german-original.jpg > src/ibm5150-optical-data.mjs
```
The input SHA-256 is pinned by the extractor so a later planar revision or
recompressed image is not substituted.
