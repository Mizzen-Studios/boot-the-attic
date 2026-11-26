# NES-CPU-07: visible solder relief under U5 and U6

Both the installed, solder-side-up assembly and the detached underside study model 80 observable solder joints in 3D: two rows of 20 under U5 (PPU) and two under U6 (CPU). The component face is unchanged. These are passive visual details rather than pin labels, drills, testpoints, continuity claims or electrically complete coverage.

The underlying photo is [Evan-Amos's public-domain CPU-07 underside donor](https://commons.wikimedia.org/wiki/File:Nintendo-NES-Mk1-Motherboard-Bottom.jpg), 5280 × 3690, SHA-256 `64d52d1dbedfd123a56780def11821ef4157694e4d88d701924d567e2cb1ae10`. The [pinned board registration](nes-cpu07-registration.json) identifies 40 U6 highlights independently on that exact donor. The U5 pair is measured in the same unreflected rear-image frame using rows (1777, 1315) to (2737, 1312) and (1778, 1617) to (2738, 1617). All 40 U5 observations passed three brightness thresholds (166/179/192), with at most 2.464 px centroid drift and 48.51–53.28 px adjacent spacing. The inverse projective registration used for the existing optical artwork maps both groups onto the component-face UV coordinates before each view's physical flip; no additional mirroring is applied. Bead height and width are illustrative.

To regenerate (Python + NumPy and Pillow):

```sh
python tools/pack_nes_cpu07_solder_joints.py REAR.jpg docs/pcb-evidence/nes-cpu07-registration.json src/nes-cpu07-solder-joints-data.mjs
```

No original image bytes are bundled. Other packages' solder, hidden routing and actual readings are not inferred.

## Expanded fitted IC coverage

The same rear donor now supports 145 additional visible solder contacts across U1 (24), U2 (20), U3 (15), U4 (24), U7 (16), U8 (16), U9 (14) and U10 (16), for **225 total** with U5 and U6. Each named row was assigned by projecting the original front donor's matching part envelope into the rear photograph and then reading the actual rear joint rows. No substitute revision was used. U3's rear-left joint on the first optical row is partly obscured by residue and was deliberately omitted rather than estimated; no connectors or passive-package pads are claimed by this pass.

The new rows use independent bright-pixel centroids at 166/179/192 within small circular windows, which exclude the neighboring joints even when a solder highlight extends off-axis. Retained samples move by at most 1.580 px across those thresholds; within-row pitches span 48.824–54.741 px. The registered coordinates are visual positions only, not a dimensioned manufacturing reproduction. The Three.js tests check all 225 instances against the laminate, both orientations, no overlap, and that none add a clickable target.

## Exposed connector solder fields

The same pinned rear photograph adds **66 exposed connector joints** on the
original board, for **291 joints** total in both viewing modes. P2 has 24 + 24
opposing centres, P4 six exposed centres (the residue-covered first land is
excluded), P5 seven and P6 five. Their differing body sizes and orientations
are visible on the donor. Connector footprints were cross-checked by mapping
the existing front-donor package locations through the same source
homography, then fitting only visible metal in separate local windows.
The model contains no inferred terminal at the first P4 position, nothing
under the P1 cartridge socket, and no additional RF-can or passive-pad detail.

The added relief remains in the one noninteractive solder batch. Three.js
checks keep the IC rows unchanged, verify all connector counts, axes and
plausible adjacent spacing, and verify laminate backing under every rendered
joint. Sizes are illustrations of the observed solder, not drill geometry,
pin numbering, or electrical continuity.

The CPU-07 reverse now includes another 32 isolated visible solder joints,
bringing the modeled donor total to 323. The additions are Q1–Q3 (three each),
X2 (three), TC1 (two), and the single-row RA1/RA2 arrays (13 and five).
Their fitted-side bodies indicate the approximate search area; the geometry is
placed from independently thresholded metal in the original registered rear
photo. RA2 stops at its fifth fitted contact, not the offset neighboring metal.
These are isolated, non-interactive solder bodies, not inferred routing or
electrical pin numbers. Front and reverse optical evidence does not establish
the location of obscured joints or the board's full connectivity.

## Passive and crystal anchor relief

The fitted passives now contribute **92 more independently observable contacts**
(44 two-terminal parts, plus X1's two terminals and two retaining-wire
anchors), for **415** solder bodies in both installed and detached views.
This includes the distinctive five paired capacitor positions next to P4,
the C14–C18 vertical bank, the crystal fittings, axial resistors, and FC1/FC2
filter parts. The source is the same exact-revision rear donor. These points
were matched against front-donor terminal projections and cropped same-board
photos, not a generic pad field. Each seed is checked in a small optical
window at three separate brightness thresholds; package orientation and
approximate pitch are preserved. Existing DIP, connector and support
coordinates are unchanged.

Not a continuity map: residue, obscured copper, and uncertain pad identity
are left unresolved. No synthetic links, vias or clickable targets were
added. Fitting widths/heights are still illustrative.
