# NES-CPU-07 visible component and route coverage

Adds 89 individually modelled visible bodies on the exact [Evan-Amos NES-CPU-07 component-side donor](https://commons.wikimedia.org/wiki/File:Nintendo-NES-Mk1-Motherboard-Top.jpg), not a CPU-09/10 layout: 10 ICs, 73 other fitted bodies, and six connector or assembly envelopes (including P3 RF can). Coordinates are hand-picked in a proportional viewing copy of the original photo; original donor SHA, dimensions and crop mapping are in the data module. Values, pin form/placement, body heights, capacitor leads and module fit are visual approximations, not physical measurements. Refdes labels are used where readable; other parts use optical IDs. P3 internals, black/opening shadows, underside fitted parts, obscured components and the distinct SW-02's fitted switches are not counted or inferred.

Includes two approximate 1-bit visible copper masks, packed into 120.9 KB JS. Generated only from the donor's green-mask contrast and the previously checked rear-to-front registration. No photo imagery, schematic-derived electrical edges or unrelated revision were added. The plate's actual shape clips both layers to the body and holes. Fifteen independently checked rear tracks remain separate geometry, displayed above the rear mask. Other apparent paths can be incomplete, disconnected, or too close to neighboring traces; no electrical connectivity or full underside claim follows from the mask.

## Integration

- Place `nes-cpu07-component-data.mjs`, `room-nes-cpu07-components.mjs`, `nes-cpu07-optical-surface-data.mjs` and `room-nes-cpu07-optical-surface.mjs` under `vintage-workbench-ui/src/`.
- Apply `apply_hook.py src/room-board-mesh.mjs tests/fixtures/room-scene-harness.cjs` to an unmodified board/harness (once). This bypasses existing placeholder front component marks for NES only, keeping its laminate, all six interactive hotspots/tints, and all other systems.
- On the separate checked underside implementation, apply `apply_optical_rear.py src/room-nes-cpu07-rear.mjs` (once). No change to that view's underlying contours or 15 exact path spans.
- Apply `apply_optical_scope.py src/room-board-photos.mjs` once to disclose what the layers and models represent. Existing native UI status check should verify the new visible-coverage copy instead of the old blanket omitted-routing message.

## Verify

```sh
node --test tests/test_nes_cpu07_visible_coverage.mjs tests/test_nes_cpu07_rear_runtime.mjs
node tests/test_room_teardown.cjs
python tools/verify_nes_cpu07_optical_inputs.py front.jpg rear.jpg \
  docs/pcb-evidence/nes-cpu07-registration.json \
  docs/pcb-evidence/nes-cpu07-optical-front-rear.json src/nes-cpu07-optical-surface-data.mjs
```

All 89 positive-volume components centre exactly on their inventory coordinates. The six app hotspots remain reachable. The layer has no selectable regions; resource disposal is tested. Reproduced byte-identically; wrong donor or modified fit is refused; 1,458 of 1,505 sampled verified path positions were detected within one texture pixel, with the independently checked gap control rejected. This is a sparse numerical check of the broad mask, not a count of complete net routes. 
