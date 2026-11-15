# Independent read-only challenge preview review

Reviewed 15 November 2026. This reviewer changed only `tests/test_world_challenge_preview.mjs` and `tests/test_world_challenge_view.mjs`. The preview, integration, CSS and Room-harness bindings were implemented by another worker.

## Result

**99/99 independent capsule tests pass**, with zero failures, cancellations, skips or TODOs:

- 25 existing strict capsule data tests.
- 27 new preview model and DOM tests.
- 39 view/lifecycle tests, including 13 new preview regressions.
- 8 existing actual Room/Foundry-controller integration tests.

Command:

`node --wasm-num-compilation-tasks=0 --no-wasm-tier-up --test --test-concurrency=1 tests/test_world_challenge.mjs tests/test_world_challenge_preview.mjs tests/test_world_challenge_view.mjs tests/test_world_challenge_room.cjs`

Final log: `preview-independent-capsule.log`. Source and test hashes: `preview-independent-source-sha256.txt`.

## Coverage

The independent preview fixtures verify exact outcomes for map edges, locked exit, signal collection, wall blocking, ordinary movement and victory. Only successful moves enter the map path. A 256-attempt blocked-only route has no route line or arrows, retains all attempts in text, and does not invent progress. A full overlapping 256-attempt route preserves attempt order, collects each signal once, and reaches the correct final tile. Bottom-right boundary geometry stays within the map.

Strict map, pixel and route bounds, malformed input, proof-bearing fields, hostile printable titles, accessors, sparse arrays and post-win directions are rejected or remain inert as appropriate. Validation happens before DOM construction. Derived data is deeply immutable and caller-independent. Rendered SVG uses the proper namespace and finite bounded geometry. The preview registers no action listeners, requests no focus, contains no active/network/embed controls and never interprets HTML.

Map and player have accessible names, complete text alternatives, explicit coordinates, and non-color-only markers. All pixel indices and all route attempts remain available in the expandable text version. Copy consistently identifies editor simulation rather than native proof. Color/forced-color CSS was inspected, not browser-validated.

Lifecycle tests verify exactly one preview per staged capsule; physical preview removal on Cancel, Replace, edit, invalidation, malformed/proof-bearing input and new reads; no stale resurrection from late completions; no hidden focus after cancellation or invalidation while the input remains available; no theft of outside focus; and safe failure if SVG rendering is unavailable. Review and rendering never automatically restore or download. Existing Room tests confirm dirty source and the live runtime remain unchanged, no compiler/native proof invocation is introduced, old verification cannot be imported, and restored routes require fresh verification.

## Finding resolved

The prior view could leave keyboard focus on a hidden review after an edit or external invalidation. The integrating worker now repairs focus only when it was still inside the review and the file control is available. Tests cover the review heading, the preview's text-details summary, outside focus and unavailable controls.

## Limits

These are pure data and deterministic DOM/controller tests. They do not establish actual browser rendering, physical device behavior, assistive-technology behavior, production Worker/CSP compatibility or a new native replay result. The broader Room suite and real-native tests, if run by the integrating worker, remain separate evidence. Before claiming rendered preview acceptance, inspect the exact candidate at desktop/mobile widths, expand the text version, test keyboard focus and cancellation, and confirm save/open/explicit-restore/fresh-native-verify in the supported browser runtime.
