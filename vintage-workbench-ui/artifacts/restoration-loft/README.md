# Restoration Loft evidence

`scene-tests.txt` reports actual Three.js geometry/raycast/projection/input/disposal tests, with browser primitives and WebGLRenderer doubled. It is not a browser or GPU pass.

`offline-geometry-diagnostic.png` is a Blender composition render of the actual Three geometry. It deliberately omits the native editable HTML screen overlay. The vintage pixels are a previously saved real C64 homebrew framebuffer. Blender lighting, shadows and tone mapping differ from the realtime application. This is not an application screenshot, live emulator run or claim of browser acceptance.

The optional diagnostics use the environment's preinstalled `@napi-rs/canvas` and Blender, not new runtime dependencies. Reproduce with `node scripts/export-loft-scene.cjs` then `blender -b --python scripts/render-loft-offline.py -- artifacts/restoration-loft/offline`. Large intermediate meshes, Blender projects and texture exports are intentionally ignored. Real browser/WebGL, narrow-screen appearance and GPU performance remain acceptance gates.

`geometry-budget.json` records the exported C64-view mesh/triangle inventory. The final scene suite also bounds visible geometry for all catalog entries. These are static budgets, not measured browser FPS or GPU draw calls. `workflow-tests.txt` preserves the 89 application-flow cases, 148 controller assertions, 9 project-state tests and catalog checks. `route-tests.txt` records the three passing loopback static-route tests.


## Fidelity and portrait iteration

The current diagnostics include the final desktop geometry and a 390×700 portrait composition (rendered offline at 2× pixel dimensions for inspection). Portrait uses a real raised workbench, vertically separated computers and two archive shelves. Neither image contains the native HTML editor overlay. They are not browser screenshots or evidence of touchscreen/WebGL acceptance.

`scene-tests.txt` now includes the responsive physical layout and clearance checks: both screen planes, portrait coverage, seven shelf raycasts after reflow, phone/desktop rotation, and focused glass within navigation/transport-control margins. Exact source/runtime behavior is unchanged. `geometry-budget.json` gives separate desktop/portrait inventories, both under the tested geometry limits.

To reproduce the portrait study: `node scripts/export-loft-scene.cjs artifacts/restoration-loft/portrait c64 390 700`, then `blender -b --python scripts/render-loft-offline.py -- artifacts/restoration-loft/portrait`.


## Portrait station swap requested after preview

The latest portrait study places the modern monitor and keyboard on the lower main desk, with the vintage machine and its associated controls on the raised extra desk. The raised desk has side frames, front joinery and physical clearance around the lower screen. The native editable HTML is still omitted from this offline diagnostic.

The regression suite now also raycasts sample points across both glass surfaces for every viewport and machine to catch furniture occlusion. It verifies that the modern controls remain downstairs, vintage controls are upstairs, all remain responsive to physical key feedback, and every shelf selection still works. These checks use real Three geometry and production CSS projection math, not a browser or touchscreen.

## Distinct Atari 800 physical model

The shelf and active station now use a tan Atari 800-shaped keyboard computer, with dark keycaps, raised cartridge deck and twin slots. Its keyboard feedback, responsive support height and clear screen sightlines are covered by the same tests as the other systems. This is a hardware presentation change; native Atari execution is integrated separately. Updated diagnostics remain C64-view geometry studies, not proof of Atari runtime execution.

The final scene test record includes 4,674 assertions. The visible geometry budget is checked for every combination of the seven catalog entries and seven overview viewport sizes, in addition to focus/projection and interaction checks.

## Window, lamp and olive wall correction

The latest diagnostics reflect original rebuilt decoration matching the first approved reference: a layered rainy evening outside the attic window, a mechanically articulated brass lamp with an open shade, and restrained matte olive painted boards. The modern editor still appears as empty glass in these offline geometry studies because its editable HTML is deliberately not exported. Do not present these images as browser screenshots or as a working editor/emulator demonstration.

`detail-tests.txt` records 39 real-geometry and procedural texture-byte checks. These cover the hollow shade and rolled rim, springs/pivots, layered exterior, sparse individual rain beads, small phone textures, low-contrast wall paint, deterministic output, bounded geometry and shadow-safe batching. The decoration has no animation or new runtime dependency. Its three elements combine into 25 material/state batches in the isolated test. Full-scene visible geometry remains below the existing 310-mesh/125,000-triangle limits for every tested machine/viewport combination.

`integration-tests.txt` records renderer retry/cleanup coverage, 28 static accessibility contracts, six guide/Kiro integration tests, nine creation UI tests, five creation state tests and 20 private Kiro UI lifecycle assertions. `surface-tests.txt` includes 146 final projection/focus assertions. These are deterministic tests, not browser acceptance or measured GPU performance.

## Animated window, physical easter eggs and disk lettering

The latest records supersede older pass counts: 22,435 real Three scene assertions, 44 decoration geometry/texture checks and 13 native decoration UI assertions pass, along with the recorded room, controller, accessibility, guide/Kiro, project, catalog and route regressions. Both active effects are included in all seven system/viewport geometry checks. Tests also cover actual projected clicks and complete mug/jar silhouettes in portrait.

The scene now has depth-scaled window layers, slow branch sway and scrolling rain UVs. Tests verify that motion does not replace geometry or upload textures. The user pause, focused screens and Reduce Motion stop the movement. Tapping the mug reveals steam; tapping the jar wakes the ghost. Repeating each returns it to rest. Native Room details buttons provide the same actions and a polite status without source/project/runtime side effects. The closed compact disclosure sits above the desk so it does not cover either physical prop.

The updated diagnostics show both props in their awake states with Reduce Motion active. They are static offline geometry studies, not evidence of animated browser smoothness, touch acceptance or working native HTML. The actual editor overlay is intentionally absent. Reproduce with `node scripts/export-loft-scene.cjs artifacts/restoration-loft/offline c64 1680 960 awake`; for portrait use destination `artifacts/restoration-loft/portrait` and dimensions `390 700`. Follow each export with the existing offline Blender script.

Floppy labels have bold dark lettering on light paper, increased texture resolution and aspect-matched planes. Their native Projects alternative remains necessary for comfortably reading tiny overview targets. No new runtime dependency, remote asset, sound or automatic network request was added.


## Window opening, shelf presentation and playful original spirits

The latest records supersede previous counts: 25,408 real Three scene assertions, 78 decoration geometry/texture checks, 154 surface assertions, 93 room UI cases, 148 controller assertions and 40 static accessibility contracts pass. The recorded project/catalog, renderer, creation/Kiro and three loopback route suites also pass. Browser primitives and renderer remain deterministic doubles.

The wall now has a real window aperture with four deep oak reveals instead of painted boards behind the angled frame. Geometry tests cast rays through fifteen glass positions in desktop and compact views to verify that the wall cannot block the exterior. The lamp shade is smaller and moved left, with projected clearance from the first shelf computer. Separate upright plaques, lighter backing and preserved selection state replace rotated/overlapping labels. Atari and Spectrum miniatures have elevated, tilted cradles that reveal their top faces. Seven-system/multi-viewport tests cover all plaque rectangles, support clearance and existing physical screen/input paths.

The jar contains an independently modeled rounded ivory ghost with two tall dark eyes, a soft irregular hem and a small waving fin. Awake animation adds a rising pirouette, blink and orbiting motes. The mug produces a tiny rising steam spirit and brief physical wobble. Both retain native keyboard-accessible controls and the existing pause/reduced-motion/focused-screen behavior. Animation tests inspect actual model transforms, then verify the static paused state. No official mascot image, logo, model or texture is copied or bundled; the official visual references and rights boundary are documented in the root ASSET-PROVENANCE.md.

The current desktop and portrait diagnostics show the final geometry with both effects awake in a reduced-motion still. The additional offline-ghost-detail-diagnostic.png is a close camera render of the same original Three geometry. These are offline Blender composition/material studies, not application screenshots, live browser captures, emulator execution or animation-smoothness evidence. Native editable HTML remains deliberately absent. The C64-view inventory is 289 visible meshes and 107,614 desktop / 108,678 portrait triangles. Every system/viewport still passes the 310-mesh / 125,000-triangle guard; these static budgets do not establish GPU performance.

The source was visually inspected through these three offline images. Real browser/WebGL lighting, touchscreen behavior, motion quality and GPU performance remain unverified acceptance gates.
