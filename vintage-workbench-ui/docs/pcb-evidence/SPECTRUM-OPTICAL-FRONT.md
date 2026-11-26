# ZX Spectrum Issue 4B: optical component-side copper
The visible 3D plate now carries a binary apparent-copper map with 364 connected
contrast regions, 103,098 pixels in a 1,920 × 1,156 sampling frame. The original
photograph is not the texture: only the one-bit cutout is used, on a separate
plate-clipped mesh, with scene material and lighting. Copper is not clickable.
The 12 existing independently checked spans remain separate geometry.
The new group repositions four existing support DIP bodies and fills four omitted
support DIPs, the visible power socket and the round power coil/can envelope.
All ten approximated 3D packages use frame positions rather than invented BOM
references. The prior 120 observed passives and 16 DRAM packages remain.

Source: [Fernando Sáenz / AUIC Oficial, Sinclair ZX Spectrum Issue 4B Motherboard
(Public Domain Mark)](https://commons.wikimedia.org/wiki/File:Sinclair_ZX_Spectrum_Issue_4B_Motherboard.jpg),
5,393 × 3,248, SHA256
`7353106cd19f60e50dcca532f4932a610405ca0784690b32934fa382b2fad378`.
Component placement uses the same scaled frame as the installed Spectrum.
Run with Python / Pillow / NumPy / SciPy:
```sh
python tools/pack_zx_issue4b_optical_front.py donor.jpg > src/spectrum-issue4b-optical-front-data.mjs
node --test tests/test_spectrum_optical_front.mjs
```

The extraction limits candidate pixels to the visible board and applies hand-drawn
fitted body exclusion windows, local brightness/saturation thresholds, and
horizontal, vertical and 45° line openings. The effect emphasizes long ridges and
suppresses package edges and legend, though some non-copper contrast can remain.
The region count measures algorithm output, not electrical nets or original
trace counts. Weak tracks, covered pads, through-hole plating, obscured copper,
and the reverse are not reconstructed by this pass. No unlicensed PCB recreation
or other Spectrum revision is in this dataset. Do not use as a continuity map or
repair reference.
