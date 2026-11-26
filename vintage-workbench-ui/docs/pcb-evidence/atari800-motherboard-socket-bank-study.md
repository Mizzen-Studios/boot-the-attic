# Atari 800 socket placement GLB study

The source is the existing `atari800-motherboard-socket-bank.json` evidence (Dale Mahalko's [original Atari 800 disassembly photo](https://commons.wikimedia.org/wiki/File:Atari_800_-_Internal_components_-_laid_out_flat.jpg), [CC BY-SA 3.0](https://creativecommons.org/licenses/by-sa/3.0/)). The tool adds hand-digitized projected housing and mouth outlines to the already checked centres and ears. The original photo is not bundled. No 800XL or reconstruction/clone geometry is used.

This offline geometry preserves five separate connector groups (CPU, three RAM, and front ROM), 116 observed spring centres as markers, and 10 observed ear centres. The five housings each have a recessed mouth and two through openings. Source coordinate values, citation, licence, and limitations are attached as GLB metadata. The asset is for noninteractive evidence and remains out of the runtime.

The actual photo is oblique, so this is **not a calibrated board-plane fit**. Depth, housing height, ear-hole diameters, marker shapes, material and backing plane are proxies. No calibrated close side view or original dimensioned detail establishing card seating depth or cage clearances was found. Contact numbers, the second spring face, electronics, traces, and the mainboard outline are not reconstructed. The backing is just the optical crop plane.

```sh
EVIDENCE=docs/pcb-evidence/atari800-motherboard-socket-bank.json
blender -b -t 3 --python-exit-code 2 -P tools/build_atari800_socket_bank_study.py -- "$EVIDENCE" sockets.glb sockets.png
python tools/verify_atari800_socket_bank_study.py "$EVIDENCE" sockets.glb
```

The build checks every depicted spring lies within the mouth contour, each bore remains within its own shell and all five housing meshes are manifold. The verifier checks the exported optical marker translations and ear anchors, group count, source digest and noninteractive metadata. An unrelated RAM card evidence file was rejected without writing output. Housings and mouth outlines were visually overlaid on the source crop as a check.
