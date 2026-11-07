# Private physical-controls evidence

The `.txt` logs are deterministic Node checks. The C64 log includes real 6510/WASM and production-worker execution; geometry/DOM/renderer tests use doubles where their output says so.

`atari2600-controls-offline.png` is an **offline Blender render of exported Three.js scene geometry** at 900×600, used to check camera framing and physical control visibility. It contains no browser DOM overlay and is **not** a browser screenshot, WebGL acceptance, emulator interaction recording or physical-device evidence. It exposed a CRT-overhang occlusion in the first framing, which was corrected before this retained render. Actual browser/phone acceptance remains outstanding.

Reproduce geometry export with:

```
node scripts/export-hardware-study.cjs /tmp/physical-controls-atari atari2600 900 600 controls
blender -b --threads 2 --python scripts/render-loft-offline.py -- /tmp/physical-controls-atari
```

Requires the already installed official Blender and `@napi-rs/canvas` runtime dependencies. No upload, deployment or paid service is used.
