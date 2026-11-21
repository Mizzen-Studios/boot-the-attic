# Controls in the wider room view

The selected vintage machine now accepts pointer input from its actual
visible key and controller meshes in the wide room view. At that distance,
frontmost geometry wins: the room does not expand invisible hit targets
over shelves, furniture or the display. Shelf display models still select
a machine rather than accepting game input. The focused play view keeps
its larger hit areas for easier use. Readable view is unchanged.

A physical press can move the mesh even when no emulator is running.
Emulator delivery still requires a live session that accepts the input;
the room does not queue idle input. Releasing the pointer returns the
control to rest unless another source is holding that same emulator key.

The scene test used real Three.js geometry with a renderer double and
verified press, travel and release on representative controls from six
machine models in the wider room. Loopback Firefox with software WebGL
used a local observer for mesh transforms. Native WebDriver mouse/touch
verified DOS key travel and NES and Game Boy button travel at idle, active
Game Boy input after returning to the room, the correct D-pad rocker end
and return to neutral, and C64 joystick tilt and recenter. Simulated
touch is not physical-phone or hosted browser acceptance.

Atari System Reset and C64 Shift Lock also depress while the pointer is
down, even when the emulator is off. Dragging out of tap range releases
the keycap and cancels activation. A completed tap on a running Atari
requests one warm reset. A completed tap on a running C64 changes the
real Shift Lock latch; a canceled tap never clears that latch. Firefox
mouse/touch covered both controls in wide and focused play views with
power on and off. The separate room regression verifies that idle or
paused feedback never reports emulator acceptance.
