# NES-CPU-07 ALPS RF module, photographed configuration

The [Evan-Amos top view](https://commons.wikimedia.org/wiki/File:Nintendo-NES-Mk1-Motherboard-Top.jpg) shows the exposed solder face and its fitted small packages, even though the donor image is the **mainboard top**. The [matched rear photograph](https://commons.wikimedia.org/wiki/File:Nintendo-NES-Mk1-Motherboard-Bottom.jpg) shows the shield marked **ALPS**, the reservoir capacitor showing through its round opening, and the original combined module's visible external sockets and selector. A precise factory module revision is not legible. No alternate ALPS PCB or clone has been substituted.

The 3D model shows the shield frame, large capacitor, package bodies and leads, rear socket envelopes, 42 hand-marked approximate small-package positions and 185 optical solder-relief candidates. The rear module board outline is proportioned from the visible silhouette, including the stepped extension. The optical path spacing and 180 dark isolation contour groups are derived from the pinned public-domain donor file by the included script. Patches of lighting and obscuration may survive as small omissions or artifacts. The contours show what the donor photograph makes visible, **not inferred net names or validated electrical connectivity**. Mesh geometry is displayed, not the original photo. External sockets, selector, cap and mounting features are approximations. The module's inaccessible opposite PCB face and its under-shield hardware are not reconstructed.

Rebuild from the original 4570×3330 Wikimedia JPEG with Python, NumPy, SciPy, Pillow and contourpy:
```
python tools/build_nes_rf_optical.py Nintendo-NES-Mk1-Motherboard-Top.jpg src/nes-rf-optical-data.mjs
```
Only the generated geometry data, model and provenance are distributed; the workbench-local QA raster is not served.
