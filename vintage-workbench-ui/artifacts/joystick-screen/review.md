# Independent review findings and fixes

Review covered the production scene/surface changes, pointer ownership, actual
geometry probes and the new tests. No emulator implementation was changed.

1. Both the controls-only input gate and overhead camera framing excluded normal
   play. Handles now work directly in the room; machine and controls focus use
   the same screen-plus-hardware framing for the three joystick machines.
2. Calling focus while grabbing would release the new pointer and other held
   keys. Direct capture does not focus, and equivalent shared-view callbacks do
   not refocus. Post-drag clicks remain suppressed.
3. Initial conservative padding rejected inert room geometry behind a cap.
   Padding now permits inert background at compatible depth, reserves other
   physical-key/fire padding, rejects other interactive hardware/nearer occluders,
   and requires an unoccluded real handle center. Small-screen offset probes and
   screen/fire target tests cover this.
4. Initial new tests reused already-prevented pointerdown/click objects. Fresh
   events now exercise disabled Readable input, Atari Keyboard mode and genuine
   post-drag click suppression. Keyboard-mode test explicitly requires capture.
5. A stronger room-view raycast exposed a C64 shell covering the shared joystick
   fire button in desktop landscape. Moving that joystick forward/right keeps
   both the handle and fire visible. The normal desktop camera adds foreground
   margin for the complete base/cap only when projected geometry requires it;
   the original room pose otherwise stays unchanged. A fixed wider pose caused a
   shelf/lamp overlap at 1024×768 and was replaced. Tests reject off-canvas grabs and
   check all bounding corners. Portrait positions are unchanged.
6. An increased .28-radian stick tilt could occlude Atari2600 fire after a
   rendered down-left hold. The original .18-radian range is restored. The final
   regression renders all eight directions and verifies both first-hit fire
   geometry and an independent fire press for every joystick system at all six
   viewport sizes. New-pointer fire targets also take priority over an overlapping
   cap; an already captured drag keeps its own pointer.
7. Resize, other cancellation paths, native screen interaction, accessible
   alternatives and Atari input-mode boundaries remain covered. Actual hardware
   readbacks verify neutral/up-right-fire/released states across all three cores.

The final aggregate also exposed a pre-existing same-filename ATR test-helper
race: matching the old filename could finish the wait before the new import/hash.
The helper now waits for a new lastBuild object and the matching filename.
Production import, disk storage and all disk assertions are unchanged.

The final independent review found no blockers. An additional 288-combination
normal-room sweep (12 viewports × three machines × eight directions) verified
complete joystick/base bounds, rendered fire access and unchanged drag camera,
including square layouts and 1024×768. No files were edited during review.

There are no browser, GPU, screen-reader or physical-device verification claims.
