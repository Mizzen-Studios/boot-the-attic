# Interactive screens in Restoration Loft

The native-screen implementation originated on `prototype/immersive-screens` and is now combined with the artist's Restoration Loft geometry on `integration/restoration-loft-immersive`, now extended with Spectrum on `integration/restoration-loft-spectrum`. See `RESTORATION-LOFT-INTEGRATION.md` for exact inputs and current verification. No public deployment or publishing is included. The other two approved directions and the environment settings switch remain separate work; this is not a claim of photorealistic concept parity.

## What changed

- Physical shelf models choose the active machine. Normal 3D has no bottom device-button row; keyboard users can reveal the native selector with Skip to machine selector, and unavailable-WebGL fallback keeps it visible.
- The 3D room fills the browser viewport. There is no permanent HTML sidebar, header strip, or separate page section below it.
- The original editor, project name, save/export, import and build controls are real native DOM elements projected onto the laptop's physical display. They are not a screenshot or generated imitation.
- Each vintage display has the real emulator canvas and on-screen build, pause, stop, save and keyboard/touch controls. These call the existing controller and adapters, with their actual disabled/error/running state.
- Clicking either physical computer or a distant screen focuses it by moving the real Three.js camera. A pointer gesture is latched at pointerdown, before native focusin, and its final click is consumed even when camera movement retargets it. A first distant click does not accidentally build, save, or hold a touch key. Screen shortcuts provide keyboard access. Escape releases captured emulator input first; a subsequent Escape returns to the room.
- Actual accepted emulator inputs and editor keyboard events depress the corresponding physical keys or controller buttons. Keyup, Stop, focus changes, tab hiding, window blur, and machine changes release them. No fake program output or artificial typing is generated.
- Narrow screens use the same DOM controls in a readable focused display over the room, with a scrollable editor and touch targets. Project disks remains a labelled native button for keyboard-accessible load/import on mobile. Desktop Readable view removes camera scaling so browser zoom can enlarge native text. WebGL failure retains an accessible flat editor/display mode.
- Confirmed machine changes return to the room. Cancelled unsaved-work prompts retain the current machine, camera and source. The compiler, storage format and emulator implementations are unchanged.

## Architecture

`room-surfaces.js` reuses the original HTML controls and projects them using a four-corner perspective homography supplied by `room-scene.js`. Only one source editor and one flat framebuffer exist. On-screen proxy actions route to the original handlers and mirror runtime labels and disabled state. The scene supplies onLayout({laptop, machine, laptopAspect, machineAspect}) using room-relative CSS-pixel corners in top-left, top-right, bottom-right, bottom-left order. Each native DOM plane matches the physical plane aspect supplied by the scene, while its real framebuffer is fitted independently. This preserves square pixels for DOS/Game Boy/NES/C64 and the intentional 4:3 display aspect of Atari 2600 pixels. The framebuffer wrapper explicitly clears inherited padding and fits against its content box, including fractional dimensions, so CSS max-height cannot squeeze height-limited output. Build/save errors are mirrored to the focused vintage screen immediately. The scene owns camera movement, live framebuffer textures and physical key motion. `room-immersive.css` supplies full-viewport and mobile focused layouts.

## Verification and remaining acceptance

Automated checks cover real Three.js geometry/matrices/raycasting with a renderer double, native-DOM behavior with deterministic doubles, exact projection corner mapping, source/session safety and the existing controller/state regressions. They are not visual or real-mobile acceptance.

Chromium launch was attempted in this environment, including the supported elevated execution route. It failed before page load with `socket() failed: Operation not permitted` in `process_singleton_posix.cc`. No screenshot, live WebGL, real keyboard browser or mobile result is claimed. There is no generated fake screenshot in the evidence folder.

Run `python3 serve.py --port 8779` from this folder and open `http://127.0.0.1:8779/` on that computer. Check:

1. Desktop at 1440×900 and narrow widths at 390 and 320 pixels: room covers viewport, both screen controls align with the physical displays, text does not clip and machine shelf remains reachable.
2. Click both physical computers and both screen shortcuts. Verify camera zoom, native editor selection/scrolling, Build/Save, state labels, and Back. First distant clicks must only focus; repeated intentional clicks may invoke the control.
3. Run each existing target's sample. The focused vintage screen must show its real native output and correct aspect, with working Pause/Resume, Stop, input and exports.
4. Hold and release physical keyboard and touch buttons, change focus, switch tabs, press Escape twice, and stop a session. Physical keys must not remain stuck or continue typing into the emulator from the editor.
5. Edit source then select another machine: Cancel preserves camera and session; Save & switch saves before moving. Failed saves must retain work. Check late build/import cancellation using the existing manual checklist.
6. Test keyboard-only navigation, desktop Readable view at 200% zoom, a screen reader, reduced motion, unavailable WebGL and physical mobile browser. Use Project disks on a narrow screen to load and import a source document. Check both screen status areas for build/save failures. Narrow browser resizing is not a physical-device pass.
7. Check Restoration Loft's editor monitor, vintage displays, keys, shelf targets and central project tray at each viewport size. The other two approved styles may become selectable in a future corner settings overlay once implemented. Photorealistic parity, embedded authenticated Kiro chat, and extra emulator support remain separate work.
