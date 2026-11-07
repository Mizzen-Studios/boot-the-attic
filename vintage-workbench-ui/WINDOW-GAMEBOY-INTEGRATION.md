# Window motion and physical Game Boy integration

Private integration of background/Game Boy controls `f103e0b` and artist window
parallax/easter eggs `74f5ad2`, common base `172575a`. Both actual Git histories are
retained as merge parents. Integration and tests are assistant-authored; historical
Kiro receipts are unchanged. No deployment or public-release clearance.

## Combined behavior

- Empty-background taps return from either focused screen. Drags, cancellations,
  physical controls and repeated taps on the focused hardware do not exit or
  restart focus. Vertical drag keeps the corrected negative pitch.
- Game Boy close-up frames the whole handheld with eight physical controls.
  Projected targets, multiple pointer/key owners and interruption cleanup remain.
  Game Boy tools, keyboard focus, Readable view and failed-WebGL fallback preserve
  native controls. Presentation state uses `activeMachine`, never the selector's
  actionable `data-machine` attribute.
- The layered window keeps light parallax, branch sway and rain motion. Mug and
  jar interactions have matching native buttons and polite status. User pause,
  focused screens, hidden pages and Reduce Motion stop ambient animation. Both
  decorations remain in view after portrait reflow; floppy labels remain sharper.
- All three callbacks (`onDecoration`, `onBackgroundTap`, `onPhysicalKey`) and
  scene APIs (`releasePointerKeys`, `setPhysicalControlsEnabled`,
  `triggerDecoration`, `setAmbientMotion`) coexist. `updateDecorations(delta)`
  remains in the frame loop after the corrected camera transform.
- All seven native targets, compiler/emulator sources, vendor bytes, scoped
  licence/source package, guide/Kiro workflow and `.kiro` scaffolding remain.
  `artifacts/window-gameboy-integration/preservation.json` records exact checks.

## Fresh automated verification

Evidence and reproducible commands: `artifacts/window-gameboy-integration/`.

- 217/217 offline Node tests across 48 files, zero failures/skips. Actual local
  compiler/emulator tests cover all seven targets, alongside labelled test doubles.
- 25,329 real Three.js geometry, projection, raycasting and camera assertions,
  including active effects across seven systems and portrait/landscape sizes.
- 53 pointer lifecycle assertions; 154 native surface/projection assertions;
  93 application cases; 40 static accessibility contracts; 13 decoration UI
  assertions; 44 loft detail geometry/texture checks.
- 131 private bridge/policy tests with fake account/agent fixtures; three static
  HTTP route tests; nine licence tests with 326 exact-byte local source links.
- Independent read-only review found no scoped blocker. Its additional probes
  passed 11,440 Game Boy button rays and 11,440 LCD-overlap checks across 1,440
  normal-motion transition frames at six viewport sizes, both effects active.
  Another 6,300 sightline rays cover all seven machines at six sizes across
  room, overview, editor and machine views.
- Module syntax, whitespace and complete tracked-file manifest checks pass.

A fresh detached checkout of source merge `6f55730` verified all 2,314 manifest
entries, then repeated the full 217-test Node suite, 131 bridge tests, nine licence
tests and three route tests. Only the four known DOS timing outputs changed.
After restoring them, the manifest matched and the checkout was clean. The final
successor only records these results, documentation and the updated manifest.

Tests regenerate four historical DOS timing JSON files. Restore only those known
files before checking the manifest again; retain current test logs separately.
The artist's retained offline Blender images are geometry studies, not screenshots
of this integrated application or evidence of browser animation.

## Remaining acceptance gates

Actual browser/WebGL, computed CSS layout and hit routing, touchscreen capture,
multitouch/pinch, keyboard/screen-reader tooling, phone graphics and gameplay
remain unverified. Run the manual room checklist and the detailed interaction
cases in `BACKGROUND-GAMEBOY-CONTROLS.md`; also test physical mug/jar taps, native
Room details controls, ambient pause and Reduce Motion through focus/back and
orientation changes. Offline geometry checks cannot replace these checks.

Public-release and third-party provenance/legal gates remain as documented in
`RELEASE-COMPLIANCE.md`. This merge does not incorporate separate ongoing
provenance work. Keep the repository and history private. No deployment,
publication, submission, live Kiro request, authentication or spending occurred.
