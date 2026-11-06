# Actual NES framebuffer captures

These four 256×240 PNGs contain lossless JSNES CPU/PPU output from the original Lantern Patrol homebrew, executed in a Node Worker. They are not browser screenshots or mockups.

- initial.png: 60 emulated frames after reset.
- moved.png: held Right input moves the hardware sprite.
- palette.png: A changes the star palette through real PPU registers.
- edited.png: START_X changed from 112 to 128, recompiled by actual ca65/ld65 WASM, then booted in a fresh worker.

Exact hashes and changed-pixel bounds are in runtime-e2e.json. Regenerate using NES_WRITE_EVIDENCE=1 node --test tests/test_nes_e2e.mjs.
