# NES-CPU-07: visible solder relief under U5 and U6

Both the installed, solder-side-up assembly and the detached underside study model 80 observable solder joints in 3D: two rows of 20 under U5 (PPU) and two under U6 (CPU). The component face is unchanged. These are passive visual details rather than pin labels, drills, testpoints, continuity claims or electrically complete coverage.

The underlying photo is [Evan-Amos's public-domain CPU-07 underside donor](https://commons.wikimedia.org/wiki/File:Nintendo-NES-Mk1-Motherboard-Bottom.jpg), 5280 × 3690, SHA-256 `64d52d1dbedfd123a56780def11821ef4157694e4d88d701924d567e2cb1ae10`. The [pinned board registration](nes-cpu07-registration.json) identifies 40 U6 highlights independently on that exact donor. The U5 pair is measured in the same unreflected rear-image frame using rows (1777, 1315) to (2737, 1312) and (1778, 1617) to (2738, 1617). All 40 U5 observations passed three brightness thresholds (166/179/192), with at most 2.464 px centroid drift and 48.51–53.28 px adjacent spacing. The inverse projective registration used for the existing optical artwork maps both groups onto the component-face UV coordinates before each view's physical flip; no additional mirroring is applied. Bead height and width are illustrative.

To regenerate (Python + NumPy and Pillow):

```sh
python tools/pack_nes_cpu07_solder_joints.py REAR.jpg docs/pcb-evidence/nes-cpu07-registration.json src/nes-cpu07-solder-joints-data.mjs
```

No original image bytes are bundled. Other packages' solder, hidden routing and actual readings are not inferred.
