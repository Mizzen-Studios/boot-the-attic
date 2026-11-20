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
