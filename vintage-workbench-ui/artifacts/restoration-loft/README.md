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
