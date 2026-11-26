# NES-CPU-07 laminate and aperture photographic study

This is a reconstruction of the **observed boundary sections**, not a complete board outline for manufacturing or an installed fit claim. It uses only the original [component-side donor](https://commons.wikimedia.org/wiki/File:Nintendo-NES-Mk1-Motherboard-Top.jpg) and [matched solder-side donor](https://commons.wikimedia.org/wiki/File:Nintendo-NES-Mk1-Motherboard-Bottom.jpg) by Evan-Amos (public domain). The input images are not vendored.

- **20 named boundary sections.** These cover the recessed top rim and its tabs, two expansion-port reliefs, the RF-side setback, more of the bare laminate edge beside the metal RF housing, and the two lower outer edges. The rectangular lower edge recess behind the black connector on the solder side is observable from the component side, so it is measured there rather than guessed from a connector edge.
- **1,376 of 1,585 sampled scanlines** had a stable edge across all three colour thresholds and belonged to continuous chains. The threshold cutoff acceptance limit is five raw pixels. A simple perpendicular-error simplifier retains all disconnected runs; it does not bridge missing samples or close a fabricated polygon. At white backgrounds, the narrow greens separate the laminate from backdrop. Beside neutral metal and on the connector recess, lower chroma thresholds account for less saturated laminate.
- **Nine aperture centres and visible opening spans** are measured independently on both pinned photographs using three white thresholds, with at most 2 px allowed centroid drift. The recorded spans measure the photograph's aperture light path, not a PCB drill operation or new caliper dimensions. Two are partially aligned through the black expansion connector flanges and explicitly marked. The shiny inner copper and other opaque or blocked apertures are not interpreted as known openings. No fastener function is inferred.
- **Two lower edge holdouts not used in the projective fit.** The component-side right and left lower segments project to counterpart solder-side left and right lower edges. On 17 jointly supported probes per overlap, maximum vertical residuals are 11.387 px and 1.836 px in the raw solder frame (RMS 4.353 and 1.018 px respectively). These are photographic registration residuals, not installed-fit error.

The donor pair and aperture datum are pinned by SHA-256. Arc symmetry, hidden corners, solder land contours, mounted case heights, thickness, screws and stand-offs are unresolved. Gaps in the diagram are intentional. The mapping is in donor image pixels and is **not** calibrated for fabrication. Do not use unknown joins or optical aperture diameters as case fixture geometry.

## Reproduce

From `vintage-workbench-ui`, with Python 3.10+, NumPy, SciPy and Pillow:

```sh
python tools/export_nes_cpu07_optical_laminate.py front.jpg rear.jpg \
  docs/pcb-evidence/nes-cpu07-registration.json > nes-cpu07-optical-laminate.json
python tools/verify_nes_cpu07_optical_laminate.py front.jpg rear.jpg \
  docs/pcb-evidence/nes-cpu07-registration.json nes-cpu07-optical-laminate.json
```

Regression checks verify the exact evidence snapshot and repeated generation, reject swapped face inputs and modified registration evidence, reject a parallel candidate in empty background, and verify the retained chains, aperture counts, and independent overlap bands.
