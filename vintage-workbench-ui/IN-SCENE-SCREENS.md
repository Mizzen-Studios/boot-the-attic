# Physical-screen focus correction

Based on mobile/Spectrum integration `a64f1fc`, on isolated branch `fix/in-scene-screens`. No renderer, emulator, compiler, storage or scene-geometry implementation is replaced by this change. The artist's camera/environment changes are a separate integration input.

## Cause and correction

The former `@media(max-width:760px),(max-height:520px)` rule forcibly set every focused screen to `position:fixed` and `transform:none!important`. It replaced the correct perspective transform with a detached viewport panel whenever a phone, short window or browser zoom triggered that breakpoint. This was presentation behavior, not an emulator or WebGL initialization failure.

Focused screens now retain their actual four-corner CSS homography at every viewport size. Native browser hit testing, text selection, scrolling and buttons operate through that same perspective matrix; there is no guessed rectangular hit area or duplicate image of an editor. Invalid, clipped, mirrored and degenerate projections are rejected. Camera motion and real physical planes remain owned by `room-scene.js`.

The source editor reflows inside its physical glass at narrow focused sizes. Its cream/olive chrome and charcoal editable source area follow the approved Restoration Loft direction without implying an embedded AI session. The actual source element and all original state/build/save/import handlers remain unchanged.

The vintage framebuffer fills the exact physical glass before and after focus. Its original transport, status and touch controls move to a small nonmodal deck beside the computer rather than consuming and shrinking the glass. A deliberate second click on focused glass captures the keyboard through the existing Focus keyboard action. The first distant-screen gesture still only focuses the camera. Short-height layouts expose build/project actions through Tools; the deck scrolls inside the camera's reserved safe area.

Readable view remains an explicit choice at every viewport size, supporting browser text zoom. It reuses the same controls, source and canvas rather than starting another session. Back clears this explicit mode before the next screen gesture. The mobile integration's renderer-failure diagnostics and native flat fallback remain intact.

## Verification

`artifacts/in-scene-screens/` contains the final offline aggregate, static checks and verification summary. All 35 non-browser Node files run serially with the actual included compiler/CPU/Worker implementations where applicable. Surface tests use deterministic DOM doubles; scene tests use actual bundled Three.js mathematics with a renderer double. Neither is a live browser rendering pass.

An earlier isolated UI run failed at its short polling wait for asynchronous crypto/runtime setup. The full serial aggregate passed twice without modifying those runtime or UI test paths. That initial failure log is retained rather than silently dropped.

The environment's earlier Chromium startup restriction remains unchanged. No browser retry, WebGL screenshot, actual mobile touch/keyboard test, screen-reader test or visual parity claim is made here. No deployment, submission or public upload was performed.

## Browser acceptance still required

1. At 320×565, 390×844, 844×390, 900×500 and 1440×900, focus both screens. Verify all DOM corners remain attached to the physical glass throughout camera motion and after orientation/resize.
2. In the code screen, click/select/scroll/edit text and use Build/Save at several positions. The first distant click must not invoke its underlying action. All project actions must remain reachable by scrolling and keyboard.
3. On each supported vintage machine, confirm native pixels occupy the same physical rectangle before/after focus. Test deliberate glass click to capture input, repeated clicks, Escape release, touch holds/cancels and Stop. Errors must remain visible in the adjacent deck.
4. On a short landscape viewport, use Tools and horizontally scroll touch/action rows. The screen must not move, resize or become a detached panel when opening tools.
5. Enter/leave Readable view, use browser text zoom, return to the room, then refocus a screen. The next default interaction must again be in-scene. Simulate WebGL/context loss and confirm original source/session behavior and persistent diagnostics survive.
6. Repeat build, cancelled/confirmed machine switch, failed save, project import, dialogs and Back. These checks must run on real browsers before visual/device acceptance is claimed.
