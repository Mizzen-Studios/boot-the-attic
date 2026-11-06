# Background return and physical Game Boy controls

Private assistant-authored successor to `923ad14`, retaining its vertical drag
correction on combined compliance/scene source `172575a`. No deployment.
This document records that source input. The current combined window animation and
decoration effects are documented in `WINDOW-GAMEBOY-INTEGRATION.md`.

## Behavior

- A true tap on empty canvas background while a screen is focused returns to the
  room through the existing Back action. Screen/interactive hardware taps do not
  return. Dragging, cancellation, keyboard/synthetic clicks and physical-button
  release cannot turn into a background exit. Final pointerup coordinates are
  checked even if the browser delivered no pointermove.
- Game Boy focus frames the whole handheld, not just its LCD. The D-pad, A/B,
  Start and Select remain visible. Projected hit targets follow those actual
  physical buttons, use padded nearest-center picking and feed the existing
  emulator key path. Idle and paused emulators do not receive button input.
- Physical buttons support simultaneous pointers, held input and cancellation.
  Releasing one finger does not release another button or another owner of the
  same key. Keyboard, physical and native fallback input share explicit ownership.
  Stop, pause, focus changes, blur, page hide, visibility loss, pointer cancellation,
  capture loss, readable view, resizing and disposal clear relevant held input.
- The old bottom tray is hidden by default in the 3D Game Boy close-up. A native
  **Game Boy tools** button reveals build/project/keyboard controls. Keyboard focus
  also reveals them, and Readable view or WebGL failure restores the ordinary
  native controls. These controls remain in the accessibility tree, with visible
  focus and matching disclosure state. The top action row scrolls when needed.
- Tapping already-focused physical hardware does not restart focus or release
  held keys. Background taps cannot dismiss the view while a physical button is
  still held. Native fallback buttons also track each pointer separately.

## Verification

Fresh evidence: `artifacts/background-gameboy-controls/`.

- Full offline seven-target/panel suite: 216 tests across 47 files, no failures
  or skips. Includes actual local compiler/emulator checks alongside explicit
  renderer, DOM and input doubles.
- Scene: 25,108 real bundled Three.js geometry, projection, raycasting and camera
  assertions. Six close-up viewport sizes verify all eight buttons, whole-body
  framing, unobstructed geometry, exact native LCD projection and release paths.
  The prior all-machine/five-viewport drag-direction checks remain intact.
- Pointer lifecycle: 53 deterministic assertions. Native surfaces: 154 assertions.
  Application state/input: 93 cases. Static accessibility/CSS: 40 contracts.
- Three static HTTP route/module tests, module syntax and whitespace checks pass.
- Independent read-only review found no remaining scoped blocker after fixes.
  Its extra 5,706 key-center raycasts through room/editor-to-Game-Boy camera
  transitions found no geometry occlusion mismatch at four viewport sizes.

No browser, WebGL/device input, CSS computed-layout, screen-reader or live
Game Boy gameplay acceptance is implied by these tests. No new account action,
model request, spending, deployment or public-release clearance occurred.

## Browser acceptance still required

1. Tap empty background in either zoomed screen to return. Drag instead, including
   a fast release outside the starting area, and confirm focus remains.
2. In Game Boy close-up, hold D-pad plus A/B, release one finger, press the same
   button with two fingers, cancel/interrupt input and return to the room. No
   held input should stick or release another active owner prematurely.
3. Combine physical buttons with captured keyboard input. Pause/stop, switch
   machine, open a dialog, change orientation, hide the tab and resume safely.
4. Open/close Game Boy tools, Tab into native controls, use Readable view and
   simulate WebGL failure. Build/run, keyboard capture and fallback play remain
   reachable; text zoom and narrow screens keep the action row scrollable.
5. Confirm actual touchscreen capture, pinch zoom, native screen selection and
   scrolling remain correct. Camera math does not prove browser hit routing.
