# Real Atari 2600 framebuffer captures

These lossless 160×192 PNGs are actual Javatari CPU/TIA output from the original Signal Garden homebrew in a Node Worker. They are not screenshots of a browser or the 3D room and are not mockups.

- initial.png: after 30 frames from reset.
- moved.png: Right held for 12 frames, then released.
- palette.png: Space pressed to change the garden palette through actual TIA registers.
- edited.png: START_X changed from 64 to 84, recompiled by ca65/ld65 WASM and booted fresh.

Exact source/ROM/frame hashes and changed-pixel bounds are in runtime-e2e.json. Regenerate with ATARI2600_WRITE_EVIDENCE=1 node --test tests/test_atari2600_e2e.mjs. Browser, WebGL, audio, mobile and physical hardware remain unverified.
