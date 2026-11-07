# Physical input checkpoint

Private local development only. No deployment or physical-device/browser acceptance is claimed.

## Use

For C64, Atari 800 and Atari 2600, directly drag the joystick handle in the room while watching the screen. Both **Use physical controls** and **Use the vintage screen** show the screen and hardware together; no joystick-only close-up is needed. Other machines retain their physical keyboard/controller focus. See [screen-visible joystick play](JOYSTICK-SCREEN.md). **Room**, Escape, or an empty-background tap returns. Dragging empty background now gives the same bounded, spring-return camera movement in the room, code screen, vintage screen and controls close-ups; native screens, keycaps and joystick handles retain their own input. Reduce Motion disables this camera movement.

- **Game Boy:** Original integrated screen/controls close-up. D-pad bars are joined under one pivot: an up/right chord rocks the whole cross on both axes; release returns it to rest. A/B, Start/Select and keyboard shortcuts are preserved.
- **NES:** Actual controller D-pad, A, B, Select and Start. Simultaneous independent pointer holds.
- **DOS:** Actual PC keycaps, including keypad scancodes. Hold Shift/Control with another key using multiple pointers, or use the computer keyboard.
- **C64:** Supported keyboard contacts plus a separate joystick. Physical space and cursor contacts now reach the real CIA keyboard matrix, not the desktop Space/arrow joystick shortcuts. Shift plus cursor is the native reversed cursor direction. RESTORE reaches its NMI contact. SHIFT LOCK and unmapped punctuation remain inert; replacement firmware restrictions are unchanged.
- **Atari 2600:** Drag the actual joystick handle from its neutral center; diagonal, reversed and simultaneous fire holds are supported. Physical GAME SELECT/GAME RESET are momentary console inputs. POWER/COLOR remain inert.
- **Atari 800:** Mature Atari800 core with real joystick/fire, physical keyboard and OPTION/SELECT/START console inputs. Choose Joystick mode to play or Keyboard mode to type. Physical ESC sends the Atari Escape key; host Escape releases capture. SYSTEM RESET remains inert.
- **Spectrum:** All 40 physical keys reach the native keyboard matrix. The numbers remain numbers; host arrow shortcuts do not relabel a number key as a fake joystick.

**Machine tools** (Game Boy tools on the handheld) exposes existing native build/pause/stop controls. **All physical keys** provides labelled, keyboard-accessible native equivalents with at least 44 px buttons. It supports hold/release with pointer or Space/Enter and bounded assistive click activation. **Readable view** preserves these alternatives while disabling invisible canvas input. Small physical keycaps are not represented as meeting 44 px touch sizing; use these alternatives when needed.

## Release and ownership

Canvas pointers, native buttons and desktop keyboard input have distinct owners. Two fingers on one key cannot release it until both let go. Joystick movement changes held directions without dropping a second finger's fire. Pointer cancellation, lost capture, focus change, Escape, pause/stop, machine switch, hidden tab, window blur, page exit, scene failure and disposal release held input. A neutral joystick can stay captured without sending a direction. A delayed pointerup cannot revive a stopped runtime.

## Automated evidence

Artifacts under `artifacts/physical-controls/` record checks. Scene tests use the actual bundled Three geometry/matrices/raycasts and a renderer double. They check every physical key's on-screen point and unoccluded real geometry, press/cancel behavior, all supported directions and joystick/fire combinations at 320×565, 390×844, 844×390, 900×500, 1440×900 and 1920×1080, plus existing screen/room regressions and focused-camera spring return. DOM/PointerEvent tests cover native accessibility, independent owners, cancellation, readable view and failure fallback. Real C64 WASM/6510 probes verify keyboard-vs-joystick distinction; no emulator core is replaced.

## Remaining manual gates

Run the local server as described in MANUAL-TESTING.md. In a real supported browser and on an actual phone, verify screen overlays stay aligned while dragging each zoomed background; each close-up fits the hardware; controls do not trigger room navigation; multi-touch joystick plus fire works without scrolling; keyboard focus is visible; screen-reader activation works; and real programs respond to each machine's supported input. Test both orientations, 200% zoom, Reduce Motion, pause/resume, tab hiding, machine switching and WebGL fallback. Node geometry and offline images cannot establish GPU rendering, native browser pointer capture, screen-reader or physical-mobile acceptance.
