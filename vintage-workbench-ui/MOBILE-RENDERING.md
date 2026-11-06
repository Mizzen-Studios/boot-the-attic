# Restoration Loft: mobile rendering and shelf selection

## Evidence from the failing protected preview

The deployment `dpl_GnLKgVtkL5ojup2Ae3apoEWhzN2K` is READY. Its 47 source-tree identifiers match all 47 files in the original reduced preview by SHA-1, including the entire local Three.js module and scene imports. The reduced preview's static import graph resolves to local assets. No CSP is configured in its `vercel.json`.

The reported fallback is shown only when synchronous scene initialization throws. It does not establish that Android lacks WebGL: the previous catch covered every scene startup error, while the actual exception in ordinary status was then overwritten by example loading. The original exception, browser version and GPU capabilities are not available, so this checkpoint does **not** claim a confirmed Android root cause or a verified Android fix.

## Changes

- Ordinary default GPU preference replaces forced high-performance selection. Small/touch devices start without MSAA at DPR 1, with shadow maps disabled. Desktop retains MSAA, DPR cap 1.7 and shadows.
- If the first renderer creation fails, a second fresh canvas tries without MSAA and with the standard low-power preference. Two failed attempts stop and preserve the actual exception plus the browser's context-creation message. No browser flags or security settings are changed.
- Scene startup failures clean up their partial canvas, graphics resources and observer. ResizeObserver absence has a normal resize-event fallback.
- First-frame/render exceptions and later context loss dispose the scene and switch the same native editor/emulator controls to their flat layout. Source and runtime remain intact; keyboard capture is released.
- A persistent expandable message keeps the exact exception separate from build/save/sample status. It recommends an up-to-date browser and warns to export projects before changing browsers or clearing browser data.
- Pointer/touch users select the physical shelf models. The bottom button strip is visually clipped only after successful 3D startup. Native selector buttons remain in the accessibility tree, reveal on keyboard focus, and remain visible in failed-3D mode.

## Original mobile-checkpoint verification (`99de811`)

- All 32 non-browser Node test files passed, including actual compiler/emulator paths under Node. `test_private_kiro_browser.cjs` was excluded because it requires an actual browser.
- Final focused checks: 992 scene assertions, 63 UI integration cases, 86 surface assertions, 17 accessibility contracts, and renderer configuration/retry/diagnostic tests passed.
- Route/module graph tests (3 cases), DOS static page and 50 dependency hashes, deterministic v86 CSP patch test, changed-JavaScript syntax and diff whitespace checks passed.
- Scene tests use real Three.js geometry/matrices but doubled rendering/DOM. These are not screenshots, real-browser rendering or physical-phone tests.
- Browser launch remains unavailable following the earlier process socket denial. No browser retry or workaround was attempted for this checkpoint.

Evidence is in `artifacts/mobile-rendering/`. The separate reduced Game Boy-only preview has the same UI changes without adding other runtimes. No deployment, external upload or push is part of this checkpoint.

## Combined Spectrum/loft integration

The current branch integrates these changes into `a6ab36b`, preserving all seven physical shelf models, projected touch padding, the native selector skip link, all six executable lanes and Spectrum’s 4:3 screen/animated keyboard. `artifacts/loft-spectrum-mobile-integration/` contains the combined branch’s fresh offline evidence; `artifacts/mobile-rendering/` above remains evidence for the original non-Spectrum checkpoint. No actual Android exception has been received or real-device fix verified. The combined offline aggregate passes 166/166 tests across 35 files; focused counts are 1244 scene assertions, 95 surface assertions, 70 UI cases and 20 accessibility contracts. This integration performs no deployment.

## Manual acceptance still required

1. Open the newly authorized protected preview in the actual Android browser. Verify a real scene appears and record browser/version.
2. Tap all seven physical shelf models and return to the Game Boy. In the combined branch, test Spectrum’s 4:3 screen and keyboard as well. Normal 3D has no bottom selector strip. Tab navigation must still reveal the labelled native selector.
3. Edit and build Ghost Garden, play via touch controls, save/export, switch with unsaved changes and cancel. The editor source and active machine must remain correct.
4. If 3D is unavailable, open error details. Confirm it retains the exact error after example load/build and that the selector, editor and emulator remain reachable. Share the error and browser version rather than assuming unsupported hardware.
5. Verify startup/context-loss fallback, portrait/landscape layout, 200% zoom and keyboard/screen-reader behavior on actual supported browsers. Do not change system security settings for testing.
