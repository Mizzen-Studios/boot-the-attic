# NES route-proof integration, 13 November 2026

## Parent and scope

Integrated on private main parent `a130bb90cd594bea910668a1f89ec9d23e3ea11b`,
tree `88fb31cd605c412af400307082f02414f84b22a5`. The recent compact Library
opening and focus repairs are preserved byte-for-byte. Only the reviewed feature,
a one-line Room test harness import, discoverability links and evidence are added.

The product captures an authored World Foundry map, drawing and up to 256 recorded
attempts, compiles exact NES source with bundled ca65/ld65, then runs the production
JSNES core in a disposable Worker. Every initial/route checkpoint compares native
position, remaining signals, exact victory byte and map hash. The actual final
frame and exact source/cartridge identities are shown. A first mismatch stops
replay and is not presented as success. A matching incomplete route is not called
a win. Receipt downloads are unsigned local records, not external attestation.

The two genuine Kiro requests and exact original responses are retained in
`artifacts/kiro-world-native-proof-authorship/` below `vintage-workbench-ui`.
[Kiro authorship and separate review changes](KIRO-WORLD-NATIVE-PROOF-RUN.md)
explain the corrected draft and final contribution. The assistant implemented
Worker/client validation, UI, downloads and integration checks. No live Kiro
inference is needed for the native replay, and none was invoked by this integration.

## Independent local checks

- 37 explicit Node files: 388 tests passed, zero failures, cancellations, skips
  or TODOs. The actual Room harness additionally reports 157 deterministic
  internal integration cases. Counts overlap prior feature/library checks.
- Three current static-route Python checks passed with the existing CSP and
  loopback host policy unchanged.
- A second independent reviewer compiled ten deterministic maps with varied
  starts, exits, artwork and signal counts; all 640 route attempts plus ten boot
  checkpoints matched production JSNES and passed main-thread result validation.
- An independent default-map reference reached the exit after 32 attempts,
  including one blocked attempt, with 33 matching native checkpoints. This is
  Node-hosted execution evidence, not a browser claim.
- All 736 available runtime files remained identical to the frozen inventory
  after the combined tests. The full source tree additionally retains nine
  unavailable unchanged source archives by their exact parent references.

Evidence: `vintage-workbench-ui/artifacts/world-native-integration-20261113/`.
The independent replay helper is reproducible from the repository root with
`node --wasm-num-compilation-tasks=0 --no-wasm-tier-up --input-type=module < vintage-workbench-ui/artifacts/world-native-integration-20261113/independent-replay-open-maps.mjs`.

## Browser and publication evidence

Final bounded local browser acceptance is recorded separately in the same
artifact folder. Hosted acceptance is performed after publication and must be
reported against its exact origin and preview-build metadata rather than inferred
from local success. No physical-device, 3D room, all-route or other-machine
acceptance is implied by this NES-specific check.

### Completed local native-browser scope

A normal Chromium browser served the frozen combined source through the current
static server and CSP. The reviewer authored a valid map through the actual grid
controls, without a fixture upload or programmatic state injection. A seven-
attempt route matched eight native checkpoints, collected both signals and
reached the exit. The source, 40,976-byte NES cartridge and JSON receipt were
actually downloaded; their identities agreed with the UI and receipt. A separate
local compilation of the actual downloaded assembly reproduced the browser
cartridge byte for byte. The downloaded cartridge also independently replayed
to the same eight observed checkpoints and final frame hash.

Restart removed prior export controls. Cancel during compilation produced no
late receipt. A blocked one-attempt route matched while explicitly saying the
exit was not reached. A later move and close/reopen invalidated old results. The
original source editor remained unchanged. The proof, real frame and keyboard-
reachable exports also worked at an effective 385×372 CSS viewport using normal
window resize and 200% browser zoom, with no horizontal overflow. This is not a
physical mobile or touch test. The browser was restored to normal zoom afterward.
The exact bounded receipt, inventory and original downloads are retained with the
integration artifacts; hosted verification remains separate.

## Preserved limitations

This is a partial working copy: 3,167 unchanged parent files are unavailable
locally. The full clean-checkout aggregate and current licence-index checks cannot
be claimed passed. Complete parent Git references and unchanged manifest hashes
are preserved, including nine unavailable runtime/source archives. Historical DOS
captures regenerated by tests are excluded from the publication delta.

All 15 existing fail-closed/security preview overlay files remain unchanged.
The destination is the existing Vercel-login-protected preview, not production.
No paid resource, billing/security setting change, public release, competition
submission, or denied archive access is part of this work. Existing documented
release/licensing limitations remain open. No active hosted CI success is claimed.
