# See an imported challenge before replacing it

This separate change builds on `1d4f85d4dbba1690d9c670306a338ee56f5d316d`. It adds a read-only map, player drawing and recorded-route preview to the existing staged challenge review. Opening a file still changes nothing. Replace and Cancel remain explicit.

The original map shows the start, finish, exit, signals and walls. Only successful moves draw arrows and path segments; blocked attempts never appear to pass through a wall or locked exit. An expandable text version gives every map tile, pixel index and attempt, including blocked reasons, coordinates and remaining signals. Revisited paths are resolved by the ordered attempt list. All results are labelled editor simulation, not native proof.

## Genuine Kiro work and reviewed changes

One new Kiro CLI 3.1.0 tool-free implementation session generated the original model/SVG renderer, CSS proposal and integration advice. Its exact prompt packet, original response and unsigned execution record are retained beside this note. It did not run tests or modify files itself. The record identifies the exact base commit and input source SHA-256s; its `baseTree` field is a descriptive label, not a Git tree object or cryptographic attestation.

Engineering integrated the renderer, shortened redundant presentation copy for the narrow panel, kept the start outside the numbered attempts, and corrected hidden-review focus on invalidation. Focus moves only when it was still inside the removed review and the file input remains available; newer outside focus is not stolen. The independent reviewer authored tests, not runtime code.

The renderer validates a fresh immutable capsule before building detached DOM. It uses SVG namespace elements, numeric bounded geometry and textContent, with no HTML parsing, IDs, external SVG references, network calls, action listeners or native compiler imports. A new read, edit, Cancel, Replace, close or malformed file physically removes stale preview DOM. The schema and 16 KiB / 256-attempt bounds are unchanged. Nothing from the preview can create a native proof.

## Verification

- 99/99 independent capsule tests pass: 25 existing data, 27 new preview, 39 view/lifecycle and 8 actual Room-controller-double cases. Zero skips or failures.
- Existing 157-case deterministic Room baseline passes with the new SVG document operation and module binding.
- All four real ca65/ld65 WASM + production JSNES capsule tests pass again, including saved roundtrip identities, locked exit/signal/victory, changed drawing, incomplete routes and forged-proof rejection.
- Real Chrome on the existing reconstructed local runtime: reopened the actual saved challenge file, inspected map/player/route SVGs, expanded the complete text alternative, then Cancel removed the preview and returned focus to the file input. Source remained unchanged.
- Reopening that same file again and explicitly replacing removed the preview and displayed “Restored challenge has no native proof.” Explicit Verify route on NES ran the production Worker and matched five checkpoints for four attempts, including one blocked move. It still had three signals remaining, so no win was claimed.
- Actual screenshot shows the preview contained within the narrow desktop side panel, including the read-only map and player. The existing Full workspace control was used for the clearest inspection. This is not physical-mobile, screen-reader, forced-colors, WebGL or hosted-candidate acceptance. Those remain separate checks. No full clean-checkout aggregate gate is claimed.

Native browser identities remained the same as the original four-attempt capsule: cartridge `6ab528742b52507d1fd004dc515a1144427f34b553fde599c191d0d055022733`, source `326c58ee56a7c9f948efd8ecfcdfc2456e7524d8177ee9533efe8075d7193466`, input `2b2eda3d0c0b873dce7ee8729caebf1b21eca237c77e5d31447c86eb2b93551e`. This round’s UI displayed the matching prefixes; the full identities were recorded in the preceding capsule browser acceptance. This is a local unsigned observation, not an authenticated imported receipt.

The independent review report and logs are in `kiro-capsule-preview-20261115/`. Color-independent shapes, text alternatives and forced-color rules were inspected in source; no assistive-technology certification is claimed.

## Free-plan check

Authenticated Kiro portal showed Free at $0/month before and after generation. Promotional usage changed from 23.27 to 25.04 of 4,000, leaving 3,974.96 with 47 days shown. These are estimated portal totals, not exact request billing. No plan, overage or payment setting was changed. No public release or contest submission is part of this patch.
