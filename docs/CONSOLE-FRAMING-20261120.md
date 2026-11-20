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

The full gate on 1e399ab caught an old 500 px screen-first threshold in the
new combined focus. A Kiro framing reviewer traced the constraint and
recommended separating the play and close-up criteria, while retaining
raycast and projection tests. We kept the common camera angle and tightened
shared vertical margins rather than adding a DOS-only preset. The dedicated
close-up must still clear 500 px at 1440×900 for every system. At 844×390, the
browser measured DOS play-view glass at 192×111 CSS pixels, versus 170×98
before the margin adjustment. A fresh Firefox WebGL run checked all seven
machines at 1440×900, 390×640 and 844×390, including the key and joystick
projections and Game Boy tap-to-zoom. The real-phone control audit is open.
