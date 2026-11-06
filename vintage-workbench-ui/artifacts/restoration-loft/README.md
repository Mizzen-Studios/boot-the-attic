# Restoration Loft evidence

`scene-tests.txt` reports actual Three.js geometry/raycast/projection/input/disposal tests, with browser primitives and WebGLRenderer doubled. It is not a browser or GPU pass.

`offline-geometry-diagnostic.png` is a Blender composition render of the actual Three geometry. It deliberately omits the native editable HTML screen overlay. The vintage pixels are a previously saved real C64 homebrew framebuffer. Blender lighting, shadows and tone mapping differ from the realtime application. This is not an application screenshot, live emulator run or claim of browser acceptance.

The optional diagnostics use the environment's preinstalled `@napi-rs/canvas` and Blender, not new runtime dependencies. Reproduce with `node scripts/export-loft-scene.cjs` then `blender -b --python scripts/render-loft-offline.py -- artifacts/restoration-loft/offline`. Large intermediate meshes, Blender projects and texture exports are intentionally ignored. Real browser/WebGL, narrow-screen appearance and GPU performance remain acceptance gates.

`geometry-budget.json` records the exported C64-view mesh/triangle inventory. The final scene suite also bounds visible geometry for all five running targets. These are static budgets, not measured browser FPS or GPU draw calls. `workflow-tests.txt` preserves the 58 application-flow cases, 148 controller assertions, 9 project-state tests and catalog checks. `route-tests.txt` records the three passing loopback static-route tests.
