# NES sound: council product improvement

Assistant-authored, independently reviewed. Not a Kiro-authored contribution.

## Why this feature
The actual NES APU was running but its PCM was discarded. Native stereo playback makes sound-producing cartridges usable, closes a real emulation gap, and supports Technical Implementation and user impact. This is genuine APU output, not a pre-recorded sound effect or UI tone. No numerical council score increase is justified before deployed/browser acceptance.

## Integration
Base: `80a8d32ae09bc195c61dfff3cd981233181113c6`.
`manifest.json` records exact candidate SHA-256 and original Git blob SHA-1. All five modified original files matched the GitHub-returned base identities. Copy `files/` into repository after identity checks. Apply/merge `room.html.patch` separately with the Kiro companion work; do NOT replace room.html with the old snapshot. It adds `nesOptions`, `nesMute`, `nesVolume` and corrects the NES audio limitation. Room.js and HTML must deploy together because bindings require these IDs.
No vendor files changed; existing JSNES provenance test passes all checked files. No dependency or lockfile change.

## Reproduce
From `vintage-workbench-ui` in the full repository:

```
node --test --test-reporter=tap tests/test_nes_audio*.mjs tests/test_browser_nes.mjs tests/test_nes_mappers.mjs
```

Result: 39 passed, 0 failed, 0 skipped. Raw `test-results.tap` included. This is a focused subset, not the entire project suite.

Six native tests cover an original minimal NROM pulse diagnostic (~440Hz), silence, deterministic batching/nonaliasing, actual production Worker PCM transfer and failure, constructor cleanup, and baseline frame/RAM golden identity. Ten independently authored adversarial tests cover gesture gating, enable/mute/pause/stop races, replacement sessions, malformed samples, playback failure preserving video, stereo channels, queue limits and lifecycle. Existing 23 browser-adapter/mapper/provenance tests also pass.

Before adding the golden test, compared original baseline and candidate through 120 consecutive frames: each RGBA frame and entire 64KiB CPU memory snapshot matched. Frame120 RGBA SHA256 `7484ce2f3c23c6caf9ec76eab34bbabfb42b426e407a91434c406dff1672aa70`; RAM SHA256 `75b619e6a6836f8fbb1e600cf0ad685549c456792f6c7362f83c9f7ccda81d13`.

## Lifecycle and bounds
No AudioContext before explicit Enable sound click. New cartridge starts muted at35% volume. Pause drops buffered sound; Stop/replacement/error closes audio context. Rejected audio activation/playback leaves video usable. In-flight activation is invalidated by pause/mute/stop/replacement. Constructor failure closes its context. No network API or remote audio asset introduced.
PCM is fixed48kHz, stereo, finite[-1,1], at most8192 Float32 values (32KiB) per transferred frame batch. Queue clears above150ms ahead or16 active source nodes; adding the next buffer permits roughly235ms queued audio, not a strict150ms total. PCM capture/transfer continues muted, so some local allocation/CPU overhead remains.

## Required acceptance before claiming complete
Run full project gates after merging; test live room controls with actual browser audio, including Android user activation, mute/volume, pause/resume, Stop and machine switching. Listen for crackles/drift during longer gameplay. Test reduced performance and background tabs. Verify UI fits modern-PC screen/fullscreen/mobile. Room changes have only been statically reviewed, not rendered. No claim of audible acceptance, performance benchmark, mobile acceptance or deployment.
