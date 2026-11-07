# Responsive loft with physical native screens

This records the earlier 9eb1462 baseline. The later [Atari 800/portrait integration](ATARI800-PORTRAIT-INTEGRATION.md) adds real Atari execution, its distinct hardware, and the modern-below/vintage-above station arrangement.

The isolated `integration/portrait-physical-screens` branch combines mobile/Spectrum base `a64f1fc`, physical-screen correction `9c13c65`, and artist fidelity/portrait changes `bc4da82` and `c8e45fa`. Their cherry-picks are `87edf32`, `fd0f149`, and `8b44e45`. The final integration commit also records the toolbar correction and expanded verification. Git HEAD identifies the exact package.

## Preserved behavior

- The room still fills the viewport. Portrait becomes a real two-tier workbench with vertically separated editor/vintage computers and two physical archive shelves; desktop keeps the wide loft composition.
- Native editor controls use the production perspective matrix attached to the actual glass at every viewport, during camera motion and after rotation. The full emulator framebuffer remains on its physical screen; original transport/touch controls sit in a separate compact deck. No screenshot-based or detached default editor is introduced.
- Readable view is explicitly selected. Keyboard/screen-reader machine navigation remains available through the skip link; the physical shelf is the normal visible pointer selector. Renderer failure restores the original flat controls and visible native machine selector.
- DOS, Game Boy, NES, C64, Atari 2600 and ROM-free Spectrum compiler/runtime lanes are unchanged. Atari 800 remains a clearly labelled preview. No runtime, compiler, storage or firmware implementation was replaced.
- Renderer retry, reduced phone rendering, ResizeObserver fallback, exact persistent error details, partial-initialization cleanup and lost-context disposal remain intact alongside portrait layout state.

## Integration correction

Independent review found the old phone room toolbar at y=62 covered the new upper shelf labels. Only the working room-view toolbar now sits in a bounded 44px bottom rail. All actions remain reachable in one horizontally scrollable native row. Focused-screen and renderer-fallback toolbars keep their existing placement. The room subtitle is hidden on small/short screens to avoid overlapping this rail.

Tests reserve a 12px bottom inset and check every shelf target against that rail. CSS retains `env(safe-area-inset-bottom)`, but devices with nonzero safe-area insets need actual browser verification.

## Verification

Evidence is in `artifacts/portrait-screen-integration/`. The nonbrowser aggregate executes every `tests/*.cjs` and `tests/*.mjs` except the two explicit browser scripts, serially, with the included Game Boy fixture. Genuine compiler/CPU/WASM/production Worker paths execute where those suites support them. The scene suite uses actual bundled Three.js geometry/matrices/raycasting with renderer/browser doubles; the surface suite uses deterministic native-DOM doubles.

The integrated scene suite has 4,004 assertions. It pairs actual Three projections with the production CSS homography at screen corners and interior points, including camera transitions, seven model selections, portrait and landscape, and repeated focus/back/rotation. It also checks two-tier separation and coverage, shelf raycasts, toolbar clearance, framebuffer aspects, key movement, disposal and renderer failure. The smaller handheld intentionally has a 30% combined-screen portrait span threshold versus 35% for CRTs.

Surface tests have 144 assertions; static accessibility tests have 28 contracts. Loopback route/CSP tests, 50 local DOS dependency hashes, deterministic v86 scheduler patching, changed JavaScript/Python syntax and diff whitespace checks are included.

The first aggregate passed 165/166 but the NASM process hit an internal Node/V8 JIT assertion (`jit_page_->allocations_.erase(addr) == 1`, SIGTRAP). That complete log is retained. The unchanged NASM runtime passed an isolated rerun; the final aggregate result is recorded in `verification.json` and `node-tests.txt`. An initial newly added coverage assertion applied a CRT-sized span threshold to the physically smaller handheld; its log is retained and the explicit handheld threshold is documented above.

The inherited `artifacts/restoration-loft/offline-*-diagnostic.png` files are Blender geometry studies, not application screenshots. They omit native HTML overlays and do not establish WebGL/mobile appearance. The historical regenerating DOS evidence files are restored to their source checkpoint after tests; the fresh complete test output is retained in this integration's folder.

## Remaining acceptance gates

No browser was started or retried, no GPU/browser rendering acceptance is claimed, and no deployment or public release was made. On an available browser, check 320×565, 390×844, 844×390, 900×500 and 1440×900; verify all seven shelf targets, native source editing/selection/scrolling, build/save/import, runtime input and release, repeated focus/back, toolbar horizontal scrolling, safe-area insets, 200% text zoom, screen readers, and renderer failure. Follow `IN-SCENE-SCREENS.md` and `MANUAL-TESTING.md`.

Private GitHub backup is coordinated by the parent task. Deployment and competition submission remain separate.
