# Native Atari 800 framebuffer evidence

These PNGs are direct 384×240 RGBA output from the real pinned 6502 CPU and focused ANTIC E/F hardware running Beacon Pond in Node-hosted production Workers. They are not screenshots of a browser, WebGL room, mobile device or physical Atari.

- beacon-initial.png: compiled original program after initialization.
- beacon-moved.png: the same machine after held joystick-right input.
- beacon-edited-red.png: freshly compiled source with changed COLPF2 colour.
- BEACON.XEX: exact original native compiled export, reimported reproducibly.
- worker-results.json: source, binary and RGBA SHA-256, native size and compiler version.

Colours are analytically approximated NTSC values. The room displays these non-square native pixels at 4:3. Actual browser/device acceptance remains blocked and is not claimed.
