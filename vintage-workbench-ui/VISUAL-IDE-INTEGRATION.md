# Visual hardware and modern workbench integration

Private checkpoint, 2026-11-06. The exact package is Git HEAD plus the complete
`MANIFEST.json`. Based on `354d882`, retaining all three source histories:

- Modern code workbench `70ad00b`: real source editing, explorer, commands,
  build output and truthful save/build/run state on the physical PC display.
- Vintage hardware `53c9941`: seven distinct reference-led procedural devices,
  native framebuffers, printed functional markings and physical input targets.
- Artist shelf/spirits `2e9076b`: clear window aperture, upright shelf plaques,
  lamp clearance, elevated miniatures and original animated mug/jar spirits.

Source merge: `b72ac5d`. See `MODERN-WORKBENCH.md`, `HARDWARE-FIDELITY.md` and
`../design/RESTORATION-LOFT.md` for the individual design, scope and references.

## Merge decisions and package correction

The shared scene keeps `pcMiniature(g, miniMat)` and the hardware branch's small
shelf color-swatch palette before batching. Both the upright `tag` and `plateBack`
are excluded from shelf batching so the portrait arrangement can still reposition
them independently. The IDE remains a native interactive surface on the physical
monitor, not a texture, detached replacement or simulated terminal. No new runtime,
remote service, authentication flow or dependency was added.

All seven native target lanes, source projects, controller logic, physical-screen
projection, animated keys, readable fallback, reduced motion, guide, Kiro consent
and proposal review remain. The runtime/toolchain/vendor/example/.kiro roots are
byte-identical to `354d882`; the exact file count is in the verification record.

The artist's updated asset-provenance document required regenerating its static
copy under `src/licences/`. The licence suite caught this during integration. The
copy was regenerated and all nine package tests and 326 served links now pass.

## Fresh combined verification

Evidence lives in `artifacts/visual-ide-integration/`:

- 244/244 Node tests across 49 files, including 27 modern editor cases and the
  real seven-target compiler/emulator pipelines. Zero failures or skips.
- 25,423 actual Three.js scene assertions, including all seven systems at seven
  room sizes, focused-screen sizes, raycasts, whole-handheld controls, held/released
  input, portrait reflow, lamp/PC clearance and separate shelf nameplates.
- 154 native-surface/projection assertions, 53 pointer assertions, 78 decoration
  geometry checks and 93 room UI cases. Supporting accessibility and fallback
  tests are included in the aggregate suite.
- 131 private bridge/policy tests, nine licence/source tests, 326 exact-byte
  served links, three static product routes, DOS dependency/hash and v86 CSP
  checks. Module syntax and whitespace checks pass.
- Independent read-only code review and focused tests found no confirmed
  integration blocker. Historical branch artifacts remain labelled by origin.

Existing budgets are unchanged: fewer than 310 visible meshes, 125,000 triangles
and 120 inert-hardware batches. With both decorations active, fresh offline
exports measure 283 meshes / 118,600 triangles for desktop C64, 283 / 119,664 for
portrait C64, and 212 / 109,438 for landscape Game Boy. Inert hardware uses 115
batches. The full scene regression also enforces limits for all seven machines.
These are geometry counts, not measured GPU draw calls or frame-rate claims.

Fresh desktop and portrait diagnostic PNGs export actual merged Three.js geometry
through Blender. They are not browser screenshots, omit live DOM editor overlays,
and differ from WebGL lighting/tone mapping. See the evidence README for details.

## Remaining acceptance gates

Real browser/WebGL rendering, computed CSS layout, native focus/selection,
screen readers, phone touch/virtual keyboards and physical-device performance
remain unverified. Live own-account Kiro acceptance remains unverified. Use
`MANUAL-TESTING.md` and the modern workbench's checklist for those checks.

Existing licensing and public-release gates in `../RELEASE-COMPLIANCE.md` remain.
No deployment, public release, submission, authentication, live Kiro request,
spending or video occurred as part of this integration.
