# Joystick play without losing the screen

Private source change on the clean mature-Atari checkpoint. No deployment or browser/device acceptance is claimed.

## Interaction

The C64, Atari 800 and Atari 2600 joystick handles now accept a direct mouse or touch drag in the ordinary room. Grabbing a handle does not open a close-up, move the camera, capture the host keyboard or interrupt another held input. Grab anywhere on the visible cap, then drag up, down, left or right. The grab starts neutral; a six-pixel dead zone absorbs small movement, and diagonals/reversals work. Releasing immediately releases emulator input while the physical handle springs back visually. Reduce Motion returns the handle without animation.

For these three machines, both **Use the vintage screen** and **Use physical controls** frame the screen and input hardware together. The former controls-only overhead close-up is gone for joystick systems. Their real screen projection stays visible and interactive, and repeated screen or hardware activation does not reopen the view. Other machines retain their existing screen/keyboard/controller framing.

Fire is independent: another pointer can hold the separate fire button while dragging. Native keyboard and touch alternatives remain under **Machine tools**, including **All physical keys** with 44-pixel controls. **Readable view** retains those alternatives and disables hidden canvas input. Physical keycaps are not claimed to be 44 pixels. The handle's 22-pixel-radius touch allowance can extend over inert background, but reserves other key/fire targets, interactive geometry and foreground occluders. It is not an unconditional 44-pixel circle.

Atari 800 input mode remains explicit. Select **Joystick** in Atari options to play, or **Keyboard** to type. Pointer controls never change that mode. Console keys and the existing mature-core mappings remain unchanged.

The shared computer joystick sits slightly farther forward and right on the desktop desk so its fire button is not hidden behind the C64 keyboard from the normal room camera. The normal desktop camera gives the exposed joystick enough foreground margin to keep its complete base and handle on-screen. Portrait hardware positioning is unchanged.

## Verification

- Production scene construction, bundled Three geometry, projection and raycasting with renderer/event doubles, across 320×565, 390×844, 844×390, 900×500, 1440×900 and 1920×1080.
- Room, machine and controls focus: real handle/fire visibility, all five screen samples unobstructed, unchanged camera and glass while dragging, cardinal/diagonal/reversed movement, neutral grab, independent fire, cancellation and disabled-input states.
- Small-screen padded handle grabs, protected fire and screen targets, mouse plus touch event paths, immediate input release and damped handle return, resize, lost capture, page exit, blur, mode/scene changes and explicit release.
- Actual scene drag events feed real mature Atari800 WASM PIA/GTIA, C64 WASM CIA and Atari2600 RIOT/TIA. Native hardware readback verifies direction/fire chords and their release. Atari Keyboard mode is explicitly exercised without forcing Joystick mode.
- Existing scene, DOM/surface, accessibility, runtime and persistence suites remain part of the offline aggregate. The scene harness is shared between existing and new tests; it still constructs the real production scene, not substitute geometry.

Exact commands, logs, review and projected sizes are in `artifacts/joystick-screen/`.

## Still requires a real browser and device

Native PointerEvent capture/coalescing, browser gesture arbitration, simultaneous touch/fire without pinch scrolling, rendered WebGL appearance, physical mobile usability, screen readers and real audio remain manual gates. Node geometry and hardware readback do not establish those results. No browser launch restriction was retried or bypassed, no public deployment occurred, and no firmware or licensing scope changed.
