## ZX Spectrum Issue 4B optical front-surface proof

An offline study of Pera Putnik’s photographed Issue 4B motherboard. It
contains four independently named, noninteractive surface patches, not a
complete board: the three conservative IC6 east fanout masks and a short
diagonal visible in the IC7–IC6 gap. The last mask covers 38/37/34 pixels
across the three thresholds. No repairs are visible in these two local
regions; this is not a certification of factory history. No photograph is
embedded in the GLB, and permission to redistribute the reference image
has not been established.

The local display scale, 11.3048 px/mm, comes from the separate 16-DIP
landmark study calibrated to nominal 2.54 mm lead spacing. Photo pixel
(26,1511) is the arbitrary study datum; photo x/y maps to GLB X/Z in metres,
with the optical sheet at Y=0 and front-facing normal +Y. The surface is
not a thickness or manufacturing map, and omitted copper, pad locations,
solder edge/roughness, net identity, underside and internal connectivity
are not inferred.

Reproduce with Shapely 2.1+ and Pillow:

```sh
python trace_zx_issue4b_ic6.py putnik.jpg > zx-issue4b-ic6-copper.json
python trace_zx_issue4b_ic7_margin.py putnik.jpg > zx-issue4b-ic7-margin-copper.json
python build_zx_issue4b_front_mesh.py zx-issue4b-ic6-copper.json zx-issue4b-ic7-margin-copper.json new.glb
python -m unittest -v test_zx_issue4b_front_mesh
blender -b -P render_zx_issue4b_front.py -- new.glb new.png
```

The builder does not accept unregistered new donor hashes, and serializes
each exact geometry input’s SHA-256 and the original photo SHA, scale,
origin and limitations as GLB metadata. The binary tests verify coverage
area against the identified photo mask, positive front face winding,
consistent normals, no overlap, deterministic output and safety on a
wrong-revision input. This is a local proof, not a preview release.
