# Console framing

A separate native Kiro specialist reviewed the camera source at `fc0ada8`.
It identified that DOS, NES and Spectrum used screen-only bounds on first focus
and hardware-only bounds in the other focus mode. The integrated change reuses
the existing combined fit, with the screen and hardware together. The Game
Boy keeps its whole-handheld play framing. A second deliberate screen tap
toggles a close-up, and the controls menu offers the same action. A drag or
cancelled gesture cannot trigger it.

Firefox 160 on Mesa software WebGL, using a local projection observer, put
display corners, registered control centres and visible joystick handle centres
inside the viewport across all seven machines at 1280×619, 390×640 and 680×390.
An actual mouse click on the focused Game Boy glass increased the projected
screen width from about 161 to 574 CSS px; another click restored the play view.
DOM tests cover cancelled gestures, drags returning to their origin, and the
accessible restore action. Measurements are geometry checks, not claims about
occlusion, touch accuracy or per-button input delivery. A real-phone check
and the full per-control input matrix remain separate.
