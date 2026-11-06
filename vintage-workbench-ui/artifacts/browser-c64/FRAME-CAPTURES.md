# Real C64 framebuffer captures

These 392×272 PNGs are lossless output from the real chips WASM 6510/VIC-II/CIA core running Firefly Field in a Node Worker. They are not browser screenshots or mockups.

- initial.png: five frames after genuine Open ROMs boot, quickload and RUN.
- moved.png: twelve frames of joystick Right move the hardware sprite.
- palette.png: a fire-button edge changes the VIC background register.
- edited.png: original source START_X changed from 160 to 192 and rebuilt with real ca65/ld65 WASM.

Regenerate with C64_WRITE_EVIDENCE=1 node --test tests/test_c64_e2e.mjs. Exact hashes and pixel bounds: runtime-e2e.json.
