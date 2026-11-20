# Console keyboard capture

A named native Kiro specialist reviewed pinned source excerpts at `fc0ada8`.
Its read-only delegation identified where console focus released capture and
where successful builds never armed it again. It proposed gating capture on
console and runtime state, reusing the manual capture path, and testing the
Escape boundary. Integration reused the existing runtime epoch check and the
actual console DOM focus rather than adding a second controller/state machine.

On Firefox 160 with Mesa software WebGL, the Game Boy sample reached Running
after opening its projected screen and building. A genuine browser keyboard
action for Right Arrow was ignored at the baseline. On the integrated
candidate, the emulator accepted the held key and released it on key-up with
no extra click; first Escape released the keyboard, second Escape returned to
the room. The deterministic surface test also checks the callback occurs once
after the framebuffer receives DOM focus, and not on editor transitions.

This is one Game Boy desktop browser run, not real phone or all-machine
acceptance. Reframing and inventory of individual physical controls are
separate work. No change to emulator key mappings or Vercel access.

## Projected 3D inputs after the deck fix

In the same desktop Firefox setup (1280 × 760), a real mouse press at
the exposed NES A-button projected center reached a button in the fixed
native transport deck instead of the WebGL canvas. The default 3D view
now uses the existing collapsible deck for every console, not a separate
NES workaround. Machine tools, keyboard focus and Readable view still
offer native controls.

After the fix, native WebDriver actions registered and released Game Boy
and NES A/Right, DOS and Spectrum A keys, and C64, Atari 2600 and Atari
8-bit fire. The three joystick handles accepted a right drag and returned
to neutral on release. NES and Game Boy accepted real Right Arrow
keyboard input automatically after building, without the manual Focus
keyboard step. This loopback run observed accepted input state via a
local projection observer; it is not exhaustive button, touch device,
rendered-pixel, or hosted acceptance.
